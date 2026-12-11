"use client";

import { CalendarDays } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { useLang } from "@/context/language-context";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { t, strings } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { cn } from "@/lib/utils";

/**
 * Fecha límite: la misma pieza en toda la app (UI-RULES §«Cada concepto, una pieza»; Carlos, 11 dic).
 *  - con tiempo: «11-Dic-26 · en 3 días»;
 *  - hoy o mañana: cápsula amarilla «Se entrega hoy» / «Se devuelve mañana»;
 *  - pasada y sin terminar: cápsula roja «Atrasado · 2 días» / «Atrasada · 2 días» (concuerda con lo que es);
 *  - ya terminado (`done`): la fecha sola.
 */

/** Masculino (un trabajo, un ítem) o femenino (una entrega, una herramienta, una inspección): «Atrasado» / «Atrasada». */
export type DueGender = "m" | "f";
/** Lo que pasa ese día, para la cápsula amarilla: «Se entrega hoy», «Se devuelve hoy». */
export type DueVerb = "entrega" | "devuelve";

/** Días que faltan para la fecha (hora de Panamá): 0 = hoy, negativo = ya pasó. */
export const daysUntil = (dueDate: string) =>
  Math.round((Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${todayInPanama()}T00:00:00Z`)) / 86_400_000);

/** «Atrasada · 3 días» (o con su propia palabra: «Entrega atrasada · 3 días»). */
export function OverdueBadge({ dueDate, gender = "m", label }: { dueDate: string; gender?: DueGender; label?: string }) {
  const { lang } = useLang();
  const c = strings.common;
  const n = Math.max(1, -daysUntil(dueDate));
  const word = label ?? t(lang, gender === "f" ? c.overdue_f : c.overdue_m);
  return <StatusBadge status="work_atrasado">{`${word} · ${n === 1 ? t(lang, c.days_1) : t(lang, c.days_n).replace("{n}", String(n))}`}</StatusBadge>;
}

export function DueDate({
  dueDate,
  done = false,
  gender = "m",
  verb = "entrega",
  overdueLabel,
  className,
}: {
  dueDate: string;
  /** Ya se entregó / devolvió / terminó: solo la fecha. */
  done?: boolean;
  gender?: DueGender;
  verb?: DueVerb;
  /** Palabra propia para lo atrasado (ej. «Entrega atrasada»). */
  overdueLabel?: string;
  className?: string;
}) {
  const { lang } = useLang();
  const c = strings.common;
  const n = daysUntil(dueDate);
  if (!done && n < 0) return <OverdueBadge dueDate={dueDate} gender={gender} label={overdueLabel} />;
  if (!done && n <= 1) {
    const key = n <= 0 ? (verb === "devuelve" ? c.due_today_devuelve : c.due_today_entrega) : verb === "devuelve" ? c.due_tomorrow_devuelve : c.due_tomorrow_entrega;
    return <StatusBadge status="work_vence_pronto">{t(lang, key)}</StatusBadge>;
  }
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap", className)}>
      <CalendarDays className="size-3.5" />
      {formatDateCompact(lang, dueDate)}
      {!done && <span className="font-medium text-foreground">{`· ${t(lang, c.due_in_n).replace("{n}", String(n))}`}</span>}
    </span>
  );
}
