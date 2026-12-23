"use client";

import * as React from "react";
import { Camera, CameraOff, ChevronLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";

/**
 * ¿La selfie se toma con la cámara dentro de la pantalla? Android y computadora, sí: abrir la app de cámara del teléfono
 * hace que Android cierre el navegador («memoria insuficiente») y en computadora dejaba escoger un archivo. En iPhone
 * (y en navegadores muy viejos) sigue la cámara del teléfono. El iPad se presenta como Mac: se le nota en lo táctil.
 */
export function hasInnerCamera(nav: Pick<Navigator, "userAgent" | "maxTouchPoints"> & { mediaDevices?: { getUserMedia?: unknown } }): boolean {
  const ios = /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
  return !ios && !!nav.mediaDevices?.getUserMedia;
}

const MAX = 720;

/** La cámara de frente en vivo y un botón: la foto se toma en el momento, sin salir de la app ni pasar por la galería. */
export function PunchCamera({ title, action, onPhoto, onBack }: { title: string; action: string; onPhoto: (photo: File) => void; onBack: () => void }) {
  const { lang } = useLang();
  const mt = (k: keyof typeof strings.mi) => t(lang, strings.mi[k]);
  const video = React.useRef<HTMLVideoElement>(null);
  const [state, setState] = React.useState<"opening" | "ready" | "taking" | "denied" | "failed">("opening");
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: MAX }, height: { ideal: MAX } } })
      .then((s) => {
        if (!alive) return s.getTracks().forEach((x) => x.stop());
        stream = s;
        // El teléfono puede quitarla (una llamada, otra app): se ofrece volver a abrirla.
        s.getVideoTracks()[0]?.addEventListener("ended", () => alive && setState("failed"));
        if (video.current) video.current.srcObject = s;
      })
      .catch((err: unknown) => {
        console.error("Ponchar: la cámara no abrió", err);
        if (alive) setState(err instanceof DOMException && err.name === "NotAllowedError" ? "denied" : "failed");
      });
    return () => {
      alive = false;
      stream?.getTracks().forEach((x) => x.stop());
    };
  }, [attempt]);

  function take() {
    const v = video.current;
    if (!v?.videoWidth) return;
    setState("taking");
    const scale = Math.min(1, MAX / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((b) => (b ? onPhoto(new File([b], "selfie.jpg", { type: "image/jpeg" })) : setState("failed")), "image/jpeg", 0.82);
  }

  const off = state === "denied" || state === "failed";
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-background px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-foreground">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="size-11" aria-label={mt("back")} onClick={onBack}>
          <ChevronLeft className="size-5" />
        </Button>
        <h1 className="text-lg font-semibold">{title}</h1>
      </div>
      {off ? (
        <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <CameraOff className="size-10 text-muted-foreground" />
          <p className="text-base font-semibold">{mt(state === "denied" ? "cam_denied_title" : "cam_failed_title")}</p>
          <p className="max-w-xs text-sm text-muted-foreground">{mt(state === "denied" ? "cam_denied" : "cam_failed")}</p>
        </div>
      ) : (
        <div className="relative flex-1 overflow-hidden rounded-3xl bg-muted">
          {/* En espejo, como toda cámara de frente; la foto se guarda al derecho. */}
          <video ref={video} autoPlay playsInline muted onPlaying={() => setState((s) => (s === "opening" ? "ready" : s))} className="absolute inset-0 size-full -scale-x-100 object-cover" />
          {state === "opening" && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{mt("cam_opening")}</p>}
        </div>
      )}
      <Button
        className="h-15 rounded-full text-[17px]"
        disabled={state === "opening" || state === "taking"}
        onClick={() => {
          if (!off) return take();
          setState("opening");
          setAttempt((n) => n + 1);
        }}
      >
        <Camera className="size-5" />
        {off ? mt("cam_retry") : action}
      </Button>
    </main>
  );
}
