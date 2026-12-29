"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Banknote, Car, ChevronDown, Fuel, HandCoins, History, Package, Plus, Receipt, Wrench, type LucideIcon } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { formatDateCompact, formatDateTimeCompact } from "@/lib/planilla/format";
import { formatCents } from "@/lib/planilla/payroll-period";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ADD_BUTTON_CLASS, AddLabel, EmptyState, PAGE_CLASS, PageHeader, ShowToggle } from "@/components/shared/page-header";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { FormSection } from "@/components/shared/form-section";
import { Field } from "@/components/shared/field";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { PhotoPicker, type PickedPhoto } from "@/components/shared/photo-picker";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";
import { similarExpense } from "@/lib/caja/duplicates";
import { CASH_CATEGORIES, type CashBox, type CashCategory, type CashExpense } from "@/types/caja";
import { addExpenseAction, deleteExpenseAction, replenishAction, startCashUploadAction } from "./actions";

type Ct = (k: keyof typeof strings.caja, vars?: Record<string, string | number>) => string;

function useCt() {
  const { lang } = useLang();
  const ct: Ct = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.caja[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, ct };
}

const CATEGORY_ICON: Record<CashCategory, LucideIcon> = { gasolina: Fuel, transporte: Car, suministros: Package, herramienta: Wrench, otro: Receipt };

/** "$3.50" → 350 (null si no es un monto). */
const toCents = (v: string): number | null => {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && v.trim() !== "" ? Math.round(n * 100) : null;
};

/**
 * Caja menuda. Quien maneja la caja la abre en el celular: el saldo en grande y «+ Gasto» (monto, en qué, proyecto si
 * aplica, foto del recibo). Quien repone (Karina) cambia de caja arriba y toca «Reponer»: cuenta el efectivo, la
 * diferencia con lo registrado queda anotada y se repone lo registrado.
 */
export function CajaView({
  boxes,
  projects,
  canReplenish,
  meId,
  initialId,
}: {
  boxes: CashBox[];
  projects: { id: string; name: string }[];
  canReplenish: boolean;
  meId: string;
  initialId: string | null;
}) {
  const { ct } = useCt();
  const [boxId, setBoxId] = React.useState(initialId);
  const box = boxes.find((b) => b.id === boxId) ?? boxes[0] ?? null;
  const [adding, setAdding] = React.useState(false);
  const [replenishing, setReplenishing] = React.useState(false);
  const [showHistory, setShowHistory] = React.useState(false);

  if (!box)
    return (
      <div className={PAGE_CLASS}>
        <PageHeader title={ct("title")} subtitle={ct("subtitle")} />
        <EmptyState size="page" icon={Banknote}>
          {ct("empty")}
        </EmptyState>
      </div>
    );

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title={ct("title")}
        subtitle={ct("subtitle")}
        action={
          <Button className={ADD_BUTTON_CLASS} onClick={() => setAdding(true)}>
            <Plus className="size-4" />
            <AddLabel>{ct("add")}</AddLabel>
          </Button>
        }
      />
      {boxes.length > 1 && (
        <SegmentedFilter value={box.id} onChange={setBoxId} fill className="sm:self-start" options={boxes.map((b) => ({ value: b.id, label: b.name, icon: Banknote }))} />
      )}

      <BalanceCard box={box} canReplenish={canReplenish} onReplenish={() => setReplenishing(true)} ct={ct} />

      <FormSection icon={Receipt} title={ct("open_title")} note={box.open.length ? `${ct("open_total")}: ${formatCents(box.open.reduce((s, e) => s + e.amountCents, 0))}` : undefined}>
        {box.open.length === 0 ? (
          <EmptyState>{ct("open_empty")}</EmptyState>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {box.open.map((e) => (
              <ExpenseRow key={e.id} expense={e} ct={ct} canDelete={canReplenish || e.createdBy === meId} />
            ))}
          </ul>
        )}
      </FormSection>

      <ShowToggle checked={showHistory} onChange={setShowHistory} label={`${ct("history")} (${box.history.length})`} />
      {showHistory &&
        (box.history.length === 0 ? (
          <EmptyState>{ct("history_empty")}</EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {box.history.map((r) => (
              <HistoryCard key={r.id} r={r} ct={ct} />
            ))}
          </div>
        ))}

      {adding && <ExpenseDialog box={box} projects={projects} ct={ct} onClose={() => setAdding(false)} />}
      {replenishing && <ReplenishDialog box={box} ct={ct} onClose={() => setReplenishing(false)} />}
    </div>
  );
}

function BalanceCard({ box, canReplenish, onReplenish, ct }: { box: CashBox; canReplenish: boolean; onReplenish: () => void; ct: Ct }) {
  const started = box.history.length > 0;
  const low = started && box.balanceCents < box.alertCents;
  const pct = Math.max(0, Math.min(100, (box.balanceCents / box.fundCents) * 100));
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{ct("balance")}</p>
          <p className={cn("text-3xl font-semibold tabular-nums", low ? "text-destructive" : "text-foreground")}>{formatCents(box.balanceCents)}</p>
          <p className="text-sm text-muted-foreground">
            {ct("of_fund", { fund: formatCents(box.fundCents) })}
            {box.holderName ? ` · ${ct("held_by", { name: box.holderName })}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge status={!started ? "cash_not_started" : low ? "cash_low" : "cash_ok"}>{ct(!started ? "not_started" : low ? "low" : "ok")}</StatusBadge>
          {canReplenish && (
            <Button size="sm" variant={low || !started ? "default" : "outline"} onClick={onReplenish}>
              <HandCoins className="size-4" />
              {ct("replenish")}
            </Button>
          )}
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", low ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
      {!started && <p className="text-xs text-muted-foreground">{ct("not_started_hint")}</p>}
    </section>
  );
}

function PhotoThumbs({ photos }: { photos: CashExpense["photos"] }) {
  return (
    <div className="flex shrink-0 gap-1.5">
      {photos.map((p) => (
        <DriveFileLink key={p.id} id={p.id} name={p.name} mimeType={p.mimeType ?? undefined} className="overflow-hidden rounded-md border border-border hover:bg-muted/40">
          {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Drive vía la app. */}
          <img src={`/api/drive/file/${p.id}?thumb=1`} alt={p.name} className="size-10 object-cover" loading="lazy" />
        </DriveFileLink>
      ))}
    </div>
  );
}

function ExpenseRow({ expense: e, ct, canDelete }: { expense: CashExpense; ct: Ct; canDelete: boolean }) {
  const { lang } = useCt();
  const Icon = CATEGORY_ICON[e.category];
  const [busy, setBusy] = React.useState(false);
  const remove = async () => {
    setBusy(true);
    const res = await deleteExpenseAction(e.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(ct("deleted"));
  };
  return (
    // Compacto (Carlos, 10 dic): qué fue y, en una sola línea, en qué · quién · cuándo; el recibo en miniatura a la derecha.
    <li className="flex items-center gap-3 px-3 py-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon className="size-4 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{e.description}</p>
        <p className="text-xs text-muted-foreground">
          {[ct(`cat_${e.category}`), e.projectName, e.createdByName, formatDateCompact(lang, e.spentOn)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {e.photos.length > 0 && <PhotoThumbs photos={e.photos} />}
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-sm font-semibold tabular-nums text-foreground">{formatCents(e.amountCents)}</span>
        {canDelete && <ConfirmButton iconOnly label={ct("delete")} confirmLabel={ct("delete_confirm")} onConfirm={() => void remove()} disabled={busy} />}
      </div>
    </li>
  );
}

function HistoryCard({ r, ct }: { r: CashBox["history"][number]; ct: Ct }) {
  const { lang } = useCt();
  const [open, setOpen] = React.useState(false);
  const total = r.expenses.reduce((s, e) => s + e.amountCents, 0);
  const canOpen = r.expenses.length > 0;
  // Toda la cabecera abre y cierra sus gastos, con la flecha a la derecha (como las reservas): sin el botón «Ver gastos»
  // en su propia fila (Carlos, 10 dic).
  // Igual para todas (Carlos, 11 dic): la fecha y, a la derecha, lo repuesto (la cifra que importa); quién repuso y
  // cuántos gastos (si hubo); y lo contado con la diferencia o el saldo inicial. «Repuesto» no se repite abajo.
  const body = (
    <>
      <History className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-foreground">{formatDateCompact(lang, r.at.slice(0, 10))}</span>
          <span className="text-sm font-semibold tabular-nums text-foreground" title={ct("replenished")}>
            {formatCents(r.amountCents)}
          </span>
        </span>
        <span className="text-xs text-muted-foreground">
          {[ct("replenished_by", { name: r.byName ?? "—" }), canOpen ? (r.expenses.length === 1 ? ct("expenses_1", { total: formatCents(total) }) : ct("expenses_n", { n: r.expenses.length, total: formatCents(total) })) : null].filter(Boolean).join(" · ")}
        </span>
        <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
          <span>
            {ct("counted")}: <span className="tabular-nums text-foreground">{formatCents(r.countedCents)}</span>
          </span>
          {r.differenceCents !== 0 && (
            <span className={r.differenceCents < 0 && r.differenceLabel !== "Saldo inicial" ? "text-destructive" : undefined}>
              {r.differenceLabel ?? ct("difference")}: <span className="tabular-nums">{formatCents(r.differenceCents)}</span>
            </span>
          )}
        </span>
        {r.note && <span className="text-sm text-foreground">{r.note}</span>}
      </span>
      {canOpen && <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />}
    </>
  );
  return (
    <div className="flex flex-col rounded-lg border border-border">
      {canOpen ? (
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-start gap-2 p-3 text-left transition-colors hover:bg-muted/40">
          {body}
        </button>
      ) : (
        <div className="flex items-start gap-2 p-3">{body}</div>
      )}
      {open && (
        <ul className="divide-y divide-border border-t border-border">
          {r.expenses.map((e) => (
            <ExpenseRow key={e.id} expense={e} ct={ct} canDelete={false} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ExpenseDialog({ box, projects, ct, onClose }: { box: CashBox; projects: { id: string; name: string }[]; ct: Ct; onClose: () => void }) {
  const { lang } = useCt();
  const { confirm, dialog: similarDialog } = useConfirm();
  const [amount, setAmount] = React.useState("");
  const [category, setCategory] = React.useState<CashCategory>("gasolina");
  const [description, setDescription] = React.useState("");
  const [projectId, setProjectId] = React.useState("none");
  const [spentOn, setSpentOn] = React.useState(todayInPanama());
  const [photos, setPhotos] = React.useState<PickedPhoto[]>([]);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"amount" | "description" | "photos">();
  const dirty = () => !!amount || !!description.trim() || photos.length > 0;
  const { requestClose, dialog } = useDiscardGuard(dirty, onClose);

  const save = async () => {
    const cents = toCents(amount);
    const ok = validate([
      ["amount", !cents || cents <= 0, ct("err_amount")],
      ["description", !description.trim(), ct("err_description")],
      ["photos", photos.length === 0, ct("err_photo")],
    ]);
    if (!ok || !cents) return;
    const similar = similarExpense([...box.open, ...box.history.flatMap((r) => r.expenses)], { amountCents: cents, category, spentOn });
    if (
      similar &&
      !(await confirm({
        title: ct("similar_title"),
        message: ct("similar_message", { amount: formatCents(cents), category: ct(`cat_${category}`), detail: similar.description, date: formatDateTimeCompact(lang, similar.createdAt) }),
        confirmLabel: ct("similar_yes"),
      }))
    )
      return;
    setSaving(true);
    const res = await addExpenseAction(box.id, {
      amountCents: cents,
      category,
      description: description.trim(),
      projectId: projectId === "none" ? null : projectId,
      photos: photos.map(({ id, name, mimeType }) => ({ id, name, mimeType })),
      spentOn,
    });
    setSaving(false);
    if (!res.ok && "twin" in res) {
      const { amountCents, description: detail, createdAt } = res.twin;
      return void validate([["photos", true, ct("err_photo_twin", { amount: formatCents(amountCents), detail, date: formatDateTimeCompact(lang, createdAt) })]]);
    }
    if (!res.ok) return void toast.error(res.error);
    toast.success(ct("saved"));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-[min(95vw,30rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{ct("dialog_title", { box: box.name })}</DialogTitle>
          <DialogDescription>{ct("dialog_balance", { balance: formatCents(box.balanceCents), fund: formatCents(box.fundCents) })}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label={ct("f_amount")} required error={error("amount")}>
            <MoneyInput
              inputMode="decimal"
              value={amount}
              onValueChange={(v) => {
                setAmount(v);
                clear("amount");
              }}
            />
          </Field>
          <Field label={ct("f_category")} required>
            <SegmentedFilter
              value={category}
              onChange={setCategory}
              wrap
              fill
              options={CASH_CATEGORIES.map((c) => ({ value: c, label: ct(`cat_${c}`), icon: CATEGORY_ICON[c] }))}
            />
          </Field>
          <Field label={ct("f_description")} required error={error("description")}>
            <Input
              value={description}
              placeholder={ct("description_ph")}
              onChange={(e) => {
                setDescription(e.target.value);
                clear("description");
              }}
            />
          </Field>
          <Field label={ct("f_photos")} required error={error("photos")}>
            <PhotoPicker
              value={photos}
              onChange={(p) => {
                setPhotos(p);
                if (p.length) clear("photos");
              }}
              startUpload={(name, type, size) => startCashUploadAction(box.id, name, type, size)}
              addLabel={ct("add_photo")}
              uploadingLabel={ct("uploading")}
              removeLabel={ct("remove_photo")}
              invalid={!!error("photos")}
            />
          </Field>
          <div className="grid gap-4 min-[480px]:grid-cols-2">
            <Field label={ct("f_project")} icon={ICON.project}>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{ct("no_project")}</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={ct("f_date")} required icon={ICON.date}>
              <Input type="date" value={spentOn} max={todayInPanama()} onChange={(e) => setSpentOn(e.target.value || todayInPanama())} />
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {ct("cancel")}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {ct("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {dialog}
      {similarDialog}
    </Dialog>
  );
}

function ReplenishDialog({ box, ct, onClose }: { box: CashBox; ct: Ct; onClose: () => void }) {
  const first = box.history.length === 0;
  const logged = box.open.reduce((s, e) => s + e.amountCents, 0);
  const expected = box.balanceCents;
  const [counted, setCounted] = React.useState(first ? "" : (expected / 100).toFixed(2));
  const countedCents = toCents(counted);
  // Se repone lo registrado; la primera vez, lo que falta para el fondo.
  const suggested = first ? Math.max(0, box.fundCents - (countedCents ?? 0)) : logged;
  const [amount, setAmount] = React.useState<string | null>(null);
  const amountValue = amount ?? (suggested / 100).toFixed(2);
  const amountCents = toCents(amountValue);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"counted" | "amount">();
  const { requestClose, dialog } = useDiscardGuard(() => amount !== null || !!note.trim() || (first ? !!counted : counted !== (expected / 100).toFixed(2)), onClose);
  const diff = countedCents == null ? null : countedCents - expected;

  const save = async () => {
    const ok = validate([
      ["counted", countedCents == null || countedCents < 0, ct("err_counted")],
      ["amount", amountCents == null || amountCents < 0, ct("err_amount_rep")],
    ]);
    if (!ok || countedCents == null || amountCents == null) return;
    setSaving(true);
    const res = await replenishAction(box.id, countedCents, amountCents, note.trim() || null);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(ct("rep_saved"));
    if (res.data.emailError) toast.error(ct("rep_email_failed", { error: res.data.emailError }), { duration: 10000 });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-[min(95vw,30rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{ct("rep_title", { box: box.name })}</DialogTitle>
          <DialogDescription>{first ? ct("not_started_hint") : ct("rep_hint")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {!first && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3 text-sm">
              <span className="text-muted-foreground">
                {ct("rep_expected")} <span className="text-xs">· {ct("rep_expected_hint")}</span>
              </span>
              <span className="font-semibold tabular-nums text-foreground">{formatCents(expected)}</span>
            </div>
          )}
          <Field
            label={ct("f_counted")}
            required
            error={error("counted")}
            hint={
              diff == null
                ? undefined
                : first
                  ? ct("rep_diff_initial", { amount: formatCents(countedCents ?? 0) })
                  : diff < 0
                    ? ct("rep_diff_short", { amount: formatCents(-diff) })
                    : diff > 0
                      ? ct("rep_diff_over", { amount: formatCents(diff) })
                      : ct("rep_diff_none")
            }
          >
            <MoneyInput
              inputMode="decimal"
              value={counted}
              onValueChange={(v) => {
                setCounted(v);
                clear("counted");
              }}
            />
          </Field>
          <Field
            label={ct("f_amount_rep")}
            required
            error={error("amount")}
            hint={first ? ct("amount_rep_first", { fund: formatCents(box.fundCents) }) : ct("amount_rep_hint", { total: formatCents(logged) })}
          >
            <MoneyInput
              inputMode="decimal"
              value={amountValue}
              onValueChange={(v) => {
                setAmount(v);
                clear("amount");
              }}
            />
          </Field>
          {countedCents != null && amountCents != null && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3 text-sm">
              <span className="text-muted-foreground">{ct("rep_after")}</span>
              <span className="font-semibold tabular-nums text-foreground">{formatCents(countedCents + amountCents)}</span>
            </div>
          )}
          <Field label={ct("f_note")}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-xs text-muted-foreground">{ct("rep_email_note")}</p>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {ct("cancel")}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {ct("rep_save")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}
