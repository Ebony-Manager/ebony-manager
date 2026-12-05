"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Cake, CalendarCheck, CircleAlert, CircleCheck, RefreshCw, Search, Trash2, Truck } from "lucide-react";

import type { CalendarSettings, OldBirthday } from "@/lib/google/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { FormSection } from "@/components/shared/form-section";
import { PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { deleteOldBirthdaysAction, findOldBirthdaysAction, setupCalendarAction, syncCalendarAction } from "./actions";

type K = keyof typeof strings.calendario;

/**
 * Settings → Calendario: la cuenta de Google de Ebony, los dos calendarios que escribe la app (entregas de
 * proveedores y cumpleaños), sincronizar ahora y borrar los cumpleaños viejos que creaba Jotform.
 */
export function CalendarioClient({
  settings,
  check,
  counts,
}: {
  settings: CalendarSettings;
  check: { ok: boolean; detail: string } | null;
  counts: { entregas: number; cumples: number };
}) {
  const { lang } = useLang();
  const tc = (k: K, vars?: Record<string, string | number>) => {
    let s = t(lang, strings.calendario[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
    return s;
  };
  // La cuenta dueña del calendario de Ebony es la de ventas (Carlos, 5 dic).
  const [owner, setOwner] = React.useState(settings.owner ?? "ventas@ebonypanama.com");
  const [busy, setBusy] = React.useState(false);
  const [old, setOld] = React.useState<OldBirthday[] | null>(null);

  const summary = (r: { created: number; updated: number; deleted: number } | null) =>
    r ? tc("synced", { c: r.created, u: r.updated, d: r.deleted }) : tc("not_ready");

  async function setup() {
    setBusy(true);
    const res = await setupCalendarAction(owner);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error, { duration: 10000 });
    toast.success(summary(res.data));
  }

  async function sync() {
    setBusy(true);
    const res = await syncCalendarAction();
    setBusy(false);
    if (!res.ok) return void toast.error(res.error, { duration: 10000 });
    toast.success(summary(res.data));
  }

  async function findOld() {
    setBusy(true);
    const res = await findOldBirthdaysAction();
    setBusy(false);
    if (!res.ok) return void toast.error(res.error, { duration: 10000 });
    setOld(res.data);
  }

  async function deleteOld() {
    if (!old?.length) return;
    setBusy(true);
    const res = await deleteOldBirthdaysAction(old.map((e) => ({ calendarId: e.calendarId, id: e.id })));
    setBusy(false);
    if (!res.ok) return void toast.error(res.error, { duration: 10000 });
    toast.success(tc("old_deleted", { n: res.data }));
    setOld([]);
  }

  return (
    <div className={PAGE_CLASS}>
      <PageHeader title={tc("title")} subtitle={tc("subtitle")} />

      <FormSection icon={CalendarCheck} title={tc("account_title")} note={tc("account_note")}>
        <div className="flex max-w-xl flex-col gap-3">
          <Field label={tc("account")}>
            <Input type="email" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="ventas@ebonypanama.com" />
          </Field>
          {check && (
            <p className={`flex items-center gap-1.5 text-sm ${check.ok ? "text-success" : "text-destructive"}`}>
              {check.ok ? <CircleCheck className="size-4" /> : <CircleAlert className="size-4" />}
              {check.detail}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !owner.trim()} onClick={() => void setup()}>
              {settings.deliveries && settings.owner === owner.trim().toLowerCase() ? tc("save") : tc("setup")}
            </Button>
            {settings.owner && (
              <Button variant="outline" disabled={busy} onClick={() => void sync()}>
                <RefreshCw className="size-3.5" />
                {tc("sync_now")}
              </Button>
            )}
          </div>
          {settings.owner && (
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <Truck className="size-4 text-primary" />
                {tc("cal_deliveries")} · {tc("n_events", { n: counts.entregas })}
              </li>
              <li className="flex items-center gap-2">
                <Cake className="size-4 text-primary" />
                {tc("cal_birthdays")} · {tc("n_events", { n: counts.cumples })}
              </li>
            </ul>
          )}
        </div>
      </FormSection>

      {settings.owner && (
        <FormSection icon={Trash2} title={tc("old_title")} note={tc("old_note")}>
          <div className="flex max-w-2xl flex-col gap-3">
            <Button variant="outline" className="self-start" disabled={busy} onClick={() => void findOld()}>
              <Search className="size-3.5" />
              {tc("old_find")}
            </Button>
            {old && old.length === 0 && <p className="text-sm text-muted-foreground">{tc("old_none")}</p>}
            {old && old.length > 0 && (
              <>
                <ul className="flex max-h-80 flex-col divide-y divide-border overflow-auto rounded-lg border border-border bg-card text-sm">
                  {old.map((e) => (
                    <li key={`${e.calendarId}|${e.id}`} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 truncate">{e.summary}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {e.date ?? ""} · {e.calendarName}
                      </span>
                    </li>
                  ))}
                </ul>
                <Button variant="destructive" className="self-start" disabled={busy} onClick={() => void deleteOld()}>
                  <Trash2 className="size-3.5" />
                  {tc("old_delete", { n: old.length })}
                </Button>
              </>
            )}
          </div>
        </FormSection>
      )}
    </div>
  );
}
