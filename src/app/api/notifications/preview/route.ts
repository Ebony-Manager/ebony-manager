import { requireAdmin } from "@/lib/auth/dal";
import { noticeEmail } from "@/lib/notifications/email";
import { adminClient } from "@/lib/notifications/push";

/**
 * Vista previa (solo admin) del correo de un aviso con sus datos de verdad:
 * `/api/notifications/preview?tipo=orden_por_revisar` (el último de ese tipo) o `?id=<aviso>`.
 * Sin parámetros: la lista de tipos con correo y si ya hay un aviso para ver.
 */
export async function GET(request: Request) {
  await requireAdmin();
  const url = new URL(request.url);
  const db = adminClient();
  const id = url.searchParams.get("id");
  const tipo = url.searchParams.get("tipo");
  if (!id && !tipo) {
    const { data: types } = await db.from("notification_types").select("key,title").eq("email", true).order("module");
    return Response.json({ uso: "?tipo=<clave> o ?id=<aviso>", tipos: types });
  }
  const q = db.from("app_notifications").select("id,type_key,module,title,body,href,actor_id,actor_name,dedupe_key");
  const { data: n } = id ? await q.eq("id", id).maybeSingle() : await q.eq("type_key", tipo!).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!n?.type_key) return new Response("No hay un aviso de ese tipo todavía.", { status: 404 });
  const mail = await noticeEmail(
    { typeKey: n.type_key, module: n.module, title: n.title, body: n.body, href: n.href, actorId: n.actor_id, actorName: n.actor_name, dedupeKey: n.dedupe_key },
    url.origin,
  );
  return new Response(mail.html.replace("<title>", `<title>${mail.subject.replace(/</g, "")} — `), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
