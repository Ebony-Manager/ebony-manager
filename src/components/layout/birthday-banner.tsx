"use client";

import * as React from "react";
import { X } from "lucide-react";

import { Confetti } from "@/components/shared/confetti";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";

const KEY = "ebony.bday.seen";

/**
 * «Hoy cumple …» arriba de la app. El confeti sale la primera vez del día en este equipo; la X lo esconde por hoy.
 */
export function BirthdayBanner({ names }: { names: string[] }) {
  const { lang } = useLang();
  const day = names.length ? new Date().toDateString() : "";
  const [state, setState] = React.useState<"hidden" | "confetti" | "shown">("hidden");
  React.useEffect(() => {
    if (!day) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(KEY);
      if (seen !== day && seen !== `${day}:x`) localStorage.setItem(KEY, day);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lo guardado en el navegador solo se lee al montar.
    setState(seen === `${day}:x` ? "hidden" : seen === day ? "shown" : "confetti");
  }, [day]);
  if (state === "hidden") return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, `${day}:x`);
    } catch {}
    setState("hidden");
  };
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} ${lang === "en" ? "and" : "y"} ${names.at(-1)}`;
  return (
    <>
      {state === "confetti" && <Confetti />}
      <div className="mx-3 mt-3 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm text-foreground sm:mx-6 print:hidden">
        <span className="text-xl" aria-hidden>
          🎂
        </span>
        <p className="min-w-0 flex-1">
          {t(lang, strings.nav.bday_today)} <span className="font-semibold">{list}</span>. {t(lang, strings.nav.bday_cta)}
        </p>
        <button type="button" onClick={close} aria-label={t(lang, strings.nav.bday_close)} className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
    </>
  );
}
