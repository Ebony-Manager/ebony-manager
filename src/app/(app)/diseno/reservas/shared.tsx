"use client";

import * as React from "react";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";

export type Tr = (k: keyof typeof strings.reservas, vars?: Record<string, string | number>) => string;

export function useTr() {
  const { lang } = useLang();
  const tr: Tr = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.reservas[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, tr };
}

/** Cantidad sin ceros de más (3, 2.5). */
export const qty = (n: number) => String(Number(n.toFixed(2)));
