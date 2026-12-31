import { Drill, Package, Palmtree, Ban, Briefcase, CalendarClock, CalendarX, CircleDashed, CircleDot, CirclePause, Flag, Hammer, PaintBucket, CircleCheck, CircleX, Clock, FilePen, HandHelping, PackageCheck, PackageOpen, PackageX, RefreshCw, Send, ShieldAlert, ShoppingCart, UserRound, SearchX, Truck, TriangleAlert, Wrench, type LucideIcon } from "lucide-react";

/**
 * Los estados de la app, cada uno con UN ícono y UN tono (colores del tema),
 * definidos una sola vez (ver UI-RULES.md). La etiqueta de una fila y la
 * opción del filtro que la selecciona usan el mismo: así "Sin stock" se ve
 * igual en la lista, en el filtro y en un resumen. El color nunca es la única
 * señal: siempre va con su ícono (y su texto).
 *
 * Un estado nuevo se agrega acá primero, y después se usa con <StatusBadge>
 * y en `options` de los filtros (`icon: STATUS.stock_out.icon`).
 */
export type StatusTone = "ok" | "warn" | "error" | "info" | "muted";

export interface StatusDef {
  icon: LucideIcon;
  tone: StatusTone;
}

export const STATUS = {
  stock_ok: { icon: CircleCheck, tone: "ok" },
  stock_low: { icon: TriangleAlert, tone: "warn" },
  stock_out: { icon: PackageX, tone: "error" },
  // Inspecciones: un detalle (o una obra/visita con detalles) pendiente o ya resuelto
  insp_pendiente: { icon: Clock, tone: "warn" },
  insp_resuelto: { icon: CircleCheck, tone: "ok" },
  // Un detalle ya programado para un día (y quién lo atiende).
  insp_programado: { icon: CalendarClock, tone: "info" },
  // Planilla: días de asistencia que impiden importar a una persona; la quincena vigente del salario.
  att_bloqueado: { icon: TriangleAlert, tone: "warn" },
  salary_actual: { icon: CircleDot, tone: "info" },
  /** Quincena: el empleado tiene días de vacación en el período (mismo ícono que la tarjeta de vacaciones). */
  emp_vacaciones: { icon: Palmtree, tone: "info" },
  // Diseño: la etapa de cada ítem (mueble) de un proyecto
  item_por_medir: { icon: CircleDashed, tone: "muted" },
  item_en_diseno: { icon: FilePen, tone: "info" },
  item_aprobado: { icon: CircleCheck, tone: "ok" },
  item_en_produccion: { icon: Hammer, tone: "info" },
  // Orden de producción (Diseño → revisión de Brainer → pedidos → taller).
  order_borrador: { icon: FilePen, tone: "muted" },
  order_en_revision: { icon: Send, tone: "warn" },
  order_por_corregir: { icon: TriangleAlert, tone: "error" },
  order_aprobada: { icon: CircleCheck, tone: "ok" },
  order_pedida: { icon: Truck, tone: "info" },
  order_recibida: { icon: PackageCheck, tone: "ok" },
  order_en_taller: { icon: Hammer, tone: "info" },
  order_en_armado: { icon: Hammer, tone: "info" },
  order_en_pintura: { icon: PaintBucket, tone: "warn" },
  order_en_embalaje: { icon: Package, tone: "info" },
  order_en_instalacion: { icon: Drill, tone: "warn" },
  order_instalada: { icon: CircleCheck, tone: "ok" },
  order_cancelada: { icon: CircleX, tone: "muted" },
  // Retales: usado o descartado (los disponibles no llevan etiqueta).
  offcut_usado: { icon: CircleCheck, tone: "ok" },
  offcut_descartado: { icon: CircleX, tone: "muted" },
  // Caja menuda: el saldo de la caja.
  cash_ok: { icon: CircleCheck, tone: "ok" },
  cash_low: { icon: TriangleAlert, tone: "error" },
  cash_not_started: { icon: CircleDashed, tone: "muted" },
  // Recepción de la producción (Taller → Recepción): cada entrega y cada problema.
  reception_por_recibir: { icon: Truck, tone: "muted" },
  reception_con_problemas: { icon: TriangleAlert, tone: "error" },
  reception_recibida: { icon: PackageCheck, tone: "ok" },
  issue_abierta: { icon: TriangleAlert, tone: "error" },
  issue_reclamada: { icon: Send, tone: "warn" },
  issue_resuelta: { icon: CircleCheck, tone: "ok" },
  // Cotizaciones
  quote_BORRADOR: { icon: FilePen, tone: "muted" },
  quote_ENVIADA: { icon: Send, tone: "warn" },
  quote_APROBADA: { icon: CircleCheck, tone: "ok" },
  quote_RECHAZADA: { icon: CircleX, tone: "error" },
  // Compras (solicitudes y pedidos)
  // Compra que la app pidió sola (bajo el mínimo).
  purchase_auto: { icon: RefreshCw, tone: "info" },
  purchase_pendiente: { icon: Clock, tone: "warn" },
  purchase_pedido: { icon: Truck, tone: "info" },
  purchase_parcial: { icon: PackageOpen, tone: "info" },
  purchase_recibido: { icon: PackageCheck, tone: "ok" },
  purchase_cancelado: { icon: CircleX, tone: "muted" },
  // Apartados (antes «Guardado por proyecto»)
  stored_en_almacen: { icon: PackageCheck, tone: "ok" },
  stored_por_llegar: { icon: Truck, tone: "info" },
  stored_entregado: { icon: HandHelping, tone: "muted" },
  stored_cliente: { icon: UserRound, tone: "warn" },
  stored_ebony: { icon: ShoppingCart, tone: "muted" },
  // Herramientas (el estado que se ve: «vencida» es una prestada que pasó su fecha)
  tool_disponible: { icon: CircleCheck, tone: "ok" },
  tool_prestada: { icon: HandHelping, tone: "info" },
  tool_vencida: { icon: CalendarX, tone: "error" },
  tool_reparacion: { icon: Wrench, tone: "warn" },
  tool_danada: { icon: ShieldAlert, tone: "error" },
  tool_perdida: { icon: SearchX, tone: "muted" },
  // Personal y contratistas
  record_active: { icon: CircleCheck, tone: "ok" },
  record_inactive: { icon: CirclePause, tone: "muted" },
  closing_paid: { icon: CircleCheck, tone: "ok" },
  // Préstamos y descuentos: cada cuota (pendiente / la próxima / pagada = closing_paid) y el préstamo perdonado.
  loan_pending: { icon: Clock, tone: "muted" },
  loan_next: { icon: CalendarClock, tone: "info" },
  loan_forgiven: { icon: Ban, tone: "muted" },
  // Solicitudes de dinero: en espera, aprobada (falta la transferencia), entregada, rechazada.
  money_requested: { icon: Clock, tone: "warn" },
  money_approved: { icon: CircleCheck, tone: "info" },
  money_delivered: { icon: CircleCheck, tone: "ok" },
  money_rejected: { icon: CircleX, tone: "muted" },
  adjustment_pending: { icon: Clock, tone: "warn" },
  // Las reglas para pedir: cumple (puede pedir) o no.
  money_rules_ok: { icon: CircleCheck, tone: "ok" },
  money_rules_bad: { icon: TriangleAlert, tone: "warn" },
  // Contratos: en curso, ya pagado pero sin cerrar, terminado, y sin valor (¿vacío o duplicado?)
  contract_in_progress: { icon: Hammer, tone: "info" },
  contract_to_close: { icon: Flag, tone: "warn" },
  contract_completed: { icon: CircleCheck, tone: "muted" },
  contract_no_value: { icon: CircleDashed, tone: "muted" },
  closing_draft: { icon: FilePen, tone: "muted" },
  kind_employee: { icon: Briefcase, tone: "info" },
  kind_contractor: { icon: Hammer, tone: "muted" },
  contractor_ebanista: { icon: Hammer, tone: "muted" },
  contractor_pintor: { icon: PaintBucket, tone: "muted" },
  // Trabajos de Taller
  work_por_hacer: { icon: Clock, tone: "muted" },
  work_en_proceso: { icon: Hammer, tone: "info" },
  work_listo: { icon: CircleCheck, tone: "ok" },
  work_cancelado: { icon: CircleX, tone: "muted" },
  // Un trabajo que pasó su fecha sin terminarse
  work_atrasado: { icon: CalendarX, tone: "error" },
  // Se entrega hoy o mañana
  work_vence_pronto: { icon: CalendarClock, tone: "warn" },
  /** Proyectos: en curso o terminado. */
  project_active: { icon: CircleDot, tone: "info" },
  project_completed: { icon: CircleCheck, tone: "muted" },
  /** El filtro «Fuera de uso» junta reparación, dañada y perdida. */
  tool_out: { icon: Ban, tone: "muted" },
} satisfies Record<string, StatusDef>;

export type StatusKey = keyof typeof STATUS;

/** El color del tono como variable del tema (raya de la columna y de la tarjeta en un tablero por etapa). */
export const TONE_COLOR: Record<StatusTone, string> = {
  ok: "var(--success)",
  warn: "var(--warning)",
  error: "var(--destructive)",
  info: "var(--primary)",
  muted: "var(--muted-foreground)",
};

/** Clases de texto del tono, del tema (para el ícono suelto de un filtro o una lista). */
export const TONE_TEXT: Record<StatusTone, string> = {
  ok: "text-success",
  warn: "text-warning",
  error: "text-destructive",
  info: "text-primary",
  muted: "text-muted-foreground",
};
