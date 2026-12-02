/**
 * Lo que lleva un ítem además de la pintura, a la vista con un ícono: luz LED, vidrio o espejo, metal, tapicería y
 * tirador o manigueta. Sale de la receta de la cotización (categorías de sus líneas) y de la descripción. En la
 * descripción no cuenta lo que se excluye: «no incluye …» (hasta el punto) y «sin …».
 */
export type ItemFeature = "led" | "vidrio" | "metal" | "tapiceria" | "tirador";
export const ITEM_FEATURES: readonly ItemFeature[] = ["led", "vidrio", "metal", "tapiceria", "tirador"];

const RULES: Record<ItemFeature, { text: RegExp; categories: string[] }> = {
  led: { text: /\bled\b/i, categories: ["iluminacion"] },
  vidrio: { text: /vidrio|espejo/i, categories: ["espejos", "vidrios"] },
  metal: { text: /met[aá]lic|estructura(s)? (de )?metal|perfil(es)? de metal/i, categories: ["metales"] },
  tapiceria: { text: /tapiz|tapicer|\bfoam\b|coj[ií]n|espaldar/i, categories: ["tapiceria"] },
  tirador: { text: /tirador|manigueta|jalador|jaladera/i, categories: [] },
};

/** La descripción sin lo que se excluye. */
export function includedText(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/\bno\s+(se\s+)?incluyen?\b[^.]*/gi, " ")
    .replace(/\bsin\s+(ning[uú]n\s+(tipo\s+de\s+)?)?(luz\s+|luces\s+)?[\wáéíóúñ]+/gi, " ");
}

export function itemFeatures(description: string | null | undefined, categories: readonly string[] = []): ItemFeature[] {
  const text = includedText(description);
  return ITEM_FEATURES.filter((f) => RULES[f].categories.some((c) => categories.includes(c)) || RULES[f].text.test(text));
}
