import { Banknote, Archive, BarChart2, Bell, BookUser, Boxes, CalendarCheck, CalendarDays, ClipboardCheck, ClipboardList, Contact, Factory, FileText, Folder, Handshake, Layers, PackageMinus, Palette, PlugZap, Settings, ShoppingCart, UserCog, Users, Wallet, Warehouse, Wrench, type LucideIcon, Ruler } from "lucide-react";
import { t, strings } from "@/lib/i18n";
import { hasAnyModule, hasModule, hasModules, type AccessSubject, type AppModule } from "@/lib/auth/modules";

export interface NavItem {
  href: string;
  icon: LucideIcon;
  label: (typeof strings.nav)[keyof typeof strings.nav];
  /** Módulos que hacen falta (todos) para ver el ítem. Sin esto lo ve cualquiera. */
  modules?: AppModule[];
  /** Alternativa a `modules`: alcanza con uno de estos. */
  anyModules?: AppModule[];
  /** Solo para el rol admin (ej. Usuarios). */
  adminOnly?: boolean;
  /** Se esconde si el usuario tiene alguno de estos (ej. "Asistencia" suelta solo para quien no ve Pagos). */
  notModules?: AppModule[];
  /** Activo solo en su ruta exacta, no en sus sub-rutas (el Resumen en /personal, que no debe marcarse en /personal/staff). */
  exact?: boolean;
  /** Otras rutas que cuentan como esta (ej. Movimientos es parte de Inventario). */
  alsoActive?: string[];
}

/** El menú solo muestra lo que el usuario puede abrir; el gate real es requireModule() + RLS. */
export function canSeeNavItem(item: NavItem, subject: AccessSubject | null | undefined): boolean {
  if (item.adminOnly) return subject?.role === "admin";
  if (item.notModules && hasAnyModule(subject, item.notModules)) return false;
  if (item.anyModules) return hasAnyModule(subject, item.anyModules);
  return !item.modules || hasModules(subject, item.modules);
}

/**
 * Compartido entre `sidebar.tsx` (los renderiza) y `breadcrumbFor` (lo
 * pinta cada pantalla: "Personal / Pagos") — una sola lista, así
 * nunca quedan desincronizados.
 */

// Módulos de trabajo del día a día — links directos del rail, sin panel.
export const RAIL_ITEMS: NavItem[] = [
  // Ventas: Seguimiento (entrada), Cotizaciones y Clientes, como pestañas dentro.
  { href: "/cotizacion/seguimiento", icon: Handshake, label: strings.nav.cotizacion, modules: ["cotizacion"], alsoActive: ["/cotizacion"] },
  { href: "/proyectos", icon: Folder, label: strings.nav.proyectos, anyModules: ["proyectos", "contratistas", "diseno"] },
  // Diseño: los ítems (muebles) de cada proyecto por etapa — ver el documento del flujo y TALLER-PLAN.md.
  { href: "/diseno", icon: Palette, label: strings.nav.diseno, anyModules: ["diseno", "proyectos", "contratistas"] },
  // Inspecciones de obra (supervisora en sitio): fotos, detalles, PDF para el instalador.
  { href: "/inspecciones", icon: ClipboardCheck, label: strings.nav.inspecciones, modules: ["inspecciones"] },
  // Taller: trabajos (por ahora CNC) — ver TALLER-PLAN.md.
  { href: "/taller", icon: Factory, label: strings.nav.taller, modules: ["taller"] },
  // Caja menuda: quien maneja una caja (el camión, la oficina) anota sus gastos; quien repone ve todas.
  { href: "/caja", icon: Banknote, label: strings.nav.caja, modules: ["caja"] },
  // Directorio de proveedores (materiales y servicios): de la empresa, no solo del Almacén.
  { href: "/directorio", icon: BookUser, label: strings.nav.directorio, anyModules: ["almacen", "directorio"] },
  // Cronograma y Gastos salen del menú hasta que se construyan (sus rutas siguen, en "Próximamente").
  { href: "/dashboard", icon: BarChart2, label: strings.nav.dashboard },
];

/**
 * Un ícono del rail que, al entrar a cualquiera de sus rutas, abre al lado un
 * panel crema con sus ítems. Cada usuario ve solo los ítems que le tocan; el
 * ícono aparece si ve al menos uno y lleva al primero que vea. El gate de
 * verdad sigue siendo requireModule()/requireAdmin() en cada página + RLS.
 */
export interface NavPanel {
  key: "personal" | "almacen" | "settings";
  icon: LucideIcon;
  title: (typeof strings.nav)[keyof typeof strings.nav];
  items: NavItem[];
  /** A dónde lleva el ícono si el usuario lo ve (si no, al primer ítem): el trabajo del día, no el resumen. */
  home?: (subject: AccessSubject | null | undefined) => string;
}

/** A dónde lleva el ícono de un panel (con sus ítems ya filtrados por permiso). */
export function panelHome(panel: NavPanel, subject: AccessSubject | null | undefined): NavItem | undefined {
  const home = panel.home?.(subject);
  return panel.items.find((i) => i.href === home) ?? panel.items[0];
}

// Personal — en el rail, debajo de los módulos de trabajo: Resumen (uno
// solo, con filtro Todos / Empleados / Contratistas), Personal (todos
// juntos) y Pagos (asistencia, quincena, contratistas, préstamos…). Cada
// pestaña de adentro pide su propio módulo.
export const PERSONAL_PANEL: NavPanel = {
  key: "personal",
  icon: Users,
  title: strings.nav.personal,
  items: [
    { href: "/personal", icon: Layers, label: strings.nav.resumenPersonal, anyModules: ["planilla", "contratistas"], exact: true },
    // Quien tiene Asistencia sin Planilla ni Contratistas (ej. jefa de taller): "Asistencia" con su
    // pantalla, primera (el ícono de Personal abre aquí) y sin la palabra "Pagos".
    { href: "/personal/asistencia", icon: CalendarCheck, label: strings.nav.asistencia, modules: ["asistencia"], notModules: ["planilla", "contratistas"] },
    { href: "/personal/staff", icon: Contact, label: strings.nav.staff, modules: ["documentos"] },
    { href: "/personal/pagos", icon: Wallet, label: strings.nav.pagos, anyModules: ["planilla", "contratistas"] },
  ],
};

// Almacén — inventario (con sus movimientos y ajustes), salidas y compras (los proveedores viven en el Directorio). Compras
// lo ve cualquiera (para pedir lo que haga falta; quien no tiene Compras ve
// solo sus solicitudes), así que todos ven el ícono.
export const ALMACEN_PANEL: NavPanel = {
  key: "almacen",
  icon: Warehouse,
  title: strings.nav.almacen,
  // Sin Compras (almacenista, jefa de taller) el ícono abre Nueva salida; con Compras, Inventario.
  home: (subject) => (hasModule(subject, "almacen_compras") ? "/almacen" : "/almacen/salidas"),
  items: [
    { href: "/almacen/resumen", icon: Layers, label: strings.nav.resumenPersonal, modules: ["almacen"] },
    { href: "/almacen", icon: Boxes, label: strings.nav.existencias, modules: ["almacen"], exact: true, alsoActive: ["/almacen/movimientos", "/almacen/conteo", "/almacen/revision"] },
    { href: "/almacen/salidas", icon: PackageMinus, label: strings.nav.salidas, modules: ["almacen"] },
    { href: "/almacen/herramientas", icon: Wrench, label: strings.nav.tools, modules: ["almacen"] },
    { href: "/almacen/guardado", icon: Archive, label: strings.nav.guardado, anyModules: ["almacen", "diseno", "proyectos"] },
    // Retales que mandan los proveedores de corte (los anota Recepción), para aprovecharlos en otro trabajo.
    { href: "/almacen/retales", icon: Ruler, label: strings.nav.retales, anyModules: ["almacen", "diseno", "proyectos"] },
    { href: "/almacen/compras", icon: ShoppingCart, label: strings.nav.compras },
  ],
};

// Settings — el engranaje al pie del rail: configuración de la app.
export const SETTINGS_PANEL: NavPanel = {
  key: "settings",
  icon: Settings,
  title: strings.nav.settings,
  items: [
    { href: "/settings/usuarios", icon: UserCog, label: strings.nav.usuarios, adminOnly: true },
    { href: "/settings/notificaciones", icon: Bell, label: strings.nav.notificaciones, adminOnly: true },
    { href: "/settings/formularios", icon: ClipboardList, label: strings.nav.formularios, adminOnly: true },
    { href: "/settings/cotizaciones", icon: FileText, label: strings.nav.cotizaciones_settings, adminOnly: true },
    { href: "/settings/feriados", icon: CalendarDays, label: strings.nav.feriados, adminOnly: true },
    { href: "/settings/conexiones", icon: PlugZap, label: strings.nav.conexiones, adminOnly: true },
  ],
};

export const NAV_PANELS: NavPanel[] = [ALMACEN_PANEL, PERSONAL_PANEL, SETTINGS_PANEL];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  return (
    pathname === item.href ||
    (!item.exact && pathname.startsWith(`${item.href}/`)) ||
    (item.alsoActive ?? []).some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
}

/**
 * "Personal / Pagos" o "Settings / Usuarios" — un ítem de panel da
 * dos crumbs; uno del rail (sin panel) da uno solo ("Cronograma"). Sin match
 * (ej. `/`, fuera de (app)) no rinde nada. Lo pinta cada pantalla dentro de
 * su propio contenido (ver pagos-client.tsx).
 */
export function breadcrumbFor(pathname: string, lang: "es" | "en"): string[] {
  if (pathname === "/notificaciones") return [t(lang, strings.nav.notificaciones)];
  if (pathname === "/perfil/notificaciones") return [t(lang, strings.nav.profile), t(lang, strings.nav.my_notifications)];
  for (const panel of NAV_PANELS) {
    const item = panel.items.find((i) => isNavItemActive(i, pathname));
    // "Personal / Personal" (el panel y su lista se llaman igual en español) → un solo crumb.
    if (item) return t(lang, panel.title) === t(lang, item.label) ? [t(lang, item.label)] : [t(lang, panel.title), t(lang, item.label)];
  }
  const railItem = RAIL_ITEMS.find((i) => isNavItemActive(i, pathname));
  if (railItem) return [t(lang, railItem.label)];
  return [];
}

/** Pestañas de módulos en la barra de abajo del teléfono; la quinta siempre es «Más» (el resto, sin repetir). */
export const MOBILE_TABS = 4;

/** Stable priorities after permission filtering; request-only Almacén stays secondary. */
export function orderNavigation<T extends { key: string }>(entries: T[], device: "mobile" | "desktop", subject: AccessSubject | null | undefined): T[] {
  // Celular: Ventas en la barra de abajo para quien lo tiene (Proyectos pasa a «Más»); sin Ventas, Proyectos en su lugar.
  const primary = device === "mobile"
    ? ["/dashboard", "almacen", ...(hasModule(subject, "cotizacion") ? ["/cotizacion/seguimiento", "personal", "/proyectos"] : ["/proyectos", "personal"])]
    : ["/dashboard", "/proyectos", "personal", "almacen"];
  const order = [
    ...primary.filter((key) => key !== "almacen" || hasModule(subject, "almacen")),
    "/diseno", "/taller", "/caja", "/inspecciones", "/cotizacion/seguimiento", "/directorio", "almacen", "settings",
  ];
  const rank = (key: string) => { const index = order.indexOf(key); return index < 0 ? order.length : index; };
  return [...entries].sort((a, b) => rank(a.key) - rank(b.key));
}
