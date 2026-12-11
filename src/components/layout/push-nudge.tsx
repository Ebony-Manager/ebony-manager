"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { BellRing, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { VAPID_PUBLIC_KEY } from "@/lib/notifications/config";
import { savePushSubscription } from "@/lib/notifications/push-sync";
import { isIos, isStandalone, subscribeWithRetry } from "@/app/(app)/settings/notificaciones/push-controls";

const SNOOZE_KEY = "ebony.push.nudge.snoozedAt";
/** «Ahora no» lo esconde unos días; después vuelve a salir hasta que se activen (Carlos, 11 dic: empujar a activarlas). */
const SNOOZE_DAYS = 3;

type Mode = "hidden" | "ask" | "blocked";

function snoozed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/** ¿Se escondió la invitación a instalar (install-banner)? Así las dos tarjetas no salen una encima de la otra. */
function installDismissed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem("ebony.install.dismissedAt") ?? 0) < 30 * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/** ¿Hay que invitar a activar las notificaciones en este celular? */
async function currentMode(): Promise<Mode> {
  if (window.matchMedia("(min-width: 1024px)").matches) return "hidden";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window) || !VAPID_PUBLIC_KEY) return "hidden";
  // En el iPhone, sin instalar la app no hay notificaciones: de eso se encarga la invitación a instalar.
  if (isIos() && !isStandalone()) return "hidden";
  // Sin instalar (Android en el navegador): primero sale la invitación a instalar; esta, solo si ya se dijo «Ahora no».
  if (!isStandalone() && !installDismissed()) return "hidden";
  if (snoozed()) return "hidden";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission === "granted") {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    if (await registration?.pushManager.getSubscription()) return "hidden";
  }
  return "ask";
}

/**
 * Tarjeta abajo (solo celular) que invita a activar las notificaciones a quien no las tiene en este teléfono: un toque
 * («Activar») pide el permiso y deja el teléfono registrado. Si las bloqueó, explica dónde volver a permitirlas.
 * «Ahora no» la esconde 3 días; activadas, no vuelve. Sale unos segundos después de abrir, para no taparse con la
 * invitación a instalar.
 */
export function PushNudge() {
  const { lang } = useLang();
  const tn = (k: keyof typeof strings.notificaciones) => t(lang, strings.notificaciones[k]);
  const [mode, setMode] = React.useState<Mode>("hidden");
  const [shown, setShown] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    const id = setTimeout(() => {
      void currentMode()
        .then((m) => {
          if (!alive || m === "hidden") return;
          setMode(m);
          setShown(true);
        })
        .catch(() => undefined);
    }, 6000);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, []);

  if (mode === "hidden") return null;

  const close = (snooze: boolean) => {
    setShown(false);
    if (snooze)
      try {
        localStorage.setItem(SNOOZE_KEY, String(Date.now()));
      } catch {}
    setTimeout(() => setMode("hidden"), 300);
  };

  const enable = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") return setMode("blocked");
      if (permission !== "granted") return;
      await savePushSubscription(await subscribeWithRetry(VAPID_PUBLIC_KEY!));
      toast.success(tn("push_enabled"));
      close(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(/public key|push service|registration failed/i.test(msg) ? tn("push_browser_failed") : msg || "Error", { duration: 12000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label={tn("nudge_title")}
      aria-hidden={!shown}
      className={`fixed inset-x-3 bottom-[calc(var(--app-bottom)+0.75rem)] z-30 transition-all duration-300 ease-out print:hidden lg:hidden ${
        shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <BellRing className="size-5 text-primary" />
          </div>
          <div className="min-w-0 flex-1 text-[13px] leading-snug">
            <p className="text-[15px] font-semibold text-foreground">{tn("nudge_title")}</p>
            <p className="mt-0.5 text-muted-foreground">{tn(mode === "blocked" ? (isIos() ? "nudge_blocked_ios" : "nudge_blocked_android") : "nudge_body")}</p>
          </div>
          <button
            type="button"
            onClick={() => close(true)}
            aria-label={tn("nudge_later")}
            title={tn("nudge_later")}
            className="-mt-1 -mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" className="h-9" onClick={() => close(true)}>
            {tn("nudge_later")}
          </Button>
          {mode === "ask" && (
            <Button size="sm" className="h-9" disabled={busy} onClick={() => void enable()}>
              <BellRing className="size-3.5" />
              {tn("nudge_enable")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
