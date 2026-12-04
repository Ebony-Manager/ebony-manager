import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { SalesRequest } from "@/types/ventas";
import type { Json } from "@/types/database";
import { driveEnabled, driveRoot, ensureSubfolders, getParents, isInsideFolder, moveItem, trashItem, uploadLarge } from "@/lib/google/drive";
import { messageAttachments } from "@/lib/google/gmail";
import { recordRun } from "@/lib/integrations/record";

// Solicitudes de cotización que llegan por correo (ver supabase/migrations/20261204180000_solicitudes_cotizacion.sql).

type Row = {
  id: string;
  gmail_message_id: string;
  gmail_link: string | null;
  received_at: string | null;
  from_name: string | null;
  from_email: string | null;
  phone: string | null;
  sender_kind: string;
  firm: string | null;
  what: string | null;
  location: string | null;
  building: string | null;
  unit: string | null;
  summary: string | null;
  attachments: string | null;
  matched_client_id: string | null;
  files: Json;
  status: string;
  created_at: string;
};

const filesOf = (v: Json): { id: string; name: string }[] =>
  Array.isArray(v) ? v.flatMap((f) => (f && typeof f === "object" && !Array.isArray(f) && typeof f.id === "string" ? [{ id: f.id, name: typeof f.name === "string" ? f.name : "archivo" }] : [])) : [];

/** La carpeta de la unidad compartida donde la tarea programada guarda los adjuntos del correo. */
export const REQUESTS_FOLDER = "SOLICITUDES POR CORREO";
export async function requestsFolderId(): Promise<string | null> {
  const root = driveRoot();
  if (!root || !driveEnabled()) return null;
  return (await ensureSubfolders(root, [REQUESTS_FOLDER])).get(REQUESTS_FOLDER) ?? null;
}

const toRequest = (r: Row): SalesRequest => ({
  id: r.id,
  gmailMessageId: r.gmail_message_id,
  gmailLink: r.gmail_link,
  receivedAt: r.received_at,
  fromName: r.from_name,
  fromEmail: r.from_email,
  phone: r.phone,
  senderKind: r.sender_kind === "diseñadora" || r.sender_kind === "otro" ? r.sender_kind : "cliente",
  firm: r.firm,
  what: r.what,
  location: r.location,
  building: r.building,
  unit: r.unit,
  summary: r.summary,
  attachments: r.attachments,
  matchedClientId: r.matched_client_id,
  files: filesOf(r.files),
  status: r.status === "formalizada" || r.status === "descartada" ? r.status : "pendiente",
  createdAt: r.created_at,
});

/** Las que esperan que Ventas las formalice o descarte (las más nuevas primero). */
export async function getPendingSalesRequests(): Promise<SalesRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sales_requests").select("*").eq("status", "pendiente").order("received_at", { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => toRequest(r as Row));
}

/** Los ids de Gmail ya registrados (para no repetir), de los últimos `days` días. */
export async function getRecentRequestMessageIds(days = 14): Promise<string[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await supabase.from("sales_requests").select("gmail_message_id").gte("created_at", since);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.gmail_message_id);
}

/** El cliente o la firma del Directorio con ese correo (o el de una de sus personas de contacto). */
async function matchClient(email: string | null): Promise<string | null> {
  if (!email?.trim()) return null;
  const supabase = await createClient();
  const e = email.trim();
  const { data: c } = await supabase.from("clients").select("id").ilike("email", e).limit(1).maybeSingle();
  if (c) return c.id;
  const { data: cc } = await supabase.from("client_contacts").select("client_id").ilike("email", e).limit(1).maybeSingle();
  return cc?.client_id ?? null;
}

export interface NewSalesRequest {
  gmailMessageId: string;
  gmailThreadId: string | null;
  gmailLink: string | null;
  receivedAt: string | null;
  fromName: string | null;
  fromEmail: string | null;
  phone: string | null;
  senderKind: SalesRequest["senderKind"];
  firm: string | null;
  what: string | null;
  location: string | null;
  building: string | null;
  unit: string | null;
  summary: string | null;
  attachments: string | null;
  /** Adjuntos ya guardados en Drive: solo se aceptan los que están dentro de la carpeta de solicitudes. */
  files: { id: string; name: string }[];
}

/** Crea la solicitud; si ese correo ya estaba registrado, no hace nada. Devuelve si se creó. */
export async function createSalesRequest(r: NewSalesRequest): Promise<{ created: boolean; id: string | null }> {
  const supabase = await createClient();
  const { data: existing } = await supabase.from("sales_requests").select("id").eq("gmail_message_id", r.gmailMessageId).maybeSingle();
  if (existing) return { created: false, id: existing.id };
  // Solo archivos que de verdad están en la carpeta de solicitudes (así no se mueve otro archivo de Drive al formalizar).
  const folder = r.files.length ? await requestsFolderId() : null;
  const files = folder ? (await Promise.all(r.files.map(async (f) => ((await isInsideFolder(f.id, folder).catch(() => false)) ? f : null)))).filter((f) => !!f) : [];
  const { data, error } = await supabase
    .from("sales_requests")
    .insert({
      files,
      gmail_message_id: r.gmailMessageId,
      gmail_thread_id: r.gmailThreadId,
      gmail_link: r.gmailLink,
      received_at: r.receivedAt,
      from_name: r.fromName,
      from_email: r.fromEmail,
      phone: r.phone,
      sender_kind: r.senderKind,
      firm: r.firm,
      what: r.what,
      location: r.location,
      building: r.building,
      unit: r.unit,
      summary: r.summary,
      attachments: r.attachments,
      matched_client_id: await matchClient(r.fromEmail),
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { created: false, id: null };
    throw new Error(error.message);
  }
  // Sin adjuntos pasados por la tarea: la app los trae directo de Gmail (planos, PDF, fotos) y los guarda en Drive.
  if (files.length === 0) await copyMailAttachments(data.id, r).catch(() => undefined);
  return { created: true, id: data.id };
}

/** Para una solicitud que llegó sin adjuntos (ej. antes de autorizar Gmail): traerlos ahora. Devuelve cuántos trajo. */
export async function fetchRequestAttachments(id: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sales_requests").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  if (filesOf(data.files).length) return filesOf(data.files).length;
  await copyMailAttachments(id, {
    gmailMessageId: data.gmail_message_id,
    gmailThreadId: data.gmail_thread_id,
    gmailLink: data.gmail_link,
    receivedAt: data.received_at,
    fromName: data.from_name,
    fromEmail: data.from_email,
    phone: null,
    senderKind: "cliente",
    firm: null,
    what: null,
    location: null,
    building: null,
    unit: null,
    summary: null,
    attachments: null,
    files: [],
  }, true);
  const { data: after } = await supabase.from("sales_requests").select("files").eq("id", id).single();
  return after ? filesOf(after.files).length : 0;
}

/** Trae los adjuntos del correo desde Gmail a la carpeta de solicitudes y los anota en la solicitud. */
async function copyMailAttachments(id: string, r: NewSalesRequest, raise = false): Promise<void> {
  const supabase = await createClient();
  let folder: string | null = null;
  try {
    folder = await requestsFolderId();
    if (!folder) return;
    const attachments = await messageAttachments(r.gmailMessageId);
    if (attachments.length === 0) return;
    const day = (r.receivedAt ?? new Date().toISOString()).slice(0, 10);
    const who = (r.fromName || r.fromEmail || "").replace(/[\\/:*?"<>|]/g, " ").trim();
    const saved: { id: string; name: string }[] = [];
    for (const a of attachments) {
      const name = [day, who, a.name].filter(Boolean).join(" · ");
      saved.push({ id: await uploadLarge(name, a.mimeType, a.data, folder), name });
    }
    await supabase.from("sales_requests").update({ files: saved }).eq("id", id);
    await recordRun(supabase, null, "gmail", true, `${saved.length} adjuntos de ${r.fromEmail ?? r.gmailMessageId}`);
  } catch (err) {
    // Sin la delegación en Google Workspace (o Gmail caído): la solicitud queda igual, con el enlace al correo.
    await recordRun(supabase, null, "gmail", false, err instanceof Error ? err.message : "Error");
    if (raise) throw err;
  }
}

/** Los adjuntos de una solicitud (para moverlos o borrarlos). */
async function requestFiles(id: string): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sales_requests").select("files").eq("id", id).single();
  if (error) throw new Error(error.message);
  return filesOf(data.files);
}

/** Pasa los adjuntos de la solicitud a la carpeta de la oportunidad (INFORMACION DE CLIENTE). Devuelve cuántos movió. */
export async function moveRequestFiles(id: string, toFolderId: string): Promise<number> {
  let moved = 0;
  for (const f of await requestFiles(id)) {
    try {
      await moveItem(f.id, await getParents(f.id), toFolderId);
      moved++;
    } catch (err) {
      console.error("Solicitud: no se pudo mover el adjunto", f.id, err);
    }
  }
  return moved;
}

/** Formalizada: quedó como oportunidad. */
export async function markRequestFormalized(id: string, opportunityId: string): Promise<void> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("sales_requests")
    .update({ status: "formalizada", opportunity_id: opportunityId, handled_by: auth.user?.id ?? null, handled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function discardSalesRequest(id: string, reason: string): Promise<void> {
  // Sus adjuntos van a la papelera de Drive (quedan 30 días ahí).
  for (const f of await requestFiles(id).catch(() => [])) await trashItem(f.id).catch(() => undefined);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("sales_requests")
    .update({ status: "descartada", discard_reason: reason, handled_by: auth.user?.id ?? null, handled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}
