"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ChevronRight, Lock, Palmtree, Plus } from "lucide-react";

import type { PayrollEmployee } from "@/types/planilla";
import type { VacationSummary } from "@/services/vacations";
import { vacationByQuincena, type VacationDay } from "@/lib/planilla/vacations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { formatCents } from "@/lib/planilla/payroll-period";
import { formatDateCompact, monthShort } from "@/lib/planilla/format";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { createLeaveAction, deleteLeaveAction, getVacationSummaryAction, previewLeaveAction } from "./actions";
import { FormDialog, Field } from "./form-dialog";

/** «1–15 01/2027» para la quincena «2027-1-1». */
const qLabel = (key: string) => {
  const [y, m, h] = key.split("-");
  return `${h === "1" ? "1–15" : "16–fin"} ${m.padStart(2, "0")}/${y}`;
};

/** Cómo queda en la planilla: en qué quincena se paga y cuántos días se restan del sueldo en cada una. */
function planLines(detail: VacationDay[], paidUpfront: boolean, tv: (k: keyof typeof strings.planilla, vars?: Record<string, string | number>) => string, payout = false): string[] {
  const byQ = vacationByQuincena([{ fromDate: "", toDate: "", inOpening: false, detail, paidUpfront, payout }]);
  return [...byQ].map(([k, v]) =>
    payout
      ? tv("vac_q_payout", { q: qLabel(k), n: v.paidDays, amount: formatCents(v.cents) })
      : tv(v.cents > 0 ? "vac_q_paid" : "vac_q_days", { q: qLabel(k), n: v.days, amount: formatCents(v.cents) }),
  );
}

/**
 * Vacaciones en el bloque de Prestaciones (Carlos, 15 dic): una línea con los días por gozar y lo que va acumulando;
 * al abrirla, de qué período son, el período en curso, el historial (fijo: la papelera solo mientras su quincena no
 * esté pagada) y «Registrar vacaciones», la única acción que se hace desde aquí.
 */
/** `totalCents`: lo que suma Vacaciones en el total del bloque (por pagar + lo que va acumulando), para que cuadre. */
export function VacationsRow({ employee, totalCents }: { employee: PayrollEmployee; totalCents: number | null }) {
  const { lang } = useLang();
  const tv = (k: keyof typeof strings.planilla, vars?: Record<string, string | number>) => {
    let s = t(lang, strings.planilla[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
    return s;
  };
  const [data, setData] = React.useState<VacationSummary | null>(null);
  const [open, setOpen] = React.useState(false);
  const [registering, setRegistering] = React.useState(false);

  const load = React.useCallback(() => {
    void getVacationSummaryAction(employee.id)
      .then(setData)
      .catch(() => toast.error(tv("vac_load_error")));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tv cambia con el idioma; no hace falta recargar.
  }, [employee.id]);
  React.useEffect(load, [load]);

  async function remove(id: string) {
    const r = await deleteLeaveAction(id);
    if (!r.ok) return void toast.error(r.error);
    toast.success(tv("vac_deleted"));
    load();
  }

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = data?.leaves.filter((l) => !l.inOpening && l.toDate >= today).sort((x, y) => x.fromDate.localeCompare(y.fromDate))[0];
  const days = (n: number) => tv(n === 1 ? "vac_days_one" : "vac_days", { n });
  // Fechas que no se parten al final de la línea («8-» arriba y «Ene-27» abajo): guiones que no cortan.
  const nb = (d: string) => d.replace(/-/g, "\u2011");
  const notes = data
    ? [
        data.nextDue ? tv("vac_next", { date: nb(formatDateCompact(lang, data.nextDue)) }) : null,
        upcoming
          ? tv("vac_upcoming", {
              from: nb(formatDateCompact(lang, upcoming.fromDate)),
              to: nb(formatDateCompact(lang, upcoming.toDate)),
              amount: formatCents(upcoming.detail.reduce((sum, x) => sum + x.c, 0)),
            })
          : null,
      ].filter(Boolean)
    : [];

  // «Jun-26 – May-27»: del mes en que se cumple al mes antes del siguiente (el año en que se gozan esos días).
  const monthYear = (iso: string) => `${monthShort(lang, Number(iso.slice(5, 7)))}-${iso.slice(2, 4)}`;
  const periodRange = (due: string) => {
    const end = new Date(Date.UTC(Number(due.slice(0, 4)) + 1, Number(due.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10);
    return `${monthYear(due)} – ${monthYear(end)}`;
  };
  const leaveLine = (id: string, n: number) => {
    const l = data?.leaves.find((x) => x.id === id);
    if (!l) return null;
    const total = l.payout ? l.detail.length : Math.round((Date.parse(l.toDate) - Date.parse(l.fromDate)) / 86_400_000) + 1;
    const value = l.detail.reduce((sum, x) => sum + x.c, 0);
    const how = l.inOpening ? tv("vac_how_before") : l.payout ? tv("vac_how_payout") : l.paidUpfront ? tv("vac_how_upfront") : tv("vac_how_each");
    return (
      <li key={`${id}-${n}`} className="flex items-center gap-2">
        <Palmtree className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="text-foreground">
            {l.payout ? formatDateCompact(lang, l.fromDate) : `${formatDateCompact(lang, l.fromDate)} – ${formatDateCompact(lang, l.toDate)}`} ·{" "}
            {n === total ? days(n) : tv("vac_part", { n, total })}
            {value > 0 && n === total && ` · ${formatCents(value)}`}
          </span>
          <span className="text-muted-foreground"> · {how}</span>
        </span>
        {l.locked ? (
          <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label={tv("vac_locked")} />
        ) : (
          <ConfirmButton iconOnly label={tv("vac_delete")} confirmLabel={tv("vac_delete_confirm")} onConfirm={() => void remove(l.id)} />
        )}
      </li>
    );
  };

  return (
    <li className="flex flex-col gap-2 py-2 last:pb-0">
      <button type="button" className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex min-w-0 items-start gap-1">
          <ChevronRight className={`mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
          <span className="min-w-0">
            <span className="block text-foreground">{tv("vac_row_title")}</span>
            {/* Cada dato entero en su línea si no cabe (no «8-» arriba y «Ene-27» abajo, Carlos 16 dic). */}
            {notes.length > 0 && (
              <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground">
                {notes.map((n, k) => (
                  <span key={k}>
                    {k > 0 && "· "}
                    {n}
                  </span>
                ))}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-medium tabular-nums text-foreground">{totalCents == null ? "—" : formatCents(totalCents)}</span>
          {data && (
            <span className="block text-xs text-muted-foreground tabular-nums">
              {tv("vac_to_take", { d: days(data.daysLeft) })}
              {data.accruing && ` · ${tv("vac_accruing_days", { n: data.accruing.days })}`}
            </span>
          )}
        </span>
      </button>

      {open && data && (
        <div className="ml-5 flex flex-col gap-3 rounded-lg bg-muted/40 px-3 py-2.5 text-xs">
          {[...data.byPeriod].reverse().map((p) => (
            <div key={p.due} className="flex flex-col gap-1.5">
              <p className="font-medium text-foreground">
                {tv("vac_period_head", { range: periodRange(p.due) })} · {days(p.daysLeft)} {tv("vac_left")}
                {p.centsLeft > 0 && ` · ${formatCents(p.centsLeft)}`}
              </p>
              {p.uses.length === 0 ? (
                <p className="text-muted-foreground">{tv("vac_none_taken")}</p>
              ) : (
                <ul className="flex flex-col gap-1">{p.uses.map((u) => leaveLine(u.leaveId, u.days))}</ul>
              )}
            </div>
          ))}
          {data.extra.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="font-medium text-warning">{tv("vac_advance_head")}</p>
              <ul className="flex flex-col gap-1">{data.extra.map((u) => leaveLine(u.leaveId, u.days))}</ul>
            </div>
          )}
          {data.accruing && data.nextDue && (
            <p className="text-foreground">
              {tv("vac_accruing_line", { range: periodRange(data.nextDue), amount: formatCents(data.accruing.cents), n: data.accruing.days })}
            </p>
          )}
          <Button type="button" size="sm" variant="outline" className="h-8 self-start" onClick={() => setRegistering(true)}>
            <Plus className="size-3.5" />
            {tv("vac_register")}
          </Button>
        </div>
      )}
      {registering && (
        <LeaveDialog
          employee={employee}
          onOpenChange={setRegistering}
          onSaved={() => {
            setRegistering(false);
            load();
          }}
        />
      )}
    </li>
  );
}

function LeaveDialog({ employee, onOpenChange, onSaved }: { employee: PayrollEmployee; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const { lang } = useLang();
  const tv = (k: keyof typeof strings.planilla, vars?: Record<string, string | number>) => {
    let s = t(lang, strings.planilla[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
    return s;
  };
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [paidUpfront, setPaidUpfront] = React.useState(true);
  // Pagar días sin salir (liquidarlos): cuántos y en qué fecha (su quincena); no hay «hasta».
  const [payout, setPayout] = React.useState(false);
  const [payoutDays, setPayoutDays] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [preview, setPreview] = React.useState<VacationDay[]>([]);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"from" | "to" | "days">();
  const n = Number(payoutDays);
  const daysOk = Number.isInteger(n) && n >= 1 && n <= 30;
  const ready = payout ? !!from && daysOk : !!from && !!to && to >= from;

  React.useEffect(() => {
    if (!ready) return;
    let live = true;
    void previewLeaveAction(employee.id, from, payout ? from : to, payout ? n : undefined).then((d) => live && setPreview(d));
    return () => {
      live = false;
    };
  }, [employee.id, from, to, payout, n, ready]);
  const shown = ready ? preview : [];

  async function submit() {
    const ok = payout
      ? validate([["from", !from, tv("vac_need_pay_date")], ["days", !daysOk, tv("vac_need_days")]])
      : validate([["from", !from, tv("vac_need_dates")], ["to", !to || to < from, tv("vac_need_order")]]);
    if (!ok) return;
    setSaving(true);
    const r = await createLeaveAction({ employeeId: employee.id, fromDate: from, toDate: payout ? from : to, inOpening: false, paidUpfront, payoutDays: payout ? n : undefined, notes });
    setSaving(false);
    if (!r.ok) return void toast.error(r.error, { duration: 8000 });
    toast.success(tv("vac_saved"));
    onSaved();
  }

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={tv("vac_dialog_title", { name: employee.name })}
      description={tv("vac_dialog_desc")}
      onSubmit={submit}
      submitting={saving}
      submitLabel={tv("vac_save")}
      dirty={() => !!(from || to || notes || payoutDays)}
    >
      <label className="flex items-start gap-2 text-sm text-foreground">
        <input type="checkbox" className="mt-1" checked={payout} onChange={(e) => setPayout(e.target.checked)} />
        <span>
          {tv("vac_payout")}
          <span className="block text-xs text-muted-foreground">{tv("vac_payout_hint")}</span>
        </span>
      </label>
      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
        <Field label={payout ? tv("vac_pay_date") : tv("vac_from")} required error={error("from")}>
          <Input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              clear("from");
            }}
          />
        </Field>
        {payout ? (
          <Field label={tv("vac_payout_days")} required error={error("days")}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              value={payoutDays}
              onChange={(e) => {
                setPayoutDays(e.target.value);
                clear("days");
              }}
            />
          </Field>
        ) : (
          <Field label={tv("vac_to")} required error={error("to")}>
            <Input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                clear("to");
              }}
            />
          </Field>
        )}
      </div>
      {!payout && (
        <label className="flex items-start gap-2 text-sm text-foreground">
          <input type="checkbox" className="mt-1" checked={paidUpfront} onChange={(e) => setPaidUpfront(e.target.checked)} />
          <span>
            {tv("vac_upfront")}
            <span className="block text-xs text-muted-foreground">{tv("vac_upfront_hint")}</span>
          </span>
        </label>
      )}
      <Field label={tv("vac_notes")}>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {shown.length > 0 && (
        <div className="rounded-lg bg-muted/40 px-3 py-2.5 text-sm">
          <p className="font-medium text-foreground">
            {tv(shown.length === 1 ? "vac_days_one" : "vac_days", { n: shown.length })} · {formatCents(shown.reduce((s, x) => s + x.c, 0))}
          </p>
          <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
            {planLines(shown, paidUpfront, tv, payout).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">{tv("vac_preview_hint")}</p>
        </div>
      )}
    </FormDialog>
  );
}
