/**
 * Colores de pintura: los tipos de código y su formato. El color de un ítem se elige de los ya usados o se crea
 * nuevo; al crearlo, el código se escribe como lo pide su tipo, para que el historial no vuelva a mezclarse
 * («65011622», «6501-1622» y «WFOB.6501.1622» son el mismo Gris coco: queda 6501.1622).
 */

export const COLOR_FAMILIES = ["base_6501", "metalizado_7666", "sherwin_williams", "benjamin_moore", "ncs", "texturizado", "chapilla", "otro"] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

/** Tipos sin código (la chapilla va «según muestra»). */
export const NO_CODE_FAMILIES: readonly ColorFamily[] = ["chapilla"];

/** Ejemplo de cómo se escribe el código de cada tipo (para el campo). */
export const CODE_EXAMPLE: Record<ColorFamily, string> = {
  base_6501: "6501.1622",
  metalizado_7666: "7666.1623",
  sherwin_williams: "SW 7004",
  benjamin_moore: "AF-155 · 1650",
  ncs: "S 1502-Y50R",
  texturizado: "WFOT.TEXT.013",
  chapilla: "",
  otro: "",
};

/**
 * El código en su forma única, o null si no cuadra con el tipo. Acepta lo que la gente suele escribir: sin punto,
 * con guion o espacio, con prefijos de la base (WFOB., WFOT., J020., WOJ1.), en minúsculas.
 */
export function normalizeColorCode(family: ColorFamily, raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (family === "chapilla") return "";
  if (!s) return null;
  const compact = s.replace(/[\s.\-]/g, "");
  switch (family) {
    case "base_6501": {
      // Lo que va después de 6501 (y de cualquier prefijo de base): 3 o 4 dígitos y a veces una letra.
      const m = /6501(\d{3,4}[A-Z]?)$/.exec(compact);
      return m ? `6501.${m[1]}` : null;
    }
    case "metalizado_7666": {
      const m = /7666(\d{3,4}[A-Z]?)$/.exec(compact);
      return m ? `7666.${m[1]}` : null;
    }
    case "sherwin_williams": {
      const m = /^(?:SW)?(\d{4})$/.exec(compact);
      return m ? `SW ${m[1]}` : null;
    }
    case "benjamin_moore": {
      // «1650», «BM 1650», «AF-155», «HC-172», «OC-17».
      const m = /^(?:BM)?(?:([A-Z]{2,3})(\d{2,4})|(\d{3,4}))$/.exec(compact);
      if (!m) return null;
      return m[1] ? `${m[1]}-${m[2]}` : m[3];
    }
    case "ncs": {
      // «S 1502-Y50R», «S 0300-N», «NCS S1502Y50R».
      const m = /^(?:NCS)?S?(\d{4})-?(N|[YRGB](?:\d{2}[YRGB])?)$/.exec(compact);
      return m ? `S ${m[1]}-${m[2]}` : null;
    }
    case "texturizado":
    case "otro":
      return s;
  }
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

/** Cómo se muestra un color: «Gris coco · 6501.1622» (sin código, solo el nombre). */
export function colorLabel(c: { name: string; code: string | null }): string {
  return [c.name.trim(), c.code?.trim()].filter(Boolean).join(" · ");
}
