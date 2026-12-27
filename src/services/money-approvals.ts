import "server-only";

import type { Profile } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { adminClient } from "@/lib/notifications/push";
import { addMonths, amountProblem, canAsk, moneyChecks, totalToDeduct, MONEY_RULES } from "@/lib/personal/money-rules";
import type { MoneyRequestType } from "@/lib/personal/jotform-money";
import { computeLoanSchedule, defaultLoanStartPeriod } from "@/lib/planilla/payroll-loans";
import { nextPeriod, type Period } from "@/lib/planilla/payroll-period";
import { createContractorLoan } from "@/services/contractors";
import { emailDecision, loadMoneyPerson } from "@/services/money-app";
import { createLoan } from "@/services/payroll";
import type { Database } from "@/types/database";
import type { AppMoneyRequest } from "@/types/money-requests";

/**
 * Las solicitudes hechas en la app: aprobar o rechazar («dinero_aprobar») y marcar la entrega. Se cambian con la llave de
 * servicio después de revisar el permiso aquí (la RLS solo deja tocar las de JotForm); el préstamo se crea con la sesión.
 */

type Kind = "employee" | "contractor";
const canPay = (p: Profile, kind: Kind) => hasModule(p, kind === "contractor" ? "contratistas" : "planilla");

/** Las quincenas ya pagadas de un empleado: ahí un descuento nunca se cobraría. */
async function paidPeriods(employeeId: string): Promise<Set<string>> {
  const { data, error } = await adminClient().from("payroll_entries").select("period_year, period_month, period_half").eq("employee_id", employeeId).eq("paid", true);
  if (error) throw new Error(error.message);
  return new Set(data.map((e) => `${e.period_year}-${e.period_month}-${e.period_half}`));
}
const keyOf = (p: Period) => `${p.year}-${p.month}-${p.half}`;

/** Lo que este usuario tiene que atender: por aprobar (si aprueba) y por entregar. */
export async function getAppMoneyRequests(me: Profile): Promise<AppMoneyRequest[]> {
  const kinds = (["employee", "contractor"] as const).filter((k) => canPay(me, k));
  if (!kinds.length) return [];
  const { data, error } = await adminClient()
    .from("money_requests")
    .select("*")
    .eq("source", "app")
    .in("status", ["approved", ...(hasModule(me, "dinero_aprobar") ? ["requested"] : [])])
    .in("person_kind", kinds)
    .order("created_at");
  if (error) throw new Error(error.message);
  const today = todayInPanama();
  return Promise.all(
    data.map(async (r): Promise<AppMoneyRequest> => {
      const kind = r.person_kind as Kind;
      const type = r.request_type as MoneyRequestType;
      const base = {
        id: r.id,
        kind,
        type,
        name: [r.first_name, r.last_name].filter(Boolean).join(" "),
        reason: r.reason ?? "",
        date: todayInPanama(new Date(r.created_at)),
        amountCents: r.approved_cents ?? r.amount_cents ?? 0,
        installments: r.approved_installments ?? r.installments ?? 1,
        totalCents: r.approved_total_cents ?? r.deduct_cents ?? 0,
      };
      if (r.status !== "requested") return { ...base, review: null };
      const person = await loadMoneyPerson({ kind, id: r.person_id! });
      let start = defaultLoanStartPeriod(type, today)!;
      if (kind === "employee") {
        const paid = await paidPeriods(r.person_id!);
        while (paid.has(keyOf(start))) start = nextPeriod(start);
      }
      return {
        ...base,
        review: {
          since: person.startDate,
          owedCents: person.owedCents,
          yearCount: person.history.filter((h) => addMonths(h.date, 12) > today).length,
          baseCents: person.baseCents,
          // «En espera» es esta misma solicitud: no cuenta.
          meetsRules: canAsk(moneyChecks({ ...person, waiting: false }, type, today)) && !amountProblem(person, type, base.amountCents, base.installments),
          start,
        },
      };
    }),
  );
}

async function load(id: string, status: "requested" | "approved", me: Profile) {
  const { data: r, error } = await adminClient().from("money_requests").select("*").eq("id", id).eq("source", "app").eq("status", status).maybeSingle();
  if (error) throw new Error(error.message);
  if (!r?.person_id || !r.person_kind || !r.request_type) throw new Error("Esa solicitud ya la atendió alguien. Actualiza la pantalla.");
  const kind = r.person_kind as Kind;
  if (!canPay(me, kind)) throw new Error(kind === "contractor" ? "Te falta el permiso de Contratistas." : "Te falta el permiso de Planilla.");
  return { ...r, person_id: r.person_id, person_kind: kind, request_type: r.request_type as MoneyRequestType };
}

export interface MoneyDecision {
  approve: boolean;
  amountCents: number;
  installments: number;
  start: Period;
  note: string;
}

/** Aprueba (registra el préstamo con sus cuotas) o rechaza. Devuelve si salió el correo a la persona. */
export async function decideMoneyRequest(id: string, input: MoneyDecision, me: Profile): Promise<{ emailed: boolean }> {
  const db = adminClient();
  const r = await load(id, "requested", me);
  const { data: own } = await db.from("allowed_emails").select("employee_id, contractor_id").ilike("email", me.email).maybeSingle();
  if (own && (own.employee_id === r.person_id || own.contractor_id === r.person_id)) throw new Error("No puedes responder tu propia solicitud.");

  const note = input.note.trim().slice(0, 500) || null;
  const decided = { decision_note: note, decided_at: new Date().toISOString(), decided_by: me.id };
  const type = r.request_type;
  // Solo si sigue en espera: dos personas aprobando a la vez no crean dos préstamos.
  const move = async (values: Database["public"]["Tables"]["money_requests"]["Update"]) => {
    const { data, error } = await db.from("money_requests").update(values).eq("id", id).eq("status", "requested").select("id");
    if (error) throw new Error(error.message);
    if (!data.length) throw new Error("Esa solicitud ya la atendió alguien. Actualiza la pantalla.");
  };

  if (!input.approve) {
    if (!note) throw new Error("Escribe por qué no se aprueba.");
    await move({ status: "rejected", ...decided });
    return { emailed: await emailDecision({ email: r.email, type, approved: false, amountCents: r.amount_cents ?? 0, plan: null, note }) };
  }

  const n = type === "adelanto" ? 1 : input.installments;
  const amount = input.amountCents;
  const { year, month, half } = input.start;
  if (!Number.isInteger(amount) || amount < 100 || amount > 10_000_00) throw new Error("Revisa el monto.");
  if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error("Revisa las cuotas.");
  if (![year, month].every(Number.isInteger) || year < 2020 || year > 2100 || month < 1 || month > 12 || (half !== 1 && half !== 2)) throw new Error("Revisa la primera quincena.");
  const total = totalToDeduct(type, amount);
  const plan = computeLoanSchedule(total, n, { year, month, half });
  if (r.person_kind === "employee") {
    const paid = await paidPeriods(r.person_id);
    if (plan.some((c) => paid.has(keyOf(c.period)))) throw new Error("Esa quincena ya está pagada: escoge otra para empezar.");
  }

  await move({
    status: "approved",
    ...decided,
    approved_cents: amount,
    approved_total_cents: total,
    approved_installments: n,
    approved_start: `${year}-${String(month).padStart(2, "0")}-${half === 1 ? "01" : "16"}`,
  });
  let loanId: string;
  try {
    const loan = {
      category: type,
      principalCents: amount,
      requestDate: todayInPanama(),
      numInstallments: n,
      startPeriod: { year, month, half },
      interest: type === "prestamo" ? ({ mode: "total_pct", ratePct: MONEY_RULES.surchargePct } as const) : null,
      notes: `Solicitud en la app: ${r.reason ?? ""}`,
    };
    loanId = r.person_kind === "employee" ? (await createLoan({ ...loan, employeeId: r.person_id })).id : await createContractorLoan({ ...loan, contractorId: r.person_id });
  } catch (err) {
    // Sin préstamo no hay aprobación: vuelve a la lista.
    await db
      .from("money_requests")
      .update({ status: "requested", decision_note: null, decided_at: null, decided_by: null, approved_cents: null, approved_total_cents: null, approved_installments: null, approved_start: null })
      .eq("id", id);
    throw err;
  }
  // Con el préstamo puesto sale el aviso «Dinero por entregar».
  const { error } = await db.from("money_requests").update({ loan_id: loanId }).eq("id", id);
  if (error) console.error("Solicitudes: el préstamo quedó creado pero sin enlazar", id, loanId, error.message);
  await dispatchNotices().catch(() => undefined);

  const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
  const planText = n === 1 ? `Se te descuentan ${usd(total)} en 1 quincena.` : `Se te descuentan ${usd(total)} en ${n} quincenas: ${usd(plan[0].amountCents)} en cada una.`;
  return { emailed: await emailDecision({ email: r.email, type, approved: true, amountCents: amount, plan: planText, note }) };
}

/** La transferencia ya se hizo. */
export async function deliverMoneyRequest(id: string, me: Profile): Promise<void> {
  await load(id, "approved", me);
  const { error } = await adminClient().from("money_requests").update({ status: "delivered", delivered_at: new Date().toISOString(), delivered_by: me.id }).eq("id", id).eq("status", "approved");
  if (error) throw new Error(error.message);
}
