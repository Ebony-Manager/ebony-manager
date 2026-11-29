"use client";

import * as React from "react";
import { History, Plus } from "lucide-react";

import type { ItemColor, KnownColor } from "@/types/diseno";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { SearchInput } from "@/components/shared/search-input";
import { Field } from "@/components/shared/field";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { EmptyState } from "@/components/shared/page-header";
import { LoadingBlock } from "@/components/shared/loading-block";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { CODE_EXAMPLE, COLOR_FAMILIES, NO_CODE_FAMILIES, colorLabel, normalizeColorCode, type ColorFamily } from "@/lib/colores/codes";
import { normalizeSearchText } from "@/lib/search";
import { getKnownColorsAction } from "./actions";
import { useTd } from "./shared";

/** Para buscar por código sin importar puntos, guiones ni espacios («65011622» encuentra 6501.1622). */
const compact = (s: string) => normalizeSearchText(s).replace(/[\s.\-·]/g, "");

/**
 * Elegir el color de un ítem: de los ya usados (otros ítems y muestras de pintura; buscar por nombre o código)
 * o uno nuevo, con su tipo y el código en el formato de ese tipo. Avisa si el código ya se usó con otro nombre.
 */
export function ColorPicker({
  open,
  title,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  title: string;
  current: ItemColor | null;
  onClose: () => void;
  onPick: (color: ItemColor | null) => Promise<void>;
}) {
  const { td } = useTd();
  const [mode, setMode] = React.useState<"known" | "new">("known");
  const [known, setKnown] = React.useState<KnownColor[] | null>(null);
  const [query, setQuery] = React.useState("");
  const [family, setFamily] = React.useState<ColorFamily>("base_6501");
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"name" | "code">();
  // Solo el formulario de color nuevo tiene algo que perder.
  const { requestClose, dialog: discardDialog } = useDiscardGuard(() => mode === "new" && !!(name.trim() || code.trim()), onClose);

  /* eslint-disable react-hooks/set-state-in-effect -- al abrir: limpio y con la lista de colores. */
  React.useEffect(() => {
    if (!open) return;
    setMode("known");
    setQuery("");
    setName("");
    setCode("");
    setFamily("base_6501");
    setSaving(false);
    reset();
    let alive = true;
    void getKnownColorsAction().then((res) => alive && setKnown(res.ok ? res.data : []));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir.
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const q = compact(query);
  const list = (known ?? []).filter((c) => !q || compact(`${c.name} ${c.code ?? ""}`).includes(q));
  const noCode = NO_CODE_FAMILIES.includes(family);
  const norm = noCode ? "" : code.trim() ? normalizeColorCode(family, code) : null;
  // El código ya se usó con otro nombre: casi siempre es un error de anotación.
  const clash = norm ? (known ?? []).find((c) => c.code === norm && c.name.trim().toLowerCase() !== name.trim().toLowerCase()) : undefined;

  async function pick(c: ItemColor | null) {
    setSaving(true);
    await onPick(c);
    setSaving(false);
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    if (
      !validate([
        ["name", !name.trim(), td("color_name_required")],
        ["code", !noCode && (!code.trim() || norm === null), td("color_code_invalid", { ex: CODE_EXAMPLE[family] })],
      ])
    )
      return;
    await pick({ name: name.trim(), code: norm || null, family });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{td("color_title")}</DialogTitle>
          <DialogDescription>{current ? `${title} · ${td("color_now")}: ${colorLabel(current)}` : title}</DialogDescription>
        </DialogHeader>

        <SegmentedFilter
          fill
          value={mode}
          onChange={setMode}
          options={[
            { value: "known", label: td("color_known"), icon: History },
            { value: "new", label: td("color_new"), icon: Plus },
          ]}
        />

        {mode === "known" ? (
          <div className="flex flex-col gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder={td("color_search_ph")} />
            {known === null ? (
              <LoadingBlock />
            ) : list.length === 0 ? (
              <EmptyState>{known.length === 0 ? td("color_none_yet") : td("color_no_match")}</EmptyState>
            ) : (
              <ul className="flex max-h-[45vh] flex-col overflow-y-auto rounded-lg border border-border">
                {list.map((c) => (
                  <li key={`${c.name}|${c.code ?? ""}`} className="border-b border-border last:border-0">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void pick({ name: c.name, code: c.code, family: c.family })}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-foreground">{c.name}</span>
                        {c.code && <span className="block font-mono text-xs text-muted-foreground">{c.code}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {c.fromSamples && c.projects <= 1 ? td("color_from_sample") : td("color_used_in", { n: c.projects })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={submitNew} noValidate>
            <Field label={td("color_family")}>
              <Select value={family} onValueChange={(v) => { setFamily(v as ColorFamily); clear("code"); }}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COLOR_FAMILIES.map((f) => (
                    <SelectItem key={f} value={f}>
                      {td(`color_family_${f}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={td("color_name")} required error={error("name")}>
              <Input value={name} onChange={(e) => { setName(e.target.value); clear("name"); }} placeholder={td("color_name_ph")} autoFocus />
            </Field>
            {!noCode && (
              <Field
                label={td("color_code")}
                required
                error={error("code")}
                hint={norm ? `${td("color_code_saved_as")} ${norm}` : CODE_EXAMPLE[family] ? `${td("color_code_example")} ${CODE_EXAMPLE[family]}` : undefined}
              >
                <Input value={code} onChange={(e) => { setCode(e.target.value); clear("code"); }} className="font-mono" placeholder={CODE_EXAMPLE[family]} />
              </Field>
            )}
            {clash && <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{td("color_code_clash", { code: clash.code ?? "", name: clash.name })}</p>}
            <Button type="submit" disabled={saving}>
              {td("color_use")}
            </Button>
          </form>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          {current ? (
            <Button type="button" variant="ghost" disabled={saving} onClick={() => void pick(null)}>
              {td("color_clear")}
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" variant="outline" onClick={() => void requestClose()}>
            {td("cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {discardDialog}
    </Dialog>
  );
}
