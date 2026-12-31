import { t, strings, type Lang } from "@/lib/i18n";

/** El nombre de un módulo en los avisos (buzón y preferencias): el mismo de Settings → Usuarios, bilingüe. */
export function notificationModuleName(lang: Lang, module: string): string {
  const key = module === "almacen_ajustes" ? "almacen" : module; // los ajustes son parte de Almacén
  const entry = (strings.usuarios as Record<string, { es: string; en: string } | undefined>)[`mod_${key}`];
  return entry ? t(lang, entry) : module;
}

const NOTIFICATION_EMOJIS: Record<string, string> = {
  personal_new_intake: "👤",
  personal_status: "🔄",
  seguro_pendiente: "🛡️",
  attendance_adjustment: "🕒",
  payroll_loan: "💵",
  dinero_solicitud: "🙋",
  dinero_por_entregar: "💸",
  payroll_deduction: "➖",
  warehouse_low_stock: "⚠️",
  warehouse_out_stock: "🚨",
  warehouse_adjustment: "📦",
  ajuste_por_aprobar: "📦",
  ajuste_revisado: "📦",
  purchasing_request: "🛒",
  purchasing_no_supplier: "🔎",
  purchasing_overdue: "⏰",
  purchasing_received: "📥",
  inspection_created: "🔍",
  inspection_status: "✅",
  taller_assigned: "🪚",
  taller_done: "✅",
  // Todos los tipos llevan el suyo (en el teléfono el aviso no puede llevar íconos de la app: el emoji es lo que se ve).
  taller_not_started: "⏳",
  warehouse_tool_overdue: "🧰",
  orden_por_revisar: "📝",
  orden_revisada: "📋",
  orden_por_corregir: "✏️",
  reserva_vence: "⏰",
  sales_weekly_follow_up: "📊",
  holiday_pending: "📅",
  proyecto_aprobado: "🎉",
  solicitud_cotizacion: "📩",
  proyecto_asignado: "📐",
  taller_in_progress: "🎨",
  integracion_falla: "🔌",
  recepcion_problema: "⚠️",
  caja_baja: "💵",
  caja_gasto: "🧾",
  ponchada: "📍",
  orden_recibida: "📦",
  orden_avanza: "🏭",
};

/** Prefix an icon by notification type for consistent inbox and push display. */
export function notificationTitle(typeKey: string | null | undefined, title: string): string {
  const emoji = typeKey ? NOTIFICATION_EMOJIS[typeKey] : undefined;
  if (!emoji || title.startsWith(emoji)) return title;
  if (typeKey === "inspection_status") {
    const statusEmoji = /reabiert/i.test(title) ? "🔁" : "✅";
    return `${statusEmoji} ${title}`;
  }
  return `${emoji} ${title}`;
}
