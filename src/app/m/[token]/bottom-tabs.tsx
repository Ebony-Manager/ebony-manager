"use client";

import Link from "next/link";
import { Camera, HandCoins } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** La barra de abajo de «Mi espacio»: Ponchar y Solicitudes. `base`: su enlace (/m/<token> o /ponchar). */
export function BottomTabs({ base, active }: { base: string; active: "punch" | "requests" }) {
  const { lang } = useLang();
  const tabs = [
    { key: "punch", href: base, icon: Camera, label: strings.dinero.tab_punch },
    { key: "requests", href: `${base}/solicitudes`, icon: HandCoins, label: strings.dinero.tab_requests },
  ] as const;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-md grid-cols-2">
        {tabs.map(({ key, href, icon: Icon, label }) => (
          <Link
            key={key}
            href={href}
            // Sin precarga: la pantalla de Ponchar pide datos al servidor cada vez.
            prefetch={false}
            aria-current={key === active ? "page" : undefined}
            className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium", key === active ? "text-primary" : "text-muted-foreground")}
          >
            {/* Activa con fondo, como la barra de abajo de la app. */}
            <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", key === active && "bg-primary/10")}>
              <Icon className="size-5" />
            </span>
            {t(lang, label)}
          </Link>
        ))}
      </div>
    </nav>
  );
}
