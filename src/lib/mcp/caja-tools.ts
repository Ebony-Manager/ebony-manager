import "server-only";

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import * as caja from "@/services/caja";
import { similarExpense } from "@/lib/caja/duplicates";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { CASH_CATEGORIES, type CashCategory } from "@/types/caja";
import type { McpUser } from "./auth";
import { CODE_MISMATCH, NEXT_STEP, READ_ONLY, confirmationCode, fail, fold, makeReadRegistrar, ok, usd } from "./shared";

/**
 * Caja menuda: consultar el saldo y anotar gastos desde el chat (Karina le dice a Claude «mandé $3 de InDrive a Pedro»).
 * La base revisa el permiso de cada caja; reponer se hace en la app (se cuenta el efectivo).
 */

const CATEGORY_LABEL: Record<CashCategory, string> = {
  gasolina: "Gasolina",
  transporte: "InDrive / taxi",
  suministros: "Suministros",
  herramienta: "Herramienta",
  otro: "Otro",
};

export function registerCajaTools(server: McpServer, user: McpUser) {
  const guard = makeReadRegistrar(user);

  const pickBox = (boxes: Awaited<ReturnType<typeof caja.getCashBoxes>>, q?: string) => {
    if (!q) {
      const mine = boxes.find((b) => b.holderEmail.toLowerCase() === (user.email ?? "").toLowerCase());
      if (mine) return mine;
      if (boxes.length === 1) return boxes[0];
      throw new Error(`¿Qué caja? ${boxes.map((b) => b.name).join(" o ")}.`);
    }
    const f = fold(q);
    const hits = boxes.filter((b) => b.id === q || fold(b.name).includes(f));
    if (hits.length === 1) return hits[0];
    throw new Error(hits.length ? `Varias cajas coinciden: ${hits.map((b) => b.name).join(", ")}.` : `No encontré la caja "${q}". Hay: ${boxes.map((b) => b.name).join(", ")}.`);
  };

  server.registerTool(
    "caja_menuda",
    {
      title: "Caja menuda: saldo y gastos",
      description:
        "Las cajas menudas que ves (la tuya, o todas si repones): saldo, fondo, si está por reponer (bajo $30) y los gastos desde la última reposición. Sirve para '¿cuánto queda en la caja?' o '¿en qué se gastó?'.",
      inputSchema: { caja: z.string().optional().describe("Nombre de la caja (camión, oficina); sin esto, todas las que ves") },
      annotations: READ_ONLY,
    },
    guard("caja_menuda", ["caja"], async (args: { caja?: string }) => {
      const boxes = await caja.getCashBoxes();
      if (!boxes.length) return fail("No tienes una caja menuda asignada.");
      const list = args.caja ? [pickBox(boxes, args.caja)] : boxes;
      return ok(
        list.map((b) => ({
          caja: b.name,
          saldo: usd(b.balanceCents),
          fondo: usd(b.fundCents),
          por_reponer: b.history.length > 0 && b.balanceCents < b.alertCents,
          ultima_reposicion: b.history[0]?.at.slice(0, 10) ?? null,
          gastos_del_periodo: b.open.map((e) => ({
            fecha: e.spentOn,
            monto: usd(e.amountCents),
            en_que: CATEGORY_LABEL[e.category],
            detalle: e.description,
            proyecto: e.projectName,
            anoto: e.createdByName,
            con_foto: e.photos.length > 0,
          })),
        })),
      );
    }),
  );

  server.registerTool(
    "registrar_gasto_caja",
    {
      title: "Anotar un gasto de caja menuda (con vista previa)",
      description:
        "Anota un gasto en una caja menuda (por ejemplo «mandé $3 de InDrive a Pedro para Park Eleven»): baja el saldo y, si queda bajo $30, avisa para reponerla. Desde el chat va sin foto (solo quien repone las cajas puede). SIEMPRE en dos pasos: primero sin `confirmar` (vista previa con el saldo que queda; no guarda nada); solo si la persona aprueba, vuelve a llamar con los MISMOS datos, `confirmar: true` y el código.",
      inputSchema: {
        monto: z.number().positive().describe("Dólares"),
        en_que: z.enum(CASH_CATEGORIES as [CashCategory, ...CashCategory[]]).describe("gasolina, transporte (InDrive o taxi), suministros, herramienta u otro"),
        detalle: z.string().min(1).describe("Qué fue y para quién, ej. «InDrive de Pedro al PH Park Eleven»"),
        caja: z.string().optional().describe("Nombre de la caja; sin esto, la tuya"),
        proyecto: z.string().optional().describe("Nombre del proyecto, si el gasto es de un proyecto"),
        fecha: z.string().optional().describe("YYYY-MM-DD; por defecto hoy"),
        confirmar: z.boolean().optional(),
        codigo_confirmacion: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guard(
      "registrar_gasto_caja",
      ["caja_reponer"],
      async (args: { monto: number; en_que: CashCategory; detalle: string; caja?: string; proyecto?: string; fecha?: string; confirmar?: boolean; codigo_confirmacion?: string }) => {
        const fecha = args.fecha ?? todayInPanama();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fail("La fecha debe ser YYYY-MM-DD.");
        const boxes = await caja.getCashBoxes();
        if (!boxes.length) return fail("No ves ninguna caja menuda.");
        const box = pickBox(boxes, args.caja);
        let project: { id: string; name: string } | null = null;
        if (args.proyecto) {
          const projects = await caja.getCashProjects();
          const f = fold(args.proyecto);
          const exact = projects.filter((p) => p.id === args.proyecto || fold(p.name) === f);
          const hits = exact.length ? exact : projects.filter((p) => fold(p.name).includes(f));
          if (hits.length === 0) return fail(`No encontré un proyecto activo que coincida con "${args.proyecto}".`);
          if (hits.length > 1) return fail(`Varios proyectos coinciden: ${hits.slice(0, 10).map((p) => p.name).join("; ")}. Pregunta cuál.`);
          project = hits[0];
        }
        const cents = Math.round(args.monto * 100);
        const plan = { box: box.id, cents, category: args.en_que, detail: args.detalle.trim(), project: project?.id ?? null, fecha };
        const code = confirmationCode(user.id, "registrar_gasto_caja", plan);
        const after = box.balanceCents - cents;
        if (!args.confirmar) {
          // Mismo día nada más: en la oficina se repiten los InDrive del mismo monto entre semana.
          const similar = similarExpense([...box.open, ...box.history.flatMap((r) => r.expenses)], { amountCents: cents, category: args.en_que, spentOn: fecha }, 0);
          return ok({
            estado: "VISTA PREVIA — no se ha guardado nada",
            caja: box.name,
            fecha,
            monto: usd(cents),
            en_que: CATEGORY_LABEL[args.en_que],
            detalle: plan.detail,
            proyecto: project?.name ?? null,
            saldo_antes: usd(box.balanceCents),
            saldo_despues: usd(after),
            ...(after < box.alertCents ? { aviso: "Con este gasto la caja queda bajo $30: toca reponerla." } : {}),
            ...(similar ? { posible_repetido: `Ya hay un gasto del mismo día, monto y categoría: «${similar.description}». Pregunta si es otro antes de confirmar.` } : {}),
            codigo_confirmacion: code,
            siguiente_paso: NEXT_STEP,
          });
        }
        if (args.codigo_confirmacion !== code) return fail(CODE_MISMATCH);
        await caja.addExpense(box.id, { amountCents: cents, category: args.en_que, description: plan.detail, projectId: plan.project, photos: [], spentOn: fecha });
        await dispatchNotices().catch(() => undefined);
        return ok({ estado: "Gasto anotado", caja: box.name, saldo: usd(after), ...(after < box.alertCents ? { aviso: "La caja quedó bajo $30: toca reponerla (en la app, Caja → Reponer)." } : {}) });
      },
    ),
  );
}
