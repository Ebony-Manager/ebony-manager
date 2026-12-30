import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";

import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { adminClient } from "@/lib/notifications/push";
import { registrationProblems, registrationRow, type RegistrationForm } from "@/lib/personal/registration";
import { RULES_VERSION } from "@/lib/personal/rules";
import { buildRulesPdf } from "@/lib/personal/rules-pdf";
import { STAFF_DOCUMENTS_BUCKET, sniffDocumentExt } from "@/lib/personal/staff-documents";

/**
 * Registro de personal nuevo por el enlace /registro. Quien lo llena no tiene usuario: aquí se escribe con la llave de
 * servicio y solo se crea una fila en la bandeja de «Nuevos registros»; la ficha la crea la oficina al revisarla.
 */

const MAX_FILE = 4 * 1024 * 1024;
const MAX_PER_HOUR = 20;

export type RegistrationProblem = "invalid" | "files" | "too_many";
export type RegistrationResult = { ok: true } | { ok: false; problem: RegistrationProblem };

/** El grupo de WhatsApp al que hay que entrar antes de firmar. null = no hay grupo puesto y ese paso no sale. */
export async function getGroupLink(): Promise<string | null> {
  const { data, error } = await adminClient().from("app_settings").select("value").eq("key", "registration").maybeSingle();
  if (error) throw new Error(error.message);
  const link = (data?.value as { whatsapp?: unknown } | null | undefined)?.whatsapp;
  return typeof link === "string" && link.startsWith("https://chat.whatsapp.com/") ? link : null;
}

export async function submitRegistration(input: {
  submissionId: string;
  form: RegistrationForm;
  lang: "es" | "en";
  document: Uint8Array;
  photo: Uint8Array;
  signature: Uint8Array;
}): Promise<RegistrationResult> {
  if (!/^[0-9a-f-]{36}$/.test(input.submissionId) || registrationProblems(input.form, todayInPanama()).length) return { ok: false, problem: "invalid" };
  const { document, photo, signature } = input;
  if ([document, photo, signature].some((f) => f.byteLength > MAX_FILE) || sniffDocumentExt(document) !== "jpg" || sniffDocumentExt(photo) !== "jpg" || sniffDocumentExt(signature) !== "png")
    return { ok: false, problem: "files" };

  const db = adminClient();
  // El mismo envío dos veces (se cayó la señal y volvió a tocar Enviar): ya está guardado.
  const { data: already, error: e0 } = await db.from("staff_intake").select("id").eq("source", "app").eq("submission_id", input.submissionId).maybeSingle();
  if (e0) throw new Error(e0.message);
  if (already) return { ok: true };

  const ip = createHash("sha256").update((await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "sin-ip").digest("hex");
  const { count, error: e1 } = await db
    .from("staff_intake")
    .select("id", { count: "exact", head: true })
    .eq("source", "app")
    .eq("raw->>ip", ip)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if (e1) throw new Error(e1.message);
  if ((count ?? 0) >= MAX_PER_HOUR) return { ok: false, problem: "too_many" };

  const id = randomUUID();
  const now = new Date();
  const row = registrationRow(input.form);
  const rules = await buildRulesPdf({ kind: row.work_kind, lang: input.lang, name: `${row.first_name} ${row.last_name}`, idNumber: row.id_number ?? "", signedAt: now, signature });
  const files = [
    { path: `intake/${id}/documento.jpg`, bytes: document, type: "image/jpeg" },
    { path: `intake/${id}/foto.jpg`, bytes: photo, type: "image/jpeg" },
    { path: `intake/${id}/reglamento.pdf`, bytes: rules, type: "application/pdf" },
  ];
  const bucket = db.storage.from(STAFF_DOCUMENTS_BUCKET);
  const clean = () => bucket.remove(files.map((f) => f.path));
  const uploads = await Promise.all(files.map((f) => bucket.upload(f.path, f.bytes, { contentType: f.type })));
  const failed = uploads.find((u) => u.error)?.error;
  if (failed) {
    await clean();
    throw new Error(failed.message);
  }
  const { error } = await db.from("staff_intake").insert({
    id,
    source: "app",
    submission_id: input.submissionId,
    submitted_at: now.toISOString(),
    ...row,
    id_document_path: files[0].path,
    photo_path: files[1].path,
    rules_path: files[2].path,
    rules_version: RULES_VERSION.number,
    raw: { ip },
  });
  if (error) {
    await clean();
    // Dos toques a la vez: ganó el otro.
    if (error.code === "23505") return { ok: true };
    throw new Error(error.message);
  }
  return { ok: true };
}
