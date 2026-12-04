"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { BellRing, Eye, Inbox, Mail, Send } from "lucide-react";

import type { AppUser } from "@/types/usuarios";
import type { NotificationSetting, NotificationType } from "@/services/notifications";
import { NOTICE_RECIPIENTS } from "@/lib/notifications/recipients";
import { notificationModuleName, notificationTitle } from "@/lib/notifications/presentation";
import { Button } from "@/components/ui/button";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { saveNotificationSettingAction, saveNotificationTypeAction } from "./actions";
import { PAGE_CLASS, PageHeader, SectionHeader } from "@/components/shared/page-header";

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Qué hay de cada aviso: título, descripción y dónde se prueba. */
const CATALOG: Record<string, { title: keyof typeof strings.notificaciones; desc: keyof typeof strings.notificaciones; route: string }> = {
  almacen_resumen: { title: "almacen_title", desc: "almacen_desc", route: "/api/almacen/resumen-diario" },
};

/**
 * Settings → Notificaciones: cada aviso automático se prende o apaga, se
 * eligen los días y quién lo recibe ("automático" = admins y quien tiene
 * Compras). Se puede ver un ejemplo y mandar una prueba.
 */
export function NotificacionesClient({ settings, users, types }: { settings: NotificationSetting[]; users: AppUser[]; types: NotificationType[] }) {
  const { lang } = useLang();
  const tn = (k: keyof typeof strings.notificaciones) => t(lang, strings.notificaciones[k]);
  return (
    <div className={PAGE_CLASS}>
      <PageHeader title={tn("title")} subtitle={tn("subtitle")} />

      <SectionHeader title={tn("catalog_title")} />
      <p className="-mt-2 max-w-2xl text-sm text-muted-foreground">{tn("catalog_hint")}</p>
      <TypeCatalog
        types={types}
        tn={tn}
        // Los resúmenes por correo (el diario del Almacén) son un aviso más de su módulo: van en su grupo.
        extra={{
          almacen: settings
            .filter((s) => CATALOG[s.key])
            .map((s) => <NotificationCard key={s.key} setting={s} users={users} tn={tn} />),
        }}
      />
    </div>
  );
}

function NotificationCard({
  setting,
  users,
  tn,
}: {
  setting: NotificationSetting;
  users: AppUser[];
  tn: (k: keyof typeof strings.notificaciones) => string;
}) {
  const meta = CATALOG[setting.key];
  const [enabled, setEnabled] = React.useState(setting.enabled);
  const [days, setDays] = React.useState<number[]>(setting.days);
  const [mode, setMode] = React.useState<"auto" | "custom">(setting.recipients ? "custom" : "auto");
  const [picked, setPicked] = React.useState<string[]>(setting.recipients ?? []);
  const [saving, setSaving] = React.useState(false);
  const [sending, setSending] = React.useState(false);

  const autoEmails = users.filter((u) => u.role === "admin" || u.modules.includes("almacen_compras")).map((u) => u.email);
  const dirty =
    enabled !== setting.enabled ||
    days.join() !== setting.days.join() ||
    (mode === "auto" ? setting.recipients !== null : [...picked].sort().join() !== [...(setting.recipients ?? [])].sort().join() || setting.recipients === null);

  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort()));
  const togglePerson = (email: string) => setPicked((ps) => (ps.includes(email) ? ps.filter((x) => x !== email) : [...ps, email]));

  async function save() {
    if (mode === "custom" && picked.length === 0) return toast.error(tn("pick_someone"));
    setSaving(true);
    const res = await saveNotificationSettingAction(setting.key, { enabled, days, recipients: mode === "auto" ? null : picked });
    setSaving(false);
    if (res.ok) toast.success(tn("saved"));
    else toast.error(res.error);
  }

  async function sendTest() {
    setSending(true);
    try {
      const res = await fetch(`${meta.route}?enviar=1`);
      if (!res.ok) throw new Error(await res.text());
      const body = (await res.json()) as { enviado?: boolean; motivo?: string };
      if (body.enviado) toast.success(tn("test_sent"));
      else toast(body.motivo ?? tn("test_not_sent"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error", { duration: 8000 });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 px-3.5 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium">📦 {tn(meta.title)}</p>
          <p className="text-xs text-muted-foreground">{tn(meta.desc)}</p>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <Mail className={`size-3.5 ${enabled ? "text-primary" : "text-muted-foreground/40"}`} />
          {tn("ch_email")}
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">{tn("days")}</span>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => toggleDay(d)}
              className={`h-8 min-w-11 rounded-md border px-2 text-sm ${days.includes(d) ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-muted-foreground"}`}
            >
              {tn(`day_${d}` as keyof typeof strings.notificaciones)}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{tn("time_note")}</span>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">{tn("recipients")}</span>
        <SegmentedFilter
          value={mode}
          onChange={setMode}
          options={[
            { value: "auto", label: tn("recipients_auto") },
            { value: "custom", label: tn("recipients_custom") },
          ]}
        />
        {mode === "auto" ? (
          <p className="text-sm text-muted-foreground">
            {tn("recipients_auto_hint")} {autoEmails.join(", ")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {users.map((u) => (
              <li key={u.email}>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={picked.includes(u.email)} onChange={() => togglePerson(u.email)} />
                  <span className="font-medium">{u.fullName || u.email}</span>
                  {u.fullName && <span className="text-muted-foreground">{u.email}</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={`${meta.route}?ver=1`} target="_blank" rel="noreferrer">
              <Eye className="size-3.5" />
              {tn("preview")}
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={sendTest} disabled={sending}>
            <Send className="size-3.5" />
            {tn("send_test")}
          </Button>
        </div>
        <Button size="sm" onClick={save} disabled={saving || !dirty}>
          {saving ? tn("saving") : tn("save")}
        </Button>
      </div>
    </div>
  );
}

/** El catálogo: cada aviso con a quién le llega y por dónde (buzón, celular, correo), y su correo para verlo o probarlo. */
function TypeCatalog({
  types,
  tn,
  extra = {},
}: {
  types: NotificationType[];
  tn: (k: keyof typeof strings.notificaciones) => string;
  /** Filas que no son un tipo de aviso (el resumen diario del Almacén), al final de su módulo. */
  extra?: Record<string, React.ReactNode[]>;
}) {
  const { lang } = useLang();
  const [state, setState] = React.useState(() => Object.fromEntries(types.map((ty) => [ty.key, { email: ty.email, push: ty.defaultPush }])));
  const [busy, setBusy] = React.useState<string | null>(null);
  const modules = [...new Set([...types.map((ty) => ty.module), ...Object.keys(extra)])];

  async function toggle(key: string, patch: { email?: boolean; push?: boolean }) {
    const before = state[key];
    setState((s) => ({ ...s, [key]: { ...s[key], ...patch } }));
    const res = await saveNotificationTypeAction(key, { email: patch.email, defaultPush: patch.push });
    if (!res.ok) {
      setState((s) => ({ ...s, [key]: before }));
      toast.error(res.error);
    } else toast.success(tn("saved"));
  }

  async function test(key: string) {
    setBusy(key);
    try {
      const res = await fetch(`/api/notifications/preview?tipo=${encodeURIComponent(key)}&enviar=1`);
      const body = (await res.json()) as { ok: boolean; error?: string };
      if (body.ok) toast.success(tn("test_me_sent"));
      else toast.error(body.error ?? tn("test_not_sent"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      {modules.map((module) => (
        <section key={module} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{module === "admin" ? (lang === "es" ? "Administración" : "Admin") : notificationModuleName(lang, module)}</h2>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {types
              .filter((ty) => ty.module === module)
              .map((ty) => {
                const v = state[ty.key];
                const who = NOTICE_RECIPIENTS[ty.key];
                return (
                  <div key={ty.key} className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{notificationTitle(ty.key, ty.title)}</p>
                      <p className="text-xs text-muted-foreground">{ty.description}</p>
                      {who && (
                        <p className="mt-1 text-xs">
                          <span className="text-muted-foreground">{tn("who_gets")}</span> {lang === "es" ? who.es : who.en}
                        </p>
                      )}
                      {v.email && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button asChild variant="outline" size="sm">
                            <a href={`/api/notifications/preview?tipo=${encodeURIComponent(ty.key)}`} target="_blank" rel="noreferrer">
                              <Eye className="size-3.5" />
                              {tn("see_email")}
                            </a>
                          </Button>
                          <Button variant="outline" size="sm" disabled={busy === ty.key} onClick={() => void test(ty.key)}>
                            <Send className="size-3.5" />
                            {tn("test_me")}
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-row gap-3 text-xs text-muted-foreground sm:flex-col sm:gap-1.5">
                      <span className="flex items-center gap-1.5">
                        <input type="checkbox" checked disabled aria-label={tn("ch_inbox")} />
                        <Inbox className="size-3.5 text-primary" />
                        {tn("ch_inbox")}
                      </span>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={v.push} onChange={(e) => void toggle(ty.key, { push: e.target.checked })} />
                        <BellRing className={`size-3.5 ${v.push ? "text-primary" : "text-muted-foreground/40"}`} />
                        {tn("ch_push")}
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={v.email} onChange={(e) => void toggle(ty.key, { email: e.target.checked })} />
                        <Mail className={`size-3.5 ${v.email ? "text-primary" : "text-muted-foreground/40"}`} />
                        {tn("ch_email")}
                      </label>
                    </div>
                  </div>
                );
              })}
            {extra[module]}
          </div>
        </section>
      ))}
    </div>
  );
}
