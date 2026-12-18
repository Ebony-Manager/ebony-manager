import { describe, expect, it } from "vitest";

import { RAIL_ITEMS, SETTINGS_PANEL, mobileDestinations, orderNavigation, ALMACEN_PANEL, PERSONAL_PANEL, canSeeNavItem, panelHome, type NavPanel } from "./nav-items";
import { visibleQuickLinks } from "./quick-links";
import { singleArea } from "@/lib/auth/modules";

const visible = (panel: NavPanel, modules: string[]) => ({ ...panel, items: panel.items.filter((i) => canSeeNavItem(i, { role: "vendedor", modules })) });
const hrefs = (panel: NavPanel, modules: string[]) => visible(panel, modules).items.map((i) => i.href);

describe("menú por permisos", () => {
  it("Almacén: sin Compras abre Nueva salida; con Compras, Inventario", () => {
    const angelys = ["almacen", "directorio"];
    expect(panelHome(visible(ALMACEN_PANEL, angelys), { role: "vendedor", modules: angelys })?.href).toBe("/almacen/salidas");
    const karina = ["almacen", "almacen_compras"];
    expect(panelHome(visible(ALMACEN_PANEL, karina), { role: "vendedor", modules: karina })?.href).toBe("/almacen");
  });

  it("Personal: con Asistencia sin Planilla ve «Asistencia» primero y nunca «Pagos»", () => {
    const nabil = ["proyectos", "documentos", "asistencia", "almacen", "directorio"];
    expect(hrefs(PERSONAL_PANEL, nabil)).toEqual(["/personal/asistencia", "/personal/staff"]);
    expect(panelHome(visible(PERSONAL_PANEL, nabil), { role: "vendedor", modules: nabil })?.href).toBe("/personal/asistencia");
  });

  it("Personal: con Planilla sigue igual (Resumen, Personal, Pagos)", () => {
    expect(hrefs(PERSONAL_PANEL, ["documentos", "planilla", "asistencia"])).toEqual(["/personal", "/personal/staff", "/personal/pagos"]);
  });
});

describe("accesos rápidos", () => {
  it("son a elección: el admin no los tiene si no se los marcan", () => {
    expect(visibleQuickLinks({ role: "admin", modules: [] })).toEqual([]);
    expect(visibleQuickLinks({ role: "admin", modules: ["accesos", "form_registro"] }).map((l) => l.key)).toEqual(["registro"]);
    expect(visibleQuickLinks({ role: "vendedor", modules: ["accesos", "form_autorizaciones"] }).map((l) => l.key)).toEqual(["auth-pintura", "auth-embalaje"]);
  });
});

describe("prioridad de navegación", () => {
  const admin = { role: "admin" as const, modules: [] };
  const destinations = (subject: typeof admin | { role: "vendedor"; modules: string[] }) => [
    ...RAIL_ITEMS.filter((item) => canSeeNavItem(item, subject)).map((item) => ({ key: item.href })),
    ...[ALMACEN_PANEL, PERSONAL_PANEL, SETTINGS_PANEL].filter((panel) => panel.items.some((item) => canSeeNavItem(item, subject))).map((panel) => ({ key: panel.key })),
  ];
  it("admin móvil: Dashboard, Almacén, Ventas y Personal; Proyectos y herramientas en Más (Carlos, 3 dic)", () => {
    expect(orderNavigation(destinations(admin), "mobile", admin).slice(0, 4).map((e) => e.key)).toEqual(["/dashboard", "almacen", "/cotizacion/seguimiento", "personal"]);
  });
  it("móvil sin Ventas: Proyectos se queda en su lugar", () => {
    const subject = { role: "vendedor" as const, modules: ["almacen", "proyectos"] };
    expect(orderNavigation(destinations(subject), "mobile", subject).slice(0, 3).map((e) => e.key)).toEqual(["/dashboard", "almacen", "/proyectos"]);
  });
  it("admin web: Dashboard, Proyectos, Personal y Almacén", () => {
    expect(orderNavigation(destinations(admin), "desktop", admin).map((e) => e.key)).toEqual(["/dashboard", "/proyectos", "personal", "almacen", "/diseno", "/taller", "/caja", "/inspecciones", "/cotizacion/seguimiento", "/directorio", "settings"]);
  });
  it("solo inspecciones: mantiene su herramienta accesible y no inventa permisos", () => {
    const subject = { role: "vendedor" as const, modules: ["inspecciones"] };
    expect(orderNavigation(destinations(subject), "mobile", subject).map((e) => e.key)).toEqual(["/dashboard", "/inspecciones", "almacen"]);
  });
  it("solo caja menuda (el del camión): la caja primero y sin Dashboard (una sola área)", () => {
    const subject = { role: "vendedor" as const, modules: ["caja"] };
    expect(orderNavigation(destinations(subject), "mobile", subject).map((e) => e.key)).toEqual(["/caja", "almacen"]);
  });
  it("almacén sin Personal: llena los espacios con módulos permitidos", () => {
    const subject = { role: "vendedor" as const, modules: ["almacen", "cotizacion"] };
    expect(orderNavigation(destinations(subject), "mobile", subject).slice(0, 4).map((e) => e.key)).toEqual(["/dashboard", "almacen", "/cotizacion/seguimiento", "/directorio"]);
  });
});

describe("una sola área (Carlos, 17 dic)", () => {
  const almacenista = { role: "vendedor", modules: ["almacen", "almacen_compras", "almacen_herramientas", "accesos", "form_autorizaciones"] };
  it("reconoce el área sin contar sub-permisos ni accesos rápidos", () => {
    expect(singleArea(almacenista)).toBe("almacen");
    expect(singleArea({ role: "vendedor", modules: ["taller"] })).toBe("taller");
    expect(singleArea({ role: "vendedor", modules: ["caja"] })).toBe("caja");
    expect(singleArea({ role: "vendedor", modules: ["almacen", "taller"] })).toBeNull();
    expect(singleArea({ role: "admin", modules: [] })).toBeNull();
  });
  it("la almacenista ve sus pantallas en la barra, sin Dashboard", () => {
    const keys = mobileDestinations(almacenista, "/almacen/salidas", "es", () => 0).map((d) => d.href);
    expect(keys.slice(0, 4)).toEqual(["/almacen/salidas", "/almacen/herramientas", "/almacen/guardado", "/almacen/compras"]);
    expect(keys).not.toContain("/dashboard");
  });
  it("quien solo tiene Taller lo ve primero, sin Dashboard", () => {
    const keys = mobileDestinations({ role: "vendedor", modules: ["taller"] }, "/taller", "es", () => 0).map((d) => d.key);
    expect(keys[0]).toBe("/taller");
    expect(keys).not.toContain("/dashboard");
  });
});

describe("Ponchar desde la app (Carlos, 18 dic)", () => {
  it("con su enlace activo y una sola área: segundo en la barra; sin enlace, no sale", () => {
    const caja = { role: "vendedor", modules: ["caja"] };
    expect(mobileDestinations(caja, "/caja", "es", () => 0, true).map((d) => d.href).slice(0, 2)).toEqual(["/caja", "/ponchar"]);
    expect(mobileDestinations(caja, "/caja", "es", () => 0).map((d) => d.href)).not.toContain("/ponchar");
  });
});
