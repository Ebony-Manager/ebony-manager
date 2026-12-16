"use client";

import * as React from "react";
import { ChevronDown, Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCents } from "@/lib/planilla/payroll-period";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface LoanCardInstallment {
  key: string;
  /** «Dic 2026 · 2da» (empleado) o «15-Dic-26» (contratista). */
  label: string;
  amountCents: number;
  paid: boolean;
}

/**
 * La tarjeta de un préstamo o descuento, igual para empleados y contratistas, en su ficha y en Pagos. Arriba el tipo,
 * el monto y su estado (cápsula); el avance; tres cifras (saldo, próxima cuota, cuándo termina) y, plegables, las
 * cuotas con su cápsula (pagada / próxima / pendiente) y «Ajustar». Solo dibuja: los datos y las acciones los pone
 * quien la usa (`actions`: los íconos de editar / perdonar / eliminar).
 */
export function LoanCard({
  title,
  amountCents,
  subtitle,
  extra,
  notes,
  cancelled,
  installments,
  actions,
  onAdjust,
  defaultOpen = false,
  compact = false,
}: {
  title: string;
  amountCents: number;
  /** «Solicitado 21-Oct-26» y lo que el tipo agregue (cuota variable…). */
  subtitle: React.ReactNode;
  /** Una línea más bajo el título (intereses). */
  extra?: React.ReactNode;
  notes?: string | null;
  cancelled: boolean;
  /** En orden; la primera sin pagar es la próxima. */
  installments: LoanCardInstallment[];
  actions?: React.ReactNode;
  /** Ajustar una cuota sin pagar (no se ofrece si está perdonado). */
  onAdjust?: (key: string) => void;
  defaultOpen?: boolean;
  /** En la fila desplegada de Pagos: la fila ya muestra avance, saldo y próxima cuota, así que solo van las cuotas, abiertas. */
  compact?: boolean;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const [openState, setOpen] = React.useState(defaultOpen);
  const open = compact || openState;
  const pending = installments.filter((i) => !i.paid);
  const paidCount = installments.length - pending.length;
  const next = cancelled ? undefined : pending[0];
  const done = !cancelled && installments.length > 0 && pending.length === 0;
  const balance = cancelled
    ? 0
    : pending.reduce((s, i) => s + i.amountCents, 0);
  const progress =
    installments.length > 0
      ? Math.round((paidCount / installments.length) * 100)
      : 0;

  // En la fila abierta de Pagos la fila ya dice quién, el tipo, el monto, el saldo y la próxima cuota: aquí va plano
  // (sin tarjeta dentro de la fila, Carlos 16 dic), con lo que falta —cuándo se pidió, notas, acciones— y las cuotas.
  if (compact) {
    return (
      <div className={cn("flex flex-col gap-2 text-xs", (cancelled || done) && "opacity-80")}>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-muted-foreground">
            {subtitle}
            {notes && <> · {notes}</>}
            {extra && <> · {extra}</>}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {cancelled && <StatusBadge status="loan_forgiven">{tt("lc_forgiven")}</StatusBadge>}
            {done && <StatusBadge status="closing_paid">{tt("lc_paid")}</StatusBadge>}
            {actions && <div className="flex items-center gap-0.5">{actions}</div>}
          </div>
        </div>
        {installments.length > 0 && <InstallmentList installments={installments} next={next} cancelled={cancelled} onAdjust={onAdjust} tt={tt} />}
      </div>
    );
  }

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border bg-card p-3 text-xs",
        (cancelled || done) && "opacity-80",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {title} · <span className="tabular-nums">{formatCents(amountCents)}</span>
          </p>
          <p className="mt-0.5 text-muted-foreground">
            {subtitle}
            {notes && <> · {notes}</>}
          </p>
          {extra && <p className="mt-0.5 text-muted-foreground">{extra}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {cancelled && <StatusBadge status="loan_forgiven">{tt("lc_forgiven")}</StatusBadge>}
          {done && <StatusBadge status="closing_paid">{tt("lc_paid")}</StatusBadge>}
          {!compact && !cancelled && !done && (
            <div className="text-right">
              <p className="text-muted-foreground">{tt("lc_balance")}</p>
              <p className="text-sm font-semibold tabular-nums text-foreground">{formatCents(balance)}</p>
            </div>
          )}
          {actions && <div className="flex items-center gap-0.5">{actions}</div>}
        </div>
      </div>

      {!compact && installments.length > 1 && !cancelled && !done && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="h-1.5 min-w-32 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-walnut" style={{ width: `${progress}%` }} />
          </div>
          <span className="tabular-nums text-muted-foreground">
            {paidCount} {tt("loan_of")} {installments.length}
            {next && (
              <>
                {" · "}
                {tt("lc_next")}: <span className="text-foreground">{next.label} · {formatCents(next.amountCents)}</span>
              </>
            )}
          </span>
        </div>
      )}


      {installments.length > 0 && (
        <div className={compact ? undefined : "border-t border-border pt-2"}>
          {!compact && (
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 rounded-md py-1 font-medium text-foreground hover:bg-muted/40"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
            >
              {tt("lc_installments")} ({installments.length})
              <ChevronDown
                className={cn(
                  "size-3.5 text-muted-foreground transition-transform",
                  open ? "rotate-180" : "",
                )}
              />
            </button>
          )}
          {open && <InstallmentList installments={installments} next={next} cancelled={cancelled} onAdjust={onAdjust} tt={tt} />}
        </div>
      )}
    </article>
  );
}

function InstallmentList({
  installments,
  next,
  cancelled,
  onAdjust,
  tt,
}: {
  installments: LoanCardInstallment[];
  next: LoanCardInstallment | undefined;
  cancelled: boolean;
  onAdjust?: (key: string) => void;
  tt: (k: keyof typeof strings.planilla) => string;
}) {
  return (
    <ul className="mt-1 flex flex-col divide-y divide-border">
      {installments.map((i, n) => (
        <li
          key={i.key}
          className="flex min-h-9 items-center gap-2 py-1"
        >
          <span className="w-5 shrink-0 tabular-nums text-muted-foreground">
            {n + 1}.
          </span>
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              i.paid ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {i.label}
          </span>
          <span className="tabular-nums text-foreground">
            {formatCents(i.amountCents)}
          </span>
          <span className="w-24 shrink-0 text-right">
            {i.paid ? (
              <StatusBadge status="closing_paid">
                {tt("loan_installment_paid_badge")}
              </StatusBadge>
            ) : cancelled ? null : i === next ? (
              <StatusBadge status="loan_next">
                {tt("lc_inst_next")}
              </StatusBadge>
            ) : (
              <StatusBadge status="loan_pending">
                {tt("lc_inst_pending")}
              </StatusBadge>
            )}
          </span>
          <span className="w-7 shrink-0">
            {!i.paid && !cancelled && onAdjust && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-foreground"
                title={tt("loan_installment_adjust")}
                aria-label={tt("loan_installment_adjust")}
                onClick={() => onAdjust(i.key)}
              >
                <Pencil className="size-3.5" />
              </Button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
