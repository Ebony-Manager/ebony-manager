import "server-only";

import { createClient } from "@/lib/supabase/server";
import { selectAllRows } from "@/lib/supabase/select-all";
import { punchKey } from "@/lib/attendance/jotform-punch";
import type { DayResolution, RawPunch } from "@/lib/attendance/types";

/**
 * Ponchadas guardadas (`attendance_punches`): las del reloj entran al subir
 * su archivo; las del Jotform llegan solas por el webhook (o al subir su
 * export). Al subir se ignora lo que ya estaba (misma `dedupe_key`).
 */

export interface AttendanceStatus {
  /** Última ponchada guardada de cada fuente (fecha y minutos), o null. */
  lastReloj: { date: string; minutes: number } | null;
  /** Última ponchada desde el celular (la app «Ponchar»; antes, el Jotform). */
  lastPhone: { date: string; minutes: number } | null;
}

export async function getPunches(from: string, to: string): Promise<RawPunch[]> {
  const supabase = await createClient();
  const rows = await selectAllRows((a, b) =>
    supabase
      .from("attendance_punches")
      .select("source, raw_name, code, punch_date, punch_minutes, kind, location, photo_path, employee_id")
      .gte("punch_date", from)
      .lte("punch_date", to)
      // Las de la app por revisar (sin conexión, hora dudosa) no cuentan hasta aprobarlas: ver getPunchesToReview.
      .or("review_reason.is.null,approved_at.not.is.null")
      .order("id")
      .range(a, b)
  );
  return rows.map((r) => ({
    name: r.raw_name,
    ...(r.code ? { code: r.code } : {}),
    date: r.punch_date,
    minutes: r.punch_minutes,
    kind: r.kind === "in" || r.kind === "out" ? r.kind : "unknown",
    source: r.source === "jotform" ? "jotform" : r.source === "app" ? "app" : "reloj",
    ...(r.location ? { location: r.location } : {}),
    ...(r.photo_path ? { photoPath: r.photo_path } : {}),
    ...(r.employee_id ? { employeeId: r.employee_id } : {}),
  }));
}

export interface PunchToReview {
  id: string;
  name: string;
  date: string;
  minutes: number;
  kind: "in" | "out" | "unknown";
  reason: string;
  location: string | null;
  photoPath: string | null;
  /** Ponchada con el celular de otro: de quién era el celular, y la foto de Personal para comparar con la selfie. */
  byName: string | null;
  profilePhotoPath: string | null;
}

/** Ponchadas de la app que no cuentan hasta que alguien las apruebe (hora no verificada o subida otro día). */
export async function getPunchesToReview(from: string, to: string): Promise<PunchToReview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_punches")
    .select("id, raw_name, punch_date, punch_minutes, kind, review_reason, location, photo_path, employee_id, punched_by")
    .gte("punch_date", from)
    .lte("punch_date", to)
    .not("review_reason", "is", null)
    .is("approved_at", null)
    .order("punch_date")
    .order("punch_minutes");
  if (error) throw new Error(error.message);
  const ids = [...new Set((data ?? []).flatMap((r) => (r.punched_by ? [r.punched_by, r.employee_id!] : [])))];
  const { data: people } = ids.length ? await supabase.from("payroll_employees").select("id, name, photo_path").in("id", ids) : { data: [] };
  const byId = new Map((people ?? []).map((p) => [p.id, p]));
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.raw_name,
    date: r.punch_date,
    minutes: r.punch_minutes,
    kind: r.kind === "in" || r.kind === "out" ? r.kind : "unknown",
    reason: r.review_reason!,
    location: r.location,
    photoPath: r.photo_path,
    byName: r.punched_by ? (byId.get(r.punched_by)?.name ?? "") : null,
    profilePhotoPath: r.punched_by ? (byId.get(r.employee_id!)?.photo_path ?? null) : null,
  }));
}

export interface MapPunch {
  id: string;
  name: string;
  minutes: number;
  kind: "in" | "out" | "unknown";
  lat: number;
  lng: number;
  place: string;
  photoPath: string | null;
}

/** «Mapa de hoy»: las ponchadas de la app de un día, con su ubicación. */
export async function getMapPunches(date: string): Promise<MapPunch[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_punches")
    .select("id, raw_name, punch_minutes, kind, lat, lng, at_taller, photo_path, projects(name)")
    .eq("source", "app")
    .eq("punch_date", date)
    .not("lat", "is", null)
    .order("punch_minutes");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.raw_name,
    minutes: r.punch_minutes,
    kind: r.kind === "in" || r.kind === "out" ? r.kind : "unknown",
    lat: r.lat!,
    lng: r.lng!,
    place: r.at_taller ? "Taller" : ((r.projects as { name: string } | null)?.name ?? ""),
    photoPath: r.photo_path,
  }));
}

/** Aprobar (cuenta desde ya) o descartar (se borra) una ponchada por revisar. */
export async function reviewPunch(id: string, approve: boolean, userId: string): Promise<void> {
  const supabase = await createClient();
  const q = approve
    ? supabase.from("attendance_punches").update({ approved_at: new Date().toISOString(), approved_by: userId }).eq("id", id)
    : supabase.from("attendance_punches").delete().eq("id", id).not("review_reason", "is", null);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

export async function getAttendanceStatus(): Promise<AttendanceStatus> {
  const supabase = await createClient();
  const last = async (sources: ("reloj" | "jotform" | "app")[]) => {
    const { data, error } = await supabase
      .from("attendance_punches")
      .select("punch_date, punch_minutes")
      .in("source", sources)
      .order("punch_date", { ascending: false })
      .order("punch_minutes", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { date: data.punch_date, minutes: data.punch_minutes } : null;
  };
  const [lastReloj, lastPhone] = await Promise.all([last(["reloj"]), last(["app", "jotform"])]);
  return { lastReloj, lastPhone };
}

/** Guarda las marcaciones de un archivo. Devuelve cuántas eran nuevas y cuántas ya estaban. */
export async function importPunches(punches: RawPunch[], userId: string): Promise<{ inserted: number; existing: number }> {
  const supabase = await createClient();
  // Sin repetidas dentro del mismo archivo (Postgres no deja la misma clave dos veces en un insert).
  const byKey = new Map<string, RawPunch>();
  for (const p of punches) {
    // Lo que manda el navegador se revisa: fecha real, minuto del día, fuente conocida.
    const ok =
      /^\d{4}-\d{2}-\d{2}$/.test(p.date) &&
      Number.isInteger(p.minutes) &&
      p.minutes >= 0 &&
      p.minutes < 1440 &&
      (p.source === "reloj" || p.source === "jotform") && // las de la app no se suben por archivo
      ["in", "out", "unknown"].includes(p.kind) &&
      typeof p.name === "string" &&
      p.name.trim() !== "";
    if (ok) byKey.set(punchKey(p), p);
  }
  const rows = [...byKey].map(([key, p]) => ({
    source: p.source,
    dedupe_key: key,
    raw_name: p.name,
    code: p.code ?? null,
    punch_date: p.date,
    punch_minutes: p.minutes,
    kind: p.kind,
    location: p.location ?? null,
    created_by: userId,
  }));
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { data, error } = await supabase
      .from("attendance_punches")
      .upsert(rows.slice(i, i + 500), { onConflict: "dedupe_key", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(error.message);
    inserted += data?.length ?? 0;
  }
  return { inserted, existing: rows.length - inserted };
}

/** Vínculos nombre → empleado (null = no es empleado). */
export async function getNameLinks(): Promise<Record<string, string | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("attendance_name_links").select("name_key, employee_id");
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.name_key, r.employee_id]));
}

export async function deleteNameLink(nameKey: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("attendance_name_links").delete().eq("name_key", nameKey);
  if (error) throw new Error(error.message);
}

export async function setNameLink(nameKey: string, employeeId: string | null, userId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("attendance_name_links")
    .upsert({ name_key: nameKey, employee_id: employeeId, created_by: userId }, { onConflict: "name_key" });
  if (error) throw new Error(error.message);
}

export type StoredResolution = DayResolution & { employeeId: string; date: string };

/** Días revisados a mano entre dos fechas. */
export async function getResolutions(from: string, to: string): Promise<StoredResolution[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_day_resolutions")
    .select("employee_id, day, arrival_minutes, departure_minutes, note")
    .gte("day", from)
    .lte("day", to);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    employeeId: r.employee_id,
    date: r.day,
    arrival: r.arrival_minutes,
    departure: r.departure_minutes,
    note: r.note,
  }));
}

export async function setResolution(r: StoredResolution, userId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("attendance_day_resolutions").upsert(
    {
      employee_id: r.employeeId,
      day: r.date,
      arrival_minutes: r.arrival,
      departure_minutes: r.departure,
      note: r.note?.trim() || null,
      created_by: userId,
    },
    { onConflict: "employee_id,day" }
  );
  if (error) throw new Error(error.message);
}

export async function deleteResolution(employeeId: string, date: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("attendance_day_resolutions").delete().eq("employee_id", employeeId).eq("day", date);
  if (error) throw new Error(error.message);
}

/** Empleado activo para armar la asistencia sin Planilla: sin salario ni nada de dinero. */
export interface RosterEmployee {
  id: string;
  name: string;
  status: "ACTIVE" | "INACTIVE";
  categoria: "taller" | "administrativo";
  startDate: string | null;
  endDate: string | null;
}

/** Lista mínima de empleados activos (RPC `attendance_roster`, pide Asistencia). */
export async function getAttendanceRoster(): Promise<RosterEmployee[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_roster");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    categoria: r.categoria === "administrativo" ? "administrativo" : "taller",
    startDate: r.start_date,
    endDate: r.end_date,
  }));
}
