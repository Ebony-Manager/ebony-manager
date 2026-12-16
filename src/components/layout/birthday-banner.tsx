"use client";

import * as React from "react";

import { Confetti } from "@/components/shared/confetti";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import type { BirthdayPerson } from "@/services/birthdays";
import { getTodayBirthdaysAction } from "@/app/(app)/birthday-actions";

const KEY = "ebony.bday.seen";
const AUTO_CLOSE_MS = 10_000;

/**
 * Aviso de cumpleaños: una sola vez al día en cada equipo, con la foto de la persona y confeti. Se cierra con
 * «¡Entendido!» o solo a los 10 segundos. Pregunta quién cumple solo la primera vez del día en cada equipo; después,
 * ni pregunta (Carlos, 16 dic: antes se buscaba en cada pantalla). Si nadie cumple, no muestra nada.
 */
export function BirthdayBanner() {
  const { lang } = useLang();
  const tn = (k: keyof typeof strings.nav) => t(lang, strings.nav[k]);
  const [people, setPeople] = React.useState<BirthdayPerson[]>([]);

  React.useEffect(() => {
    const day = new Date().toDateString();
    try {
      if (localStorage.getItem(KEY) === day) return;
      localStorage.setItem(KEY, day);
    } catch {}
    let alive = true;
    let timer: number | undefined;
    getTodayBirthdaysAction()
      .then((found) => {
        if (!alive || found.length === 0) return;
        setPeople(found);
        timer = window.setTimeout(() => setPeople([]), AUTO_CLOSE_MS);
      })
      .catch(() => {});
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (people.length === 0) return null;
  const setOpen = (o: boolean) => !o && setPeople([]);
  // Si quien cumple es quien usa la app, se le felicita a ella (Carlos, 14 dic); a los demás, «Hoy cumple…».
  const me = people.find((p) => p.isMe);
  const shown = me ? [me] : people;
  const names = people.map((p) => p.name);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} ${lang === "en" ? "and" : "y"} ${names.at(-1)}`;
  return (
    <>
      <Confetti />
      {/* ui-allow: sin-campos (es un aviso: no hay nada que escribir) */}
      <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent className="max-w-[min(92vw,24rem)] text-center" onOpenAutoFocus={(e) => e.preventDefault()}>
          <div className="flex justify-center -space-x-3 pt-2">
            {shown.slice(0, 3).map((p) => (
              <span key={p.name} className="rounded-full bg-background ring-4 ring-background">
                <PersonAvatar name={p.name} photoUrl={p.photoUrl} size="xl" />
              </span>
            ))}
          </div>
          <DialogTitle className="text-xl">
            {me ? tn("bday_mine").replace("{name}", me.name.trim().split(/\s+/)[0]) : `🎂 ${tn("bday_today")} ${list}`}
          </DialogTitle>
          <DialogDescription className="text-base">{me ? tn("bday_mine_cta") : tn("bday_cta")}</DialogDescription>
          <Button className="mt-2 h-11 w-full rounded-full" onClick={() => setOpen(false)}>
            {me ? tn("bday_mine_ok") : tn("bday_ok")}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
