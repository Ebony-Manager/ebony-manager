"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { CircleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchInput } from "@/components/shared/search-input";
import { EmptyState } from "@/components/shared/page-header";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { THUMB_WIDTH, photoUrl } from "@/lib/photo-url";
import type { ProductionStatus } from "@/lib/produccion/flow";
import type { BoardOrder, ProductionPerson } from "@/types/taller-produccion";
import { useRt } from "../recepcion/reception-shared";
import { assembleAction } from "./actions";

const keyOf = (p: Pick<ProductionPerson, "kind" | "id">) => `${p.kind}:${p.id}`;
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const personPhoto = (p: ProductionPerson) => (p.photoPath ? photoUrl(p.kind === "employee" ? "employee-photos" : "contractor-photos", p.photoPath, THUMB_WIDTH) : null);

/** Quién arma la orden: uno o varios, contratistas ebanistas o empleados. Sin escoger, no pasa a armado. */
export function AssemblersDialog({ order, people, onClose, onMoved }: { order: BoardOrder; people: ProductionPerson[]; onClose: () => void; onMoved: (status: ProductionStatus) => void }) {
  const { rt } = useRt();
  // Recibida (también si se devolvió desde armado): se escoge de cero; quien la armaba antes no queda marcado (Carlos, 31 dic).
  const initial = React.useMemo(() => (order.status === "recibida" ? [] : order.assemblers.map(keyOf).sort()), [order.status, order.assemblers]);
  const [picked, setPicked] = React.useState<Set<string>>(new Set(initial));
  const [query, setQuery] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"people">();
  const { requestClose, dialog } = useDiscardGuard(() => [...picked].sort().join() !== initial.join(), onClose);

  const q = fold(query.trim());
  const shown = people.filter((p) => !q || fold(p.name).includes(q));
  // Los ebanistas del taller primero: son casi siempre los que arman.
  const isMaker = (p: ProductionPerson) => fold(p.position ?? "").includes("ebanista");
  const groups = [
    { title: rt("asm_contractors"), list: shown.filter((p) => p.kind === "contractor") },
    { title: rt("asm_employees"), list: shown.filter((p) => p.kind === "employee").sort((a, b) => Number(isMaker(b)) - Number(isMaker(a))) },
  ].filter((g) => g.list.length > 0);

  const save = async () => {
    if (!validate([["people", picked.size === 0, rt("err_assembler")]])) return;
    setSaving(true);
    const res = await assembleAction(order.id, people.filter((p) => picked.has(keyOf(p))).map(({ kind, id }) => ({ kind, id })));
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    onMoved(res.data);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-[min(95vw,28rem)] flex-col" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{rt("asm_title")}</DialogTitle>
          <DialogDescription>{rt("asm_hint")}</DialogDescription>
        </DialogHeader>
        <SearchInput value={query} onChange={setQuery} placeholder={rt("asm_search")} />
        {error("people") && (
          <p role="alert" className="flex items-center gap-1 text-xs text-destructive">
            <CircleAlert className="size-3.5 shrink-0" />
            {error("people")}
          </p>
        )}
        <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1">
          {groups.length === 0 && <EmptyState>{rt("asm_none")}</EmptyState>}
          {groups.map((g) => (
            <div key={g.title} className="flex flex-col">
              <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">{g.title}</p>
              {g.list.map((p) => {
                const k = keyOf(p);
                return (
                  <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      checked={picked.has(k)}
                      onChange={() => {
                        const next = new Set(picked);
                        if (next.has(k)) next.delete(k);
                        else next.add(k);
                        setPicked(next);
                        clear("people");
                      }}
                    />
                    <PersonAvatar name={p.name} photoUrl={personPhoto(p)} />
                    <span className="min-w-0 flex-1 truncate text-foreground">{p.name}</span>
                    {p.position && <span className="shrink-0 text-xs text-muted-foreground">{p.position}</span>}
                  </label>
                );
              })}
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {rt("cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {rt(order.status === "recibida" ? "go_en_armado" : "asm_save")}
            {/* Cuántos escogió, a la vista en el botón (Carlos, 22 dic). */}
            {picked.size > 0 && <span className="tabular-nums opacity-80">({picked.size})</span>}
          </Button>
        </DialogFooter>
        {dialog}
      </DialogContent>
    </Dialog>
  );
}
