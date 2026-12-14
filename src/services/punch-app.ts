import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { adminClient } from "@/lib/notifications/push";
import { createClient } from "@/lib/supabase/server";
import { decidePunchTime, mapsLink, nextKind, panamaParts, type ReviewReason } from "@/lib/attendance/app-punch";

/**
 * Mi espacio · Ponchar. Quien poncha no tiene usuario: entra con su enlace personal (`/m/<token>`), del que solo se
 * guarda la huella. Todo lo de la persona se lee y se escribe aquí con la llave de servicio, siempre a partir del
 * enlace: nunca se confía en un id que mande el navegador.
 */

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export interface PunchEmployee {
  id: string;
  name: string;
  photoUrl: string | null;
  /** Hoy es su cumpleaños (hora de Panamá). */
  birthday: boolean;
}

/** La persona del enlace (activo, de alguien activo), o null. */
export async function resolveAccess(token: string): Promise<PunchEmployee | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const db = adminClient();
  const { data } = await db
    .from("staff_app_access")
    .select("employee_id, active, last_used_at, payroll_employees!inner(id, name, status, photo_path, birth_date)")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  const row = data as unknown as { employee_id: string; active: boolean; last_used_at: string | null; payroll_employees: { id: string; name: string; status: string; photo_path: string | null; birth_date: string | null } } | null;
  if (!row?.active || row.payroll_employees.status !== "ACTIVE") return null;
  // Último uso, a lo sumo una vez por hora.
  if (!row.last_used_at || Date.now() - Date.parse(row.last_used_at) > 3_600_000)
    await db.from("staff_app_access").update({ last_used_at: new Date().toISOString() }).eq("employee_id", row.employee_id);
  const e = row.payroll_employees;
  let photoUrl: string | null = null;
  if (e.photo_path) {
    const { data: signed } = await db.storage.from("employee-photos").createSignedUrl(e.photo_path, 86_400, { transform: { width: 160 } });
    photoUrl = signed?.signedUrl ?? null;
  }
  return { id: e.id, name: e.name, photoUrl, birthday: !!e.birth_date && e.birth_date.slice(5) === panamaParts(Date.now()).date.slice(5) };
}

export interface PunchProject {
  id: string;
  name: string;
  /** Para «Cómo llegar». */
  place: string;
}

export interface PunchContext {
  /** Lo que toca marcar ahora. */
  kind: "in" | "out";
  /** La última ponchada de hoy desde la app, si hay. */
  last: { kind: "in" | "out"; minutes: number; place: string } | null;
  /** Obras donde ponchó en las últimas 2 semanas, la más reciente primero. */
  recent: (PunchProject & { daysAgo: number })[];
  /** Todas las obras activas (para «Otro proyecto»). */
  all: PunchProject[];
}

export async function getPunchContext(employeeId: string): Promise<PunchContext> {
  const db = adminClient();
  const today = panamaParts(Date.now()).date;
  const since = panamaParts(Date.now() - 14 * 86_400_000).date;
  const [{ data: punches }, { data: projects }] = await Promise.all([
    db
      .from("attendance_punches")
      .select("punch_date, punch_minutes, kind, project_id, at_taller")
      .eq("employee_id", employeeId)
      .eq("source", "app")
      .gte("punch_date", since)
      .order("punch_date")
      .order("punch_minutes"),
    db.from("projects").select("id, name, building, location").eq("status", "ACTIVE").order("name"),
  ]);
  const all: PunchProject[] = (projects ?? []).map((p) => ({ id: p.id, name: p.name, place: [p.building, p.location].filter(Boolean).join(", ") || p.name }));
  const byId = new Map(all.map((p) => [p.id, p]));
  const todays = (punches ?? []).filter((p) => p.punch_date === today);
  const lastRow = todays[todays.length - 1];
  const recentIds = new Map<string, string>();
  for (const p of [...(punches ?? [])].reverse()) if (p.project_id && byId.has(p.project_id) && !recentIds.has(p.project_id)) recentIds.set(p.project_id, p.punch_date);
  const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  return {
    kind: nextKind(todays.map((p) => p.kind as "in" | "out" | "unknown")),
    last: lastRow
      ? { kind: lastRow.kind === "out" ? "out" : "in", minutes: lastRow.punch_minutes, place: lastRow.at_taller ? "Taller" : (byId.get(lastRow.project_id ?? "")?.name ?? "") }
      : null,
    recent: [...recentIds].slice(0, 4).map(([id, date]) => ({ ...byId.get(id)!, daysAgo: daysBetween(date, today) })),
    all,
  };
}

export interface PunchInput {
  /** Id que genera el celular: si la misma ponchada se sube dos veces (sin conexión), se guarda una. */
  clientId: string;
  kind: "in" | "out";
  projectId: string | null;
  atTaller: boolean;
  lat: number;
  lng: number;
  accuracy: number | null;
  clientAtMs: number;
  offline: boolean;
  timeVerified: boolean;
}

/** Guarda la ponchada (y su selfie) y avisa. Devuelve la hora que quedó y si se revisará. */
export async function savePunch(employee: PunchEmployee, input: PunchInput, photo: { bytes: Buffer; type: string }): Promise<{ minutes: number; reviewReason: ReviewReason | null; duplicate: boolean }> {
  const db = adminClient();
  const { atMs, reviewReason } = decidePunchTime({ nowMs: Date.now(), clientAtMs: input.clientAtMs, offline: input.offline, timeVerified: input.timeVerified });
  const { date, minutes } = panamaParts(atMs);
  const dedupe = `app:${employee.id}:${input.clientId}`;

  const { data: existing } = await db.from("attendance_punches").select("punch_minutes, review_reason").eq("dedupe_key", dedupe).maybeSingle();
  if (existing) return { minutes: existing.punch_minutes, reviewReason: (existing.review_reason as ReviewReason | null) ?? null, duplicate: true };

  let project: { id: string; name: string } | null = null;
  if (!input.atTaller && input.projectId) {
    const { data } = await db.from("projects").select("id, name").eq("id", input.projectId).maybeSingle();
    project = data ?? null;
  }
  const ext = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
  const photoPath = `${employee.id}/${date}/${input.clientId}.${ext}`;
  const up = await db.storage.from("punch-photos").upload(photoPath, photo.bytes, { contentType: photo.type, upsert: true });
  if (up.error) throw new Error(up.error.message);

  const { error } = await db.from("attendance_punches").insert({
    source: "app",
    dedupe_key: dedupe,
    raw_name: employee.name,
    employee_id: employee.id,
    punch_date: date,
    punch_minutes: minutes,
    kind: input.kind,
    location: mapsLink(input.lat, input.lng),
    lat: input.lat,
    lng: input.lng,
    accuracy_m: input.accuracy == null ? null : Math.round(input.accuracy),
    project_id: project?.id ?? null,
    at_taller: input.atTaller,
    photo_path: photoPath,
    offline: input.offline,
    review_reason: reviewReason,
  });
  if (error) throw new Error(error.message);

  const hh = `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${minutes < 720 ? "a. m." : "p. m."}`;
  await db.from("app_notifications").insert({
    kind: "ponchada",
    type_key: "ponchada",
    title: `${employee.name} · ${input.kind === "in" ? "Entrada" : "Salida"} ${hh}`,
    body: [input.atTaller ? "Taller" : (project?.name ?? "Sin obra"), input.offline ? "sin conexión" : null, reviewReason ? "por revisar" : null].filter(Boolean).join(" · "),
    href: "/personal/pagos",
  });
  return { minutes, reviewReason, duplicate: false };
}

// ── Administración (con sesión: Personal, Asistencia o Planilla) ──

/** Crea (o reemplaza) el enlace de una persona. El anterior deja de servir. Devuelve el enlace completo, que no se guarda. */
export async function createAccessLink(employeeId: string, userId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  const { error } = await adminClient()
    .from("staff_app_access")
    .upsert({ employee_id: employeeId, token_hash: hashToken(token), active: true, created_by: userId, created_at: new Date().toISOString(), last_used_at: null }, { onConflict: "employee_id" });
  if (error) throw new Error(error.message);
  return token;
}

export async function setAccessActive(employeeId: string, active: boolean): Promise<void> {
  const { error } = await adminClient().from("staff_app_access").update({ active }).eq("employee_id", employeeId);
  if (error) throw new Error(error.message);
}

export async function getAccessStatus(employeeId: string): Promise<{ active: boolean; createdAt: string; lastUsedAt: string | null } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("staff_app_access").select("active, created_at, last_used_at").eq("employee_id", employeeId).maybeSingle();
  return data ? { active: data.active, createdAt: data.created_at, lastUsedAt: data.last_used_at } : null;
}
