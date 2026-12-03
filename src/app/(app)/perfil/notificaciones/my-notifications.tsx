"use client";

import * as React from "react";
import { BellRing, Mail, Smartphone } from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { PushControls } from "../../settings/notificaciones/push-controls";
import type { NotificationType, UserPushPreference } from "@/services/notifications";
import { saveMyPushPreferencesAction } from "./actions";
import { notificationModuleName, notificationTitle } from "@/lib/notifications/presentation";
import { useLang } from "@/context/language-context";


export function MyNotifications({
  types,
  preferences,
  deviceCount,
  locked,
}: {
  types: NotificationType[];
  preferences: UserPushPreference[];
  deviceCount: number;
  /** El equipo (no admin): sus avisos son obligatorios, todos llegan como push y no se pueden apagar. */
  locked: boolean;
}) {
  const { lang } = useLang();
  type Pick = { push: boolean; email: boolean };
  const initial = React.useMemo(
    () =>
      Object.fromEntries(
        types.map((type) => {
          const mine = preferences.find((preference) => preference.typeKey === type.key);
          return [type.key, { push: locked || (mine?.pushEnabled ?? type.defaultPush), email: type.email && (mine?.emailEnabled ?? true) }];
        }),
      ) as Record<string, Pick>,
    [types, preferences, locked],
  );
  const [values, setValues] = React.useState<Record<string, Pick>>(initial);
  const [savedValues, setSavedValues] = React.useState<Record<string, Pick>>(initial);
  const [saving, setSaving] = React.useState(false);
  const groups = [...new Set(types.map((type) => type.module))];
  const dirty = types.some((type) => values[type.key]?.push !== savedValues[type.key]?.push || values[type.key]?.email !== savedValues[type.key]?.email);
  const set = (key: string, patch: Partial<Pick>) => setValues((current) => ({ ...current, [key]: { ...current[key], ...patch } }));

  async function save() {
    setSaving(true);
    const result = await saveMyPushPreferencesAction(
      Object.fromEntries(types.map((type) => [type.key, { push: locked ? undefined : values[type.key].push, email: type.email ? values[type.key].email : undefined }])),
    );
    setSaving(false);
    if (!result.ok) return toast.error(result.error);
    setSavedValues({ ...values });
    toast.success("Preferencias guardadas");
  }

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Mis notificaciones"
        subtitle={
          locked
            ? "Estos son los avisos de tu trabajo. Siempre te llegan al buzón y al celular (activa las notificaciones en este dispositivo). Los que tienen correo, puedes apagarlos."
            : "Elige cuáles avisos también quieres recibir en el celular y cuáles por correo. El buzón de Ebony siempre permanece activo."
        }
      />
      <PushControls />
      <div className="flex max-w-2xl items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-sm">
        <Smartphone className="size-4 text-primary" />
        {deviceCount ? `${deviceCount} dispositivo${deviceCount === 1 ? "" : "s"} registrado${deviceCount === 1 ? "" : "s"}` : "Todavía no tienes dispositivos registrados"}
      </div>
      <div className="flex max-w-2xl flex-col gap-5">
        {groups.map((module) => (
          <section key={module} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">{notificationModuleName(lang, module)}</h2>
            <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {types.filter((type) => type.module === module).map((type) => (
                <div key={type.key} className="flex items-start gap-3 px-3.5 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{notificationTitle(type.key, type.title)}</span>
                    <span className="block text-xs text-muted-foreground">{type.description}</span>
                  </span>
                  <span className="flex shrink-0 flex-col gap-1.5 text-xs text-muted-foreground">
                    <label className={`flex items-center gap-1.5 ${locked ? "" : "cursor-pointer"}`}>
                      <input type="checkbox" disabled={locked} checked={Boolean(values[type.key]?.push)} onChange={(event) => set(type.key, { push: event.target.checked })} />
                      <BellRing className={`size-3.5 ${values[type.key]?.push ? "text-primary" : "text-muted-foreground/40"}`} />
                      Celular
                    </label>
                    {type.email && (
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={Boolean(values[type.key]?.email)} onChange={(event) => set(type.key, { email: event.target.checked })} />
                        <Mail className={`size-3.5 ${values[type.key]?.email ? "text-primary" : "text-muted-foreground/40"}`} />
                        Correo
                      </label>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))}
        {(!locked || types.some((type) => type.email)) && (
          <Button className="self-end" onClick={() => void save()} disabled={saving || !dirty}>
            {saving ? "Guardando…" : "Guardar preferencias"}
          </Button>
        )}
      </div>
    </div>
  );
}
