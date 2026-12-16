"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Ban } from "lucide-react";

import type { ContractorLoanSummary } from "@/types/contractors";
import { LoanCard } from "@/components/shared/loan-card";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { formatCents } from "@/lib/planilla/payroll-period";
import { formatDate } from "@/lib/planilla/format";
import { periodOfDate } from "@/lib/contractors/contractor-loans";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { EditInstallmentDialog } from "../planilla/edit-installment-dialog";
import { LEDGER_CATEGORY_LABEL_KEY } from "../planilla/ledger-labels";
import { adjustContractorInstallmentAction, cancelContractorLoanAction, deleteContractorLoanAction, type ContractorLoanResult } from "./actions";

/** Un préstamo de un contratista con la tarjeta común (`shared/loan-card`) y sus acciones: la usan la ficha y Pagos. */
export function ContractorLoanCard({ loan, onChanged, compact }: { loan: ContractorLoanSummary; onChanged: () => void; compact?: boolean }) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const tg = (k: keyof typeof strings.pagos) => t(lang, strings.pagos[k]);
  const [busy, setBusy] = React.useState(false);
  const [adjusting, setAdjusting] = React.useState<string | null>(null);
  const cancelled = loan.status === "cancelled";

  async function run(action: () => Promise<ContractorLoanResult>, done: string) {
    setBusy(true);
    const res = await action();
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(done);
    onChanged();
  }

  return (
    <>
      <LoanCard
        compact={compact}
        title={t(lang, strings.planilla[LEDGER_CATEGORY_LABEL_KEY[loan.category] as keyof typeof strings.planilla])}
        amountCents={loan.principalCents}
        subtitle={`${tt("loan_requested")} ${formatDate(lang, loan.requestDate)}`}
        extra={
          loan.interestCents > 0
            ? `${tt("loan_interest_card")}: ${formatCents(loan.interestCents)} · ${tt("loan_interest_to_pay")} ${formatCents(loan.principalCents + loan.interestCents)}`
            : undefined
        }
        notes={loan.notes}
        cancelled={cancelled}
        installments={loan.installments.map((i) => ({ key: i.id, label: formatDate(lang, i.entryDate), amountCents: i.amountCents, paid: i.paid }))}
        onAdjust={setAdjusting}
        actions={
          <>
            {!cancelled && loan.pendingCents > 0 && (
              <ConfirmButton
                iconOnly
                icon={Ban}
                className="p-1.5"
                label={tg("cl_cancel")}
                confirmLabel={tt("loan_forgive_confirm").replace("{amount}", formatCents(loan.pendingCents))}
                disabled={busy}
                onConfirm={() => void run(() => cancelContractorLoanAction(loan.id), tg("cl_cancelled"))}
              />
            )}
            {loan.paidCount === 0 && (
              <ConfirmButton
                iconOnly
                className="p-1.5"
                label={tg("cl_delete")}
                confirmLabel={t(lang, strings.nav.confirm_delete)}
                disabled={busy}
                onConfirm={() => void run(() => deleteContractorLoanAction(loan.id), tg("cl_deleted"))}
              />
            )}
          </>
        }
      />
      <EditInstallmentDialog
        ledgerEntryId={adjusting}
        pending={loan.installments
          .filter((i) => !i.paid)
          .map((i) => ({ ledgerEntryId: i.id, period: periodOfDate(i.entryDate), amountCents: i.amountCents }))}
        open={adjusting !== null}
        onOpenChange={(next) => !next && setAdjusting(null)}
        onSaved={onChanged}
        save={async (a) => {
          const inst = loan.installments.find((i) => i.id === a.ledgerEntryId);
          if (!inst) return;
          const res = await adjustContractorInstallmentAction({
            loanId: loan.id,
            entryId: a.ledgerEntryId,
            period: a.movedTo ?? periodOfDate(inst.entryDate),
            newAmountCents: a.newAmountCents ?? inst.amountCents,
            mode: a.mode,
          });
          if (!res.ok) throw new Error(res.error);
        }}
      />
    </>
  );
}
