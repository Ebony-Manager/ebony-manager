"use client";

import * as React from "react";
import { LoadingBlock } from "@/components/shared/loading-block";
import { EmptyState, ShowToggle } from "@/components/shared/page-header";
import { LoanCard } from "@/components/shared/loan-card";
import { Ban, Pencil } from "lucide-react";
import toast from "react-hot-toast";

import type { LoanCategory, PayrollLoanInstallment, PayrollLoanWithSchedule } from "@/types/planilla";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/planilla/payroll-period";
import { isSingleInstallment } from "@/lib/planilla/payroll-loans";
import { formatDate, monthShort } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { cancelLoanAction, deleteLoanAction, moveLoanInstallmentAction, reflowLoanInstallmentAction } from "./actions";
import { LoanDialog } from "./loan-dialog";
import { EditInstallmentDialog } from "./edit-installment-dialog";
import { LEDGER_CATEGORY_LABEL_KEY } from "./ledger-labels";
import { ConfirmButton } from "@/components/shared/confirm-button";

/** Todos los tipos de préstamo / descuento de un empleado. */
export const ALL_LOAN_TYPES = ["prestamo", "adelanto", "herramienta", "dano", "indrive", "otro", "tercero"] as const;

function ordinalOf(p: { year: number; month: number; half: 1 | 2 }): number {
  return p.year * 24 + (p.month - 1) * 2 + (p.half - 1);
}

/** Un préstamo de un empleado con la tarjeta común (`shared/loan-card`) y sus acciones: la usan la ficha y Pagos. */
export function EmployeeLoanCard({
  loan,
  categories,
  employeeId,
  onChanged,
  compact,
}: {
  loan: PayrollLoanWithSchedule;
  categories: LoanCategory[];
  employeeId: string;
  onChanged: () => void;
  compact?: boolean;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const [busy, setBusy] = React.useState(false);
  const [editingInstallment, setEditingInstallment] = React.useState<PayrollLoanInstallment | null>(null);
  const [editLoanOpen, setEditLoanOpen] = React.useState(false);

  const sorted = [...loan.installments].sort((a, b) => ordinalOf(a.period) - ordinalOf(b.period));
  const paidCount = sorted.filter((i) => i.paid).length;
  const pending = sorted.filter((i) => !i.paid);
  const isCancelled = loan.status === "cancelled";
  // Perdonar: lo pagado se queda y lo que falta deja de cobrarse.
  const canForgive = !isCancelled && pending.length > 0;
  const canEdit = !isCancelled && paidCount === 0;
  // Eliminar borra todo rastro: solo si nada se ha pagado (se registró por error).
  const canDelete = paidCount === 0;
  const pendingBalanceCents = pending.reduce((sum, i) => sum + i.amountCents, 0);

  const pl = (p: { year: number; month: number; half: 1 | 2 }) =>
    `${monthShort(lang, p.month)} ${p.year} · ${p.half === 1 ? "1ra" : "2da"}`;

  async function run(fn: () => Promise<void>, doneMsg: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(doneMsg);
      onChanged();
    } catch (err) {
      console.error("Planilla: no se pudo completar la acción", err);
      toast.error(err instanceof Error ? err.message : tt("load_failed"));
    } finally {
      setBusy(false);
    }
  }

  const label = t(lang, strings.planilla[LEDGER_CATEGORY_LABEL_KEY[loan.category] as keyof typeof strings.planilla]);

  return (
    <>
      <LoanCard
        compact={compact}
        title={label}
        amountCents={loan.principalCents}
        subtitle={
          <>
            {tt("loan_requested")} {formatDate(lang, loan.requestDate)}
            {loan.paymentMethod === "cuota_variable" && <> · {tt("loan_scheme_variable").split(" (")[0]}</>}
          </>
        }
        extra={
          loan.interestCents > 0 ? (
            <>
              {tt("loan_interest_card")}: {formatCents(loan.interestCents)}
              {loan.interestRatePct !== null && loan.interestMode !== "fixed" && (
                <> ({loan.interestRatePct}%{loan.interestMode === "monthly_pct" ? ` ${tt("loan_interest_per_month")}` : ""})</>
              )}{" "}
              · {tt("loan_interest_to_pay")} {formatCents(loan.principalCents + loan.interestCents)}
            </>
          ) : undefined
        }
        notes={loan.notes}
        cancelled={isCancelled}
        installments={sorted.map((i) => ({ key: i.ledgerEntryId, label: pl(i.period), amountCents: i.amountCents, paid: i.paid }))}
        defaultOpen={isSingleInstallment(loan.category)}
        onAdjust={(key) => setEditingInstallment(sorted.find((i) => i.ledgerEntryId === key) ?? null)}
        actions={
          <>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-foreground"
                title={tt("loan_edit")}
                aria-label={tt("loan_edit")}
                disabled={busy}
                onClick={() => setEditLoanOpen(true)}
              >
                <Pencil className="size-3.5" />
              </Button>
            )}
            {canForgive && (
              <ConfirmButton
                iconOnly
                icon={Ban}
                className="p-1.5"
                label={tt("loan_cancel_btn")}
                confirmLabel={tt("loan_forgive_confirm").replace("{amount}", formatCents(pendingBalanceCents))}
                disabled={busy}
                onConfirm={() => void run(() => cancelLoanAction(loan.id), tt("loan_cancelled_done"))}
              />
            )}
            {canDelete && (
              <ConfirmButton
                iconOnly
                className="p-1.5"
                label={tt("loan_delete_hint")}
                confirmLabel={t(lang, strings.nav.confirm_delete)}
                disabled={busy}
                onConfirm={() => void run(() => deleteLoanAction(loan.id), tt("loan_deleted"))}
              />
            )}
          </>
        }
      />
      <EditInstallmentDialog
        ledgerEntryId={editingInstallment?.ledgerEntryId ?? null}
        pending={pending.map((i) => ({ ledgerEntryId: i.ledgerEntryId, period: i.period, amountCents: i.amountCents }))}
        open={editingInstallment !== null}
        onOpenChange={(next) => !next && setEditingInstallment(null)}
        onSaved={onChanged}
        save={async (a) => {
          if (a.movedTo) await moveLoanInstallmentAction({ loanId: loan.id, ledgerEntryId: a.ledgerEntryId, period: a.movedTo });
          if (a.newAmountCents !== null) {
            await reflowLoanInstallmentAction({ loanId: loan.id, employeeId: loan.employeeId, ledgerEntryId: a.ledgerEntryId, newAmountCents: a.newAmountCents, mode: a.mode });
          }
        }}
      />
      <LoanDialog
        employeeId={employeeId}
        categories={categories}
        defaultCategory={loan.category}
        editing={loan}
        open={editLoanOpen}
        onOpenChange={setEditLoanOpen}
        onSaved={onChanged}
      />
    </>
  );
}

/**
 * Lista de préstamos y descuentos de un empleado (los tipos de `categories`):
 * arriba lo vigente (con saldo y tiempo que falta) y abajo, plegable, el
 * historial (cancelados y ya pagados por completo). Agregar va por
 * `AddChargeDialog`, en el encabezado de la pestaña.
 */
export function LoansPanel({
  employeeId,
  categories,
  loans,
  onChanged,
  showBalance = true,
}: {
  employeeId: string;
  categories: LoanCategory[];
  loans: PayrollLoanWithSchedule[] | null;
  onChanged: () => void;
  /** false cuando el saldo ya va en el encabezado del bloque. */
  showBalance?: boolean;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const [historyOpen, setHistoryOpen] = React.useState(false);

  const mine = (loans ?? []).filter((l) => categories.includes(l.category));
  const isDone = (l: PayrollLoanWithSchedule) =>
    l.status === "cancelled" || (l.installments.length > 0 && l.installments.every((i) => i.paid));
  const active = mine.filter((l) => !isDone(l));
  const history = mine.filter(isDone);
  const owedCents = active.reduce(
    (sum, l) => sum + l.installments.filter((i) => !i.paid).reduce((s, i) => s + i.amountCents, 0),
    0
  );

  return (
    <div className="flex flex-col gap-3">
      {showBalance && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {tt("loans_balance")}:{" "}
            <span className="font-medium text-foreground">{loans === null ? "…" : formatCents(owedCents)}</span>
          </p>
        </div>
      )}

      {loans === null ? (
        <LoadingBlock rows={2} />
      ) : mine.length === 0 ? (
        <EmptyState>{tt("loans_empty")}</EmptyState>
      ) : (
        <>
          {active.length === 0 ? (
            <EmptyState>{tt("loans_none_active")}</EmptyState>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {active.map((l) => (
                <EmployeeLoanCard key={l.id} loan={l} categories={categories} employeeId={employeeId} onChanged={onChanged} />
              ))}
            </div>
          )}

          {history.length > 0 && (
            <>
              <ShowToggle checked={historyOpen} onChange={setHistoryOpen} label={`${tt("loans_show_paid")} (${history.length})`} />
              {historyOpen && (
                <div className="grid grid-cols-1 gap-2">
                  {history.map((l) => (
                    <EmployeeLoanCard key={l.id} loan={l} categories={categories} employeeId={employeeId} onChanged={onChanged} />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
