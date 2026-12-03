import "server-only";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import webpush, { type PushSubscription } from "web-push";

import type { Database } from "@/types/database";
import { VAPID_PUBLIC_KEY } from "./config";
import { notificationTitle } from "./presentation";

function configure() {
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) throw new Error("Push no está configurado en el servidor.");
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@ebonycw.com", VAPID_PUBLIC_KEY, privateKey);
}

export function adminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY.");
  return createAdminClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Crea una sola alerta por pedido que siga abierto después de siete días. */
export async function ensureOverduePurchaseNotices(): Promise<number> {
  const db = adminClient();
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data: orders, error } = await db.from("purchase_orders").select("id,supplier_id,ordered_on").in("status", ["pedido", "parcial"]).lt("ordered_on", cutoff);
  if (error) throw new Error(error.message);
  if (!orders?.length) return 0;
  const supplierIds = [...new Set(orders.map((order) => order.supplier_id))];
  const { data: suppliers } = await db.from("suppliers").select("id,name").in("id", supplierIds);
  const supplierName = new Map((suppliers ?? []).map((supplier) => [supplier.id, supplier.name]));
  // Uno por pedido: el índice de dedupe_key es parcial (where not null) y
  // PostgREST no lo acepta como onConflict, así que se saltan los que ya existen.
  const keys = orders.map((order) => `purchasing_overdue:${order.id}`);
  const { data: existing, error: existingError } = await db.from("app_notifications").select("dedupe_key").in("dedupe_key", keys);
  if (existingError) throw new Error(existingError.message);
  const done = new Set((existing ?? []).map((n) => n.dedupe_key));
  const rows = orders
    .filter((order) => !done.has(`purchasing_overdue:${order.id}`))
    .map((order) => ({
      kind: "purchasing_overdue",
      type_key: "purchasing_overdue",
      title: "Pedido atrasado",
      body: `${supplierName.get(order.supplier_id) ?? "Proveedor"} · Pedido del ${order.ordered_on}`,
      href: "/almacen/compras",
      dedupe_key: `purchasing_overdue:${order.id}`,
    }));
  let created = 0;
  for (const row of rows) {
    const { error: insertError } = await db.from("app_notifications").insert(row);
    // 23505: otra corrida lo creó al mismo tiempo; no es un error.
    if (insertError && insertError.code !== "23505") throw new Error(insertError.message);
    if (!insertError) created++;
  }
  return created;
}

/** El error del servicio de push en texto corto: "403 BadJwtToken", "410 Unregistered"… */
export function pushErrorText(err: unknown): string {
  const e = err as { statusCode?: number; body?: string; message?: string };
  const body = (e.body ?? "").toString().slice(0, 120).trim();
  return [e.statusCode, body || e.message].filter(Boolean).join(" ") || "Error";
}

export async function sendPush(subscription: PushSubscription, payload: { title: string; body?: string | null; href?: string | null; tag?: string }) {
  configure();
  await webpush.sendNotification(subscription, JSON.stringify(payload));
}

/** Envía cada aviso a sus destinatarios cuando el admin habilitó ese tipo de push. */
export async function dispatchPendingPush(): Promise<number> {
  configure();
  const db = adminClient();
  const [{ data: recipients, error: recipientError }, { data: types, error: typesError }, { data: preferences, error: preferencesError }] = await Promise.all([
    db.from("app_notification_recipients").select("notification_id,user_id").is("push_sent_at", null).limit(100),
    db.from("notification_types").select("key,default_push"),
    db.from("user_notification_preferences").select("user_id,type_key,push_enabled"),
  ]);
  if (recipientError) throw new Error(recipientError.message);
  if (typesError) throw new Error(typesError.message);
  if (preferencesError) throw new Error(preferencesError.message);
  if (!recipients?.length) return 0;
  const noticeIds = [...new Set(recipients.map((r) => r.notification_id))];
  const userIds = [...new Set(recipients.map((r) => r.user_id))];
  const [{ data: notices, error: noticesError }, { data: subscriptions, error }, { data: admins }] = await Promise.all([
    db.from("app_notifications").select("id,type_key,title,body,href").in("id", noticeIds),
    db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id", userIds),
    db.from("profiles").select("id").in("id", userIds).eq("role", "admin"),
  ]);
  // Los avisos para el equipo (todo el que no es admin) son obligatorios: siempre llegan al celular.
  const isAdmin = new Set((admins ?? []).map((a) => a.id));
  if (noticesError) throw new Error(noticesError.message);
  if (error) throw new Error(error.message);
  const noticeById = new Map((notices ?? []).map((n) => [n.id, n]));
  const defaultByType = new Map((types ?? []).map((t) => [t.key, t.default_push]));
  const preference = new Map((preferences ?? []).map((p) => [`${p.user_id}:${p.type_key}`, p.push_enabled]));
  const subsByUser = new Map<string, NonNullable<typeof subscriptions>>();
  for (const sub of subscriptions ?? []) subsByUser.set(sub.user_id, [...(subsByUser.get(sub.user_id) ?? []), sub]);

  let sent = 0;
  for (const recipient of recipients) {
    const notice = noticeById.get(recipient.notification_id);
    if (!notice) continue;
    const enabled = notice.type_key
      ? !isAdmin.has(recipient.user_id) || (preference.get(`${recipient.user_id}:${notice.type_key}`) ?? defaultByType.get(notice.type_key) ?? false)
      : false;
    if (enabled) for (const subscription of subsByUser.get(recipient.user_id) ?? []) {
      try {
        await sendPush(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          { title: notificationTitle(notice.type_key, notice.title), body: notice.body, href: notice.href, tag: notice.id },
        );
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // Antes se descartaba sin rastro: queda en los logs del servidor.
        console.error("Push falló", recipient.user_id, subscription.endpoint.slice(0, 40), pushErrorText(err));
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", subscription.id);
      }
    }
    await db.from("app_notification_recipients").update({ push_sent_at: new Date().toISOString() }).eq("notification_id", recipient.notification_id).eq("user_id", recipient.user_id);
  }
  return sent;
}
