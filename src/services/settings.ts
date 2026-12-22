import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import {
  parseCompany,
  parseKinds,
  parsePayment,
  parseTerms,
  SETTING_KEYS,
  type CompanyInfo,
  type DocumentSettings,
  type PaymentInfo,
  type QuoteTerms,
} from "@/lib/settings/documents";
import type { AlegraConfig } from "@/lib/alegra/invoice";
import { parseChecklists, type Checklists } from "@/lib/produccion/flow";

/**
 * Ajustes de los documentos para el cliente (`app_settings`): todos los
 * usuarios los leen (salen en cada cotización); solo el admin los cambia
 * (la RLS lo exige). Lo que no esté guardado toma los valores de siempre.
 */
export async function getDocumentSettings(): Promise<DocumentSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("key, value").in("key", Object.values(SETTING_KEYS));
  if (error) throw new Error(error.message);
  const byKey = new Map((data ?? []).map((r) => [r.key, r.value as unknown]));
  return {
    terms: parseTerms(byKey.get(SETTING_KEYS.terms)),
    company: parseCompany(byKey.get(SETTING_KEYS.company)),
    payment: parsePayment(byKey.get(SETTING_KEYS.payment)),
  };
}

/** Los tipos de ítem del cotizador (Settings → Cotizaciones). */
export async function getSectionKinds(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", SETTING_KEYS.kinds).maybeSingle();
  if (error) throw new Error(error.message);
  return parseKinds(data?.value);
}

/** Los checklists de las autorizaciones a pintura y a embalaje (Settings → Formularios). */
export async function getChecklists(): Promise<Checklists> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", SETTING_KEYS.checklists).maybeSingle();
  if (error) throw new Error(error.message);
  return parseChecklists(data?.value);
}

type Saveable = { terms: QuoteTerms; company: CompanyInfo; payment: PaymentInfo; kinds: string[]; alegra: AlegraConfig; checklists: Checklists };

export async function saveDocumentSetting<K extends keyof Saveable>(kind: K, value: Saveable[K]): Promise<void> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key: SETTING_KEYS[kind], value: value as unknown as Json, updated_at: new Date().toISOString(), updated_by: auth.user?.id ?? null });
  if (error) throw new Error(error.message);
}
