import type { NextRequest } from "next/server";
import { recordRun } from "@/lib/integrations/record";
import { createClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/types/database";
import {
  EMPLOYEE_FORM_ID,
  answersFromApi,
  answersFromRawRequest,
  normalizeIntake,
  type AnswersByName,
} from "@/lib/personal/jotform-intake";
import { MONEY_FORM_ID, answersFromWorkflowParams, normalizeMoneyRequest } from "@/lib/personal/jotform-money";
import { PUNCH_FORM_ID, normalizePunch, punchKey } from "@/lib/attendance/jotform-punch";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { DELIVERY_FORMS, actaAnswersFromRaw, kindForForm, normalizeActa, type DeliveryKind } from "@/lib/deliveries/acta-form";
import { getActaAnswers, saveActaFiles } from "@/lib/deliveries/acta-server";

/**
 * Webhook de JotForm (una sola dirección, `?token=...`) para tres formularios:
 *
 * - "Registro Empleado" → bandeja "Nuevos registros" de Personal
 *   (`public.staff_intake`).
 * - "Solicitud Dinero" → bandeja "Solicitudes de dinero" de Pagos →
 *   Préstamos (`public.money_requests`). Este va en la rama APROBADA del
 *   workflow de JotForm: lo que llega ya está aprobado.
 * - "Punch In/Out" → ponchadas de la gente en proyectos, en Pagos →
 *   Asistencia (`public.attendance_punches`).
 * - "Acta de Entrega" → la pestaña Entregas del proyecto
 *   (`public.project_deliveries`), con el PDF y las fotos copiados a Drive.
 *
 * Acepta POST (webhook del formulario: multipart con `rawRequest`) y GET o
 * POST con parámetros sueltos (paso "Webhook" del workflow, que manda solo
 * lo que se le configure: `formID`, `submissionID` y, sin API key, `nombre`,
 * `apellido`, `correo`, `tipo`, `monto`, `montoDescontar`).
 *
 * Sin sesión y sin service_role: escribe con la clave pública llamando a una
 * función de Postgres que compara el token con el hash guardado y es la única
 * puerta de entrada a cada tabla. Con `JOTFORM_API_KEY` configurada, los
 * datos se piden a la API de JotForm (la fuente confiable) en vez de leerlos
 * del cuerpo del POST.
 */

export const dynamic = "force-dynamic";
// El acta copia el PDF y las fotos a Drive: puede tardar más que un envío normal.
export const maxDuration = 60;

const JOTFORM_API = process.env.JOTFORM_API_URL ?? "https://api.jotform.com";
// El ponchado de Jotform (PUNCH_FORM_ID) ya no entra: desde el 15 dic se poncha con la app (Mi espacio).
const FORMS = new Set([EMPLOYEE_FORM_ID, MONEY_FORM_ID, ...Object.values(DELIVERY_FORMS).map((f) => f.formId)]);

/** Respuestas de un envío, desde la API de JotForm. null si no hay API key o falla. */
async function answersFromJotformApi(submissionId: string, formId: string): Promise<AnswersByName | null> {
  const apiKey = process.env.JOTFORM_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(`${JOTFORM_API}/submission/${encodeURIComponent(submissionId)}`, {
      headers: { APIKEY: apiKey },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { content?: { form_id?: string; answers?: Record<string, { name?: string; answer?: unknown }> } };
    if (body.content?.form_id !== formId || !body.content.answers) return null;
    return answersFromApi(body.content.answers);
  } catch (err) {
    console.error("JotForm webhook: no se pudo leer el envío por la API", err);
    return null;
  }
}

/** Parámetros de la URL (menos el token), para el GET del workflow o un POST que los mande ahí. */
function queryParams(request: NextRequest): Record<string, string> {
  const out: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    if (key !== "token") out[key] = value;
  });
  return out;
}

/** Un objeto JSON plano → valores en texto (los anidados quedan como JSON). */
function flatten(json: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
}

/**
 * El cuerpo del POST, venga como venga: JSON, formulario (multipart o
 * urlencoded) o texto plano con JSON o `a=1&b=2` adentro (el "Body" del paso
 * Webhook del workflow de JotForm).
 */
async function readBody(request: NextRequest): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData();
    const out: Record<string, string> = {};
    form.forEach((value, key) => {
      if (typeof value === "string") out[key] = value;
    });
    return out;
  }
  const text = (await request.text()).trim();
  if (!text) return {};
  if (text.startsWith("{")) return flatten(JSON.parse(text) as Record<string, unknown>);
  return Object.fromEntries(new URLSearchParams(text));
}

/** El webhook del formulario y el del workflow no nombran igual los campos. */
const pick = (body: Record<string, string>, ...keys: string[]) => keys.map((k) => body[k]).find(Boolean) ?? "";

/** Un registro de empleado sin nombre no es un envío completo (JotForm todavía lo estaba guardando). */
function incompleteIntake(formId: string, answers: AnswersByName): boolean {
  return formId === EMPLOYEE_FORM_ID && !normalizeIntake(answers).firstName;
}

function intakeData(answers: AnswersByName) {
  const f = normalizeIntake(answers);
  return {
    first_name: f.firstName,
    last_name: f.lastName,
    email: f.email,
    phone: f.phone,
    birth_date: f.birthDate,
    address: f.address,
    id_document_url: f.idDocumentUrl,
    bank_name: f.bankName,
    bank_account_type: f.bankAccountType,
    bank_account_number: f.bankAccountNumber,
    emergency_contact_name: f.emergencyContactName,
    emergency_contact_phone: f.emergencyContactPhone,
    emergency_contact_relation: f.emergencyContactRelation,
    id_number: f.idNumber,
    id_document_type: f.idDocumentType,
    nationality: f.nationality,
  };
}

function moneyData(answers: AnswersByName) {
  const f = normalizeMoneyRequest(answers);
  return {
    first_name: f.firstName,
    last_name: f.lastName,
    email: f.email,
    request_type: f.type,
    amount_cents: f.amountCents,
    deduct_cents: f.deductCents,
  };
}

export async function POST(request: NextRequest) {
  let body: Record<string, string>;
  try {
    body = { ...queryParams(request), ...(await readBody(request)) };
  } catch {
    return Response.json({ ok: false, error: "bad body" }, { status: 400 });
  }
  return handle(request, body);
}

export async function GET(request: NextRequest) {
  return handle(request, queryParams(request));
}

async function handle(request: NextRequest, body: Record<string, string>) {
  const token = request.nextUrl.searchParams.get("token");
  if (!token) return Response.json({ ok: false, error: "missing token" }, { status: 401 });

  const formId = pick(body, "formID", "formId", "form_id");
  const workflowAnswers = formId === MONEY_FORM_ID ? answersFromWorkflowParams(body) : null;
  // El workflow puede no mandar el id del envío: sin él no se evita un
  // duplicado si avisa dos veces, pero la solicitud igual entra.
  const submissionId =
    pick(body, "submissionID", "submissionId", "submission_id", "id") || (workflowAnswers ? `wf-${Date.now()}` : "");
  // Otro formulario apuntando a este webhook: se ignora sin error, para que
  // JotForm no lo reintente.
  if (!FORMS.has(formId)) {
    console.warn("JotForm webhook: formulario no reconocido; campos recibidos:", Object.keys(body).join(", "));
    return Response.json({ ok: true, ignored: true });
  }
  // El botón TEST de JotForm manda los campos vacíos: se contesta 200 para
  // que deje guardar el paso, sin guardar nada.
  if (!submissionId) {
    console.warn("JotForm webhook: llamada sin datos (¿prueba?); campos recibidos:", Object.keys(body).join(", "));
    return Response.json({ ok: true, ignored: "no data" });
  }
  if (!/^(\d+|wf-\d+)$/.test(submissionId)) {
    console.error("JotForm webhook: submissionID inválido; campos recibidos:", Object.keys(body).join(", "));
    return Response.json({ ok: false, error: "bad submissionID" }, { status: 400 });
  }

  const deliveryKind = kindForForm(formId);
  if (deliveryKind) return handleActa(token, submissionId, body, deliveryKind);

  const fromApi = /^\d+$/.test(submissionId);
  let answers = fromApi ? await answersFromJotformApi(submissionId, formId) : null;
  // JotForm a veces avisa antes de terminar de guardar el envío (mientras sube la foto de la cédula) y la API
  // devuelve casi nada: un registro así no sirve, se usa lo que vino en el aviso o se vuelve a pedir.
  if (answers && incompleteIntake(formId, answers)) answers = null;
  if (!answers && body.rawRequest) {
    try {
      answers = answersFromRawRequest(JSON.parse(body.rawRequest) as Record<string, unknown>);
    } catch {
      return Response.json({ ok: false, error: "bad rawRequest" }, { status: 400 });
    }
    if (incompleteIntake(formId, answers)) answers = null;
  }
  for (let attempt = 0; !answers && fromApi && formId === EMPLOYEE_FORM_ID && attempt < 3; attempt++) {
    await new Promise((r) => setTimeout(r, 4000));
    const retry = await answersFromJotformApi(submissionId, formId);
    if (retry && !incompleteIntake(formId, retry)) answers = retry;
  }
  answers ??= workflowAnswers;
  if (!answers) {
    console.error("JotForm webhook: sin datos del envío (falta JOTFORM_API_KEY o los parámetros); campos:", Object.keys(body).join(", "));
    const anon = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    await recordRun(anon, token, "jotform:webhook", false, "Llegó un envío sin datos (¿falta JOTFORM_API_KEY?)");
    return Response.json({ ok: false, error: "no submission data" }, { status: 400 });
  }
  // Una solicitud sin monto no es real (la prueba puede mandar los campos
  // con texto de ejemplo): no se guarda.
  if (formId === MONEY_FORM_ID && normalizeMoneyRequest(answers).amountCents === null) {
    console.warn("JotForm webhook: solicitud de dinero sin monto válido (¿prueba?); campos:", Object.keys(body).join(", "));
    return Response.json({ ok: true, ignored: "no amount" });
  }

  // Una ponchada sin fecha, hora o persona (el TEST, o un envío incompleto): no se guarda.
  const punch = formId === PUNCH_FORM_ID ? normalizePunch(answers) : null;
  if (formId === PUNCH_FORM_ID && !punch) {
    console.warn("JotForm webhook: ponchada sin fecha, hora o persona; campos:", Object.keys(answers).join(", "));
    return Response.json({ ok: true, ignored: "no punch" });
  }

  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const common = { form_id: formId, submission_id: submissionId, submitted_at: new Date().toISOString(), raw: answers as Json };
  const { error } = punch
    ? await supabase.rpc("ingest_attendance_punch", {
        p_token: token,
        p_data: {
          dedupe_key: punchKey(punch),
          raw_name: punch.name,
          code: punch.code ?? "",
          punch_date: punch.date,
          punch_minutes: punch.minutes,
          kind: punch.kind,
          location: punch.location ?? "",
          submission_id: submissionId,
        },
      })
    : formId === MONEY_FORM_ID
      ? await supabase.rpc("ingest_money_request", { p_token: token, p_data: { ...common, ...moneyData(answers) } })
      : await supabase.rpc("ingest_staff_intake", { p_token: token, p_data: { ...common, ...intakeData(answers) } });
  const formLabel = punch ? "ponchada" : formId === MONEY_FORM_ID ? "solicitud de dinero" : "registro de empleado";
  if (error) {
    const unauthorized = error.code === "42501" || error.message.includes("TOKEN_INVALIDO");
    if (!unauthorized) {
      console.error("JotForm webhook: no se pudo guardar", error);
      await recordRun(supabase, token, "jotform:webhook", false, `${formLabel}: ${error.message}`);
    }
    return Response.json({ ok: false, error: unauthorized ? "invalid token" : "save failed" }, { status: unauthorized ? 401 : 500 });
  }
  await recordRun(supabase, token, "jotform:webhook", true, formLabel);
  if (formId === EMPLOYEE_FORM_ID) await dispatchNotices().catch(() => undefined);
  return Response.json({ ok: true });
}

/** Acta de entrega: se registra en su proyecto y el PDF y las fotos se copian a Drive. */
async function handleActa(token: string, submissionId: string, body: Record<string, string>, kind: DeliveryKind) {
  const { formId, title } = DELIVERY_FORMS[kind];
  let answers = /^\d+$/.test(submissionId) ? await getActaAnswers(submissionId, formId) : null;
  if (!answers && body.rawRequest) {
    try {
      answers = actaAnswersFromRaw(JSON.parse(body.rawRequest) as Record<string, unknown>);
    } catch {
      return Response.json({ ok: false, error: "bad rawRequest" }, { status: 400 });
    }
  }
  const acta = answers ? normalizeActa(answers) : null;
  // El TEST de JotForm o un envío vacío: no se guarda.
  if (!acta?.projectName) return Response.json({ ok: true, ignored: "no project" });

  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.rpc("ingest_project_delivery", {
    p_token: token,
    p_data: {
      submission_id: submissionId,
      kind,
      approved_by: acta.approvedBy ?? "",
      received_by: acta.receivedBy ?? "",
      notes: acta.notes ?? "",
      details: acta.details as Json,
      project_name: acta.projectName,
      delivered_on: acta.date ?? "",
      client_name: acta.clientName ?? "",
      client_email: acta.email ?? "",
      client_id_doc: acta.idDoc ?? "",
      address: acta.address ?? "",
      items: acta.items ?? "",
      photo_count: acta.photos.length,
      raw: Object.fromEntries(answers ?? []) as Json,
    },
  });
  if (error) {
    const unauthorized = error.code === "42501" || error.message.includes("TOKEN_INVALIDO");
    if (!unauthorized) await recordRun(supabase, token, "jotform:webhook", false, `${title}: ${error.message}`);
    return Response.json({ ok: false, error: unauthorized ? "invalid token" : "save failed" }, { status: unauthorized ? 401 : 500 });
  }
  const saved = data as { id: string; done: boolean; project_id: string | null; project_name: string | null; project_status: string | null; project_folder_id: string | null };
  // Ya estaba con su PDF (JotForm avisó dos veces): no se copia de nuevo.
  if (saved.done) return Response.json({ ok: true, duplicate: true });

  const files = await saveActaFiles(
    submissionId,
    acta,
    saved.project_id ? { name: saved.project_name, status: saved.project_status, folderId: saved.project_folder_id } : null,
    kind
  );
  await supabase.rpc("finish_project_delivery", {
    p_token: token,
    p_id: saved.id,
    p_data: {
      drive_folder_id: files.driveFolderId ?? "",
      pdf_file_id: files.pdfFileId ?? "",
      project_folder_id: files.projectFolderId ?? "",
      files_error: files.error ?? "",
    },
  });
  const detail = `${title.toLowerCase()}${saved.project_id ? "" : " (sin proyecto)"}${files.error ? ` — ${files.error}` : ""}`;
  await recordRun(supabase, token, "jotform:webhook", !files.error, detail);
  return Response.json({ ok: true });
}
