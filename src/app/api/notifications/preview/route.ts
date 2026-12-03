import { requireAdmin } from "@/lib/auth/dal";
import { sendEmail } from "@/lib/email/send";
import { noticeEmail } from "@/lib/notifications/email";
import { adminClient } from "@/lib/notifications/push";

/**
 * El correo de un tipo de aviso (solo admin), con los datos del último aviso
 * de ese tipo; si todavía no hay ninguno, con el título y la descripción del
 * tipo. Lo abren los botones de Settings → Notificaciones.
 * `?tipo=<clave>` lo muestra; `&enviar=1` se lo manda al admin que lo pide.
 */
export async function GET(request: Request) {
  const me = await requireAdmin();
  const url = new URL(request.url);
  const tipo = url.searchParams.get("tipo");
  if (!tipo) return new Response("Falta ?tipo=", { status: 400 });
  const db = adminClient();
  const { data: type } = await db.from("notification_types").select("key,module,title,description").eq("key", tipo).maybeSingle();
  if (!type) return new Response("Ese tipo de aviso no existe.", { status: 404 });
  const { data: n } = await db
    .from("app_notifications")
    .select("type_key,module,title,body,href,actor_id,actor_name,dedupe_key")
    .eq("type_key", tipo)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const mail = await noticeEmail(
    n
      ? { typeKey: tipo, module: n.module, title: n.title, body: n.body, href: n.href, actorId: n.actor_id, actorName: n.actor_name, dedupeKey: n.dedupe_key }
      : { typeKey: tipo, module: type.module, title: type.title, body: type.description, href: null, actorId: null, actorName: null, dedupeKey: null },
    url.origin,
  );

  if (url.searchParams.get("enviar") === "1") {
    const res = await sendEmail({ to: [me.email], subject: `[Prueba] ${mail.subject}`, html: mail.html, text: mail.text });
    return Response.json(res.ok ? { ok: true, a: me.email } : { ok: false, error: res.error }, { status: res.ok ? 200 : 502 });
  }
  const note = n ? "" : `<div style="font-family:sans-serif;font-size:13px;background:#fff7e6;color:#8a5a00;padding:10px 14px;text-align:center;">Todavía no hay un aviso de este tipo: así se ve con datos de ejemplo. Con un aviso real salen el proyecto, las personas y el detalle.</div>`;
  return new Response(mail.html.replace(/<body([^>]*)>/, `<body$1>${note}`), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
