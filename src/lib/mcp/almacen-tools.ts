import "server-only";

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { hasAnyModule } from "@/lib/auth/modules";
import * as almacen from "@/services/almacen";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { formatQty, unitLabel, variantName } from "@/lib/almacen/inventory";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { INTERNAL_USES, type InternalUse, type RequestStatus, type Tool, type ToolCondition, type ToolLoan, type ToolStatus } from "@/types/almacen";
import type { McpUser } from "./auth";
import { CODE_MISMATCH, NEXT_STEP, READ_ONLY, confirmationCode, fail, fold, makeReadRegistrar, matches, ok, usd } from "./shared";

/**
 * Consultas del Almacén — solo lectura, con el módulo Almacén como la
 * pantalla. El costo por unidad solo sale con Compras o Costos del almacén
 * (igual que en la app).
 */

const TOOL_STATUS_LABEL: Record<ToolStatus, string> = {
  disponible: "Disponible",
  prestada: "Prestada",
  reparacion: "En reparación",
  danada: "Dañada",
  perdida: "Perdida",
};
const CONDITION_LABEL: Record<ToolCondition, string> = { bien: "Bien", reparacion: "Necesita reparación", danada: "Dañada", perdida: "Perdida" };
/** «Engalletadora #1»; sin número, solo el nombre. */
const toolName = (t: Pick<Tool, "name" | "number">) => (t.number != null ? `${t.name} #${t.number}` : t.name);

/** Herramientas que coinciden con lo que dijo la persona: por id, por nombre con número exacto, o por nombre. */
function findTools<T extends Pick<Tool, "id" | "name" | "number">>(list: T[], q: string): T[] {
  const byId = list.filter((t) => t.id === q);
  if (byId.length) return byId;
  const raw = fold(q);
  // «Engalletadora 2», «engalletadora no. 2» → «engalletadora #2».
  const numbered = raw.replace(/\s*(?:#|no\.?|numero|nro\.?)?\s*(\d+)$/, " #$1");
  for (const f of [raw, numbered]) {
    const exact = list.filter((t) => fold(toolName(t)) === f);
    if (exact.length) return exact;
  }
  const byName = list.filter((t) => fold(t.name) === raw);
  if (byName.length) return byName;
  return list.filter((t) => fold(toolName(t)).includes(raw));
}

export function registerAlmacenTools(server: McpServer, user: McpUser) {
  const guard = makeReadRegistrar(user);
  const canSeeCosts = () => hasAnyModule(user.profile, ["almacen_costos", "almacen_compras"]);

  server.registerTool(
    "inventario",
    {
      title: "Inventario del almacén",
      description:
        "Productos del almacén con su existencia por variante, el mínimo y el 'pedir hasta', y si está bajo el mínimo. Sirve para '¿cuánto hay de…?' o '¿qué hay que comprar?' (solo_bajo_minimo). El costo por unidad solo aparece con permiso de Compras o Costos del almacén.",
      inputSchema: {
        buscar: z.string().optional().describe("Texto en el nombre del producto, variante o categoría"),
        solo_bajo_minimo: z.boolean().optional().describe("true = solo lo que está en o por debajo del mínimo"),
      },
      annotations: READ_ONLY,
    },
    guard("inventario", ["almacen"], async (args: { buscar?: string; solo_bajo_minimo?: boolean }) => {
      const [items, cats] = await Promise.all([almacen.getCatalog(), almacen.getCategories()]);
      const cat = new Map(cats.map((c) => [c.id, c.name]));
      const costs = canSeeCosts();
      const rows = items
        .filter((it) => it.active)
        .flatMap((it) =>
          it.variants
            .filter((v) => v.active)
            .map((v) => ({ it, v, low: v.minQty != null && v.stockQty <= v.minQty }))
        )
        .filter(({ it, v, low }) => (!args.solo_bajo_minimo || low) && matches(args.buscar, it.name, v.label, it.categoryId ? cat.get(it.categoryId) : null))
        .map(({ it, v, low }) => ({
          producto: v.label ? `${it.name} · ${v.label}` : it.name,
          categoria: it.categoryId ? (cat.get(it.categoryId) ?? null) : null,
          existencia: v.stockQty,
          unidad: it.unit,
          minimo: v.minQty,
          pedir_hasta: v.reorderQty,
          bajo_minimo: low || undefined,
          devolvible: it.kind === "devolvible" || undefined,
          ...(costs ? { costo_unitario: usd(v.unitCostCents) } : {}),
        }));
      return ok({ cantidad: rows.length, productos: rows.slice(0, 400), recortado: rows.length > 400 || undefined });
    })
  );

  server.registerTool(
    "por_devolver",
    {
      title: "Herramientas y envases por devolver",
      description:
        "Lo que la gente tiene prestado del almacén y debe devolver: herramientas y envases, quién lo tiene, desde cuándo, para qué proyecto y si ya está vencido. Útil para '¿quién tiene la engalletadora?' o '¿qué está vencido?'.",
      inputSchema: {
        buscar: z.string().optional().describe("Texto en la herramienta, la persona o el proyecto"),
        solo_vencidos: z.boolean().optional(),
      },
      annotations: READ_ONLY,
    },
    guard("por_devolver", ["almacen"], async (args: { buscar?: string; solo_vencidos?: boolean }) => {
      const rows = (await almacen.getPendingReturns())
        .filter((r) => (!args.solo_vencidos || r.overdue) && matches(args.buscar, r.name, r.person, r.project))
        .map((r) => ({ tipo: r.kind, que: r.name, cantidad: r.kind === "envase" ? `${r.qty} ${r.unit ?? ""}`.trim() : undefined, quien: r.person, proyecto: r.project, desde: r.since, vence: r.dueOn, vencido: r.overdue || undefined }));
      return ok({ cantidad: rows.length, vencidos: rows.filter((r) => r.vencido).length, pendientes: rows });
    })
  );

  server.registerTool(
    "solicitudes_compra",
    {
      title: "Solicitudes de compra",
      description:
        "Lo que se pidió comprar en el almacén (manual o automático por bajo mínimo): qué es, cantidad, proveedor (el elegido o el principal del producto), proyecto, quién lo pidió, cuándo y el estado (pendiente = por pedir, pedido, recibido, cancelado). Por defecto las pendientes y pedidas. `proveedor` filtra por el nombre del proveedor (ej. «Amazon»).",
      inputSchema: {
        estado: z.enum(["pendiente", "pedido", "recibido", "cancelado"]).optional(),
        buscar: z.string().optional(),
        proveedor: z.string().optional(),
      },
      annotations: READ_ONLY,
    },
    guard("solicitudes_compra", ["almacen"], async (args: { estado?: RequestStatus; buscar?: string; proveedor?: string }) => {
      const [reqs, projects, items, suppliers] = await Promise.all([
        almacen.getPurchaseRequests(),
        almacen.getWarehouseProjects(),
        almacen.getCatalog(),
        almacen.getSuppliers(),
      ]);
      const proj = new Map(projects.map((p) => [p.id, p.name]));
      const supName = new Map(suppliers.map((s) => [s.id, s.name]));
      // Como en Compras: el nombre del producto (las automáticas no traen descripción) y su proveedor principal.
      const byVariant = new Map(
        items.flatMap((it) => {
          const primary = it.suppliers.find((x) => x.isPrimary) ?? it.suppliers[0];
          return it.variants.map((v) => [v.id, { name: variantName(it.name, v.label), supplierId: primary?.supplierId ?? null }] as const);
        })
      );
      const costs = canSeeCosts();
      const rows = reqs
        .filter((r) => (args.estado ? r.status === args.estado : r.status === "pendiente" || r.status === "pedido"))
        .map((r) => {
          const ref = r.variantId ? byVariant.get(r.variantId) : undefined;
          const supplierId = r.supplierId ?? ref?.supplierId ?? null;
          return { r, name: ref?.name || r.description, supplier: supplierId ? (supName.get(supplierId) ?? null) : null };
        })
        .filter(({ supplier }) => !args.proveedor || matches(args.proveedor, supplier))
        .filter(({ r, name }) => matches(args.buscar, name, r.createdByName, r.projectId ? proj.get(r.projectId) : null))
        .map(({ r, name, supplier }) => ({
          id: r.id,
          que: name,
          cantidad: `${r.qty} ${r.unit ?? ""}`.trim(),
          proveedor: supplier,
          proyecto: r.projectId ? (proj.get(r.projectId) ?? null) : null,
          motivo: r.reason,
          pedido_por: r.auto ? "Automático (bajo mínimo)" : r.createdByName,
          fecha: r.createdAt.slice(0, 10),
          estado: r.status,
          ...(costs ? { costo_unitario: usd(r.unitCostCents) } : {}),
        }));
      return ok({ cantidad: rows.length, solicitudes: rows });
    })
  );

  const lineSchema = z.object({
    producto: z.string().optional().describe("Nombre del producto (y variante), como aparece en inventario"),
    variante_id: z.string().optional().describe("Id de la variante, si el nombre coincide con varias"),
    cantidad: z.number().positive(),
  });

  server.registerTool(
    "registrar_salida_almacen",
    {
      title: "Registrar salida de material del almacén (con vista previa)",
      description:
        "Registra una entrega de material del almacén a una persona (empleado o contratista), para un proyecto o para uso interno (taller, embalaje, pintura), como 'Salidas' en la app: baja la existencia. A un PINTOR, lo que se lleva se le descuenta en su estado de cuenta a costo + 10%. Si la persona debe un envase de un producto devolvible que se vuelve a llevar, hay que decir si lo devolvió (envase_anterior). Si sale más de lo que dice el inventario, la persona tiene que confirmarlo (sale_mas_de_lo_que_hay) y queda anotado en la salida para el próximo conteo. SIEMPRE en dos pasos: primero sin `confirmar` (vista previa con cada producto, la existencia que queda y avisos; no guarda nada); solo si la persona aprueba, vuelve a llamar con los MISMOS datos, `confirmar: true` y el código.",
      inputSchema: {
        quien: z.string().describe("Nombre de quien se lo lleva (empleado o contratista activo)"),
        proyecto: z.string().optional().describe("Nombre o id del proyecto al que va el material"),
        uso_interno: z.enum(INTERNAL_USES as [InternalUse, ...InternalUse[]]).optional().describe("Si no va a un proyecto: taller, embalaje o pintura"),
        productos: z.array(lineSchema).min(1).max(50),
        fecha: z.string().optional().describe("YYYY-MM-DD; por defecto hoy"),
        notas: z.string().optional(),
        envase_anterior: z.enum(["devuelto", "no_devuelto"]).optional().describe("Solo si la vista previa lo pide: si devolvió el envase anterior"),
        sale_mas_de_lo_que_hay: z
          .boolean()
          .optional()
          .describe("Solo si la vista previa avisa que sale más de lo que dice el inventario y la persona confirma que de verdad sale (queda anotado para revisar en el próximo conteo)"),
        confirmar: z.boolean().optional(),
        codigo_confirmacion: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guard(
      "registrar_salida_almacen",
      ["almacen"],
      async (args: {
        quien: string;
        proyecto?: string;
        uso_interno?: InternalUse;
        productos: z.infer<typeof lineSchema>[];
        fecha?: string;
        notas?: string;
        envase_anterior?: "devuelto" | "no_devuelto";
        sale_mas_de_lo_que_hay?: boolean;
        confirmar?: boolean;
        codigo_confirmacion?: string;
      }) => {
        const fecha = args.fecha ?? todayInPanama();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fail("La fecha debe ser YYYY-MM-DD.");
        if (!!args.proyecto === !!args.uso_interno) return fail("Indica a qué va: un proyecto o un uso interno (taller, embalaje o pintura), uno de los dos.");
        const [people, projects, items] = await Promise.all([almacen.getInventoryPeople(), almacen.getWarehouseProjects(), almacen.getCatalog()]);

        const pick = <T,>(list: T[], name: (x: T) => string, id: (x: T) => string, q: string, what: string): T => {
          const f = fold(q);
          const exact = list.filter((x) => id(x) === q || fold(name(x)) === f);
          const hits = exact.length ? exact : list.filter((x) => fold(name(x)).includes(f));
          if (hits.length === 1) return hits[0];
          if (hits.length === 0) throw new Error(`No encontré ${what} que coincida con "${q}".`);
          throw new Error(`Varios coinciden con "${q}": ${hits.slice(0, 10).map(name).join("; ")}. Pregunta cuál.`);
        };
        const person = pick(people.filter((p) => p.active), (p) => p.name, (p) => p.id, args.quien, "una persona activa");
        const project = args.proyecto ? pick(projects.filter((p) => p.active), (p) => p.name, (p) => p.id, args.proyecto, "un proyecto activo") : null;

        const variants = items
          .filter((it) => it.active)
          .flatMap((it) => it.variants.filter((v) => v.active).map((v) => ({ it, v, name: variantName(it.name, v.label) })));
        const lines = args.productos.map((p) => {
          let ref = p.variante_id ? variants.find((x) => x.v.id === p.variante_id) : undefined;
          if (p.variante_id && !ref) throw new Error(`La variante ${p.variante_id} no existe o está inactiva.`);
          if (!ref) {
            if (!p.producto) throw new Error("Cada producto necesita su nombre o variante_id.");
            const f = fold(p.producto);
            const exact = variants.filter((x) => fold(x.name) === f);
            const hits = exact.length ? exact : variants.filter((x) => fold(x.name).includes(f));
            if (hits.length === 0) throw new Error(`No encontré "${p.producto}" en el inventario. Usa la herramienta inventario.`);
            if (hits.length > 1)
              throw new Error(`"${p.producto}" coincide con varios: ${hits.slice(0, 12).map((x) => `${x.name} (variante_id ${x.v.id})`).join("; ")}. Pregunta cuál y usa variante_id.`);
            ref = hits[0];
          }
          if (!ref.it.allowsDecimals && !Number.isInteger(p.cantidad)) throw new Error(`${ref.name} no se entrega en fracciones.`);
          return { ...ref, qty: p.cantidad };
        });
        if (new Set(lines.map((l) => l.v.id)).size !== lines.length) return fail("Un producto aparece dos veces: júntalo en una línea.");

        // Envases que debe de un devolvible que se vuelve a llevar (como la pantalla).
        const pending = await almacen.getPendingReturns({ kind: person.kind, id: person.id });
        const owed = pending.filter((pr) => pr.kind === "envase" && lines.some((l) => l.it.kind === "devolvible" && l.name === pr.name));
        const owedNames = [...new Set(owed.map((o) => o.name))].join(", ");
        if (owed.length > 0 && !args.envase_anterior)
          return fail(`${person.name} no ha devuelto el envase anterior de: ${owedNames}. Pregúntale a la persona si lo devolvió y vuelve a pedir la vista previa con envase_anterior: "devuelto" o "no_devuelto".`);

        const isPainter = person.kind === "contratista" && person.contractorType === "pintor";
        const costs = canSeeCosts();
        const charge = lines.reduce((s, l) => s + (l.v.unitCostCents ?? 0) * l.qty, 0);
        const missingCost = lines.filter((l) => l.v.unitCostCents == null).map((l) => l.name);
        // Sacar más de lo que dice el inventario: como la app, se pide confirmar y queda anotado en la salida.
        const qtyUnit = (q: number, unit: string) => `${formatQty(q)} ${unitLabel(unit, q)}`;
        const short = lines
          .filter((l) => l.qty > l.v.stockQty)
          .map((l) => `${l.name}: hay ${qtyUnit(Math.max(0, l.v.stockQty), l.it.unit)} y salen ${qtyUnit(l.qty, l.it.unit)}`);
        const notes =
          [
            args.notas?.trim(),
            owed.length > 0 && args.envase_anterior === "no_devuelto" ? `Entregado sin devolver el envase anterior de: ${owedNames}.` : "",
            short.length > 0 ? `Salió más de lo que había en el inventario: ${short.join(" · ")}` : "",
          ]
            .filter(Boolean)
            .join("\n") || null;

        const plan = {
          fecha,
          recipient: { kind: person.kind, id: person.id },
          projectId: project?.id ?? null,
          internalUse: args.uso_interno ?? null,
          lines: lines.map((l) => ({ variantId: l.v.id, qty: l.qty })),
          notes,
          containers: owed.length > 0 ? args.envase_anterior : null,
        };
        const code = confirmationCode(user.id, "registrar_salida_almacen", plan);
        if (!args.confirmar) {
          return ok({
            estado: "VISTA PREVIA — no se ha guardado nada",
            fecha,
            se_lo_lleva: `${person.name} (${person.kind === "empleado" ? "empleado" : `contratista${person.contractorType ? ` ${person.contractorType}` : ""}`})`,
            destino: project ? `Proyecto ${project.name}` : `Uso interno: ${args.uso_interno}`,
            productos: lines.map((l) => ({
              producto: l.name,
              cantidad: `${l.qty} ${l.it.unit}`,
              existencia_antes: l.v.stockQty,
              existencia_despues: l.v.stockQty - l.qty,
              aviso: l.qty > l.v.stockQty ? "Sale más de lo que hay en el inventario" : undefined,
            })),
            ...(isPainter
              ? {
                  descuento_al_pintor:
                    costs || missingCost.length === 0
                      ? `Se le descuenta en su estado de cuenta a costo + 10%${costs ? `: $${(Math.round(charge * 1.1) / 100).toFixed(2)}` : ""}.`
                      : "Se le descuenta en su estado de cuenta a costo + 10%.",
                  ...(missingCost.length ? { sin_costo_no_se_cobra: missingCost } : {}),
                }
              : {}),
            ...(owed.length ? { envase_anterior: args.envase_anterior === "devuelto" ? `Se marca devuelto el envase de: ${owedNames}.` : `Queda anotado que se entregó sin devolver el envase de: ${owedNames}.` } : {}),
            ...(short.length
              ? {
                  sale_mas_de_lo_que_hay: `${short.join(" · ")}. Si de verdad está en el almacén, falta registrar una entrada (una compra recibida). Si sigues, la salida queda anotada para revisarla en el próximo conteo.`,
                }
              : {}),
            notas: notes,
            codigo_confirmacion: code,
            siguiente_paso: short.length
              ? "Muéstrale a la persona el aviso de que sale más de lo que hay y pregúntale si de verdad sale. Solo si dice que sí, llama de nuevo con los mismos datos, sale_mas_de_lo_que_hay: true, confirmar: true y este codigo_confirmacion."
              : NEXT_STEP,
          });
        }
        if (args.codigo_confirmacion !== code) return fail(CODE_MISMATCH);
        if (short.length > 0 && !args.sale_mas_de_lo_que_hay)
          return fail(`Sale más de lo que hay en el inventario (${short.join(" · ")}). Pregúntale a la persona si de verdad sale; solo con su sí, vuelve a llamar con sale_mas_de_lo_que_hay: true.`);
        await almacen.registerIssue({
          issuedOn: fecha,
          recipient: plan.recipient,
          projectId: plan.projectId,
          internalUse: plan.internalUse,
          notes,
          lines: plan.lines,
        });
        // Después de la salida: si la salida falla, el envase no queda marcado como devuelto.
        if (owed.length > 0 && args.envase_anterior === "devuelto") await almacen.returnContainers(owed.map((o) => o.id));
        // Si un producto quedó agotado, su aviso (celular y correo) sale ya.
        await dispatchNotices();
        return ok({ estado: "REGISTRADA", se_lo_lleva: person.name, productos: lines.map((l) => `${l.name} × ${l.qty}`), descontado_al_pintor: isPainter || undefined });
      }
    )
  );

  // ── Herramientas: ver, prestar y devolver (como Almacén → Herramientas) ──

  server.registerTool(
    "herramientas",
    {
      title: "Herramientas del almacén",
      description:
        "Las herramientas del almacén con su estado (disponible, prestada, en reparación, dañada, perdida) y, si está prestada, quién la tiene, para qué proyecto, desde cuándo, cuándo debe devolverla y si está vencida. Útil antes de prestar ('¿hay una engalletadora disponible?') o para '¿quién tiene el taladro?'.",
      inputSchema: {
        buscar: z.string().optional().describe("Nombre de la herramienta (o parte), o de quien la tiene"),
        estado: z.enum(["disponible", "prestada", "reparacion", "danada", "perdida"]).optional(),
      },
      annotations: READ_ONLY,
    },
    guard("herramientas", ["almacen"], async (args: { buscar?: string; estado?: ToolStatus }) => {
      const [{ tools, loans }, people, projects] = await Promise.all([almacen.getTools(), almacen.getInventoryPeople(), almacen.getWarehouseProjects()]);
      const today = todayInPanama();
      const personName = (l: ToolLoan) => people.find((p) => p.id === (l.employeeId ?? l.contractorId))?.name ?? null;
      const proj = new Map(projects.map((p) => [p.id, p.name]));
      const open = new Map(loans.filter((l) => !l.returnedOn).map((l) => [l.toolId, l]));
      const rows = tools
        .filter((t) => t.active && (!args.estado || t.status === args.estado))
        .map((t) => ({ t, loan: open.get(t.id) }))
        .filter(({ t, loan }) => matches(args.buscar, toolName(t), t.brand, loan ? personName(loan) : null))
        .map(({ t, loan }) => ({
          herramienta: toolName(t),
          marca: t.brand,
          estado: TOOL_STATUS_LABEL[t.status],
          ...(loan
            ? {
                la_tiene: personName(loan),
                proyecto: loan.projectId ? (proj.get(loan.projectId) ?? null) : null,
                desde: loan.lentOn,
                devolver_el: loan.dueOn,
                fecha_pactada: loan.hasDueDate || undefined,
                vencida: loan.dueOn < today || undefined,
              }
            : {}),
        }));
      return ok({
        cantidad: rows.length,
        disponibles: rows.filter((r) => r.estado === "Disponible").length,
        herramientas: rows,
        nota: "Un préstamo sin fecha pactada vence a los 7 días.",
      });
    })
  );

  server.registerTool(
    "prestar_herramientas",
    {
      title: "Prestar herramientas (con vista previa)",
      description:
        "Presta una o varias herramientas del almacén a una persona (empleado o contratista activo), como 'Prestar' en Almacén → Herramientas. Solo se prestan las que están disponibles. Opcional: para qué proyecto y la fecha en que debe devolverla (sin fecha, vence a los 7 días). SIEMPRE en dos pasos: primero sin `confirmar` (vista previa y codigo_confirmacion; no guarda nada); solo si la persona aprueba, vuelve a llamar con los MISMOS datos, `confirmar: true` y el código. Si un nombre coincide con varias herramientas disponibles (ej. dos engalletadoras), pregunta cuál (por su número).",
      inputSchema: {
        quien: z.string().describe("Nombre de quien se las lleva"),
        herramientas: z.array(z.string()).min(1).max(20).describe("Nombres de las herramientas, con su número si tienen (ej. 'Engalletadora #2')"),
        proyecto: z.string().optional().describe("Nombre o id del proyecto donde se va a usar"),
        devolver_el: z.string().optional().describe("YYYY-MM-DD; sin fecha vence a los 7 días"),
        notas: z.string().optional(),
        confirmar: z.boolean().optional(),
        codigo_confirmacion: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guard(
      "prestar_herramientas",
      ["almacen"],
      async (args: { quien: string; herramientas: string[]; proyecto?: string; devolver_el?: string; notas?: string; confirmar?: boolean; codigo_confirmacion?: string }) => {
        const today = todayInPanama();
        if (args.devolver_el && !/^\d{4}-\d{2}-\d{2}$/.test(args.devolver_el)) return fail("devolver_el debe ser YYYY-MM-DD.");
        if (args.devolver_el && args.devolver_el < today) return fail("La fecha de devolución ya pasó.");
        const [{ tools, loans }, people, projects] = await Promise.all([almacen.getTools(), almacen.getInventoryPeople(), almacen.getWarehouseProjects()]);

        const pickOne = <T,>(list: T[], name: (x: T) => string, id: (x: T) => string, q: string, what: string): T => {
          const f = fold(q);
          const exact = list.filter((x) => id(x) === q || fold(name(x)) === f);
          const hits = exact.length ? exact : list.filter((x) => fold(name(x)).includes(f));
          if (hits.length === 1) return hits[0];
          if (hits.length === 0) throw new Error(`No encontré ${what} que coincida con "${q}".`);
          throw new Error(`Varios coinciden con "${q}": ${hits.slice(0, 10).map(name).join("; ")}. Pregunta cuál.`);
        };
        const person = pickOne(people.filter((p) => p.active), (p) => p.name, (p) => p.id, args.quien, "una persona activa");
        const project = args.proyecto ? pickOne(projects.filter((p) => p.active), (p) => p.name, (p) => p.id, args.proyecto, "un proyecto activo") : null;

        const active = tools.filter((t) => t.active);
        const openLoan = new Map(loans.filter((l) => !l.returnedOn).map((l) => [l.toolId, l]));
        const holder = (t: Tool) => {
          const l = openLoan.get(t.id);
          return l ? people.find((p) => p.id === (l.employeeId ?? l.contractorId))?.name : undefined;
        };
        const picked = args.herramientas.map((q) => {
          const hits = findTools(active, q);
          if (hits.length === 0) throw new Error(`No encontré la herramienta "${q}". Usa la herramienta herramientas para ver los nombres.`);
          const free = hits.filter((t) => t.status === "disponible");
          if (free.length === 0)
            throw new Error(
              `"${q}" no está disponible: ${hits.map((t) => `${toolName(t)} (${TOOL_STATUS_LABEL[t.status]}${t.status === "prestada" && holder(t) ? `, la tiene ${holder(t)}` : ""})`).join("; ")}.`
            );
          if (free.length > 1) throw new Error(`Hay varias "${q}" disponibles: ${free.map(toolName).join("; ")}. Pregunta cuál (por su número).`);
          return free[0];
        });
        if (new Set(picked.map((t) => t.id)).size !== picked.length) return fail("Una herramienta aparece dos veces.");

        const plan = {
          toolIds: picked.map((t) => t.id),
          recipient: { kind: person.kind, id: person.id },
          projectId: project?.id ?? null,
          dueOn: args.devolver_el ?? null,
          notes: args.notas?.trim() || null,
        };
        const code = confirmationCode(user.id, "prestar_herramientas", plan);
        if (!args.confirmar) {
          return ok({
            estado: "VISTA PREVIA — no se ha guardado nada",
            se_las_lleva: person.name,
            herramientas: picked.map(toolName),
            proyecto: project?.name ?? null,
            devolver_el: args.devolver_el ?? "Sin fecha pactada: vence a los 7 días",
            notas: plan.notes,
            codigo_confirmacion: code,
            siguiente_paso: NEXT_STEP,
          });
        }
        if (args.codigo_confirmacion !== code) return fail(CODE_MISMATCH);
        const n = await almacen.lendTools(plan);
        return ok({ estado: "PRESTADAS", se_las_lleva: person.name, herramientas: picked.map(toolName), cantidad: n });
      }
    )
  );

  server.registerTool(
    "devolver_herramienta",
    {
      title: "Registrar devolución de una herramienta (con vista previa)",
      description:
        "Registra que devolvieron una herramienta prestada, como 'Devolver' en Almacén → Herramientas, con cómo llegó: bien (vuelve a quedar disponible), necesita reparación, dañada o perdida (queda con ese estado y no se puede prestar). Pregunta cómo llegó si la persona no lo dijo. SIEMPRE en dos pasos: primero sin `confirmar` (vista previa y codigo_confirmacion; no guarda nada); solo si la persona aprueba, vuelve a llamar con los MISMOS datos, `confirmar: true` y el código.",
      inputSchema: {
        herramienta: z.string().describe("Nombre de la herramienta, con su número si tiene (ej. 'Engalletadora #2')"),
        quien: z.string().optional().describe("Quién la devuelve, si hace falta para distinguir"),
        como_llego: z.enum(["bien", "reparacion", "danada", "perdida"]).describe("bien, reparacion (necesita reparación), danada o perdida"),
        fecha: z.string().optional().describe("YYYY-MM-DD en que la devolvió; por defecto hoy"),
        notas: z.string().optional(),
        confirmar: z.boolean().optional(),
        codigo_confirmacion: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guard(
      "devolver_herramienta",
      ["almacen"],
      async (args: { herramienta: string; quien?: string; como_llego: ToolCondition; fecha?: string; notas?: string; confirmar?: boolean; codigo_confirmacion?: string }) => {
        const today = todayInPanama();
        const fecha = args.fecha ?? today;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fail("La fecha debe ser YYYY-MM-DD.");
        if (fecha > today) return fail("La fecha de devolución no puede ser futura.");
        const [{ tools, loans }, people] = await Promise.all([almacen.getTools(), almacen.getInventoryPeople()]);
        const personOf = (l: ToolLoan) => people.find((p) => p.id === (l.employeeId ?? l.contractorId))?.name ?? null;
        const open = loans.filter((l) => !l.returnedOn);
        const lentTools = tools.filter((t) => open.some((l) => l.toolId === t.id));
        let hits = findTools(lentTools, args.herramienta);
        if (args.quien) hits = hits.filter((t) => matches(args.quien, personOf(open.find((l) => l.toolId === t.id)!)));
        if (hits.length === 0) {
          const any = findTools(tools, args.herramienta);
          return fail(
            any.length
              ? `"${args.herramienta}" no está prestada${args.quien ? ` a ${args.quien}` : ""}: ${any.map((t) => `${toolName(t)} (${TOOL_STATUS_LABEL[t.status]})`).join("; ")}.`
              : `No encontré la herramienta "${args.herramienta}".`
          );
        }
        if (hits.length > 1)
          return fail(
            `Varias prestadas coinciden con "${args.herramienta}": ${hits.map((t) => `${toolName(t)} (la tiene ${personOf(open.find((l) => l.toolId === t.id)!) ?? "?"})`).join("; ")}. Pregunta cuál.`
          );
        const tool = hits[0];
        const loan = open.find((l) => l.toolId === tool.id)!;
        if (fecha < loan.lentOn) return fail(`Se prestó el ${loan.lentOn}: la devolución no puede ser antes.`);

        const plan = { loanId: loan.id, condition: args.como_llego, notes: args.notas?.trim() || null, returnedOn: fecha };
        const code = confirmationCode(user.id, "devolver_herramienta", plan);
        if (!args.confirmar) {
          return ok({
            estado: "VISTA PREVIA — no se ha guardado nada",
            herramienta: toolName(tool),
            la_devuelve: personOf(loan),
            prestada_el: loan.lentOn,
            devuelta_el: fecha,
            como_llego: CONDITION_LABEL[args.como_llego],
            queda: args.como_llego === "bien" ? "Disponible para prestar" : `${TOOL_STATUS_LABEL[args.como_llego]}: no se puede prestar hasta que se cambie en la app`,
            notas: plan.notes,
            codigo_confirmacion: code,
            siguiente_paso: NEXT_STEP,
          });
        }
        if (args.codigo_confirmacion !== code) return fail(CODE_MISMATCH);
        await almacen.returnTool(plan.loanId, plan.condition, plan.notes, plan.returnedOn);
        return ok({ estado: "DEVUELTA", herramienta: toolName(tool), como_llego: CONDITION_LABEL[args.como_llego] });
      }
    )
  );
}
