import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { panamaParts } from "@/lib/attendance/app-punch";
import { signedDocumentUrl } from "@/services/photos";
import type { SignedRules, StaffIntake } from "@/types/staff-intake";

/**
 * Bandeja "Nuevos registros" de Staff (`public.staff_intake`): lo que llega
 * de /registro (services/registration.ts) y, mientras se use, del formulario
 * de JotForm por el webhook (`ingest_staff_intake`). Se lee y se resuelve con
 * la sesión del usuario (la RLS pide Planilla o Contratistas).
 */

type Row = Database["public"]["Tables"]["staff_intake"]["Row"];

function mapIntake(r: Row): StaffIntake {
  return {
    id: r.id,
    submissionId: r.submission_id,
    receivedAt: r.submitted_at ?? r.created_at,
    firstName: r.first_name,
    lastName: r.last_name,
    email: r.email,
    phone: r.phone,
    birthDate: r.birth_date,
    address: r.address,
    idDocumentUrl: r.id_document_url,
    idNumber: r.id_number,
    idDocumentType: r.id_document_type === "cedula" || r.id_document_type === "pasaporte" ? r.id_document_type : null,
    nationality: r.nationality,
    bankName: r.bank_name,
    bankAccountType: r.bank_account_type === "ahorro" || r.bank_account_type === "corriente" ? r.bank_account_type : null,
    bankAccountNumber: r.bank_account_number,
    emergencyContactName: r.emergency_contact_name,
    emergencyContactPhone: r.emergency_contact_phone,
    emergencyContactRelation: r.emergency_contact_relation,
    workKind: r.work_kind === "employee" || r.work_kind === "contractor" ? r.work_kind : null,
    shirtSize: r.shirt_size,
    idDocumentPath: r.id_document_path,
    photoPath: r.photo_path,
    rulesPath: r.rules_path,
  };
}

/** Pendientes de revisar, el más nuevo primero. */
export async function getPendingIntake(): Promise<StaffIntake[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_intake")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return Promise.all(
    (data ?? []).map(mapIntake).map(async (i) => {
      if (!i.rulesPath) return i;
      const [document, photo, rules] = await Promise.all([i.idDocumentPath, i.photoPath, i.rulesPath].map(signedDocumentUrl));
      return { ...i, links: { document, photo, rules } };
    })
  );
}

/** El último reglamento firmado de una persona del staff, o null. */
export async function getSignedRules(personId: string): Promise<SignedRules | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_intake")
    .select("rules_path, submitted_at, created_at")
    .eq("person_id", personId)
    .not("rules_path", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const url = await signedDocumentUrl(data?.rules_path ?? null);
  return data && url ? { url, signedOn: panamaParts(Date.parse(data.submitted_at ?? data.created_at)).date } : null;
}

export async function getIntake(id: string): Promise<StaffIntake | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_intake").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapIntake(data) : null;
}

/** Cierra un registro: se creó la ficha, se completó una existente o se descartó. */
export async function resolveIntake(
  id: string,
  resolution:
    | { status: "created" | "linked"; kind: "employee" | "contractor"; personId: string }
    | { status: "dismissed" },
  userId: string
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("staff_intake")
    .update({
      status: resolution.status,
      person_kind: resolution.status === "dismissed" ? null : resolution.kind,
      person_id: resolution.status === "dismissed" ? null : resolution.personId,
      resolved_at: new Date().toISOString(),
      resolved_by: userId,
    })
    .eq("id", id)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
}
