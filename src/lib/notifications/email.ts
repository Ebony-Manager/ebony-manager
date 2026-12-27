import "server-only";

import { renderEmail } from "@/lib/email/blocks";
import { sendEmail } from "@/lib/email/send";
import { noticeModel, type NoticeRow } from "./email-details";
import { adminClient } from "./push";
import { notificationTitle } from "./presentation";

/**
 * Los avisos que también salen por correo (`notification_types.email`; ver
 * supabase/migrations/20261203200000_correos_avisos.sql). Un correo por aviso y
 * destinatario, con el lenguaje visual de la app (lib/email/blocks.ts) y los
 * datos de verdad del aviso (lib/notifications/email-details.ts). Cada
 * destinatario queda marcado (`email_sent_at`) aunque su tipo no lleve correo.
 * Los correos son obligatorios: solo el admin prende o apaga el correo de un tipo (Settings → Notificaciones).
 */

export const EMAIL_SITE = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://admin.ebonypanama.com").replace(/\/$/, "");

/** El correo de un aviso (también lo usa la vista previa). `site`: de dónde salen los íconos y los enlaces. */
export async function noticeEmail(n: NoticeRow, site = EMAIL_SITE): Promise<{ subject: string; html: string; text: string }> {
  const m = await noticeModel(adminClient(), site, n);
  const html = renderEmail(site, m);
  const project = m.cardTitle?.text;
  // Con el emoji de su tipo al inicio (el mismo del buzón y el celular): a simple vista se sabe de qué trata.
  const base = m.subject ?? (project && !m.title.includes(project) ? `${m.title} · ${project}` : m.title);
  const subject = m.emoji ? `${m.emoji} ${base}` : notificationTitle(n.typeKey, base);
  const text = [m.title, m.status?.label, "", m.by && `${m.by.label}: ${m.by.name}`, m.lead, m.note?.text, project, ...(m.facts ?? []).map((f) => `${f.label}: ${f.value}`), "", m.button.href]
    .filter((l) => l !== null && l !== undefined)
    .join("\n");
  return { subject, html, text };
}

/** Avisos de existencias (agotado / bajo mínimo) que salen juntos de un solo movimiento a partir de cuántos se toman como «en lote». */
export const BULK_STOCK_THRESHOLD = 3;
const STOCK_TYPES = new Set(["warehouse_out_stock", "warehouse_low_stock"]);

/**
 * Los avisos de existencias que nacieron de un movimiento en lote (una revisión o ajuste de inventario de muchos
 * productos): todos llevan la misma hora exacta, porque los crea la base en la misma operación. Esos no van por
 * correo (siguen en la campana); un producto que se agota en el día a día sí. Pedido de Carlos, 7 dic.
 */
export function bulkStockNoticeIds(notices: { id: string; type_key: string | null; created_at: string }[]): Set<string> {
  const groups = new Map<string, string[]>();
  for (const n of notices) {
    if (!n.type_key || !STOCK_TYPES.has(n.type_key)) continue;
    const key = `${n.type_key}|${n.created_at}`;
    groups.set(key, [...(groups.get(key) ?? []), n.id]);
  }
  return new Set([...groups.values()].filter((ids) => ids.length >= BULK_STOCK_THRESHOLD).flat());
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
  const [{ data: notices }, { data: types }, { data: people }] = await Promise.all([
    db.from("app_notifications").select("id,type_key,module,title,body,href,actor_id,actor_name,dedupe_key,created_at").in("id", noticeIds),
    db.from("notification_types").select("key,email,active"),
    db.from("profiles").select("id,email").in("id", userIds),
  ]);
  const noticeById = new Map((notices ?? []).map((n) => [n.id, n]));
  const withEmail = new Set((types ?? []).filter((t) => t.email && t.active).map((t) => t.key));
  const emailOf = new Map((people ?? []).map((p) => [p.id, p.email]));
  const bulk = bulkStockNoticeIds(notices ?? []);

  // El mismo correo para todos los destinatarios de un aviso: se arma una vez.
  const built = new Map<string, Promise<{ subject: string; html: string; text: string }>>();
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
    if (!n?.type_key || !withEmail.has(n.type_key) || !to || bulk.has(n.id)) continue;
    if (!built.has(n.id))
      built.set(n.id, noticeEmail({ typeKey: n.type_key, module: n.module, title: n.title, body: n.body, href: n.href, actorId: n.actor_id, actorName: n.actor_name, dedupeKey: n.dedupe_key }));
    const mail = await built.get(n.id)!;
    const res = await sendEmail({ to: [to], subject: mail.subject, html: mail.html, text: mail.text });
    if (res.ok) sent += 1;
    else console.error("Correo de aviso falló", n.type_key, res.error);
  }
  return sent;
}
