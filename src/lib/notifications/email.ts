import "server-only";

import { brandedEmailHtml, EMAIL_COLORS } from "@/lib/email/branded";
import { sendEmail } from "@/lib/email/send";
import { adminClient } from "./push";
import { notificationModuleName } from "./presentation";

/**
 * Los avisos que también salen por correo (`notification_types.email`; ver
 * supabase/migrations/20261203200000_correos_avisos.sql). Un correo por aviso y
 * destinatario, con el diseño de Ebony; cada destinatario queda marcado
 * (`email_sent_at`) aunque su tipo no lleve correo, para no volver a mirarlo.
 * La persona puede apagar el correo de un tipo en Mi perfil → Notificaciones.
 */

const SITE = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://admin.ebonypanama.com").replace(/\/$/, "");

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** El botón de cada tipo: qué hace la persona al abrirlo. */
const BUTTON: Record<string, string> = {
  orden_por_revisar: "Revisar la orden",
  orden_revisada: "Ver la orden",
  proyecto_aprobado: "Ver el proyecto",
  proyecto_asignado: "Ir a Diseño",
  warehouse_out_stock: "Ver en Almacén",
  taller_not_started: "Ver la solicitud",
  taller_in_progress: "Ver la solicitud",
  holiday_pending: "Confirmar feriados",
  integracion_falla: "Ver conexiones",
};

/** Por qué le llega (el pie del correo). */
const WHY: Record<string, string> = {
  orden_por_revisar: "Te llega porque apruebas las órdenes de producción.",
  orden_revisada: "Te llega por una orden de producción que enviaste o que revisas.",
  proyecto_aprobado: "Te llega porque das seguimiento a los proyectos aprobados.",
  proyecto_asignado: "Te llega porque te asignaron como diseñadora del proyecto.",
  warehouse_out_stock: "Te llega porque tienes el módulo de Almacén.",
  taller_not_started: "Te llega porque tienes asignada esta solicitud de muestras.",
  taller_in_progress: "Te llega porque tienes asignada esta solicitud de muestras.",
  holiday_pending: "Te llega porque eres administrador.",
  integracion_falla: "Te llega porque eres administrador.",
};

export interface NoticeEmail {
  typeKey: string;
  module: string | null;
  title: string;
  body: string | null;
  href: string | null;
  actorName: string | null;
}

/** El correo de un aviso (también lo usa la vista previa). */
export function noticeEmail(n: NoticeEmail): { subject: string; html: string; text: string } {
  const kicker = n.module === "admin" ? "Administración" : n.module ? notificationModuleName("es", n.module) : "Ebony Manager";
  const url = n.href ? `${SITE}${n.href.startsWith("/") ? "" : "/"}${n.href}` : SITE;
  const c = EMAIL_COLORS;
  const body = [
    n.body ? `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.55;color:${c.text};">${esc(n.body)}</p>` : "",
    n.actorName ? `<p style="margin:0 0 20px 0;font-size:13px;color:${c.muted};">Por ${esc(n.actorName)}</p>` : "",
  ].join("");
  const why = WHY[n.typeKey];
  const html = brandedEmailHtml({
    kicker: esc(kicker),
    title: esc(n.title),
    body,
    button: { href: esc(url), label: BUTTON[n.typeKey] ?? "Abrir en Ebony Manager" },
    footnote: `${why ? `${why} ` : ""}Puedes apagar estos correos en Mi perfil → Notificaciones.`,
  });
  const firstLine = (n.body ?? "").split(/[.:]/)[0].trim();
  const subject = firstLine && firstLine.length <= 80 ? `${n.title} · ${firstLine}` : n.title;
  const text = [n.title, "", n.body ?? "", n.actorName ? `Por ${n.actorName}` : "", "", url].filter((l, i, a) => l || a[i - 1]).join("\n");
  return { subject, html, text };
}

/** Manda los correos pendientes. Devuelve cuántos salieron. Nunca rompe lo que lo llama. */
export async function dispatchPendingEmail(): Promise<number> {
  if (!process.env.RESEND_API_KEY?.trim() || !process.env.RESEND_FROM?.trim()) return 0;
  const db = adminClient();
  const { data: recipients, error } = await db
    .from("app_notification_recipients")
    .select("notification_id,user_id")
    .is("email_sent_at", null)
    .limit(100);
  if (error) throw new Error(error.message);
  if (!recipients?.length) return 0;

  const noticeIds = [...new Set(recipients.map((r) => r.notification_id))];
  const userIds = [...new Set(recipients.map((r) => r.user_id))];
  const [{ data: notices }, { data: types }, { data: prefs }, { data: people }] = await Promise.all([
    db.from("app_notifications").select("id,type_key,module,title,body,href,actor_name").in("id", noticeIds),
    db.from("notification_types").select("key,email,active"),
    db.from("user_notification_preferences").select("user_id,type_key,email_enabled").in("user_id", userIds),
    db.from("profiles").select("id,email").in("id", userIds),
  ]);
  const noticeById = new Map((notices ?? []).map((n) => [n.id, n]));
  const withEmail = new Set((types ?? []).filter((t) => t.email && t.active).map((t) => t.key));
  const off = new Set((prefs ?? []).filter((p) => p.email_enabled === false).map((p) => `${p.user_id}:${p.type_key}`));
  const emailOf = new Map((people ?? []).map((p) => [p.id, p.email]));

  let sent = 0;
  for (const r of recipients) {
    const n = noticeById.get(r.notification_id);
    const to = emailOf.get(r.user_id);
    // Se marca antes de mandar: si dos corridas coinciden, solo una lo toma.
    const { data: claimed } = await db
      .from("app_notification_recipients")
      .update({ email_sent_at: new Date().toISOString() })
      .eq("notification_id", r.notification_id)
      .eq("user_id", r.user_id)
      .is("email_sent_at", null)
      .select("user_id");
    if (!claimed?.length) continue;
    if (!n?.type_key || !withEmail.has(n.type_key) || !to || off.has(`${r.user_id}:${n.type_key}`)) continue;
    const mail = noticeEmail({ typeKey: n.type_key, module: n.module, title: n.title, body: n.body, href: n.href, actorName: n.actor_name });
    const res = await sendEmail({ to: [to], subject: mail.subject, html: mail.html, text: mail.text });
    if (res.ok) sent += 1;
    else console.error("Correo de aviso falló", n.type_key, res.error);
  }
  return sent;
}
