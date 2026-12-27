"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Banknote, CalendarDays, Check, ChevronLeft, CircleCheck, CircleX, Clock, Coins, LogOut } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { formatDate } from "@/lib/planilla/format";
import { formatCents } from "@/lib/planilla/payroll-period";
import { canAsk, MONEY_RULES, totalToDeduct, type MoneyCheck } from "@/lib/personal/money-rules";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { Field } from "@/components/shared/field";
import { EmptyState } from "@/components/shared/page-header";
import { StepPath } from "@/components/shared/step-path";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import type { MyMoney } from "@/services/money-app";
import { BottomTabs } from "../m/[token]/bottom-tabs";

type Key = keyof typeof strings.dinero;
type Type = "adelanto" | "prestamo";

export function useTd() {
  const { lang } = useLang();
  const td = React.useCallback(
    (k: Key, vars?: Record<string, string | number>) => Object.entries(vars ?? {}).reduce((s, [name, v]) => s.replace(`{${name}}`, String(v)), t(lang, strings.dinero[k])),
    [lang],
  );
  return { lang, td };
}

async function post(path: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return null;
    return ((await res.json().catch(() => null)) as { problem?: string } | null)?.problem ?? "error";
  } catch {
    return "error";
  }
}

const Screen = ({ children, tabs }: { children: React.ReactNode; tabs?: boolean }) => (
  <main
    className={`mx-auto flex min-h-dvh max-w-md flex-col gap-5 bg-background px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] text-foreground ${tabs ? "pb-[calc(env(safe-area-inset-bottom)+5rem)]" : "pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"}`}
  >
    {children}
  </main>
);

/**
 * Solicitudes de dinero de la persona: las reglas, pedir, y la respuesta. La misma pantalla desde Ponchar (`base`, con la
 * barra de abajo) y desde el enlace compartido (sin `base`, con «Salir»). Nunca muestra salario, saldo ni máximo.
 */
export function RequestsApp({ money, token, base }: { money: MyMoney; token: string | null; base?: string }) {
  const { lang, td } = useTd();
  const router = useRouter();
  const [asking, setAsking] = React.useState<Type | null>(null);

  if (asking)
    return (
      <Screen>
        <AskForm type={asking} token={token} onBack={() => setAsking(null)} />
      </Screen>
    );

  const contractor = money.kind === "contractor";
  // La que está en camino va arriba, con su recorrido; las demás, al final.
  const open = money.requests.filter((r) => r.status === "requested" || r.status === "approved");
  const waiting = open.some((r) => r.status === "requested");
  const past = money.requests.filter((r) => !open.includes(r));
  const steps = [
    { key: "review", label: td("step_review"), icon: Clock, color: "var(--warning)" },
    { key: "approved", label: td("step_approved"), icon: Check, color: "var(--primary)" },
    { key: "sent", label: td("step_sent"), icon: Banknote, color: "var(--success)" },
  ];

  return (
    <Screen tabs={!!base}>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{td("title")}</h1>
          <p className="text-sm text-muted-foreground">{money.name}</p>
        </div>
        {!base && (
          <Button
            variant="ghost"
            className="h-11 text-muted-foreground"
            onClick={async () => {
              await fetch("/api/m/dinero", { method: "DELETE" }).catch(() => undefined);
              router.refresh();
            }}
          >
            <LogOut className="size-4" />
            {td("leave")}
          </Button>
        )}
      </header>

      {open.map((r) => (
        <section key={r.id} className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <h2 className="text-sm font-medium text-muted-foreground">{td("current")}</h2>
          <p className="text-xl font-semibold tabular-nums">
            {td(r.type)} · {formatCents(r.amountCents)}
          </p>
          {/* Aprobada: el paso que falta es la transferencia. */}
          <StepPath steps={steps} current={r.status === "requested" ? 0 : 1} label={td("current")} compact className="justify-start" />
          {r.note && <p className="text-sm">{r.note}</p>}
          {r.status === "requested" && <p className="text-base font-medium">{td("no_waiting")}</p>}
        </section>
      ))}

      {/* Con una en espera no puede pedir nada más: solo ve la suya. */}
      {!waiting && (["adelanto", "prestamo"] as const).map((type) => {
        const ok = canAsk(money.checks[type]);
        const facts = [
          { icon: Coins, label: td("how_much"), text: td(contractor ? "how_much_contractor" : `how_much_${type}`) },
          { icon: CalendarDays, label: td("how_pay"), text: td(`how_pay_${type}`) },
          { icon: Banknote, label: td("cost"), text: td(`cost_${type}`) },
        ];
        return (
          <section key={type} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">{td(type)}</h2>
              <StatusBadge status={ok ? "money_rules_ok" : "money_rules_bad"}>{td(ok ? "can" : "cannot")}</StatusBadge>
            </div>
            <ul className="flex flex-col gap-2.5">
              {money.checks[type].map((c) => (
                <CheckRow key={c.rule} check={c} type={type} />
              ))}
            </ul>
            {/* Cuánto y cómo se paga, solo si puede pedir: si no, lo único que importa es qué le falta. */}
            {ok && <dl className="flex flex-col gap-2.5 border-t border-border pt-4">
              {facts.map(({ icon: Icon, label, text }) => (
                <div key={label} className="flex items-start gap-3">
                  <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                  <div>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-sm font-medium">{text}</dd>
                  </div>
                </div>
              ))}
            </dl>}
            {ok && (
              <Button className="h-12 text-base" onClick={() => setAsking(type)}>
                {td("ask")} {td(type).toLowerCase()}
              </Button>
            )}
          </section>
        );
      })}
      <p className="flex items-center gap-3 text-sm text-muted-foreground">
        <Clock className="size-5 shrink-0" aria-hidden />
        {td("answer_time")}
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">{td("mine")}</h2>
        {past.length === 0 ? (
          <EmptyState>{td("mine_empty")}</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {past.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium tabular-nums">
                    {td(r.type)} · {formatCents(r.amountCents)}
                  </span>
                  <StatusBadge status={`money_${r.status}`}>{td(`st_${r.status}`)}</StatusBadge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatDate(lang, r.date)} · {r.installments === 1 ? td("quincena_one") : td("quincena_many", { n: r.installments })}
                </p>
                {r.note && <p className="text-sm">{r.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {base && <BottomTabs base={base} active="requests" />}
    </Screen>
  );
}

/** Una regla: check verde si la cumple, X roja si no (y desde cuándo la cumplirá). */
function CheckRow({ check: c, type }: { check: MoneyCheck; type: Type }) {
  const { lang, td } = useTd();
  const text = c.rule === "months" || c.rule === "per_year" ? `${c.rule}_${type}` : c.rule;
  const Icon = c.ok ? CircleCheck : CircleX;
  return (
    <li className="flex items-start gap-3">
      <Icon className={`size-6 shrink-0 ${c.ok ? "text-success" : "text-destructive"}`} aria-hidden />
      <div className="pt-0.5">
        <p className="text-base leading-snug font-medium">{td(`${c.ok ? "ok" : "no"}_${text}` as Key, { n: c.used ?? 0 })}</p>
        {!c.ok && c.from && <p className="text-sm text-muted-foreground">{td("from_date", { date: formatDate(lang, c.from) })}</p>}
      </div>
    </li>
  );
}

function AskForm({ type, token, onBack }: { type: Type; token: string | null; onBack: () => void }) {
  const { td } = useTd();
  const router = useRouter();
  const [amount, setAmount] = React.useState("");
  const [installments, setInstallments] = React.useState(type === "prestamo" ? MONEY_RULES.maxInstallments : 1);
  const [reason, setReason] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"amount" | "installments" | "reason">();
  const cents = Math.round((parseFloat(amount) || 0) * 100);
  const total = totalToDeduct(type, cents);

  async function send() {
    if (sending || !validate([["amount", cents < 100, td("e_amount")], ["reason", !reason.trim(), td("e_reason")]])) return;
    setSending(true);
    const problem = await post("/api/m/dinero", { token, type, amountCents: cents, installments, reason });
    setSending(false);
    // Lo que hay que corregir se queda escrito junto al campo, no en un aviso que se va.
    if (problem === "amount" || problem === "installments") return void validate([[problem, true, td(`p_${problem}`)]]);
    if (problem) {
      toast.error(td(problem === "invalid" ? "p_error" : (`p_${problem}` as Key)), { duration: 7000 });
      if (problem === "session") router.refresh();
      return;
    }
    toast.success(td("sent"));
    router.refresh();
    onBack();
  }

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className="-ml-2 size-11" aria-label={td("back")} onClick={onBack}>
          <ChevronLeft className="size-5" />
        </Button>
        <h1 className="text-2xl font-semibold">{td(type)}</h1>
      </div>
      <Field label={td("f_amount")} required error={error("amount")}>
        <MoneyInput
          className="h-12 text-lg"
          value={amount}
          onValueChange={(v) => {
            setAmount(v);
            clear("amount");
          }}
        />
      </Field>
      {type === "prestamo" && (
        <Field label={td("f_installments")} error={error("installments")}>
          <div role="group" aria-label={td("f_installments")} className="grid grid-cols-6 gap-2">
            {Array.from({ length: MONEY_RULES.maxInstallments }, (_, i) => i + 1).map((n) => (
              <Button
                key={n}
                type="button"
                variant={n === installments ? "default" : "outline"}
                aria-pressed={n === installments}
                className="h-12 px-0 text-base"
                onClick={() => {
                  setInstallments(n);
                  clear("installments");
                  clear("amount");
                }}
              >
                {n}
              </Button>
            ))}
          </div>
        </Field>
      )}
      <Field label={td("f_reason")} required error={error("reason")}>
        <Textarea
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            clear("reason");
          }}
        />
      </Field>
      {cents >= 100 && (
        <dl className="flex flex-col gap-2 rounded-xl bg-muted px-4 py-3 tabular-nums">
          {[
            [td("you_get"), formatCents(cents)],
            [td("you_pay"), formatCents(total)],
            [td("each_one"), td(installments === 1 ? "each_once" : "each_many", { each: formatCents(Math.floor(total / installments)), n: installments })],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-base font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Button type="submit" className="mt-auto h-12 text-base" disabled={sending}>
        {sending ? td("sending") : td("send")}
      </Button>
    </form>
  );
}

/** La entrada del enlace compartido: cédula y celular, y después el código que llega al correo de la ficha. */
export function RequestsLogin() {
  const { td } = useTd();
  const router = useRouter();
  const [step, setStep] = React.useState<"data" | "code">("data");
  const [cedula, setCedula] = React.useState("");
  const [celular, setCelular] = React.useState("");
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"id" | "phone" | "code">();

  async function submit() {
    if (busy) return;
    if (step === "data") {
      if (!validate([["id", !cedula.trim(), td("e_id")], ["phone", !celular.trim(), td("e_phone")]])) return;
      setBusy(true);
      const problem = await post("/api/m/dinero/codigo", { cedula, celular });
      setBusy(false);
      if (problem) toast.error(td(problem === "too_many" ? "e_too_many" : "p_error"));
      else setStep("code");
      return;
    }
    if (!validate([["code", !/^\d{6}$/.test(code.trim()), td("e_code")]])) return;
    setBusy(true);
    const problem = await post("/api/m/dinero/entrar", { code });
    setBusy(false);
    if (problem === "code") validate([["code", true, td("e_code")]]);
    else if (problem) toast.error(td("p_error"));
    else router.refresh();
  }

  return (
    <Screen>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{td("title")}</h1>
          <p className="text-sm text-muted-foreground">{td(step === "data" ? "login_hint" : "code_hint")}</p>
        </div>
        {step === "data" ? (
          <>
            <Field label={td("f_id")} required error={error("id")}>
              <Input className="h-12" autoComplete="off" value={cedula} onChange={(e) => { setCedula(e.target.value); clear("id"); }} />
            </Field>
            <Field label={td("f_phone")} required error={error("phone")}>
              <Input className="h-12" type="tel" autoComplete="tel" value={celular} onChange={(e) => { setCelular(e.target.value); clear("phone"); }} />
            </Field>
          </>
        ) : (
          <Field label={td("f_code")} required error={error("code")}>
            <Input className="h-12 text-lg tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); clear("code"); }} />
          </Field>
        )}
        <Button type="submit" className="h-12 text-base" disabled={busy}>
          {busy ? td("sending") : td(step === "data" ? "send_code" : "enter")}
        </Button>
        {step === "code" && (
          <Button type="button" variant="ghost" className="h-11 text-muted-foreground" onClick={() => { setStep("data"); setCode(""); }}>
            {td("other_data")}
          </Button>
        )}
      </form>
    </Screen>
  );
}
