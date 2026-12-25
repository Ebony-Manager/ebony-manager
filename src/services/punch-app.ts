import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { adminClient } from "@/lib/notifications/push";
import { createClient } from "@/lib/supabase/server";
import { decidePunchTime, mapsLink, nextKind, panamaParts, type ReviewReason } from "@/lib/attendance/app-punch";
import { parseCompany, SETTING_KEYS } from "@/lib/settings/documents";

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

type AccessRow = { employee_id: string; active: boolean; last_used_at: string | null; payroll_employees: { id: string; name: string; status: string; photo_path: string | null; birth_date: string | null } };
const ACCESS_SELECT = "employee_id, active, last_used_at, payroll_employees!inner(id, name, status, photo_path, birth_date)";

/** La persona de una fila de acceso (activo, de alguien activo), o null. */
async function employeeOf(row: AccessRow | null): Promise<PunchEmployee | null> {
  if (!row?.active || row.payroll_employees.status !== "ACTIVE") return null;
  const db = adminClient();
  // Último uso, a lo sumo una vez por hora.
  if (!row.last_used_at || Date.now() - Date.parse(row.last_used_at) > 3_600_000)
    await db.from("staff_app_access").update({ last_used_at: new Date().toISOString() }).eq("employee_id", row.employee_id);
  const e = row.payroll_employees;
  let photoUrl: string | null = null;
  if (e.photo_path) {
    const { data: signed } = await db.storage.from("employee-photos").createSignedUrl(e.photo_path, 86_400);
    photoUrl = signed?.signedUrl ?? null;
  }
  return { id: e.id, name: e.name, photoUrl, birthday: !!e.birth_date && e.birth_date.slice(5) === panamaParts(Date.now()).date.slice(5) };
}

/** La persona del enlace (activo, de alguien activo), o null. */
export async function resolveAccess(token: string): Promise<PunchEmployee | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const { data } = await adminClient().from("staff_app_access").select(ACCESS_SELECT).eq("token_hash", hashToken(token)).maybeSingle();
  return employeeOf(data as unknown as AccessRow | null);
}

/**
 * Ponchar desde Ebony Manager (Carlos, 18 dic): quien tiene usuario y además su enlace de ponchar activo poncha con su
 * sesión, sin buscar el enlace. La persona sale del correo VERIFICADO de la sesión (el mismo de su ficha), nunca de algo
 * que mande el navegador. Sin enlace activo, null: apagar el enlace en la ficha también apaga esto.
 */
export async function resolveSelf(): Promise<PunchEmployee | null> {
  const { data: auth } = await (await createClient()).auth.getUser();
  const email = auth.user?.email?.trim().toLowerCase();
  if (!email) return null;
  const db = adminClient();
  // El usuario y su ficha van unidos en la lista de acceso (como el cumpleaños); el correo sin comodines de LIKE.
  const { data: link } = await db.from("allowed_emails").select("employee_id").ilike("email", email.replace(/[\\%_]/g, (c) => "\\" + c)).maybeSingle();
  if (!link?.employee_id) return null;
  const { data } = await db.from("staff_app_access").select(ACCESS_SELECT).eq("employee_id", link.employee_id).maybeSingle();
  return employeeOf(data as unknown as AccessRow | null);
}

/** El WhatsApp de Ebony: el teléfono de la empresa en Settings → Cotizaciones. Quien poncha no tiene sesión para leerlo. */
export async function getEbonyPhone(): Promise<string> {
  const { data } = await adminClient().from("app_settings").select("value").eq("key", SETTING_KEYS.company).maybeSingle();
  return parseCompany(data?.value).phone;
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
  /** Los compañeros activos (para «Ponchar a un compañero»), con lo que le toca marcar a cada uno. */
  team: { id: string; name: string; kind: "in" | "out" }[];
}

export async function getPunchContext(employeeId: string): Promise<PunchContext> {
  const db = adminClient();
  const today = panamaParts(Date.now()).date;
  const since = panamaParts(Date.now() - 14 * 86_400_000).date;
  const [{ data: punches }, { data: projects }, { data: people }, { data: todayAll }] = await Promise.all([
    db
      .from("attendance_punches")
      .select("punch_date, punch_minutes, kind, project_id, at_taller")
      .eq("employee_id", employeeId)
      .eq("source", "app")
      .gte("punch_date", since)
      .order("punch_date")
      .order("punch_minutes"),
    db.from("projects").select("id, name, building, location").eq("status", "ACTIVE").order("name"),
    db.from("payroll_employees").select("id, name").eq("status", "ACTIVE").neq("id", employeeId).order("name"),
    db.from("attendance_punches").select("employee_id, kind").eq("source", "app").eq("punch_date", today).not("employee_id", "is", null).order("punch_minutes"),
  ]);
  const kindsBy = new Map<string, ("in" | "out" | "unknown")[]>();
  for (const p of todayAll ?? []) kindsBy.set(p.employee_id!, [...(kindsBy.get(p.employee_id!) ?? []), p.kind as "in" | "out" | "unknown"]);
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
    team: (people ?? []).map((p) => ({ id: p.id, name: p.name, kind: nextKind(kindsBy.get(p.id) ?? []) })),
  };
}

/** El compañero por quien se poncha: activo y distinto de quien tiene el celular. */
export async function resolveMate(owner: PunchEmployee, mateId: string): Promise<{ id: string; name: string } | null> {
  if (mateId === owner.id || !/^[0-9a-f-]{36}$/.test(mateId)) return null;
  const { data } = await adminClient().from("payroll_employees").select("id, name").eq("id", mateId).eq("status", "ACTIVE").maybeSingle();
  return data ?? null;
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

/**
 * Guarda la ponchada (y su selfie) y avisa. Devuelve la hora que quedó y si se revisará. Con `mate`, es la de un
 * compañero desde el celular de `owner`: queda a nombre del compañero y siempre por revisar.
 */
export async function savePunch(
  owner: PunchEmployee,
  input: PunchInput,
  photo: { bytes: Buffer; type: string },
  mate: { id: string; name: string } | null = null,
): Promise<{ minutes: number; reviewReason: ReviewReason | null; duplicate: boolean }> {
  const db = adminClient();
  const employee = mate ?? owner;
  const decided = decidePunchTime({ nowMs: Date.now(), clientAtMs: input.clientAtMs, offline: input.offline, timeVerified: input.timeVerified });
  const atMs = decided.atMs;
  const reviewReason: ReviewReason | null = mate ? "otro_celular" : decided.reviewReason;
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
    punched_by: mate ? owner.id : null,
  });
  if (error) throw new Error(error.message);

  const hh = `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${minutes < 720 ? "a. m." : "p. m."}`;
  await db.from("app_notifications").insert({
    kind: "ponchada",
    type_key: "ponchada",
    title: `${employee.name} · ${input.kind === "in" ? "Entrada" : "Salida"} ${hh}`,
    body: [
      input.atTaller ? "Taller" : (project?.name ?? "Sin obra"),
      mate ? `desde el celular de ${owner.name}` : null,
      input.offline ? "sin conexión" : null,
      reviewReason ? "por revisar" : null,
    ]
      .filter(Boolean)
      .join(" · "),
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
