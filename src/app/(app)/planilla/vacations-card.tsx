"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Palmtree } from "lucide-react";

import type { PayrollEmployee } from "@/types/planilla";
import type { VacationSummary } from "@/services/vacations";
import { vacationByQuincena, type VacationDay } from "@/lib/planilla/vacations";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { formatCents } from "@/lib/planilla/payroll-period";
import { formatDateCompact } from "@/lib/planilla/format";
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
function planLines(detail: VacationDay[], paidUpfront: boolean, tv: (k: keyof typeof strings.planilla, vars?: Record<string, string | number>) => string): string[] {
  const byQ = vacationByQuincena([{ fromDate: "", toDate: "", inOpening: false, detail, paidUpfront }]);
  return [...byQ].map(([k, v]) => tv(v.cents > 0 ? "vac_q_paid" : "vac_q_days", { q: qLabel(k), n: v.days, amount: formatCents(v.cents) }));
}

/**
 * Vacaciones por días en la ficha, como una línea más del bloque de Prestaciones (Carlos, 15 dic): los días y lo que
 * valen a la derecha; debajo, de qué período, cuándo cumple otros 30 días y las vacaciones ya registradas (con su X
 * para borrar). «Registrar vacaciones» está en el menú «···» del bloque: del–al; la app parte los días en las
 * quincenas que tocan (restan del sueldo y se pagan como vacación).
 */
export function VacationsRow({
  employee,
  registering,
  onRegisteringChange,
}: {
  employee: PayrollEmployee;
  registering: boolean;
  onRegisteringChange: (open: boolean) => void;
}) {
  const { lang } = useLang();
  const tv = (k: keyof typeof strings.planilla, vars?: Record<string, string | number>) => {
    let s = t(lang, strings.planilla[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
    return s;
  };
  const [data, setData] = React.useState<VacationSummary | null>(null);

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

  const notes = data
    ? [
        ...data.periods.map((p) => tv("vac_period_line", { n: p.days, date: formatDateCompact(lang, p.due), day: formatCents(p.dayCents) })),
        data.nextDue ? tv("vac_next", { date: formatDateCompact(lang, data.nextDue) }) : null,
      ].filter(Boolean)
    : [];

  return (
    <li className="flex flex-col gap-1.5 py-2 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-foreground">{tv("vac_title")}</p>
          {notes.length > 0 && <p className="text-xs text-muted-foreground">{notes.join(" · ")}</p>}
          {data && data.extraDays > 0 && <p className="text-xs text-warning">{tv("vac_extra", { n: data.extraDays })}</p>}
        </div>
        <p className="shrink-0 font-medium tabular-nums text-foreground">
          {data ? `${tv(data.daysLeft === 1 ? "vac_days_one" : "vac_days", { n: data.daysLeft })} · ${formatCents(data.centsLeft)}` : "—"}
        </p>
      </div>
      {data && data.leaves.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-lg bg-muted/40 px-3 py-2">
          {[...data.leaves].reverse().map((l) => {
            const value = l.detail.reduce((s, x) => s + x.c, 0);
            const days = Math.round((Date.parse(l.toDate) - Date.parse(l.fromDate)) / 86_400_000) + 1;
            return (
              <li key={l.id} className="flex items-start gap-2 text-xs">
                <Palmtree className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-foreground">
                    {formatDateCompact(lang, l.fromDate)} – {formatDateCompact(lang, l.toDate)} · {tv(days === 1 ? "vac_days_one" : "vac_days", { n: days })}
                    {!l.inOpening && ` · ${formatCents(value)}`}
                  </p>
                  <p className="text-muted-foreground">
                    {l.inOpening ? tv("vac_hist") : planLines(l.detail, l.paidUpfront, tv).join(" · ")}
                    {l.notes ? ` · ${l.notes}` : ""}
                  </p>
                </div>
                <ConfirmButton iconOnly label={tv("vac_delete")} confirmLabel={tv("vac_delete_confirm")} onConfirm={() => void remove(l.id)} />
              </li>
            );
          })}
        </ul>
      )}
      {registering && (
        <LeaveDialog
          employee={employee}
          onOpenChange={onRegisteringChange}
          onSaved={() => {
            onRegisteringChange(false);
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
  const [notes, setNotes] = React.useState("");
  const [preview, setPreview] = React.useState<VacationDay[]>([]);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"from" | "to">();

  React.useEffect(() => {
    if (!from || !to || to < from) return;
    let live = true;
    void previewLeaveAction(employee.id, from, to).then((d) => live && setPreview(d));
    return () => {
      live = false;
    };
  }, [employee.id, from, to]);
  const shown = from && to && to >= from ? preview : [];

  async function submit() {
    if (!validate([["from", !from, tv("vac_need_dates")], ["to", !to || to < from, tv("vac_need_order")]])) return;
    setSaving(true);
    const r = await createLeaveAction({ employeeId: employee.id, fromDate: from, toDate: to, inOpening: false, paidUpfront, notes });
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
      dirty={() => !!(from || to || notes)}
    >
      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
        <Field label={tv("vac_from")} required error={error("from")}>
          <Input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              clear("from");
            }}
          />
        </Field>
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
      </div>
      <label className="flex items-start gap-2 text-sm text-foreground">
        <input type="checkbox" className="mt-1" checked={paidUpfront} onChange={(e) => setPaidUpfront(e.target.checked)} />
        <span>
          {tv("vac_upfront")}
          <span className="block text-xs text-muted-foreground">{tv("vac_upfront_hint")}</span>
        </span>
      </label>
      <Field label={tv("vac_notes")}>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {shown.length > 0 && (
        <div className="rounded-lg bg-muted/40 px-3 py-2.5 text-sm">
          <p className="font-medium text-foreground">
            {tv(shown.length === 1 ? "vac_days_one" : "vac_days", { n: shown.length })} · {formatCents(shown.reduce((s, x) => s + x.c, 0))}
          </p>
          <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
            {planLines(shown, paidUpfront, tv).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">{tv("vac_preview_hint")}</p>
        </div>
      )}
    </FormDialog>
  );
}
