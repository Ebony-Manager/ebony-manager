/** Siglas que se quedan en mayúsculas al pasar un texto a formato normal. */
const KEEP = new Set(["TV", "LED", "MDF", "PH", "PVC", "USB", "WC"]);

/**
 * Un nombre escrito todo en mayúsculas («MUEBLE DE TV», «REC. SECUNDARIA») pasa a formato normal («Mueble de TV»,
 * «Rec. secundaria»); lo que ya viene con mayúsculas y minúsculas se respeta tal cual.
 */
export function tidyCase(raw: string): string {
  const s = raw.replace(/\s+/g, " ").trim();
  const letters = s.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, "");
  if (letters.length < 3 || s !== s.toLocaleUpperCase("es")) return s;
  const out = s
    .split(" ")
    .map((w) => (KEEP.has(w.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, "")) ? w : w.toLocaleLowerCase("es")))
    .join(" ");
  return out.charAt(0).toLocaleUpperCase("es") + out.slice(1);
}

/**
 * ¿Lleva pintura, según lo que dice su texto? La misma regla que la base usa con la cotización: poliuretano, laca,
 * lacado, pintado o pintura → sí; lo demás (melamina, vidrio…) → no. Para los ítems hechos a mano.
 */
export function paintedFromText(...texts: (string | null | undefined)[]): boolean {
  return /(poliuretano|lacad|\blaca\b|pintad|pintura)/i.test(texts.filter(Boolean).join(" "));
}
