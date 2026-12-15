/**
 * Códigos de color del proveedor de pintura. El código real tiene tres partes, p. ej. `WFOI.6501.1614`:
 * la base (WFOB/WFOI/WFOT…), el producto (6501 = PU 20 gloss, 7666 = metalizado, 7585 = multiusos…) y el número del
 * color. La «G» del final solo dice que es un galón: no es parte del color. El catálogo oficial (la lista del
 * proveedor) vive en `paint_colors`; esto solo pone en forma lo que alguien escribe a mano y dice si cuadra.
 */

/** Ejemplo para los campos. */
export const SUPPLIER_CODE_EXAMPLE = "WFOB.6501.1622";

/** Los tipos de color (para agrupar; se deducen del producto del código). */
export const COLOR_FAMILIES = ["base_6501", "metalizado_7666", "sherwin_williams", "benjamin_moore", "ncs", "texturizado", "chapilla", "otro"] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

/** El tipo de un color por su código: PU 6501, metalizado 7666, texturizado; lo demás «otro». */
export function familyOfCode(code: string | null): ColorFamily {
  if (!code) return "otro";
  if (/\.6501\./.test(code)) return "base_6501";
  if (/\.7666\./.test(code)) return "metalizado_7666";
  if (/\.TEXT\./.test(code)) return "texturizado";
  return "otro";
}

/**
 * El código en su forma real (`WFOB.6501.1622`), o null si no cuadra. Acepta lo que la gente suele escribir: en
 * minúsculas, con espacios, guiones o sin puntos (`wfob 6501-1622`, `WFOB6501.1622`), y la G de galón al final.
 * Vacío = "".
 */
export function normalizeSupplierCode(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/\s+/g, "").replace(/[-_,]+/g, ".").replace(/\.{2,}/g, ".");
  if (!s) return "";
  const m = /^([A-Z][A-Z0-9]{1,5}?)\.?(\d{4}|TEXT)\.?(\d{2,4}[A-Z]?)$/.exec(s);
  if (!m) return null;
  // La G final es la presentación en galón (no el color): «WFOB.6501.1622G» = «WFOB.6501.1622».
  const num = m[3].replace(/^(\d+)G$/, "$1");
  return `${m[1]}.${m[2]}.${num}`;
}

/**
 * Un nombre que no dice qué color es («Sin código», «Muestra», «Igualar», «Color 1», «X»): no sirve para un color
 * inventado (igualar una pieza del cliente), porque después nadie sabe cuál es.
 */
export function isGenericColorName(raw: string): boolean {
  const s = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s.replace(/ /g, "").length < 3) return true;
  const GENERIC = ["sin codigo", "sin nombre", "muestra", "igualar", "color", "otro", "pendiente", "por definir", "nuevo", "cliente", "pieza", "replicar", "igual"];
  const words = s.split(" ").filter((w) => !/^\d+$/.test(w) && !["de", "del", "la", "el", "a", "al"].includes(w));
  const rest = words.join(" ");
  return !rest || GENERIC.includes(rest) || words.every((w) => GENERIC.some((g) => g.split(" ").includes(w)));
}

/** Cómo se muestra un color: «Gris coco · WFOB.6501.1622» (sin código, solo el nombre). */
export function colorLabel(c: { name: string; code: string | null }): string {
  return [c.name.trim(), c.code?.trim()].filter(Boolean).join(" · ");
}

/** El código de paleta que trae el nombre («Abalone Shell (SW 6050)» → «SW 6050»), o null. */
export function paletteCodeIn(name: string): string | null {
  const m = /\b(SW|BM|RAL)\s*((?:[A-Z]{1,2}-)?\s*\d{2,4}(?:-\d{2})?)(?![0-9])/i.exec(name);
  return m ? `${m[1].toUpperCase()} ${m[2].replace(/\s/g, "").toUpperCase()}` : null;
}
