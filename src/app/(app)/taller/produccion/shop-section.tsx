"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ArrowRight, Hammer, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { DueDate } from "@/components/shared/due-date";
import { FormSection } from "@/components/shared/form-section";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { StepPath } from "@/components/shared/step-path";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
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
export function ShopSteps({ status, hasPaint }: { status: ProductionStatus; hasPaint: boolean }) {
  const { rt } = useRt();
  const path: ProductionStatus[] = ["recibida"];
  for (let s = nextStatus("recibida", hasPaint || status === "en_pintura"); s; s = nextStatus(s, hasPaint || status === "en_pintura")) path.push(s);
  return (
    <StepPath
      compact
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
              <PeopleLine people={[{ name: auth.receivedByName }]} />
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

/** Lo del taller en la orden abierta: el recorrido, quién arma, lo autorizado y, a quien supervisa, mover la orden. */
export function ShopSection({ order, options, onMoved }: { order: BoardOrder; options: SupervisorOptions | null; onMoved: (status: ProductionStatus) => void }) {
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

  return (
    <div className="flex flex-col gap-4">
      {/* El recorrido va en el encabezado de la orden (OrderCard), como en Diseño. Sin nada anotado todavía no hay bloque: solo el botón de lo que sigue. */}
      {(order.assemblers.length > 0 || order.authorizations.length > 0) && (
        <ShopSummary
          state={order}
          action={
            options && order.status === "en_armado" ? (
              <Button size="sm" variant="outline" onClick={() => setOpen("assemblers")}>
                {rt("change")}
              </Button>
            ) : undefined
          }
        />
      )}
      {options && (next || previous) && (
        // Lo que sigue es el botón principal (a todo el ancho en el teléfono); devolver queda discreto, en gris.
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between [&>button]:max-sm:w-full">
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
          {next === "en_armado" && (
            <Button onClick={() => setOpen("assemblers")}>
              {rt("go_en_armado")}
              <ArrowRight className="size-4" />
            </Button>
          )}
          {(next === "en_pintura" || next === "en_embalaje") && (
            <Button onClick={() => setOpen("authorization")}>
              {rt(`go_${next}`)}
              <ArrowRight className="size-4" />
            </Button>
          )}
          {(next === "en_instalacion" || next === "instalada") && (
            <Button disabled={busy} onClick={() => void run(advanceAction)}>
              {rt(`go_${next}`)}
              <ArrowRight className="size-4" />
            </Button>
          )}
        </div>
      )}
      {options && open === "assemblers" && <AssemblersDialog order={order} people={options.assemblers} onClose={() => setOpen(null)} onMoved={moved} />}
      {options && open === "authorization" && (
        <AuthorizationDialog order={order} kind={next === "en_pintura" ? "pintura" : "embalaje"} options={options} onClose={() => setOpen(null)} onMoved={moved} />
      )}
    </div>
  );
}

/** Quién tiene la orden según su etapa (Carlos, 22 dic: con sus caras, como Diseño): la diseñadora hasta que se arma, los
 * que arman, el pintor, quien recibe en embalaje. */
export function orderPeople(order: BoardOrder): { name: string; photoUrl?: string | null }[] {
  const receiver = (kind: "pintura" | "embalaje") => lastAuthorization(order.authorizations, kind)?.receivedByName;
  if (order.status === "en_armado") return order.assemblers.map((p) => ({ name: p.name, photoUrl: personPhoto(p) }));
  const r = order.status === "en_pintura" ? receiver("pintura") : order.status === "en_embalaje" ? receiver("embalaje") : null;
  if (r) return [{ name: r }];
  return order.designerName ? [{ name: order.designerName }] : [];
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
