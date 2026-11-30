/**
 * La tabla de paletas (Sherwin-Williams y Benjamin Moore: código, nombre y color en pantalla aproximado). Vive en
 * `public/data/paletas.json` (ver PALETAS.md: fuentes y licencias) y se baja una sola vez cuando hace falta, para
 * buscar mientras se escribe y mostrar el cuadrito de color.
 */

export interface PaletteColor {
  /** «SW 7029», «BM OC-17», «BM 2140-60». */
  c: string;
  /** Nombre del fabricante. */
  n: string;
  /** #rrggbb */
  h: string;
}

let cache: Promise<PaletteColor[]> | null = null;

/** La tabla completa (se pide una vez por pestaña). */
export function loadPalette(): Promise<PaletteColor[]> {
  if (!cache) {
    cache = fetch("/data/paletas.json")
      .then((r) => (r.ok ? (r.json() as Promise<PaletteColor[]>) : []))
      .catch(() => {
        cache = null;
        return [];
      });
  }
  return cache;
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/**
 * Busca en la tabla por código («7029», «sw 7029», «oc-17») o nombre («agreeable»). `brand` limita a SW o BM.
 * Primero los que el código coincide exacto, luego los que empiezan igual y luego los que lo contienen.
 */
export function searchPalette(list: PaletteColor[], query: string, brand?: "SW" | "BM", limit = 8): PaletteColor[] {
  const q = plain(query.replace(/^\s*(sw|bm)\b/i, ""));
  if (q.length < 2) return [];
  const scored: [number, PaletteColor][] = [];
  for (const p of list) {
    if (brand && !p.c.startsWith(brand)) continue;
    const code = plain(p.c.slice(3));
    const name = plain(p.n);
    // La tabla de Benjamin Moore trae a veces solo la primera palabra del nombre («Crisp» por «Crisp Romaine»):
    // también cuenta lo escrito que empieza con ese nombre.
    const score =
      code === q || code === q.padStart(4, "0")
        ? 0
        : code.startsWith(q)
          ? 1
          : name.startsWith(q)
            ? 2
            : name.length >= 4 && q.startsWith(name)
              ? 2.5
              : name.includes(q)
                ? 3
                : code.includes(q)
                  ? 4
                  : -1;
    if (score >= 0) scored.push([score, p]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n)).slice(0, limit).map((x) => x[1]);
}

/**
 * El color de paleta que corresponde a un nombre ya escrito («SW 6082», «Crisp Romaine 686», «Agreeable Gray»):
 * primero por el número que trae, luego por nombre. Solo si hay uno claro; si no, undefined.
 */
export function matchPalette(list: PaletteColor[], text: string, brand: "SW" | "BM"): PaletteColor | undefined {
  const num = /(?:^|\s|\()(?:sw|bm)?\s*((?:[a-z]{2,3}-)?\d{3,4}(?:-\d{2})?)\b/i.exec(text)?.[1];
  if (num) {
    const hit = findPalette(list, `${brand} ${brand === "SW" ? num.padStart(4, "0") : num.toUpperCase()}`);
    if (hit) return hit;
  }
  const hits = searchPalette(list, text, brand, 2);
  return hits.length === 1 || (hits[0] && plain(hits[0].n) === plain(text)) ? hits[0] : undefined;
}

/** El color de paleta por su código exacto («SW 7029»), o undefined. */
export function findPalette(list: PaletteColor[], code: string): PaletteColor | undefined {
  const k = code.trim().toUpperCase().replace(/\s+/g, " ");
  return list.find((p) => p.c === k);
}

/**
 * El color promedio del centro de una foto (#rrggbb), para el cuadrito de una muestra terminada que no es de paleta.
 * Toma el 40 % del centro (donde suele estar la muestra) y descarta lo casi blanco o negro de los bordes de luz.
 */
export async function averageColorFromFile(file: File): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file);
    const S = 64;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const cw = bmp.width * 0.4;
    const ch = bmp.height * 0.4;
    ctx.drawImage(bmp, (bmp.width - cw) / 2, (bmp.height - ch) / 2, cw, ch, 0, 0, S, S);
    const { data } = ctx.getImageData(0, 0, S, S);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (lum > 250 || lum < 5) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
    if (n === 0) return null;
    const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, "0");
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  } catch {
    return null;
  }
}
