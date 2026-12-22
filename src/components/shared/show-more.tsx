"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";

/**
 * Un historial largo, corto a la vista: los primeros `limit` (lo más reciente) y «Ver n más» para abrir el resto
 * (Carlos, 22 dic: el historial no es lo crucial, se busca cuando hace falta). Lo usan los historiales de las fichas.
 *
 *   const { visible, more } = useShowMore(events, 3);
 *   …visible.map(…)…  {more}
 */
export function useShowMore<T>(list: readonly T[], limit = 3) {
  const { lang } = useLang();
  const [open, setOpen] = React.useState(false);
  const hidden = list.length - limit;
  const visible = open || hidden <= 0 ? list : list.slice(0, limit);
  const more =
    hidden > 0 ? (
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline"
      >
        {open ? t(lang, strings.common.show_less) : t(lang, strings.common.show_n_more).replace("{n}", String(hidden))}
        <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
    ) : null;
  return { visible, more };
}
