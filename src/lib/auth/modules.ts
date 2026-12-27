// Permisos por módulo — la lista única de qué módulos se pueden dar a un
// usuario y las reglas puras para decidir a qué entra. Sin Supabase ni
// React: lo usan el servidor (dal.ts, actions), el cliente (sidebar,
// pantalla de Usuarios) y los tests por igual.
//
// La RLS de Postgres repite estas mismas reglas con `private.has_module()`
// (ver supabase/migrations/20261020120000_usuarios_permisos.sql); si se
// agrega un módulo acá, también va en el check de esa migración.

export type AppRole = "admin" | "vendedor";

// `documentos` es el permiso padre "Personal" (la clave quedó de cuando era
// solo para documentos): ver la lista del personal, su contacto y sus
// documentos. Planilla y Contratistas (el dinero) viven dentro de él.
export const APP_MODULES = [
  "cotizacion",
  "costos",
  "proyectos",
  "documentos",
  "planilla",
  "contratistas",
  "asistencia",
  "almacen",
  "almacen_compras",
  "almacen_costos",
  "almacen_ajustes",
  // Herramientas: crear y editar herramientas y su foto (sin costos ni ajustes de existencias).
  "almacen_herramientas",
  "directorio",
  // Inspecciones de obra: visitas con fotos y detalles por resolver (sin dinero).
  "inspecciones",
  // Diseño: la diseñadora ve SOLO los proyectos donde está asignada, hace sus formularios y ve la
  // cotización del proyecto sin precios. No incluye Cotización (que sí tiene los precios).
  "diseno",
  // Aprobar órdenes de producción: aprobarlas o devolverlas para corregir, y recibir el aviso cuando llega una.
  // A elección también para el admin (que puede aprobar igual): marcado = le llegan los avisos.
  "diseno_aprobar",
  // Taller: trabajos del taller (por ahora cortes de CNC con sus DXF): ver, crear, editar, cambiar estado y borrar. Sin dinero.
  "taller",
  // Supervisar producción (dentro de Taller): mueve las órdenes ya recibidas (armado, pintura, embalaje, instalación) y
  // llena sus autorizaciones. Jefa de taller y supervisoras.
  "taller_supervisar",
  // Caja menuda: anota los gastos de SU caja (la que maneja: el camión, la oficina) y ve su saldo.
  "caja",
  // Reponer cajas (dentro de Caja): ve todas las cajas, las repone y le llega el aviso cuando una baja del tope.
  "caja_reponer",
  // Aprobar solicitudes de dinero (adelantos y préstamos que piden desde Ponchar o el enlace). A elección también para el
  // admin: marcado = le llegan los avisos. Registrar el préstamo pide además Planilla o Contratistas.
  "dinero_aprobar",
  // Accesos rápidos: botones a formularios de JotForm en el menú (solo enlaces, sin datos).
  "accesos",
  "form_autorizaciones",
  "form_registro",
] as const;

export type AppModule = (typeof APP_MODULES)[number];

/**
 * Sub-permisos: `costos` vive dentro del Cotizador (precios y catálogo);
 * Planilla, Contratistas y `asistencia` dentro de Personal (`documentos`).
 * Asistencia sin Planilla ve ponchadas y ajusta días, sin ver dinero
 * (Pagos → Asistencia). Compras, Costos del almacén y
 * Ajustes de inventario viven dentro de Almacén. Sin el padre no hay forma
 * de llegar a ellos.
 */
export const MODULE_PARENT: Partial<Record<AppModule, AppModule>> = {
  costos: "cotizacion",
  planilla: "documentos",
  contratistas: "documentos",
  asistencia: "documentos",
  almacen_compras: "almacen",
  almacen_costos: "almacen",
  almacen_ajustes: "almacen",
  almacen_herramientas: "almacen",
  caja_reponer: "caja",
  taller_supervisar: "taller",
  form_autorizaciones: "accesos",
  form_registro: "accesos",
};

/**
 * Permisos "a elección": no dan acceso a datos, solo agregan botones (Accesos
 * rápidos). Nadie los tiene por ser admin: se marcan a cada quien, también al
 * admin (que puede no quererlos en su menú).
 */
export const OPT_IN_MODULES: readonly AppModule[] = ["diseno_aprobar", "dinero_aprobar", "accesos", "form_autorizaciones", "form_registro"];
export const isOptInModule = (m: AppModule) => OPT_IN_MODULES.includes(m);

/** ¿Lo tiene marcado de verdad? (sin el "el admin entra a todo"): para los permisos a elección. */
export function hasExplicitModule(subject: AccessSubject | null | undefined, module: AppModule): boolean {
  return !!subject && normalizeModules(subject.modules ?? []).includes(module);
}

/** Los padres de un módulo, del más cercano al más lejano. */
export function moduleAncestors(m: AppModule): AppModule[] {
  const out: AppModule[] = [];
  for (let p = MODULE_PARENT[m]; p; p = MODULE_PARENT[p]) out.push(p);
  return out;
}

export function isAppModule(value: unknown): value is AppModule {
  return typeof value === "string" && (APP_MODULES as readonly string[]).includes(value);
}

/**
 * Deja la lista de módulos limpia y en el orden de `APP_MODULES`: sin
 * repetidos, sin claves desconocidas y sin un sub-permiso al que le falte
 * alguno de sus padres.
 */
export function normalizeModules(input: readonly unknown[]): AppModule[] {
  const set = new Set(input.filter(isAppModule));
  return APP_MODULES.filter((m) => set.has(m) && moduleAncestors(m).every((p) => set.has(p)));
}

export interface AccessSubject {
  role: AppRole | string | null | undefined;
  modules: readonly string[] | null | undefined;
}

/** El admin entra a todo; el resto solo a los módulos que tiene asignados. */
export function hasModule(subject: AccessSubject | null | undefined, module: AppModule): boolean {
  if (!subject) return false;
  if (subject.role === "admin") return true;
  return normalizeModules(subject.modules ?? []).includes(module);
}

/**
 * Vista de diseñadora: tiene Diseño pero no administra proyectos (Proyectos o Contratistas). Ve solo sus
 * proyectos, sin contratos, suministros, archivos ni precios. El admin nunca cae acá.
 */
export function isDesignerView(subject: AccessSubject | null | undefined): boolean {
  return hasModule(subject, "diseno") && !hasAnyModule(subject, ["proyectos", "contratistas"]);
}

/** Todos los módulos pedidos, no alguno. */
export function hasModules(subject: AccessSubject | null | undefined, modules: readonly AppModule[]): boolean {
  return modules.every((m) => hasModule(subject, m));
}

/** Al menos uno de los módulos pedidos (ej. Staff: Planilla o Contratistas). */
export function hasAnyModule(subject: AccessSubject | null | undefined, modules: readonly AppModule[]): boolean {
  return modules.some((m) => hasModule(subject, m));
}

/** Las áreas que pueden ser «todo el trabajo» de alguien (ver `singleArea`), y a dónde entra. */
export type WorkArea = "almacen" | "taller" | "caja";
export const AREA_HOME: Record<WorkArea, string> = { almacen: "/almacen/salidas", taller: "/taller", caja: "/caja" };

/**
 * Quien trabaja en UNA sola área (Angelys: Almacén; Héctor: Taller; Sebastián: Caja): sin Dashboard, entra directo a su
 * área y en el celular la barra de abajo son las pantallas de esa área. Sale de los permisos, sin configurar nada por
 * persona: con un módulo más vuelve sola a la forma normal (Carlos, 17 dic). Los sub-permisos y los accesos rápidos no
 * cuentan como otra área. El admin nunca.
 */
export function singleArea(subject: AccessSubject | null | undefined): WorkArea | null {
  if (!subject || subject.role === "admin") return null;
  const tops = normalizeModules(subject.modules ?? []).filter((m) => !MODULE_PARENT[m] && !isOptInModule(m));
  const only = tops.length === 1 ? tops[0] : null;
  return only === "almacen" || only === "taller" || only === "caja" ? only : null;
}

/** Inicio común: el Dashboard filtra sus secciones según los permisos del perfil. */
export function homePathFor(): string {
  return "/dashboard";
}
