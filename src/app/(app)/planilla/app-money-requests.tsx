"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Check, HandCoins, Landmark, X } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { installmentCapCents, MONEY_RULES, totalToDeduct } from "@/lib/personal/money-rules";
import { formatDate, periodLabel } from "@/lib/planilla/format";
import { formatCents, nextPeriod, type Period } from "@/lib/planilla/payroll-period";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { AppMoneyRequest } from "@/types/money-requests";
import { Field, FormDialog } from "./form-dialog";
import { decideMoneyRequestAction, deliverMoneyRequestAction } from "./money-request-actions";

type Key = keyof typeof strings.dinero;
const fill = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((x, [k, v]) => x.replace(`{${k}}`, String(v)), s);

/**
 * Las solicitudes de dinero hechas en la app (Pagos → Préstamos): «Por aprobar», para quien tiene el permiso, y «Por
 * entregar», para quien hace la transferencia. El préstamo se registra solo al aprobar.
 */
export function AppMoneyRequests({ requests, onChanged }: { requests: AppMoneyRequest[]; onChanged: () => void }) {
  const { lang } = useLang();
  const td = (k: Key, vars: Record<string, string | number> = {}) => fill(t(lang, strings.dinero[k]), vars);
  const router = useRouter();
  const [deciding, setDeciding] = React.useState<{ request: AppMoneyRequest; approve: boolean } | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const done = () => {
    onChanged();
    router.refresh();
  };

  async function deliver(r: AppMoneyRequest) {
    setBusy(r.id);
    const res = await deliverMoneyRequestAction(r.id);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("delivered_ok"));
    done();
  }

  const plan = (r: AppMoneyRequest) => td(r.installments === 1 ? "each_once" : "each_many", { each: formatCents(Math.floor(r.totalCents / r.installments)), n: r.installments });
  const facts = (r: AppMoneyRequest): [string, string][] => [
    ...(r.reason ? [[td("l_reason"), r.reason] as [string, string]] : []),
    ...(r.totalCents !== r.amountCents ? [[td("l_total"), formatCents(r.totalCents)] as [string, string]] : []),
    [td("l_deduct"), plan(r)],
    [td("l_asked"), formatDate(lang, r.date)],
    ...(r.review
      ? ([
          ...(r.review.since ? [[td("l_since"), formatDate(lang, r.review.since)]] : []),
          [td("l_owes"), r.review.owedCents > 0 ? formatCents(r.review.owedCents) : td("l_nothing")],
          [td("l_year"), String(r.review.yearCount)],
        ] as [string, string][])
      : []),
  ];

  const groups = [
    { key: "to_approve" as const, icon: HandCoins, rows: requests.filter((r) => r.review) },
    { key: "to_deliver" as const, icon: Landmark, rows: requests.filter((r) => !r.review) },
  ];

  return (
    <>
      {groups.map(
        ({ key, icon: Icon, rows }) =>
          rows.length > 0 && (
            <section key={key} className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Icon className="size-4 text-primary" />
                {td(key)} ({rows.length})
              </h2>
              {key === "to_deliver" && <p className="-mt-1 text-xs text-muted-foreground">{td("to_deliver_hint")}</p>}
              <ul className="flex flex-col gap-3">
                {rows.map((r) => (
                  <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                    <div>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 text-base font-semibold text-foreground">{r.name}</span>
                        <span className="shrink-0 text-xl font-semibold text-foreground tabular-nums">{formatCents(r.amountCents)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Badge variant={r.type === "prestamo" ? "default" : "secondary"}>{td(r.type)}</Badge>
                        <StatusBadge status={`kind_${r.kind}`}>{t(lang, strings.staff[`kind_${r.kind}`])}</StatusBadge>
                        {r.review && <StatusBadge status={r.review.meetsRules ? "closing_paid" : "att_bloqueado"}>{td(r.review.meetsRules ? "rules_ok" : "rules_bad")}</StatusBadge>}
                      </div>
                    </div>
                    {/* Cada dato con su nombre: una columna en el celular, dos en la computadora. */}
                    <dl className="grid gap-x-8 gap-y-2 border-t border-border pt-3 sm:grid-cols-2">
                      {facts(r).map(([label, value]) => (
                        <div key={label} className="flex items-baseline justify-between gap-4 text-sm">
                          <dt className="shrink-0 text-muted-foreground">{label}</dt>
                          <dd className="min-w-0 text-right font-medium break-words text-foreground tabular-nums">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex gap-2 max-sm:[&>*]:h-11 max-sm:[&>*]:flex-1">
                      {r.review ? (
                        <>
                          <Button size="sm" className="h-9" onClick={() => setDeciding({ request: r, approve: true })}>
                            <Check className="size-3.5" />
                            {td("decide")}
                          </Button>
                          <Button size="sm" variant="outline" className="h-9" onClick={() => setDeciding({ request: r, approve: false })}>
                            <X className="size-3.5" />
                            {td("reject")}
                          </Button>
                        </>
                      ) : (
                        <DeliverButton label={td("deliver")} confirm={td("deliver_confirm")} disabled={busy === r.id} onConfirm={() => void deliver(r)} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      {deciding && <DecideDialog key={deciding.request.id} {...deciding} onClose={() => setDeciding(null)} onDone={done} />}
    </>
  );
}

/** Dos toques, como ConfirmButton pero sin rojo: entregar no borra nada. */
function DeliverButton({ label, confirm, disabled, onConfirm }: { label: string; confirm: string; disabled: boolean; onConfirm: () => void }) {
  const [armed, setArmed] = React.useState(false);
  React.useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <Button size="sm" className="h-9" variant={armed ? "default" : "outline"} disabled={disabled} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      <Check className="size-3.5" />
      {armed ? confirm : label}
    </Button>
  );
}

function DecideDialog({ request: r, approve, onClose, onDone }: { request: AppMoneyRequest; approve: boolean; onClose: () => void; onDone: () => void }) {
  const { lang } = useLang();
  const td = (k: Key, vars: Record<string, string | number> = {}) => fill(t(lang, strings.dinero[k]), vars);
  const tp = (k: "quincena_1" | "quincena_2") => t(lang, strings.planilla[k]);
  const review = r.review!;
  const [amount, setAmount] = React.useState((r.amountCents / 100).toFixed(2));
  const [installments, setInstallments] = React.useState(String(r.installments));
  const [start, setStart] = React.useState(0);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"amount" | "installments" | "note">();

  const periods = React.useMemo(() => {
    const out: Period[] = [review.start];
    while (out.length < 8) out.push(nextPeriod(out[out.length - 1]));
    return out;
  }, [review.start]);

  const cents = Math.round((parseFloat(amount) || 0) * 100);
  const n = r.type === "adelanto" ? 1 : Number(installments);
  const total = totalToDeduct(r.type, cents);
  const planOk = cents >= 100 && Number.isInteger(n) && n >= 1 && n <= 60;
  const each = planOk ? Math.ceil(total / n) : 0;
  const warning =
    r.kind === "employee"
      ? each > installmentCapCents(review.baseCents) && td("over_cap")
      : cents * 100 > review.baseCents * MONEY_RULES.contractorPct && td("over_half", { amount: formatCents(review.baseCents) });

  async function submit() {
    const ok = validate(
      approve
        ? [["amount", cents < 100, t(lang, strings.dinero.e_amount)], ["installments", r.type === "prestamo" && !(Number.isInteger(n) && n >= 1 && n <= 60), td("e_installments")]]
        : [["note", !note.trim(), td("e_note")]],
    );
    if (!ok) return;
    setSaving(true);
    try {
      const res = await decideMoneyRequestAction(r.id, { approve, amountCents: cents, installments: n, start: periods[start], note });
      if (!res.ok) return void toast.error(res.error);
      toast.success(td(approve ? "approved_ok" : "rejected_ok"));
      if (!res.emailed) toast(td("no_email"), { duration: 7000 });
      onClose();
      onDone();
    } catch {
      toast.error(td("p_error"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={td(approve ? "dlg_approve" : "dlg_reject")}
      description={td(approve ? "dlg_approve_desc" : "dlg_reject_desc", { name: r.name })}
      onSubmit={submit}
      submitting={saving}
      submitLabel={td(approve ? "decide" : "reject")}
      dirty={() => note.trim() !== "" || start !== 0 || cents !== r.amountCents || Number(installments) !== r.installments}
    >
      {approve && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={td("d_amount")} required error={error("amount")}>
              <MoneyInput value={amount} onValueChange={(v) => { setAmount(v); clear("amount"); }} />
            </Field>
            {r.type === "prestamo" && (
              <Field label={td("d_installments")} required error={error("installments")}>
                <Input type="number" min="1" max="60" step="1" value={installments} onChange={(e) => { setInstallments(e.target.value); clear("installments"); }} />
              </Field>
            )}
          </div>
          <Field label={td("d_start")}>
            <Select value={String(start)} onValueChange={(v) => setStart(Number(v))}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periods.map((p, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {periodLabel(lang, p, tp("quincena_1"), tp("quincena_2"))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {planOk && (
            <div className="text-sm">
              <p className="text-foreground">
                {td("l_deduct")}: {td(n === 1 ? "each_once" : "each_many", { each: formatCents(Math.floor(total / n)), n })}.{" "}
                {r.kind === "employee" && review.baseCents > 0 && td("plan_pct", { pct: Math.round((each * 1000) / review.baseCents) / 10 })}
              </p>
              {warning && <p className="font-medium text-destructive">{warning}</p>}
            </div>
          )}
        </>
      )}
      <Field label={td("d_note")} hint={approve ? td("d_note_hint") : undefined} required={!approve} error={error("note")}>
        <Textarea rows={3} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); clear("note"); }} />
      </Field>
    </FormDialog>
  );
}
