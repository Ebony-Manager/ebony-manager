/**
 * A quién le llega cada aviso (lo decide la base de datos al crearlo; esto es
 * solo para mostrarlo en Settings → Notificaciones). Si se cambia a quién va un
 * aviso en su función de la base, cambiarlo también aquí.
 */
export const NOTICE_RECIPIENTS: Record<string, { es: string; en: string }> = {
  holiday_pending: { es: "Administradores", en: "Admins" },
  integracion_falla: { es: "Administradores", en: "Admins" },
  warehouse_low_stock: { es: "Administradores y quienes tienen Almacén", en: "Admins and Warehouse users" },
  warehouse_out_stock: { es: "Administradores y quienes tienen Almacén", en: "Admins and Warehouse users" },
  warehouse_adjustment: { es: "Administradores y quienes tienen Almacén", en: "Admins and Warehouse users" },
  warehouse_tool_overdue: { es: "Administradores y quienes tienen Almacén", en: "Admins and Warehouse users" },
  herrajes_por_apartar: { es: "Administradores y quienes tienen Almacén", en: "Admins and Warehouse users" },
  purchasing_request: { es: "Administradores y quienes tienen Compras", en: "Admins and Purchasing users" },
  purchasing_no_supplier: { es: "Administradores y quienes tienen Compras", en: "Admins and Purchasing users" },
  purchasing_overdue: { es: "Administradores y quienes tienen Compras", en: "Admins and Purchasing users" },
  purchasing_received: { es: "Administradores y quienes tienen Compras", en: "Admins and Purchasing users" },
  attendance_adjustment: { es: "Administradores y quienes tienen Asistencia", en: "Admins and Attendance users" },
  solicitud_cotizacion: { es: "Administradores y quienes tienen Cotización (Karina)", en: "Admins and Quotes users (Karina)" },
  sales_weekly_follow_up: { es: "Administradores y quienes tienen Cotización", en: "Admins and Quotes users" },
  orden_por_revisar: { es: "Administradores y quien aprueba órdenes (Breiner)", en: "Admins and order approvers (Breiner)" },
  orden_revisada: { es: "La diseñadora que la envió, administradores y quien aprueba órdenes", en: "The designer who sent it, admins and order approvers" },
  proyecto_aprobado: { es: "Administradores y quien aprueba órdenes (Breiner)", en: "Admins and order approvers (Breiner)" },
  proyecto_asignado: { es: "La diseñadora asignada al proyecto", en: "The designer assigned to the project" },
  caja_gasto: { es: "Quien repone las cajas (Karina), cuando otro anota un gasto", en: "Whoever replenishes the boxes (Karina), when someone else logs an expense" },
  caja_baja: { es: "Quien repone las cajas (Karina)", en: "Whoever replenishes the boxes (Karina)" },
  recepcion_problema: { es: "La diseñadora de la orden (si no hay, administradores)", en: "The order's designer (or admins)" },
  orden_recibida: { es: "La diseñadora de la orden (si no hay, administradores)", en: "The order's designer (or admins)" },
  personal_new_intake: { es: "Administradores y quienes tienen Documentos", en: "Admins and Documents users" },
  personal_status: { es: "Administradores y quienes tienen Documentos", en: "Admins and Documents users" },
  inspection_created: { es: "Administradores y quienes tienen Inspecciones", en: "Admins and Inspections users" },
  inspection_status: { es: "Administradores y quienes tienen Inspecciones", en: "Admins and Inspections users" },
  payroll_loan: { es: "Administradores y quienes tienen Planilla", en: "Admins and Payroll users" },
  payroll_deduction: { es: "Administradores y quienes tienen Planilla", en: "Admins and Payroll users" },
  taller_assigned: { es: "La persona a quien se le asigna el trabajo", en: "The person the job is assigned to" },
  taller_not_started: { es: "El pintor asignado (todos los días hasta que la empiece)", en: "The assigned painter (daily until started)" },
  taller_in_progress: { es: "El pintor asignado (un día sí y otro no hasta que la termine)", en: "The assigned painter (every other day until done)" },
  taller_done: { es: "Quien pidió el trabajo", en: "Whoever requested the job" },
};
