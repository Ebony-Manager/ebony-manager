import "server-only";

import type { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import type { EmailModel, Fact, ListRow, Person, Tone } from "@/lib/email/blocks";
import type { MoneyRequestType } from "@/lib/personal/jotform-money";

/**
 * Lo que dice cada correo de aviso, con los datos de verdad (la orden, el
 * proyecto, las personas con su foto, las muestras con su color). Si algo no
 * se encuentra, queda el correo básico con el título y el texto del aviso.
 */

type Db = ReturnType<typeof createClient<Database>>;

export interface NoticeRow {
  typeKey: string;
  module: string | null;
  title: string;
  body: string | null;
  href: string | null;
  actorId: string | null;
  actorName: string | null;
  dedupeKey: string | null;
}

const YEAR = 60 * 60 * 24 * 365;
const KICKER: Record<string, string> = {
  diseno: "Diseño",
  cotizacion: "Ventas",
  almacen: "Almacén",
  taller: "Taller",
  caja: "Caja menuda",
  admin: "Administración",
  planilla: "Personal",
};

const BUTTON: Record<string, string> = {
  orden_por_revisar: "Revisar la orden",
  orden_revisada: "Ver la orden",
  recepcion_problema: "Ver la orden",
  caja_baja: "Ver la caja",
  orden_recibida: "Ver la orden",
  orden_por_corregir: "Corregir la orden",
  reserva_vence: "Ver las reservas",
  proyecto_aprobado: "Ver el proyecto",
  solicitud_cotizacion: "Revisar la solicitud",
  proyecto_asignado: "Ir a Diseño",
  warehouse_out_stock: "Ver en Almacén",
  taller_not_started: "Abrir la solicitud",
  taller_in_progress: "Abrir la solicitud",
  holiday_pending: "Confirmar feriados",
  integracion_falla: "Ver conexiones",
  dinero_solicitud: "Aprobar o rechazar",
  ajuste_por_aprobar: "Aprobar o rechazar",
  seguro_pendiente: "Ver y marcar",
  dinero_por_entregar: "Ver y marcar entregado",
};

const WHY: Record<string, string> = {
  orden_por_revisar: "Te llega porque apruebas las órdenes de producción.",
  orden_revisada: "Te llega por una orden de producción que enviaste o que revisas.",
  orden_por_corregir: "Te llega cada día hábil mientras tengas órdenes de producción devueltas sin reenviar.",
  reserva_vence: "Te llega cada día, desde 5 días antes, mientras queden tableros sin usar. Para que pare: úsalos en una orden o cambia la fecha de vencimiento.",
  seguro_pendiente: "Te llega porque manejas la planilla. El pendiente se queda en Personal → Staff hasta que lo marques.",
  ajuste_por_aprobar: "Te llega porque puedes hacer ajustes de inventario.",
  dinero_solicitud: "Te llega porque apruebas las solicitudes de dinero.",
  dinero_por_entregar: "Te llega porque haces los pagos del personal. Al hacer la transferencia, márcala como entregada.",
  caja_baja: "Te llega porque repones las cajas menudas.",
  recepcion_problema: "Te llega porque eres la diseñadora de esa orden de producción: el problema se reclama al proveedor.",
  orden_recibida: "Te llega porque eres la diseñadora de esa orden de producción.",
  proyecto_aprobado: "Te llega porque das seguimiento a los proyectos aprobados.",
  solicitud_cotizacion: "Te llega porque atiendes las cotizaciones.",
  proyecto_asignado: "Te llega porque te asignaron como diseñadora del proyecto.",
  warehouse_out_stock: "Te llega porque tienes el módulo de Almacén.",
  taller_not_started: "Te llega porque tienes asignada esta solicitud de muestras.",
  taller_in_progress: "Te llega porque tienes asignada esta solicitud de muestras.",
  holiday_pending: "Te llega porque eres administrador.",
  integracion_falla: "Te llega porque eres administrador.",
};

const ORDER_STATUS: Record<string, { label: string; tone: Tone; icon: string }> = {
  borrador: { label: "Borrador", tone: "muted", icon: "circle-dashed" },
  en_revision: { label: "En revisión", tone: "warn", icon: "send" },
  por_corregir: { label: "Corrección solicitada", tone: "error", icon: "triangle-alert" },
  aprobada: { label: "Aprobada", tone: "ok", icon: "circle-check" },
};

const SAMPLE_KIND: Record<string, string> = { sherwin_williams: "Sherwin-Williams", benjamin_moore: "Benjamin Moore", igualar: "Igualar pieza del cliente", chapilla: "Chapilla", otro: "Otro" };

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", timeZone: "America/Panama" }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)) : null;
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const idFrom = (href: string | null, re: RegExp) => (href ? (re.exec(href)?.[1] ?? null) : null);

async function signed(db: Db, bucket: string, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await db.storage.from(bucket).createSignedUrl(path, YEAR);
  return data?.signedUrl ?? null;
}

/** Una persona de la app (su usuario): nombre y la foto de su ficha de empleado o contratista. */
async function personOfUser(db: Db, userId: string | null | undefined, caption?: string): Promise<Person | null> {
  if (!userId) return null;
  const { data: p } = await db.from("profiles").select("full_name,email").eq("id", userId).maybeSingle();
  if (!p) return null;
  const { data: link } = await db.from("allowed_emails").select("employee_id,contractor_id").ilike("email", p.email).maybeSingle();
  let photo: string | null = null;
  if (link?.employee_id) {
    const { data: e } = await db.from("payroll_employees").select("photo_path").eq("id", link.employee_id).maybeSingle();
    photo = await signed(db, "employee-photos", e?.photo_path);
  } else if (link?.contractor_id) {
    const { data: c } = await db.from("contractors").select("photo_path").eq("id", link.contractor_id).maybeSingle();
    photo = await signed(db, "contractor-photos", c?.photo_path);
  }
  return { name: p.full_name?.trim() || p.email, photo, caption };
}

async function projectCard(db: Db, projectId: string | null) {
  if (!projectId) return null;
  const { data: p } = await db.from("projects").select("name,client_name,location,building,unit").eq("id", projectId).maybeSingle();
  if (!p) return null;
  const where = [p.location, p.building, p.unit].filter((x) => x && String(x).trim()).join(" · ");
  return {
    cardTitle: { icon: "folder", text: p.name },
    facts: [
      ...(p.client_name ? [{ icon: "user", label: "Cliente", value: p.client_name }] : []),
      ...(where ? [{ icon: "map-pin", label: "Ubicación", value: where }] : []),
    ],
  };
}

async function projectDesigners(db: Db, projectId: string): Promise<Person[]> {
  const { data } = await db.from("project_designers").select("employee_id").eq("project_id", projectId);
  const ids = (data ?? []).map((d) => d.employee_id);
  if (!ids.length) return [];
  const { data: emps } = await db.from("payroll_employees").select("id,name,photo_path,position").in("id", ids);
  return Promise.all((emps ?? []).map(async (e) => ({ name: e.name, photo: await signed(db, "employee-photos", e.photo_path), caption: e.position ?? "Diseñadora" })));
}

export async function noticeModel(db: Db, site: string, n: NoticeRow): Promise<EmailModel> {
  const url = n.href ? `${site}${n.href.startsWith("/") ? "" : "/"}${n.href}` : site;
  const base: EmailModel = {
    kicker: KICKER[n.module ?? ""] ?? "Ebony Manager",
    title: n.title,
    icon: { name: "send", tone: "info" },
    lead: n.body,
    by: n.actorName ? { name: n.actorName, label: "Por" } : null,
    button: { href: url, label: BUTTON[n.typeKey] ?? "Abrir en Ebony Manager" },
    footnote: WHY[n.typeKey] ?? "Te llega por tu trabajo en Ebony Manager.",
  };
  try {
    switch (n.typeKey) {
      case "orden_por_revisar":
      case "orden_revisada":
      case "orden_por_corregir":
        return { ...base, ...(await orderModel(db, n)) };
      case "proyecto_aprobado":
      case "proyecto_asignado":
        return { ...base, ...(await projectModel(db, n)) };
      case "warehouse_out_stock":
        return { ...base, ...(await outOfStockModel(db, n)) };
      case "taller_not_started":
      case "taller_in_progress":
        return { ...base, ...(await samplesModel(db, n)) };
      case "solicitud_cotizacion":
        return { ...base, icon: { name: "send", tone: "info" }, status: { label: "Por revisar", tone: "warn", icon: "clock" }, lead: n.body, by: null };
      case "dinero_solicitud":
      case "dinero_por_entregar":
        return { ...base, ...(await moneyModel(db, n)) };
      case "caja_baja":
        return { ...base, icon: { name: "triangle-alert", tone: "warn" }, status: { label: "Por reponer", tone: "warn", icon: "clock" }, by: null };
      case "reserva_vence": {
        // Una reserva por línea: «FDC · Cotización 123: quedan 5 tableros, vence el…».
        const rows = (n.body ?? "").split("\n").map((l) => {
          const i = l.lastIndexOf(": ");
          return { text: l.slice(0, i), sub: l.slice(i + 2) };
        });
        const expired = n.title.startsWith("Reserva vencida");
        return {
          ...base,
          icon: { name: "triangle-alert", tone: expired ? "error" : "warn" },
          status: expired ? { label: "Vencida", tone: "error", icon: "triangle-alert" } : { label: "Por vencer", tone: "warn", icon: "clock" },
          lead: "Los tableros que sigan donde el proveedor después de la fecha de vencimiento pagan almacenaje. Hay que retirarlos antes.",
          list: { title: `Reservas (${rows.length})`, icon: "boxes", rows },
          by: null,
        };
      }
      case "recepcion_problema":
        return { ...base, icon: { name: "triangle-alert", tone: "error" }, status: { label: "Por reclamar", tone: "error", icon: "triangle-alert" }, lead: n.body, by: n.actorName ? { name: n.actorName, label: "Anotó" } : null };
      case "holiday_pending":
        return { ...base, icon: { name: "calendar-days", tone: "warn" }, status: { label: "Por confirmar", tone: "warn", icon: "clock" }, by: null };
      case "integracion_falla": {
        const [key, ...rest] = (n.body ?? "").split(": ");
        return {
          ...base,
          icon: { name: "unplug", tone: "error" },
          status: { label: "Falló", tone: "error", icon: "triangle-alert" },
          lead: `La conexión «${key}» no respondió bien. Revísala en Settings → Conexiones.`,
          note: rest.length ? { text: rest.join(": "), tone: "error", label: "Lo que respondió" } : null,
          by: null,
        };
      }
    }
  } catch (err) {
    console.error("Correo: no se pudieron leer los detalles", n.typeKey, err);
  }
  return base;
}

/** La tarjeta de un adelanto o préstamo: el monto en grande y cada dato en su renglón (aviso y respuesta a la persona). */
export function moneyCard(r: { type: MoneyRequestType; amountCents: number; totalCents: number; installments: number }): Pick<EmailModel, "cardTitle"> & { facts: Fact[] } {
  const each = money(Math.floor(r.totalCents / r.installments) / 100);
  return {
    cardTitle: { icon: "hand-coins", label: r.type === "prestamo" ? "Préstamo" : "Adelanto", text: money(r.amountCents / 100) },
    facts: [
      ...(r.totalCents !== r.amountCents ? [{ icon: "banknote", label: "Paga en total", value: money(r.totalCents / 100) }] : []),
      { icon: "calendar-days", label: "Se descuenta", value: r.installments === 1 ? `${each}, una sola vez` : `${each} × ${r.installments} quincenas` },
    ],
  };
}

async function moneyModel(db: Db, n: NoticeRow): Promise<Partial<EmailModel>> {
  const id = idFrom(n.dedupeKey, /:([0-9a-f-]{36})$/);
  if (!id) return {};
  const { data: r } = await db.from("money_requests").select("*").eq("id", id).maybeSingle();
  if (!r?.request_type || !r.person_id) return {};
  const name = [r.first_name, r.last_name].filter(Boolean).join(" ");
  const contractor = r.person_kind === "contractor";
  const { data: p } = contractor
    ? await db.from("contractors").select("photo_path").eq("id", r.person_id).maybeSingle()
    : await db.from("payroll_employees").select("photo_path").eq("id", r.person_id).maybeSingle();
  const card = moneyCard({
    type: r.request_type as MoneyRequestType,
    amountCents: r.approved_cents ?? r.amount_cents ?? 0,
    totalCents: r.approved_total_cents ?? r.deduct_cents ?? 0,
    installments: r.approved_installments ?? r.installments ?? 1,
  });
  const asked = fmtDate(r.created_at);
  return {
    ...card,
    facts: [...card.facts, ...(asked ? [{ icon: "clock", label: "Pidió el", value: asked }] : [])],
    icon: { name: "hand-coins", tone: "info" },
    subject: `${n.title} · ${name}`,
    status: n.typeKey === "dinero_solicitud" ? { label: "Por aprobar", tone: "warn", icon: "clock" } : { label: "Aprobado, falta transferir", tone: "info", icon: "banknote" },
    lead: null,
    by: { name, label: contractor ? "Contratista" : "Empleado", photo: await signed(db, contractor ? "contractor-photos" : "employee-photos", p?.photo_path) },
    note: r.reason ? { text: r.reason, tone: "muted", label: "Para qué es" } : null,
  };
}

async function orderModel(db: Db, n: NoticeRow): Promise<Partial<EmailModel>> {
  const id = idFrom(n.href, /\/diseno\/orden\/([0-9a-f-]{36})/);
  if (!id) return {};
  const { data: o } = await db.from("production_orders").select("number,code,status,review_note,project_id,created_by,reviewed_by,sent_at").eq("id", id).maybeSingle();
  if (!o) return {};
  const { data: lines } = await db.from("production_order_items").select("item_id,sort_order").eq("order_id", id).order("sort_order");
  const itemIds = (lines ?? []).map((l) => l.item_id);
  const { data: items } = itemIds.length ? await db.from("project_items").select("id,name,area,color_name,color_code").in("id", itemIds) : { data: [] };
  const byId = new Map((items ?? []).map((i) => [i.id, i]));
  const rows: ListRow[] = itemIds.map((iid) => byId.get(iid)).filter((i): i is NonNullable<typeof i> => !!i)
    .map((i) => ({ text: i.name, sub: [i.area, i.color_name].filter(Boolean).join(" · ") || null }));
  const project = await projectCard(db, o.project_id);
  const status = ORDER_STATUS[o.status] ?? ORDER_STATUS.en_revision;
  // Ya se había devuelto para corregir: esta vez vuelve corregida (no es nueva).
  const { count: sends } = await db.from("production_order_events").select("id", { count: "exact", head: true }).eq("order_id", id).eq("to_status", "en_revision");
  const resent = (sends ?? 0) > 1;
  const projectName = project?.cardTitle.text ?? "";
  const sender = await personOfUser(db, o.created_by, o.sent_at ? `Envió la orden el ${fmtDate(o.sent_at)}` : "Hizo la orden");
  const reviewer = o.reviewed_by ? await personOfUser(db, o.reviewed_by, "Revisó la orden") : null;
  const shown = rows.slice(0, 8);

  if (n.typeKey === "orden_por_revisar")
    return {
      icon: { name: "factory", tone: "warn" },
      title: resent ? "Orden de producción corregida" : "Nueva orden de producción",
      // La que vuelve corregida se distingue de la nueva desde el asunto.
      emoji: resent ? "🔄" : undefined,
      subject: `${resent ? "Orden de producción corregida" : "Nueva orden de producción"} · ${projectName} · ${o.code}`,
      status,
      lead: resent
        ? `La orden ${o.code} vuelve corregida y espera tu revisión para pasar a compras y taller.`
        : `La orden ${o.code} de este proyecto espera tu revisión para pasar a compras y taller.`,
      by: sender ? { ...sender, label: "Diseñadora" } : null,
      ...project,
      list: { title: `Ítems de la orden (${rows.length})`, icon: "boxes", rows: shown, more: rows.length - shown.length },
    };

  const approved = o.status === "aprobada";
  return {
    icon: { name: "factory", tone: approved ? "ok" : "error" },
    title: approved ? "Orden de producción aprobada" : "Corrección solicitada",
    emoji: approved ? "✅" : "⚠️",
    subject: `${approved ? "Orden de producción aprobada" : "Corrección en orden de producción"} · ${projectName} · ${o.code}`,
    status,
    lead: approved ? "La orden quedó aprobada. Ahora pon la fecha de entrega de cada proveedor." : "La orden volvió a borrador para corregir lo que se pidió. Cuando esté lista, envíala de nuevo.",
    by: null,
    note: approved
      ? reviewer ? { text: "Aprobó la orden.", tone: "ok", by: reviewer } : null
      : { text: o.review_note ?? "Revisa la orden.", tone: "error", by: reviewer, label: "Qué hay que corregir" },
    ...project,
    list: { title: `Ítems de la orden (${rows.length})`, icon: "boxes", rows: shown, more: rows.length - shown.length },
    people: sender ? { title: "Diseñadora", list: [{ ...sender, caption: "Hizo la orden" }] } : null,
  };
}

async function projectModel(db: Db, n: NoticeRow): Promise<Partial<EmailModel>> {
  const projectId = idFrom(n.href, /\/proyectos\/([0-9a-f-]{36})/) ?? idFrom(n.dedupeKey, /^proyecto_asignado:([0-9a-f-]{36})/);
  if (!projectId) return {};
  const [project, designers, actor] = await Promise.all([projectCard(db, projectId), projectDesigners(db, projectId), personOfUser(db, n.actorId)]);
  const { data: items } = await db.from("project_items").select("name,area").eq("project_id", projectId).order("sort_order");
  const areas = new Map<string, string[]>();
  for (const i of items ?? []) areas.set(i.area?.trim() || "Sin área", [...(areas.get(i.area?.trim() || "Sin área") ?? []), i.name]);
  const areaRows: ListRow[] = [...areas.entries()].map(([area, names]) => ({ text: area, sub: names.join(" · ") }));
  const list = areaRows.length ? { title: `Ítems por área (${items?.length ?? 0})`, icon: "boxes", rows: areaRows.slice(0, 8), more: Math.max(0, areaRows.length - 8) } : null;

  if (n.typeKey === "proyecto_aprobado") {
    const { data: quotes } = await db.from("quotes").select("number,total").eq("project_id", projectId).eq("status", "APROBADA");
    const total = (quotes ?? []).reduce((s, q) => s + Number(q.total ?? 0), 0);
    return {
      icon: { name: "folder", tone: "ok" },
      title: "Nuevo proyecto aprobado",
      status: { label: "Aprobado", tone: "ok", icon: "circle-check" },
      lead: "Ventas aprobó la cotización: el proyecto ya está activo.",
      by: actor ? { ...actor, label: "Aprobado por" } : null,
      ...project,
      facts: [
        ...(project?.facts ?? []),
        ...(quotes?.length ? [{ icon: "briefcase", label: quotes.length > 1 ? "Cotizaciones" : "Cotización", value: `${quotes.map((q) => q.number).join(", ")} · ${money(total)}` }] : []),
      ],
      list,
      people: designers.length ? { title: "Diseñadoras asignadas", list: designers } : null,
    };
  }
  return {
    icon: { name: "palette", tone: "info" },
    title: "Nuevo proyecto asignado",
    status: { label: "Por medir", tone: "muted", icon: "circle-dashed" },
    lead: "Te asignaron este proyecto. El siguiente paso es coordinar la medición en sitio.",
    by: actor ? { ...actor, label: "Te lo asignó" } : null,
    ...project,
    list,
    people: designers.length > 1 ? { title: "Diseñadoras del proyecto", list: designers } : null,
  };
}

async function outOfStockModel(db: Db, n: NoticeRow): Promise<Partial<EmailModel>> {
  const variantId = idFrom(n.dedupeKey, /^warehouse_out_stock:([0-9a-f-]{36})/);
  if (!variantId) return { icon: { name: "package-x", tone: "error" }, status: { label: "Agotado", tone: "error", icon: "package-x" } };
  const { data: v } = await db.from("inventory_variants").select("item_id,label,min_qty,reorder_qty,pack_label").eq("id", variantId).maybeSingle();
  const { data: it } = v ? await db.from("inventory_items").select("name,unit").eq("id", v.item_id).maybeSingle() : { data: null };
  const { data: last } = await db.from("inventory_movements").select("kind,qty,created_by_name,created_at,issue_id").eq("variant_id", variantId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  let who: string | null = null;
  let forWhat: string | null = null;
  if (last?.issue_id) {
    const { data: issue } = await db.from("inventory_issues").select("recipient_employee_id,recipient_contractor_id,project_id,internal_use").eq("id", last.issue_id).maybeSingle();
    if (issue?.recipient_employee_id) who = (await db.from("payroll_employees").select("name").eq("id", issue.recipient_employee_id).maybeSingle()).data?.name ?? null;
    if (issue?.recipient_contractor_id) who = (await db.from("contractors").select("name").eq("id", issue.recipient_contractor_id).maybeSingle()).data?.name ?? null;
    if (issue?.project_id) forWhat = (await db.from("projects").select("name").eq("id", issue.project_id).maybeSingle()).data?.name ?? null;
    else if (issue?.internal_use) forWhat = `Uso interno · ${issue.internal_use}`;
  }
  const { data: req } = await db.from("purchase_requests").select("status,qty,unit").eq("variant_id", variantId).in("status", ["pendiente", "pedido"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const unit = it?.unit ?? "";
  const name = [it?.name, v?.label].filter(Boolean).join(" · ") || (n.body ?? "Producto");
  return {
    icon: { name: "package-x", tone: "error" },
    title: "Producto agotado",
    status: { label: "Agotado", tone: "error", icon: "package-x" },
    lead: null,
    by: null,
    cardTitle: { icon: "package", text: name, label: "Producto" },
    facts: [
      { icon: "boxes", label: "Existencia", value: `0 ${unit}`.trim() },
      ...(v?.min_qty ? [{ icon: "triangle-alert", label: "Mínimo", value: `${Number(v.min_qty)} ${unit}`.trim() }] : []),
      ...(last ? [{ icon: "calendar", label: "Última salida", value: [fmtDate(last.created_at), who ?? last.created_by_name].filter(Boolean).join(" · ") }] : []),
      ...(forWhat ? [{ icon: "folder", label: "Para", value: forWhat }] : []),
      { icon: "send", label: "Compra", value: req ? `Solicitud ${req.status === "pedido" ? "ya pedida" : "pendiente"} · ${Number(req.qty)} ${req.unit ?? unit}`.trim() : "Sin solicitud de compra abierta" },
    ],
  };
}

async function samplesModel(db: Db, n: NoticeRow): Promise<Partial<EmailModel>> {
  const id = idFrom(n.href, /trabajo=([0-9a-f-]{36})/);
  if (!id) return {};
  const { data: w } = await db.from("work_orders").select("title,project_id,requested_by,status,due_date,created_at,started_at").eq("id", id).maybeSingle();
  if (!w) return {};
  const { data: samples } = await db.from("paint_samples").select("name,kind,hex,official_code,status").eq("work_order_id", id).order("sort_order");
  const project = w.project_id ? (await db.from("projects").select("name").eq("id", w.project_id).maybeSingle()).data?.name : null;
  const requester = await personOfUser(db, w.requested_by, `La pidió el ${fmtDate(w.created_at)}`);
  const started = w.status === "en_proceso";
  const rows: ListRow[] = (samples ?? []).map((s) => ({
    text: s.name,
    sub: [SAMPLE_KIND[s.kind] ?? s.kind, s.official_code].filter(Boolean).join(" · "),
    swatch: s.hex ? (s.hex.startsWith("#") ? s.hex : `#${s.hex}`) : null,
    badge: s.status === "lista" ? { label: "Lista", tone: "ok", icon: "circle-check" } : null,
  }));
  return {
    icon: { name: "paint-bucket", tone: started ? "info" : "warn" },
    title: started ? "Muestras por terminar" : "Muestras sin empezar",
    status: started ? { label: "En proceso", tone: "info", icon: "hammer" } : { label: "Por hacer", tone: "warn", icon: "clock" },
    lead: started
      ? `Empezaste esta solicitud el ${fmtDate(w.started_at)}. Cuando la termines, márcala «Lista».`
      : "Tienes esta solicitud de muestras pendiente. Ábrela y dale «Empezar» cuando estés en ella.",
    by: requester ? { ...requester, label: "Pedida por" } : null,
    cardTitle: { icon: "folder", text: project ?? "Taller interno" },
    facts: [
      { icon: "paint-bucket", label: "Solicitud", value: w.title },
      ...(w.due_date ? [{ icon: "calendar", label: "Para el", value: fmtDate(w.due_date)! }] : []),
    ],
    list: rows.length ? { title: `Muestras (${rows.length})`, icon: "palette", rows } : null,
  };
}
