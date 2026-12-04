import "server-only";

import { serviceAccountToken } from "./drive";

/**
 * Leer los adjuntos de un correo de ventas@ con la cuenta de servicio de Google (la misma de Drive), con
 * delegación de dominio: en la consola de Google Workspace, Seguridad → Controles de API → Delegación de todo el
 * dominio, se autoriza el ID de cliente de la cuenta de servicio con el permiso de SOLO LECTURA de Gmail
 * (GMAIL_SCOPE). Así la app trae los planos y fotos de los pedidos de cotización (el conector de Gmail de Claude no
 * descarga adjuntos). Solo lee: no envía, no borra, no marca.
 * Variable opcional: GMAIL_SALES_MAILBOX (por defecto ventas@ebonypanama.com).
 */

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export const salesMailbox = () => process.env.GMAIL_SALES_MAILBOX?.trim() || "ventas@ebonypanama.com";

async function gmailFetch(path: string): Promise<Response> {
  const token = await serviceAccountToken(GMAIL_SCOPE, salesMailbox());
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) {
    let detail = `${res.status}`;
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? detail;
    } catch {}
    throw new Error(`Gmail: ${detail}`);
  }
  return res;
}

/** ¿La delegación está lista? (para Settings → Conexiones / el diagnóstico). */
export async function gmailCheck(): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await gmailFetch("/profile");
    const p = (await res.json()) as { emailAddress?: string; messagesTotal?: number };
    return { ok: true, detail: `Lee ${p.emailAddress ?? salesMailbox()} (${p.messagesTotal ?? "?"} correos)` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : "Error" };
  }
}

type Part = { filename?: string; mimeType?: string; body?: { attachmentId?: string; size?: number }; headers?: { name: string; value: string }[]; parts?: Part[] };

export interface MailAttachment {
  name: string;
  mimeType: string;
  data: ArrayBuffer;
}

/**
 * Los adjuntos de un correo (planos, PDF, fotos). Se saltan las imágenes chicas pegadas en el texto (logos,
 * firmas) y lo que pase de 25 MB.
 */
export async function messageAttachments(messageId: string): Promise<MailAttachment[]> {
  const msg = (await (await gmailFetch(`/messages/${encodeURIComponent(messageId)}?format=full`)).json()) as { payload?: Part };
  const found: Part[] = [];
  const walk = (p?: Part) => {
    if (!p) return;
    if (p.filename && p.body?.attachmentId) found.push(p);
    for (const c of p.parts ?? []) walk(c);
  };
  walk(msg.payload);
  const out: MailAttachment[] = [];
  for (const p of found) {
    const size = p.body?.size ?? 0;
    const inline = (p.headers ?? []).some((h) => h.name.toLowerCase() === "content-disposition" && h.value.toLowerCase().startsWith("inline"));
    const isImage = (p.mimeType ?? "").startsWith("image/");
    if (size > 25 * 1024 * 1024) continue;
    if (isImage && (inline || size < 30 * 1024)) continue;
    const att = (await (await gmailFetch(`/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(p.body!.attachmentId!)}`)).json()) as { data?: string };
    if (!att.data) continue;
    const buf = Buffer.from(att.data, "base64url");
    out.push({ name: p.filename!, mimeType: p.mimeType || "application/octet-stream", data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer });
  }
  return out;
}
