"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Palmtree, Plus } from "lucide-react";

import type { PayrollEmployee } from "@/types/planilla";
import type { VacationSummary } from "@/services/vacations";
import type { VacationDay } from "@/lib/planilla/vacations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { LoadingBlock } from "@/components/shared/loading-block";
import { formatCents } from "@/lib/planilla/payroll-period";
import { formatDateCompact } from "@/lib/planilla/format";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { createLeaveAction, deleteLeaveAction, getVacationSummaryAction, previewLeaveAction } from "./actions";
import { FormDialog, Field } from "./form-dialog";

/** Las quincenas que toca una vacación, con sus días y lo que se paga en cada una. */
function byQuincena(detail: VacationDay[]): { key: string; label: string; days: number; cents: number }[] {
  const m = new Map<string, { key: string; label: string; days: number; cents: number }>();
  for (const x of detail) {
    const half = Number(x.d.slice(8)) <= 15 ? 1 : 2;
    const key = `${x.d.slice(0, 7)}-${half}`;
    const cur = m.get(key) ?? { key, label: `${half === 1 ? "1–15" : "16–fin"} ${x.d.slice(5, 7)}/${x.d.slice(0, 4)}`, days: 0, cents: 0 };
    cur.days += 1;
    cur.cents += x.c;
    m.set(key, cur);
  }
  return [...m.values()];
}

/**
 * Vacaciones por días en la ficha: lo que tiene por gozar (de qué período y a qué valor), cuándo cumple otros 30 días,
 * el historial y «Registrar vacaciones»: del–al; la app parte los días en las quincenas que tocan (restan del sueldo y
 * se pagan como vacación).
 */
export function VacationsCard({ employee }: { employee: PayrollEmployee }) {
  const { lang } = useLang();
  const tv = (k: keyof typeof strings.planilla, vars?: Record<string, string | number>) => {
    let s = t(lang, strings.planilla[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
    return s;
  };
  const [data, setData] = React.useState<VacationSummary | null>(null);
  const [open, setOpen] = React.useState(false);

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

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <Palmtree className="size-4 text-muted-foreground" />
          {tv("vac_title")}
        </p>
        <Button size="sm" variant="outline" className="h-8" onClick={() => setOpen(true)} disabled={!data}>
          <Plus className="size-3.5" />
          {tv("vac_register")}
        </Button>
      </div>
      {!data ? (
        <LoadingBlock rows={2} />
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-2xl font-semibold tabular-nums text-foreground">{tv(data.daysLeft === 1 ? "vac_days_one" : "vac_days", { n: data.daysLeft })}</p>
            <p className="text-sm text-muted-foreground">{formatCents(data.centsLeft)}</p>
          </div>
          {data.periods.length > 0 && (
            <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
              {data.periods.map((p) => (
                <li key={p.due}>{tv("vac_period_line", { n: p.days, date: formatDateCompact(lang, p.due), day: formatCents(p.dayCents) })}</li>
              ))}
            </ul>
          )}
          {data.extraDays > 0 && <p className="text-xs text-warning">{tv("vac_extra", { n: data.extraDays })}</p>}
          {data.nextDue && <p className="text-xs text-muted-foreground">{tv("vac_next", { date: formatDateCompact(lang, data.nextDue) })}</p>}
          {data.leaves.length > 0 && (
            <ul className="flex flex-col divide-y divide-border border-t border-border">
              {[...data.leaves].reverse().map((l) => {
                const value = l.detail.reduce((s, x) => s + x.c, 0);
                const days = Math.round((Date.parse(l.toDate) - Date.parse(l.fromDate)) / 86_400_000) + 1;
                return (
                  <li key={l.id} className="flex items-start gap-2 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground">
                        {formatDateCompact(lang, l.fromDate)} – {formatDateCompact(lang, l.toDate)} · {tv(days === 1 ? "vac_days_one" : "vac_days", { n: days })}
                        {!l.inOpening && ` · ${formatCents(value)}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {l.inOpening
                          ? tv("vac_hist")
                          : byQuincena(l.detail)
                              .map((q) => tv("vac_in_q", { q: q.label, n: q.days, amount: formatCents(q.cents) }))
                              .join(" · ")}
                        {l.notes ? ` · ${l.notes}` : ""}
                      </p>
                    </div>
                    <ConfirmButton iconOnly label={tv("vac_delete")} confirmLabel={tv("vac_delete_confirm")} onConfirm={() => void remove(l.id)} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {open && data && (
        <LeaveDialog
          employee={employee}
          onOpenChange={setOpen}
          onSaved={() => {
            setOpen(false);
            load();
          }}
        />
      )}
    </div>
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
  const [inOpening, setInOpening] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [preview, setPreview] = React.useState<VacationDay[]>([]);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"from" | "to">();

  React.useEffect(() => {
    if (!from || !to || to < from || inOpening) return;
    let live = true;
    void previewLeaveAction(employee.id, from, to).then((d) => live && setPreview(d));
    return () => {
      live = false;
    };
  }, [employee.id, from, to, inOpening]);
  const shown = from && to && to >= from && !inOpening ? preview : [];

  async function submit() {
    if (!validate([["from", !from, tv("vac_need_dates")], ["to", !to || to < from, tv("vac_need_order")]])) return;
    setSaving(true);
    const r = await createLeaveAction({ employeeId: employee.id, fromDate: from, toDate: to, inOpening, notes });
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
        <input type="checkbox" className="mt-1" checked={inOpening} onChange={(e) => setInOpening(e.target.checked)} />
        <span>
          {tv("vac_in_opening")}
          <span className="block text-xs text-muted-foreground">{tv("vac_in_opening_hint")}</span>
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
            {byQuincena(shown).map((q) => (
              <li key={q.key}>{tv("vac_in_q", { q: q.label, n: q.days, amount: formatCents(q.cents) })}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">{tv("vac_preview_hint")}</p>
        </div>
      )}
    </FormDialog>
  );
}
