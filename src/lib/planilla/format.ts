import type { Lang } from "@/lib/i18n";
import { MONTHS_ES, MONTHS_EN } from "@/lib/planilla/payroll-period";

/** Nombre corto del mes (1-12), 3 letras, en el idioma dado. */
export function monthShort(lang: Lang, month1to12: number): string {
  return (lang === "en" ? MONTHS_EN : MONTHS_ES)[month1to12 - 1]?.slice(0, 3) ?? "";
}

/**
 * Fecha `YYYY-MM-DD` en formato COMPACTO: "8-Ene-25" (ES) / "8-Jan-25"
 * (EN). Día sin cero a la izquierda, mes en 3 letras, año en 2 dígitos.
 * Se arma manualmente (sin `toLocaleDateString`) para evitar desajustes
 * de hidratación servidor/cliente, igual que el resto del formateo aquí.
 */
export function formatDateCompact(lang: Lang, iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return `${day}-${monthShort(lang, month)}-${String(year).slice(-2).padStart(2, "0")}`;
}

/**
 * Fecha y hora de un momento (timestamp ISO) en el formato de la app: "27-Nov-26, 1:09 p. m." (hora de Panamá).
 * Para historiales y «Empezó / Terminó»; la fecha sola va con formatDateCompact.
 */
export function formatDateTimeCompact(lang: Lang, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.toLocaleDateString("en-CA", { timeZone: "America/Panama" }); // YYYY-MM-DD
  const time = d.toLocaleTimeString(lang === "en" ? "en-US" : "es-PA", { hour: "numeric", minute: "2-digit", timeZone: "America/Panama" });
  return `${formatDateCompact(lang, day)}, ${time}`;
}

/**
 * Fecha `YYYY-MM-DD` para mostrar. Una sola forma en toda la app (UI-RULES): la compacta, "5-Sep-26".
 * Antes salía "5 sep 2026" en las fichas y "5-Sep-26" en las listas; se dejó este nombre para no tocar
 * cada pantalla, pero ya no depende del idioma del navegador (toLocaleDateString).
 */
export function formatDate(lang: Lang, iso: string): string {
  return formatDateCompact(lang, iso);
}

/** "sep 2026" / "Sep 2026" a partir de un ISO date. */
export function monthYear(lang: Lang, iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  return `${monthShort(lang, month)} ${year}`;
}

/** Etiqueta de quincena: "Septiembre 2026 · 1ra Quincena". */
export function periodLabel(lang: Lang, p: { year: number; month: number; half: 1 | 2 }, quincena1: string, quincena2: string): string {
  const m = (lang === "en" ? MONTHS_EN : MONTHS_ES)[p.month - 1] ?? "";
  return `${m} ${p.year} · ${p.half === 1 ? quincena1 : quincena2}`;
}

/** Formato contable: negativos entre paréntesis. */
export function fmtSigned(cents: number, formatCents: (c: number) => string): string {
  return cents < 0 ? `(${formatCents(Math.abs(cents))})` : formatCents(cents);
}

/** Quincena abreviada: "Nov 2026 · 2Q". */
export function shortPeriodLabel(lang: Lang, p: { year: number; month: number; half: 1 | 2 }): string {
  return `${monthShort(lang, p.month)} ${p.year} · ${p.half}Q`;
}
