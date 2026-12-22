"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Camera, ClipboardCheck, Handshake } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DIALOG_STICKY_FOOTER_CLASS, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { FormSection } from "@/components/shared/form-section";
import { PhotoPicker, type PickedPhoto } from "@/components/shared/photo-picker";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";
import { parseChecklist, type AuthorizationKind, type ProductionStatus } from "@/lib/produccion/flow";
import { lastAuthorization, type BoardOrder, type SupervisorOptions } from "@/types/taller-produccion";
import { ItemColors } from "@/app/(app)/diseno/item-colors";
import { useRt } from "../recepcion/reception-shared";
import { authorizeAction, startAuthorizationUploadAction } from "./actions";

/** «*Medidas* finales» → **Medidas** finales: la palabra clave resalta para que se lea rápido. */
export function CheckText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*]+\*)/).map((part, i) =>
        /^\*[^*]+\*$/.test(part) ? (
          <strong key={i} className="font-semibold text-foreground">
            {part.slice(1, -1)}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

const plain = (p: PickedPhoto[]) => p.map(({ id, name, mimeType }) => ({ id, name, mimeType }));

/**
 * Autorizar el pase a pintura o a embalaje (reemplaza los formularios de Jotform). Al salir de armado, cada ítem se
 * presenta completo con foto; a pintura van además sus piezas y su color, que aquí ya no puede faltar. El checklist es
 * un «lo leí y lo revisé»: se marca punto por punto.
 */
export function AuthorizationDialog({
  order,
  kind,
  options,
  onClose,
  onMoved,
}: {
  order: BoardOrder;
  kind: AuthorizationKind;
  options: SupervisorOptions;
  onClose: () => void;
  onMoved: (status: ProductionStatus) => void;
}) {
  const { rt } = useRt();
  const router = useRouter();
  const presenting = order.status === "en_armado";
  const [photos, setPhotos] = React.useState<Record<string, PickedPhoto[]>>({});
  const [pieces, setPieces] = React.useState<Record<string, string>>({});
  const [finished, setFinished] = React.useState<PickedPhoto[]>([]);
  const [checked, setChecked] = React.useState<Set<number>>(new Set());
  const [receiver, setReceiver] = React.useState("");
  const [finalDate, setFinalDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<string>();
  const dirty = React.useRef(false);
  const touch = () => (dirty.current = true);
  const { requestClose, dialog } = useDiscardGuard(() => dirty.current, onClose);

  const groups = React.useMemo(() => {
    let n = 0;
    return parseChecklist(options.checklists[kind]).map((g) => ({ ...g, points: g.points.map((text) => ({ n: n++, text })) }));
  }, [options.checklists, kind]);
  const points = groups.flatMap((g) => g.points);
  const people = kind === "pintura" ? options.painters : options.employees;
  const painted = lastAuthorization(order.authorizations, "pintura");
  const paints = (i: { needsPaint: boolean }) => kind === "pintura" && i.needsPaint;

  // Next manda las acciones de a una: dos fotos a la vez no crean la carpeta dos veces.
  const startUpload = (folder: "PRESENTACION" | "EMBALAJE") => (name: string, type: string, size: number) => startAuthorizationUploadAction(order.id, folder, name, type, size);
  const picker = { addLabel: rt("add_photos"), uploadingLabel: rt("uploading"), removeLabel: rt("remove_photo") };

  const send = async () => {
    const ok = validate([
      ...order.items.flatMap((i) => [
        [`photo_${i.id}`, presenting && !photos[i.id]?.length, rt("err_item_photo")] as const,
        [`pieces_${i.id}`, paints(i) && !(Number.isInteger(Number(pieces[i.id])) && Number(pieces[i.id]) > 0), rt("err_pieces")] as const,
        [`color_${i.id}`, paints(i) && i.colors.length === 0, rt("err_color")] as const,
      ]),
      ["finished", !presenting && finished.length === 0, rt("err_finished")],
      ["checklist", checked.size < points.length, rt("err_checklist")],
      ["receiver", !receiver, rt("err_receiver")],
      ["finalDate", kind === "pintura" && !finalDate, rt("err_final_date")],
    ]);
    if (!ok) return;
    setSaving(true);
    const res = await authorizeAction(order.id, {
      items: order.items.map((i) => ({ itemId: i.id, pieces: paints(i) ? Number(pieces[i.id]) : null, photos: plain(photos[i.id] ?? []) })),
      photos: plain(finished),
      checklist: points.map((p) => p.text),
      finalDate: finalDate || null,
      notes: notes.trim() || null,
      receivedById: receiver,
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    onMoved(res.data);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[92vh] max-w-[min(95vw,38rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{rt(`auth_${kind}`)}</DialogTitle>
          <DialogDescription>{rt("auth_hint", { order: `${order.code} · ${order.projectName}` })}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-6">
          {presenting ? (
            <FormSection icon={Camera} title={rt("sec_presentation")} note={rt("presentation_note")} required>
              <div className="flex flex-col divide-y divide-border">
                {order.items.map((i) => (
                  <div key={i.id} className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0">
                    <p className="text-sm">
                      <span className="font-medium text-foreground">{i.name}</span>
                      {i.area && <span className="text-muted-foreground"> · {i.area}</span>}
                    </p>
                    {paints(i) && (
                      // Piezas (un número corto) y color en la misma línea, también en el teléfono (Carlos, 22 dic).
                      <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
                        <Field label={rt("f_pieces")} required error={error(`pieces_${i.id}`)}>
                          <Input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            value={pieces[i.id] ?? ""}
                            onChange={(e) => {
                              touch();
                              setPieces((p) => ({ ...p, [i.id]: e.target.value }));
                              clear(`pieces_${i.id}`);
                            }}
                          />
                        </Field>
                        {/* El último momento para definir el color (Carlos, 21 dic): lo que se escoge queda en el ítem. */}
                        <Field label={rt("f_color")} required error={i.colors.length === 0 ? error(`color_${i.id}`) : undefined}>
                          <div className="flex min-h-9 flex-wrap items-center gap-1.5">
                            <ItemColors compact projectId={order.projectId} itemId={i.id} itemName={i.name} colors={i.colors} onChanged={() => router.refresh()} />
                          </div>
                        </Field>
                      </div>
                    )}
                    <Field label={rt("f_item_photos")} required error={error(`photo_${i.id}`)}>
                      <PhotoPicker
                        {...picker}
                        value={photos[i.id] ?? []}
                        startUpload={startUpload("PRESENTACION")}
                        invalid={!!error(`photo_${i.id}`)}
                        onChange={(next) => {
                          touch();
                          setPhotos((p) => ({ ...p, [i.id]: next }));
                          if (next.length) clear(`photo_${i.id}`);
                        }}
                      />
                    </Field>
                  </div>
                ))}
              </div>
            </FormSection>
          ) : (
            <FormSection icon={Camera} title={rt("sec_finished")} note={rt("finished_note")} required error={error("finished")}>
              {/* Las piezas que entraron a pintura, para contarlas al embalar: es una referencia, no bloquea. */}
              {painted && (
                <ul className="flex flex-col gap-1 text-sm">
                  {painted.items
                    .filter((i) => i.pieces)
                    .map((i) => (
                      <li key={i.itemId} className="flex flex-wrap justify-between gap-x-3">
                        <span className="text-foreground">{i.name}</span>
                        <span className="text-muted-foreground tabular-nums">{i.pieces === 1 ? rt("pieces_in_1") : rt("pieces_in", { n: i.pieces! })}</span>
                      </li>
                    ))}
                </ul>
              )}
              <PhotoPicker
                {...picker}
                value={finished}
                startUpload={startUpload("EMBALAJE")}
                invalid={!!error("finished")}
                onChange={(next) => {
                  touch();
                  setFinished(next);
                  if (next.length) clear("finished");
                }}
              />
            </FormSection>
          )}

          <FormSection icon={ClipboardCheck} title={rt("sec_checklist")} note={`${checked.size}/${points.length}`} required error={error("checklist")}>
            {groups.map((g, k) => (
              <div key={k} className="flex flex-col">
                {g.title && <p className="text-xs font-medium text-muted-foreground">{g.title}</p>}
                {g.points.map((p) => {
                  const on = checked.has(p.n);
                  return (
                    <label key={p.n} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-muted/40">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                        checked={on}
                        aria-invalid={!on && !!error("checklist")}
                        onChange={() => {
                          touch();
                          const next = new Set(checked);
                          if (on) next.delete(p.n);
                          else next.add(p.n);
                          setChecked(next);
                          if (next.size === points.length) clear("checklist");
                        }}
                      />
                      <span className="min-w-0">
                        <CheckText text={p.text} />
                      </span>
                    </label>
                  );
                })}
              </div>
            ))}
          </FormSection>

          <FormSection icon={Handshake} title={rt("sec_handoff")}>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
              <Field label={rt(kind === "pintura" ? "f_painter" : "f_packer")} required error={error("receiver")}>
                <Select
                  value={receiver}
                  onValueChange={(v) => {
                    touch();
                    setReceiver(v);
                    clear("receiver");
                  }}
                >
                  <SelectTrigger className="w-full" aria-invalid={!!error("receiver")}>
                    <SelectValue placeholder={rt("pick_person")} />
                  </SelectTrigger>
                  <SelectContent>
                    {people.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {kind === "pintura" && (
                <Field label={rt("f_final_date")} required icon={ICON.date} error={error("finalDate")}>
                  <Input
                    type="date"
                    value={finalDate}
                    onChange={(e) => {
                      touch();
                      setFinalDate(e.target.value);
                      clear("finalDate");
                    }}
                  />
                </Field>
              )}
            </div>
            <Field label={rt("f_auth_notes")}>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => {
                  touch();
                  setNotes(e.target.value);
                }}
              />
            </Field>
          </FormSection>
        </div>
        {/* Siempre a la vista: la ventana es larga y en el teléfono no hay que bajar hasta el final a buscarlos. */}
        <DialogFooter className={DIALOG_STICKY_FOOTER_CLASS}>
          <Button variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {rt("cancel")}
          </Button>
          <Button onClick={() => void send()} disabled={saving}>
            {rt("authorize")}
          </Button>
        </DialogFooter>
        {dialog}
      </DialogContent>
    </Dialog>
  );
}
