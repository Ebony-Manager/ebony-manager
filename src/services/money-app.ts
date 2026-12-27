import "server-only";

import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { after } from "next/server";

import { signedEffectCents } from "@/lib/contractors/contractor-ledger";
import { isScheduled, todayInPanama } from "@/lib/contractors/contractor-loans";
import { brandedEmailHtml } from "@/lib/email/branded";
import { renderEmail } from "@/lib/email/blocks";
import { sendEmail } from "@/lib/email/send";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { EMAIL_SITE } from "@/lib/notifications/email";
import { moneyCard } from "@/lib/notifications/email-details";
import { adminClient } from "@/lib/notifications/push";
import { amountProblem, canAsk, moneyChecks, normId, normPhone, totalToDeduct, MONEY_RULES, type MoneyCheck, type MoneyPerson } from "@/lib/personal/money-rules";
import type { MoneyRequestType } from "@/lib/personal/jotform-money";
import { SETTING_KEYS } from "@/lib/settings/documents";
import { resolveAccess, resolveSelf } from "@/services/punch-app";

/**
 * Solicitudes de dinero hechas por la propia persona (Ponchar o /solicitudes). No tiene usuario: aquí se lee y se escribe
 * con la llave de servicio, y quién es sale SIEMPRE del enlace, la sesión o el código, nunca de un id del navegador.
 * Hacia la pantalla nunca sale su salario, su saldo ni su máximo: solo si puede y qué regla le falta.
 */

export interface MoneyWho {
  kind: "employee" | "contractor";
  id: string;
  name: string;
  email: string | null;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const COOKIE = "ebony_solicitudes";
const MINUTE = 60_000;

/** ¿Está abierto para esta persona? Mientras se prueba, solo para las de la lista (app_settings «money_requests»). */
export async function moneyOpenFor(personId: string): Promise<boolean> {
  const { data } = await adminClient().from("app_settings").select("value").eq("key", SETTING_KEYS.money).maybeSingle();
  const v = data?.value as { open?: unknown; pilot?: unknown } | null | undefined;
  return v?.open === true || (Array.isArray(v?.pilot) && v.pilot.includes(personId));
}

async function activePeople() {
  const db = adminClient();
  const [emp, con] = await Promise.all([
    db.from("payroll_employees").select("id, name, email, phone, id_document").eq("status", "ACTIVE"),
    db.from("contractors").select("id, name, email, phone, id_document").eq("status", "ACTIVE"),
  ]);
  if (emp.error) throw new Error(emp.error.message);
  if (con.error) throw new Error(con.error.message);
  return [...(emp.data ?? []).map((p) => ({ ...p, kind: "employee" as const })), ...(con.data ?? []).map((p) => ({ ...p, kind: "contractor" as const }))];
}

/** Quién está pidiendo: el enlace de Ponchar, la sesión («me») o, sin enlace, el código ya confirmado. */
export async function resolveMoneyWho(token: string | null): Promise<MoneyWho | null> {
  let kind: MoneyWho["kind"] = "employee";
  let id: string | undefined;
  if (token) id = (token === "me" ? await resolveSelf() : await resolveAccess(token))?.id;
  else {
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!raw) return null;
    const { data } = await adminClient().from("money_request_codes").select("person_kind, person_id, verified_at, expires_at").eq("token_hash", sha(raw)).maybeSingle();
    if (!data?.verified_at || !data.person_id || Date.parse(data.expires_at) < Date.now()) return null;
    id = data.person_id;
    kind = data.person_kind === "contractor" ? "contractor" : "employee";
  }
  if (!id) return null;
  const p = (await activePeople()).find((x) => x.kind === kind && x.id === id);
  return p && (await moneyOpenFor(p.id)) ? { kind, id: p.id, name: p.name, email: p.email?.trim() || null } : null;
}

/**
 * Paso 1 del enlace: cédula y celular. Si coinciden con una ficha, sale un código a SU correo. La respuesta es la misma
 * coincida o no (y el correo sale después de responder), para que nadie averigüe datos probando.
 */
export async function requestCode(idDoc: string, phone: string): Promise<{ ok: boolean }> {
  const db = adminClient();
  const ip = sha((await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "sin-ip");
  const hourAgo = new Date(Date.now() - 60 * MINUTE).toISOString();
  const { data: recent, error } = await db.from("money_request_codes").select("person_id, ip_hash").gte("created_at", hourAgo);
  if (error) throw new Error(error.message);
  if (recent.filter((r) => r.ip_hash === ip).length >= 20) return { ok: false };

  const doc = normId(idDoc);
  const tel = normPhone(phone);
  const found = doc.length >= 5 && tel.length >= 7 ? (await activePeople()).filter((p) => normId(p.id_document) === doc && normPhone(p.phone) === tel) : [];
  const person = found.length === 1 && found[0].email?.trim() && (await moneyOpenFor(found[0].id)) ? found[0] : null;
  const sendTo = person && recent.filter((r) => r.person_id === person.id).length < 5 ? person : null;

  const raw = randomBytes(24).toString("base64url");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error: e2 } = await db.from("money_request_codes").insert({
    token_hash: sha(raw),
    person_kind: sendTo?.kind ?? null,
    person_id: sendTo?.id ?? null,
    code_hash: sha(`${raw}:${code}`),
    ip_hash: ip,
    expires_at: new Date(Date.now() + 10 * MINUTE).toISOString(),
  });
  if (e2) throw new Error(e2.message);
  (await cookies()).set(COOKIE, raw, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 40 * 60 });
  if (sendTo)
    after(async () => {
      const res = await sendEmail({
        to: [sendTo.email!.trim()],
        subject: `Tu código de Ebony: ${code}`,
        html: brandedEmailHtml({
          kicker: "Solicitudes",
          title: "Tu código para entrar",
          body: `<p style="margin:0 0 14px 0;font-size:32px;font-weight:700;letter-spacing:.2em;">${code}</p><p style="margin:0;font-size:15px;line-height:1.6;">Sirve por 10 minutos. No se lo des a nadie.</p>`,
          footnote: "Si no lo pediste tú, no hagas nada y avísale a la oficina.",
        }),
        text: `Tu código para entrar: ${code}\nSirve por 10 minutos. No se lo des a nadie.\nSi no lo pediste tú, avísale a la oficina.`,
      });
      if (!res.ok) console.error("Solicitudes: el código no salió", res.error);
    });
  return { ok: true };
}

/** Paso 2: el código. Cinco intentos; al acertar, la entrada dura 30 minutos en ese navegador. */
export async function verifyCode(code: string): Promise<boolean> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw || !/^\d{6}$/.test(code)) return false;
  const db = adminClient();
  const { data: row } = await db.from("money_request_codes").select("id, person_id, code_hash, attempts, expires_at, verified_at").eq("token_hash", sha(raw)).maybeSingle();
  if (!row || row.verified_at || row.attempts >= 5 || Date.parse(row.expires_at) < Date.now()) return false;
  // El intento se cuenta ANTES de mirar el código, y solo si nadie lo contó a la vez.
  const { data: counted } = await db.from("money_request_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id).eq("attempts", row.attempts).select("id");
  if (!counted?.length || !row.person_id || row.code_hash !== sha(`${raw}:${code}`)) return false;
  const now = Date.now();
  const { error } = await db.from("money_request_codes").update({ verified_at: new Date(now).toISOString(), expires_at: new Date(now + 30 * MINUTE).toISOString() }).eq("id", row.id);
  return !error;
}

export async function leaveMoney(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (raw) await adminClient().from("money_request_codes").delete().eq("token_hash", sha(raw));
  jar.delete(COOKIE);
}

/** Lo que hace falta para aplicar las reglas, más lo que debe hoy (solo para quien aprueba). */
export async function loadMoneyPerson(who: Pick<MoneyWho, "kind" | "id">): Promise<MoneyPerson & { owedCents: number }> {
  const db = adminClient();
  const today = todayInPanama();
  const open = await db.from("money_requests").select("id").eq("person_kind", who.kind).eq("person_id", who.id).eq("status", "requested").limit(1);
  if (open.error) throw new Error(open.error.message);
  const waiting = open.data.length > 0;
  const isMoney = (c: string): c is MoneyRequestType => c === "adelanto" || c === "prestamo";

  if (who.kind === "employee") {
    const [e, loans, pays] = await Promise.all([
      db.from("payroll_employees").select("start_date, base_salary_cents").eq("id", who.id).single(),
      db.from("payroll_loans").select("id, category, request_date, status").eq("employee_id", who.id),
      db.from("payroll_ledger_entries").select("loan_id, amount_cents, payroll_entry_id").eq("employee_id", who.id).eq("direction", "payment").not("loan_id", "is", null),
    ]);
    for (const r of [e, loans, pays]) if (r.error) throw new Error(r.error.message);
    const mine = (loans.data ?? []).filter((l) => isMoney(l.category) && l.status !== "cancelled");
    const ids = new Set(mine.map((l) => l.id));
    const due = (pays.data ?? []).filter((p) => p.loan_id && ids.has(p.loan_id) && p.payroll_entry_id);
    const entryIds = [...new Set(due.map((p) => p.payroll_entry_id!))];
    const { data: entries, error } = entryIds.length ? await db.from("payroll_entries").select("id, paid").in("id", entryIds) : { data: [], error: null };
    if (error) throw new Error(error.message);
    const unpaid = new Set((entries ?? []).filter((x) => !x.paid).map((x) => x.id));
    const owedCents = due.filter((p) => unpaid.has(p.payroll_entry_id!)).reduce((s, p) => s + p.amount_cents, 0);
    return {
      kind: "employee",
      startDate: e.data!.start_date,
      baseCents: Math.round((e.data!.base_salary_cents ?? 0) / 2),
      owes: owedCents > 0,
      owedCents,
      waiting,
      history: mine.map((l) => ({ type: l.category as MoneyRequestType, date: l.request_date })),
    };
  }

  const [c, loans, ledger] = await Promise.all([
    db.from("contractors").select("start_date").eq("id", who.id).single(),
    db.from("contractor_loans").select("id, category, request_date, status").eq("contractor_id", who.id),
    // Un contratista no llega a 5.000 movimientos; si llegara, se corta aquí en vez de calcular mal su saldo.
    db.from("contractor_ledger_entries").select("direction, amount_cents, ebony_absorbs_material, entry_date, loan_id", { count: "exact" }).eq("contractor_id", who.id).limit(5000),
  ]);
  for (const r of [c, loans, ledger]) if (r.error) throw new Error(r.error.message);
  const rows = ledger.data ?? [];
  if ((ledger.count ?? 0) > rows.length) throw new Error("Demasiados movimientos para calcular el saldo");
  const mine = (loans.data ?? []).filter((l) => isMoney(l.category) && l.status !== "cancelled");
  const ids = new Set(mine.map((l) => l.id));
  const scheduled = (r: (typeof rows)[number]) => isScheduled({ loanId: r.loan_id, entryDate: r.entry_date }, today);
  const owedCents = rows.filter((r) => r.loan_id && ids.has(r.loan_id) && scheduled(r)).reduce((s, r) => s + r.amount_cents, 0);
  return {
    kind: "contractor",
    startDate: c.data!.start_date,
    baseCents: rows
      .filter((r) => !scheduled(r))
      .reduce((s, r) => s + signedEffectCents({ direction: r.direction as "a_favor" | "reduce", amountCents: r.amount_cents, ebonyAbsorbsMaterial: r.ebony_absorbs_material } as Parameters<typeof signedEffectCents>[0]), 0),
    owes: owedCents > 0,
    owedCents,
    waiting,
    history: mine.map((l) => ({ type: l.category as MoneyRequestType, date: l.request_date })),
  };
}

export interface MyMoneyRequest {
  id: string;
  type: MoneyRequestType;
  amountCents: number;
  installments: number;
  status: "requested" | "approved" | "delivered" | "rejected";
  date: string;
  note: string | null;
}
export interface MyMoney {
  kind: MoneyWho["kind"];
  name: string;
  checks: Record<MoneyRequestType, MoneyCheck[]>;
  requests: MyMoneyRequest[];
}

export async function getMyMoney(who: MoneyWho): Promise<MyMoney> {
  const [person, mine] = await Promise.all([
    loadMoneyPerson(who),
    adminClient()
      .from("money_requests")
      .select("id, request_type, amount_cents, installments, approved_cents, approved_installments, status, created_at, decision_note")
      .eq("source", "app")
      .neq("status", "dismissed")
      .eq("person_kind", who.kind)
      .eq("person_id", who.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (mine.error) throw new Error(mine.error.message);
  const today = todayInPanama();
  return {
    kind: who.kind,
    name: who.name,
    checks: { adelanto: moneyChecks(person, "adelanto", today), prestamo: moneyChecks(person, "prestamo", today) },
    requests: mine.data.map((r) => ({
      id: r.id,
      type: r.request_type as MoneyRequestType,
      amountCents: r.approved_cents ?? r.amount_cents ?? 0,
      installments: r.approved_installments ?? r.installments ?? 1,
      status: r.status as MyMoneyRequest["status"],
      date: todayInPanama(new Date(r.created_at)),
      note: r.decision_note,
    })),
  };
}

export type SubmitProblem = "invalid" | "blocked" | "amount" | "installments" | "tries";

/** Con montos rechazados sin límite se podría ir probando hasta deducir el salario: tres al día y hasta mañana. */
const MAX_TRIES = 3;

/** Guarda la solicitud. Las reglas se revisan aquí otra vez: la pantalla no manda. */
export async function submitMoneyRequest(who: MoneyWho, input: { type: unknown; amountCents: unknown; installments: unknown; reason: unknown }): Promise<SubmitProblem | null> {
  const type = input.type === "adelanto" || input.type === "prestamo" ? input.type : null;
  const amount = Number(input.amountCents);
  const n = type === "adelanto" ? 1 : Number(input.installments);
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
  if (!type || !Number.isInteger(amount) || amount < 100 || amount > 10_000_00 || !Number.isInteger(n) || n < 1 || n > MONEY_RULES.maxInstallments || !reason) return "invalid";
  const person = await loadMoneyPerson(who);
  if (!canAsk(moneyChecks(person, type, todayInPanama()))) return "blocked";
  const db = adminClient();
  const tries = await db
    .from("money_requests")
    .select("id", { count: "exact", head: true })
    .eq("source", "app")
    .eq("status", "dismissed")
    .eq("person_id", who.id)
    .gte("created_at", `${todayInPanama()}T00:00:00-05:00`);
  if (tries.error) throw new Error(tries.error.message);
  if ((tries.count ?? 0) >= MAX_TRIES) return "tries";
  const problem = amountProblem(person, type, amount, n);
  const [first, ...rest] = who.name.split(/\s+/);
  const { error } = await db.from("money_requests").insert({
    source: "app",
    submission_id: randomBytes(12).toString("hex"),
    submitted_at: new Date().toISOString(),
    first_name: first,
    last_name: rest.join(" ") || null,
    email: who.email,
    request_type: type,
    amount_cents: amount,
    deduct_cents: totalToDeduct(type, amount),
    installments: n,
    reason,
    // La que no pasa queda anotada (cuenta como intento) y nadie recibe aviso.
    status: problem ? "dismissed" : "requested",
    person_kind: who.kind,
    person_id: who.id,
  });
  // 23505: ya tenía una en espera (tocó dos veces).
  if (error) {
    if (error.code === "23505") return "blocked";
    throw new Error(error.message);
  }
  if (problem) return problem;
  await dispatchNotices().catch(() => undefined);
  return null;
}

/** El correo con la respuesta, como hacía JotForm. Si no sale, la respuesta igual queda en su pantalla. */
export async function emailDecision(r: { email: string | null; type: MoneyRequestType; approved: boolean; amountCents: number; totalCents: number; installments: number; note: string | null }): Promise<boolean> {
  if (!r.email) return false;
  const what = r.type === "prestamo" ? "préstamo" : "adelanto";
  const title = r.approved ? `Tu ${what} de $${(r.amountCents / 100).toFixed(2)} fue aprobado` : `Tu solicitud de ${what} no fue aprobada`;
  const card = moneyCard(r);
  const lead = r.approved ? "La transferencia se hace a la cuenta que tienes registrada." : null;
  const facts = r.approved ? card.facts.map((f) => ({ ...f, label: f.label === "Paga en total" ? "Pagas en total" : "Te descuentan" })) : [];
  const href = `${EMAIL_SITE}/solicitudes`;
  const res = await sendEmail({
    to: [r.email],
    subject: title,
    html: renderEmail(EMAIL_SITE, {
      kicker: "Solicitudes",
      title,
      icon: { name: "hand-coins", tone: r.approved ? "ok" : "muted" },
      status: r.approved ? { label: "Aprobada", tone: "ok", icon: "circle-check" } : { label: "No aprobada", tone: "muted", icon: "circle-dashed" },
      lead,
      cardTitle: card.cardTitle,
      facts,
      note: r.note ? { text: r.note, tone: "muted", label: "Comentario" } : null,
      button: { href, label: "Ver mis solicitudes" },
      footnote: "¿Dudas? Habla con la oficina.",
    }),
    text: [title, "", ...facts.map((f) => `${f.label}: ${f.value}`), r.note && `Comentario: ${r.note}`, lead, "", href].filter((l) => l !== null).join("\n"),
  });
  if (!res.ok) console.error("Solicitudes: el correo de respuesta no salió", res.error);
  return res.ok;
}
