"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ArrowRight, ClipboardCheck, Hammer, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DIALOG_STICKY_FOOTER_CLASS, DialogFooter } from "@/components/ui/dialog";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { DueDate } from "@/components/shared/due-date";
import { FormSection } from "@/components/shared/form-section";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { StepPath } from "@/components/shared/step-path";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import { photoUrl, THUMB_WIDTH } from "@/lib/photo-url";
import { formatDateCompact } from "@/lib/planilla/format";
import { nextStatus, previousStatus, type ProductionStatus } from "@/lib/produccion/flow";
import { lastAuthorization, type BoardOrder, type ProductionAuthorization, type ShopState, type SupervisorOptions } from "@/types/taller-produccion";
import { PhotoStrip, useRt, type Rt } from "../recepcion/reception-shared";
import { advanceAction, returnAction } from "./actions";
import { AssemblersDialog, personPhoto } from "./assemblers-dialog";
import { AuthorizationDialog, CheckText } from "./authorization-dialog";

/** El nombre corto de la etapa: «Armado», «Pintura»… (en el recorrido no caben los «En …»). */
const stageName = (rt: Rt, s: ProductionStatus) => {
  if (s === "recibida") return rt("state_recibida");
  const name = rt(`order_status_${s}`).replace(/^(En|In) /, "");
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** El recorrido de la orden en el taller con su etapa resaltada; pintura solo si algún ítem lleva. */
export function ShopSteps({ status, hasPaint, className }: { status: ProductionStatus; hasPaint: boolean; className?: string }) {
  const { rt } = useRt();
  const path: ProductionStatus[] = ["recibida"];
  for (let s = nextStatus("recibida", hasPaint || status === "en_pintura"); s; s = nextStatus(s, hasPaint || status === "en_pintura")) path.push(s);
  return (
    <StepPath
      compact
      className={className}
      current={path.indexOf(status)}
      steps={path.map((s) => ({ key: s, label: stageName(rt, s), icon: STATUS[`order_${s}`].icon, color: TONE_COLOR[STATUS[`order_${s}`].tone] }))}
    />
  );
}

/** Una autorización ya dada: quién, cuándo, a quién se entregó, las fotos de cada ítem y lo que se leyó. */
function AuthorizationCard({ auth }: { auth: ProductionAuthorization }) {
  const { lang, rt } = useRt();
  const date = (d: string) => formatDateCompact(lang, d.slice(0, 10));
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <p className="text-sm font-medium text-foreground">{rt(`auth_${auth.kind}`)}</p>
      {/* Cada dato con su nombre arriba, como la ficha de un trabajo de Taller (no todo seguido en una línea). */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">{rt("auth_l_by")}</dt>
          <dd className="text-foreground">
            {auth.approvedByName ?? "—"} <span className="text-muted-foreground">· {date(auth.createdAt)}</span>
          </dd>
        </div>
        {auth.receivedByName && (
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{rt("auth_l_received")}</dt>
            <dd className="text-foreground">
              <PeopleLine people={[{ name: auth.receivedByName, photoUrl: auth.receivedBy ? personPhoto(auth.receivedBy) : null }]} />
            </dd>
          </div>
        )}
        {auth.finalDate && (
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{rt("f_final_date")}</dt>
            {/* ui-allow: la fecha acordada en la autorización, tal cual; la cuenta de días va en la tarjeta */}
            <dd className="text-foreground">{date(auth.finalDate)}</dd>
          </div>
        )}
      </dl>
      {auth.notes && <p className="text-sm text-foreground">{auth.notes}</p>}
      {auth.items
        .filter((i) => i.photos.length > 0 || i.pieces)
        .map((i) => (
          <div key={i.itemId} className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{i.name}</span>
              {i.pieces ? ` · ${i.pieces === 1 ? rt("pieces_1") : rt("pieces_n", { n: i.pieces })}` : ""}
              {i.pieces && i.colors.length > 0 ? ` · ${i.colors.join(", ")}` : ""}
            </p>
            <PhotoStrip photos={i.photos} />
          </div>
        ))}
      <PhotoStrip photos={auth.photos} />
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer py-1 hover:text-foreground">{rt("auth_checked", { n: auth.checklist.length })}</summary>
        <ul className="flex list-disc flex-col gap-1 pt-1 pl-5">
          {auth.checklist.map((c, i) => (
            <li key={i}>
              <CheckText text={c} />
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/**
 * Las personas de una orden como en el tablero de Diseño: sus círculos (foto o inicial, PersonAvatar) encimados y sus
 * nombres. Sin foto guardada (diseñadora, pintor), la inicial.
 */
export function PeopleLine({ people, className }: { people: { name: string; photoUrl?: string | null }[]; className?: string }) {
  if (people.length === 0) return null;
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${className ?? ""}`}>
      <span className="flex shrink-0 -space-x-2">
        {people.slice(0, 3).map((p, k) => (
          <span key={k} className="rounded-full ring-2 ring-card">
            <PersonAvatar name={p.name} photoUrl={p.photoUrl ?? null} />
          </span>
        ))}
      </span>
      <span className="truncate">{people.map((p) => p.name).join(", ")}</span>
    </span>
  );
}

/** Quién arma y las autorizaciones dadas. Se ve igual en Taller y en la orden de Diseño. */
export function ShopSummary({ state, action }: { state: ShopState; action?: React.ReactNode }) {
  const { rt } = useRt();
  return (
    <FormSection icon={Hammer} title={rt("sec_shop")} action={action}>
      {state.assemblers.length === 0 ? (
        <p className="text-sm text-muted-foreground">{rt("no_assembler")}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-muted-foreground">{rt("assembled_by")}:</span>
          {state.assemblers.map((p) => (
            <span key={`${p.kind}:${p.id}`} className="inline-flex items-center gap-2 text-foreground">
              <PersonAvatar name={p.name} photoUrl={personPhoto(p)} />
              {p.name}
            </span>
          ))}
        </div>
      )}
      {[...state.authorizations].reverse().map((a) => (
        <AuthorizationCard key={a.id} auth={a} />
      ))}
    </FormSection>
  );
}

/**
 * Lo del taller en la orden abierta (Carlos, 31 dic: como la ficha de un trabajo de Taller). Devuelve sus piezas para
 * que la orden las ponga en su lugar: `changeAssemblers` para el «Cambiar» del encabezado, `history` (las autorizaciones
 * dadas), `footer` (lo que sigue a la derecha y devolver en gris a la izquierda, fijos abajo como en las otras ventanas)
 * y `dialogs`. Cada etapa se ve igual: solo cambian el botón y los datos que ya hay.
 */
export function useShopFlow(order: BoardOrder, options: SupervisorOptions | null, onMoved: (status: ProductionStatus) => void) {
  const { rt } = useRt();
  const [open, setOpen] = React.useState<"assemblers" | "authorization" | null>(null);
  const [busy, setBusy] = React.useState(false);
  const hasPaint = order.items.some((i) => i.needsPaint);
  const next = nextStatus(order.status, hasPaint);
  const previous = previousStatus(order.status, lastAuthorization(order.authorizations, "embalaje")?.fromStatus ?? null);

  const moved = (status: ProductionStatus) => {
    const same = status === order.status;
    setOpen(null);
    toast.success(same ? rt("assemblers_saved") : rt("moved_ok", { stage: rt(`order_status_${status}`) }));
    if (!same) onMoved(status);
  };
  const run = async (action: typeof advanceAction) => {
    setBusy(true);
    const res = await action(order.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    moved(res.data);
  };

  const history =
    order.authorizations.length > 0 ? (
      // Las personas ya van arriba: aquí, el historial de lo autorizado (lo último primero).
      <FormSection icon={ClipboardCheck} title={rt("sec_auths")}>
        <div className="flex flex-col gap-3 [&>*:first-child]:border-t-0 [&>*:first-child]:pt-0">
          {[...order.authorizations].reverse().map((a) => (
            <AuthorizationCard key={a.id} auth={a} />
          ))}
        </div>
      </FormSection>
    ) : null;

  const footer =
    options && (next || previous) ? (
      <DialogFooter className={`${DIALOG_STICKY_FOOTER_CLASS} flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between [&>button]:max-sm:w-full`}>
        {previous ? (
          <ConfirmButton
            icon={Undo2}
            className="text-muted-foreground"
            label={rt("return_to", { stage: stageName(rt, previous) })}
            confirmLabel={rt("go_confirm")}
            disabled={busy}
            onConfirm={() => void run(returnAction)}
          />
        ) : (
          <span className="max-sm:hidden" />
        )}
        {next && (
          <Button disabled={busy} onClick={() => (next === "en_armado" ? setOpen("assemblers") : next === "en_pintura" || next === "en_embalaje" ? setOpen("authorization") : void run(advanceAction))}>
            {rt(`go_${next}`)}
            <ArrowRight className="size-4" />
          </Button>
        )}
      </DialogFooter>
    ) : null;

  const dialogs = options ? (
    <>
      {open === "assemblers" && <AssemblersDialog order={order} people={options.assemblers} onClose={() => setOpen(null)} onMoved={moved} />}
      {open === "authorization" && <AuthorizationDialog order={order} kind={next === "en_pintura" ? "pintura" : "embalaje"} options={options} onClose={() => setOpen(null)} onMoved={moved} />}
    </>
  ) : null;

  return { changeAssemblers: options && order.status === "en_armado" ? () => setOpen("assemblers") : undefined, history, footer, dialogs };
}

/** La diseñadora con la foto de su ficha de Personal (si tiene; si no, su inicial). */
export function designerOf(order: BoardOrder): { name: string; photoUrl: string | null } | null {
  if (!order.designerName) return null;
  return { name: order.designerName, photoUrl: order.designerPhotoPath ? photoUrl("employee-photos", order.designerPhotoPath, THUMB_WIDTH) : null };
}

/** Quien recibió la orden en esa etapa (el pintor, quien embala), con su foto. */
function receiverOf(order: BoardOrder, kind: "pintura" | "embalaje"): { name: string; photoUrl: string | null } | null {
  const a = lastAuthorization(order.authorizations, kind);
  if (!a?.receivedByName) return null;
  return { name: a.receivedByName, photoUrl: a.receivedBy ? personPhoto(a.receivedBy) : null };
}

/** Un dato del encabezado: su nombre arriba y el valor abajo, como la ficha de un trabajo de Taller. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      {/* Alto de la foto: las fechas quedan a la altura de los nombres de al lado. */}
      <dd className="flex min-h-7 items-center break-words text-foreground">{children}</dd>
    </div>
  );
}

/**
 * Lo del taller dentro del encabezado de la orden (Carlos, 31 dic: como la ficha de un trabajo de Taller): quién arma
 * (con «Cambiar» mientras se arma), quién pinta o embala y la entrega final acordada. Lo que no aplica todavía, no sale.
 */
export function ShopFacts({ order, onChangeAssemblers }: { order: BoardOrder; onChangeAssemblers?: () => void }) {
  const { rt } = useRt();
  const paint = lastAuthorization(order.authorizations, "pintura");
  const painter = receiverOf(order, "pintura");
  const packer = receiverOf(order, "embalaje");
  return (
    <>
      {/* Recibida no tiene armador: si se devolvió desde armado, quien la armaba no se muestra (Carlos, 31 dic). */}
      {order.assemblers.length > 0 && order.status !== "recibida" && (
        <Fact label={rt("assembled_by")}>
          {/* Se cambia tocando sus caras, como la diseñadora en la ficha del ítem de Diseño (Carlos, 31 dic: sin botón aparte). */}
          {onChangeAssemblers ? (
            <button
              type="button"
              title={rt("change")}
              onClick={onChangeAssemblers}
              className="-ml-0.5 flex min-w-0 max-w-full items-center rounded-full py-0.5 pr-2 pl-0.5 text-left hover:bg-card/70"
            >
              <PeopleLine people={order.assemblers.map((p) => ({ name: p.name, photoUrl: personPhoto(p) }))} />
            </button>
          ) : (
            <PeopleLine people={order.assemblers.map((p) => ({ name: p.name, photoUrl: personPhoto(p) }))} />
          )}
        </Fact>
      )}
      {painter && (
        <Fact label={rt("paint_by")}>
          <PeopleLine people={[painter]} />
        </Fact>
      )}
      {packer && (
        <Fact label={rt("pack_by")}>
          <PeopleLine people={[packer]} />
        </Fact>
      )}
      {paint?.finalDate && (
        <Fact label={rt("f_final_date")}>
          <DueDate dueDate={paint.finalDate} done={order.status === "instalada"} gender="f" />
        </Fact>
      )}
    </>
  );
}

/** Quién tiene la orden según su etapa (Carlos, 22 dic: con sus caras, como Diseño): la diseñadora hasta que se arma, los
 * que arman, el pintor, quien recibe en embalaje. */
export function orderPeople(order: BoardOrder): { name: string; photoUrl?: string | null }[] {
  if (order.status === "en_armado") return order.assemblers.map((p) => ({ name: p.name, photoUrl: personPhoto(p) }));
  const r = order.status === "en_pintura" ? receiverOf(order, "pintura") : order.status === "en_embalaje" ? receiverOf(order, "embalaje") : null;
  if (r) return [r];
  return order.designerName ? [designerOf(order)!] : [];
}

/** En la tarjeta, la entrega final acordada al pasar a pintura (las personas van en el pie, con `orderPeople`). */
export function ShopTileLine({ order }: { order: BoardOrder }) {
  const paint = lastAuthorization(order.authorizations, "pintura");
  if (!paint?.finalDate || order.status === "en_armado") return null;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <DueDate dueDate={paint.finalDate} done={order.status === "instalada"} gender="f" />
    </span>
  );
}
