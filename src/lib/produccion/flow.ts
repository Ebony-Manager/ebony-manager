/**
 * El recorrido de una orden de producción en el taller (Carlos, 21-22 dic): Por recibir → Recibida · por armar → En
 * armado → En pintura (si algún ítem lleva) → En embalaje → En instalación → Instalada. La orden avanza entera. A
 * pintura y a embalaje se entra con una autorización. Ver la migración 20261222120000_produccion_recorrido.sql.
 */
export const SHOP_STATUSES = ["en_armado", "en_pintura", "en_embalaje", "en_instalacion", "instalada"] as const;
export type ShopStatus = (typeof SHOP_STATUSES)[number];
export const PRODUCTION_STATUSES = ["pedida", "recibida", ...SHOP_STATUSES] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

export type AuthorizationKind = "pintura" | "embalaje";
export type AuthorizationFrom = "en_armado" | "en_pintura";

/** La etapa que sigue (null: por recibir, que avanza sola al recibir todo, o ya instalada). */
export function nextStatus(status: ProductionStatus, hasPaint: boolean): ShopStatus | null {
  switch (status) {
    case "recibida":
      return "en_armado";
    case "en_armado":
      return hasPaint ? "en_pintura" : "en_embalaje";
    case "en_pintura":
      return "en_embalaje";
    case "en_embalaje":
      return "en_instalacion";
    case "en_instalacion":
      return "instalada";
    default:
      return null;
  }
}

/** La etapa anterior, para devolver una orden que se movió por error. A embalaje se llega de armado o de pintura. */
export function previousStatus(status: ProductionStatus, packedFrom: AuthorizationFrom | null): ProductionStatus | null {
  switch (status) {
    case "en_armado":
      return "recibida";
    case "en_pintura":
      return "en_armado";
    case "en_embalaje":
      return packedFrom ?? "en_armado";
    case "en_instalacion":
      return "en_embalaje";
    case "instalada":
      return "en_instalacion";
    default:
      return null;
  }
}

/** Los checklists de las autorizaciones: se editan en Settings → Formularios, con el formato de WhatsApp. */
export interface Checklists {
  pintura: string;
  embalaje: string;
}

export const DEFAULT_CHECKLISTS: Checklists = {
  pintura: `_Con el mueble armado_
*Medidas* finales según plano y espacio del proyecto (después no se vuelve a armar)
*Dilataciones y biseles* según diseño
*Mecanizados* terminados, nada pendiente
*Herrajes y accesorios* instalados y probados
_Al desarmar_
*Herrajes y accesorios* devueltos a almacén
*Piezas* identificadas con nombre o código
*Cantos y filos* que van pintados, marcados
*Tornillos y clavillos* bien hundidos para masillar
*Fondo pintado* suelto, sin empapelar (también si el mueble es de melamina)
_Antes de entregar_
*Pintor* ya pidió el material que necesita`,
  embalaje: `_El mueble_
*Medidas* finales según plano
*Color o acabado* según plano
*Herrajes y accesorios* instalados (tubos, correderas, bisagras…)
*Tornillos* no visibles
*Superficie* sin golpes, despiques ni rayones de lápiz
*Limpio*: sin grasa, pegamento, stickers ni tape
*Pintura*, si lleva, lisa: sin burbujas, grumos ni fogueo
_Lo que va con el mueble_
*Piezas* identificadas
*Planos* impresos
*Insumos de instalación* completos (tornillos, tarugos, silicón, tapatornillos…)`,
};

export interface ChecklistGroup {
  title: string | null;
  points: string[];
}

/** Un punto por línea; «_así_» es el título de un grupo. Las casillas, viñetas o números del principio se ignoran. */
export function parseChecklist(text: string): ChecklistGroup[] {
  const groups: ChecklistGroup[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^\s*(?:[☐☑✓✅•-]|\d+[.)])\s*/u, "").trim();
    if (!line) continue;
    const title = /^_(.+)_$/.exec(line)?.[1].trim();
    if (title) groups.push({ title, points: [] });
    else if (groups.length) groups[groups.length - 1].points.push(line);
    else groups.push({ title: null, points: [line] });
  }
  return groups.filter((g) => g.points.length > 0);
}

export const checklistPoints = (text: string): string[] => parseChecklist(text).flatMap((g) => g.points);

/** Lo guardado en Settings, o los de siempre si falta o quedó vacío. */
export function parseChecklists(v: unknown): Checklists {
  const o = (v ?? {}) as Partial<Record<AuthorizationKind, unknown>>;
  const pick = (k: AuthorizationKind) => {
    const text = o[k];
    return typeof text === "string" && checklistPoints(text).length > 0 ? text : DEFAULT_CHECKLISTS[k];
  };
  return { pintura: pick("pintura"), embalaje: pick("embalaje") };
}

/** Los ítems por área, sin repetir nombres iguales de la misma área (junta lo que lleva cada uno). */
export function groupByArea<T extends { name: string; area: string }>(items: readonly T[], merge: (a: T, b: T) => T): { area: string; items: T[] }[] {
  const groups = new Map<string, Map<string, T>>();
  for (const i of items) {
    const area = i.area.trim();
    const name = i.name.trim();
    if (!name) continue;
    const g = groups.get(area) ?? new Map<string, T>();
    const same = g.get(name);
    g.set(name, same ? merge(same, i) : i);
    groups.set(area, g);
  }
  return [...groups].map(([area, g]) => ({ area, items: [...g.values()] }));
}
