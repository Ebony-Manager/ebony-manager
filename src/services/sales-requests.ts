import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { SalesRequest } from "@/types/ventas";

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
  status: string;
  created_at: string;
};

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
}

/** Crea la solicitud; si ese correo ya estaba registrado, no hace nada. Devuelve si se creó. */
export async function createSalesRequest(r: NewSalesRequest): Promise<{ created: boolean; id: string | null }> {
  const supabase = await createClient();
  const { data: existing } = await supabase.from("sales_requests").select("id").eq("gmail_message_id", r.gmailMessageId).maybeSingle();
  if (existing) return { created: false, id: existing.id };
  const { data, error } = await supabase
    .from("sales_requests")
    .insert({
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
  return { created: true, id: data.id };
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
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("sales_requests")
    .update({ status: "descartada", discard_reason: reason, handled_by: auth.user?.id ?? null, handled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}
