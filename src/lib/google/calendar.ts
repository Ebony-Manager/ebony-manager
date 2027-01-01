import "server-only";

import type { Json } from "@/types/database";
import { adminClient } from "@/lib/notifications/push";
import { serviceAccountToken } from "./drive";
import { SHOP_STATUSES } from "@/lib/produccion/flow";

/**
 * Google Calendar de Ebony con la cuenta de servicio (delegación de dominio, permiso
 * https://www.googleapis.com/auth/calendar), actuando como la cuenta dueña de los calendarios. La app escribe en
 * dos calendarios propios de esa cuenta (los crea ella): «Entregas de proveedores» y «Cumpleaños Ebony». Cada evento
 * que crea queda en `calendar_events` para moverlo o borrarlo. Se sincroniza todo (reconciliación): lo que debería
 * estar contra lo que hay; solo se llama a Google cuando algo cambió.
 */

export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const API = "https://www.googleapis.com/calendar/v3";
const TZ = "America/Panama";
const SITE = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://admin.ebonypanama.com").replace(/\/$/, "");

export interface CalendarSettings {
  /** La cuenta dueña de los calendarios (ej. ventas@ebonypanama.com). */
  owner: string | null;
  deliveries: string | null;
  birthdays: string | null;
}

export async function getCalendarSettings(): Promise<CalendarSettings> {
  const { data } = await adminClient().from("app_settings").select("value").eq("key", "google_calendar").maybeSingle();
  const v = (data?.value ?? {}) as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : null);
  return { owner: str(v.owner), deliveries: str(v.deliveries), birthdays: str(v.birthdays) };
}

async function saveCalendarSettings(s: CalendarSettings): Promise<void> {
  const { error } = await adminClient()
    .from("app_settings")
    .upsert({ key: "google_calendar", value: s as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

async function gcal(owner: string, path: string, init: RequestInit = {}): Promise<Response> {
  const token = await serviceAccountToken(CALENDAR_SCOPE, owner);
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    let detail = `${res.status}`;
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? detail;
    } catch {}
    throw new Error(`Google Calendar: ${detail}`);
  }
  return res;
}

/**
 * Guarda la cuenta y crea los dos calendarios si faltan (con su color). Ya se hizo con ventas@ebonypanama.com
 * (5 dic); se usa de nuevo solo si el calendario se pasa a otra cuenta.
 */
export async function setupCalendars(owner: string): Promise<CalendarSettings> {
  const current = await getCalendarSettings();
  const sameOwner = current.owner?.toLowerCase() === owner.toLowerCase();
  const next: CalendarSettings = { owner, deliveries: sameOwner ? current.deliveries : null, birthdays: sameOwner ? current.birthdays : null };
  const make = async (summary: string, description: string, colorId: string) => {
    const res = await gcal(owner, "/calendars", { method: "POST", body: JSON.stringify({ summary, description, timeZone: TZ }) });
    const { id } = (await res.json()) as { id: string };
    // Color en la lista de calendarios de la cuenta (naranja para entregas, morado para cumpleaños).
    await gcal(owner, `/users/me/calendarList/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ colorId }) }).catch(() => undefined);
    return id;
  };
  if (!next.deliveries) next.deliveries = await make("Entregas de proveedores", "Fechas de entrega de los proveedores de cada orden de producción (lo escribe Ebony Manager).", "6");
  if (!next.birthdays) next.birthdays = await make("Cumpleaños Ebony", "Cumpleaños de empleados y contratistas activos (lo escribe Ebony Manager).", "3");
  if (!sameOwner) await adminClient().from("calendar_events").delete().neq("kind", "");
  await saveCalendarSettings(next);
  return next;
}

interface Desired {
  kind: "entrega" | "cumple_empleado" | "cumple_contratista";
  refId: string;
  calendarId: string;
  body: Record<string, unknown>;
}

const nextDay = (d: string) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
};

const SUPPLY_LABEL: Record<string, string> = { corte_canteo: "Corte y canteo", herrajes: "Herrajes", vidrio: "Vidrio", otro: "Otro" };

async function desiredEvents(s: CalendarSettings): Promise<Desired[]> {
  const db = adminClient();
  const out: Desired[] = [];
  if (s.deliveries) {
    const { data: rows } = await db
      .from("production_order_suppliers")
      .select("id, delivery_date, supplies, supplies_note, supplier_id, order_id, production_orders!inner(id, number, code, status, project_id, projects(name))")
      .not("delivery_date", "is", null);
    type R = {
      id: string;
      delivery_date: string;
      supplies: string;
      supplies_note: string | null;
      supplier_id: string;
      order_id: string;
      production_orders: { id: string; number: number; code: string; status: string; project_id: string; projects: { name: string } | null };
    };
    const list = ((rows ?? []) as unknown as R[]).filter((r) => ["aprobada", "pedida", "recibida", "en_taller", ...SHOP_STATUSES].includes(r.production_orders.status));
    const supplierIds = [...new Set(list.map((r) => r.supplier_id))];
    const { data: sups } = supplierIds.length ? await db.from("suppliers").select("id, name").in("id", supplierIds) : { data: [] };
    const supName = new Map((sups ?? []).map((x) => [x.id, x.name]));
    for (const r of list) {
      const project = r.production_orders.projects?.name ?? "Proyecto";
      const what = r.supplies === "otro" && r.supplies_note ? r.supplies_note : (SUPPLY_LABEL[r.supplies] ?? r.supplies);
      out.push({
        kind: "entrega",
        refId: r.id,
        calendarId: s.deliveries,
        body: {
          summary: `🚚 ${supName.get(r.supplier_id) ?? "Proveedor"} · ${project} · ${r.production_orders.code}`,
          description: `Entrega al taller: ${what}.\nProyecto: ${project} · ${r.production_orders.code}\n${SITE}/diseno/orden/${r.order_id}`,
          start: { date: r.delivery_date },
          end: { date: nextDay(r.delivery_date) },
          transparency: "transparent",
        },
      });
    }
  }
  if (s.birthdays) {
    const [{ data: emps }, { data: cons }] = await Promise.all([
      db.from("payroll_employees").select("id, name, birth_date, position").eq("status", "ACTIVE").not("birth_date", "is", null),
      db.from("contractors").select("id, name, birth_date, contractor_type").eq("status", "ACTIVE").not("birth_date", "is", null),
    ]);
    const birthday = (kind: Desired["kind"], id: string, name: string, birth: string, role: string | null) => {
      // Se repite cada año desde el próximo cumpleaños (sin mostrar la edad).
      const md = birth.slice(5, 10);
      // Año fijo: con el año actual, cada 1 de enero todos cambiaban y se reescribían (el cron se pasaba de 30 s).
      const start = md === "02-29" ? "2027-02-28" : `2027-${md}`;
      out.push({
        kind,
        refId: id,
        calendarId: s.birthdays!,
        body: {
          summary: `🎂 Cumpleaños de ${name.trim()}`,
          description: role ? `${role.trim()}.` : "",
          start: { date: start },
          end: { date: nextDay(start) },
          recurrence: ["RRULE:FREQ=YEARLY"],
          transparency: "transparent",
        },
      });
    };
    for (const e of emps ?? []) birthday("cumple_empleado", e.id, e.name, e.birth_date!, e.position);
    for (const c of cons ?? []) birthday("cumple_contratista", c.id, c.name, c.birth_date!, c.contractor_type ? `Contratista ${c.contractor_type}` : "Contratista");
  }
  return out;
}

/**
 * Pone el calendario al día: crea lo que falta, mueve lo que cambió y borra lo que ya no va (orden cancelada,
 * proveedor sin fecha, persona inactiva). `only`: solo las entregas (al poner una fecha en la orden).
 */
export async function syncCalendar(only?: "entregas"): Promise<{ created: number; updated: number; deleted: number } | null> {
  const s = await getCalendarSettings();
  if (!s.owner || (!s.deliveries && !s.birthdays)) return null;
  const db = adminClient();
  const kinds = only === "entregas" ? ["entrega"] : ["entrega", "cumple_empleado", "cumple_contratista"];
  const desired = (await desiredEvents(s)).filter((d) => kinds.includes(d.kind));
  const { data: existing } = await db.from("calendar_events").select("*").in("kind", kinds);
  const have = new Map((existing ?? []).map((e) => [`${e.kind}:${e.ref_id}`, e]));
  const stats = { created: 0, updated: 0, deleted: 0 };

  for (const d of desired) {
    const key = `${d.kind}:${d.refId}`;
    const fp = JSON.stringify(d.body);
    const cur = have.get(key);
    have.delete(key);
    if (cur && cur.fingerprint === fp && cur.calendar_id === d.calendarId) continue;
    let eventId: string | null = null;
    if (cur && cur.calendar_id === d.calendarId) {
      const res = await gcal(s.owner, `/calendars/${encodeURIComponent(d.calendarId)}/events/${encodeURIComponent(cur.google_event_id)}`, { method: "PUT", body: JSON.stringify(d.body) });
      if (res.ok) {
        eventId = cur.google_event_id;
        stats.updated++;
      }
    }
    if (!eventId) {
      const res = await gcal(s.owner, `/calendars/${encodeURIComponent(d.calendarId)}/events`, { method: "POST", body: JSON.stringify(d.body) });
      eventId = ((await res.json()) as { id: string }).id;
      stats.created++;
    }
    await db.from("calendar_events").upsert({ kind: d.kind, ref_id: d.refId, calendar_id: d.calendarId, google_event_id: eventId, fingerprint: fp, updated_at: new Date().toISOString() });
  }
  // Lo que ya no debería estar: se borra del calendario y de la lista.
  for (const e of have.values()) {
    await gcal(s.owner, `/calendars/${encodeURIComponent(e.calendar_id)}/events/${encodeURIComponent(e.google_event_id)}`, { method: "DELETE" });
    await db.from("calendar_events").delete().eq("kind", e.kind).eq("ref_id", e.ref_id);
    stats.deleted++;
  }
  return stats;
}

/** ¿Funciona? (para la pantalla de Settings). */
export async function calendarCheck(owner: string): Promise<{ ok: boolean; detail: string }> {
  try {
    await gcal(owner, "/users/me/calendarList?maxResults=1");
    return { ok: true, detail: `Escribe en el calendario de ${owner}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : "Error" };
  }
}
