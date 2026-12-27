"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Camera, Check, ChevronLeft, CloudOff, Download, LogIn, LogOut, Users, MapPin, Navigation, Search, Share, SquarePlus, TriangleAlert, X } from "lucide-react";
import Link from "next/link";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { whatsappUrl } from "@/lib/almacen/inventory";
import { formatDateTimeCompact } from "@/lib/planilla/format";
import { shrinkImage } from "@/lib/ui/shrink-image";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { OsmMap } from "@/components/shared/osm-map";
import { Confetti } from "@/components/shared/confetti";
import { useInstallInvite } from "@/components/layout/install-banner";
import type { PunchContext, PunchProject } from "@/services/punch-app";
import { BottomTabs } from "./bottom-tabs";
import { hasInnerCamera, PunchCamera } from "./punch-camera";
import { enqueue, flushQueue, readQueue, send, type Queued } from "./punch-queue";

type Mt = (k: keyof typeof strings.mi, vars?: Record<string, string | number>) => string;
function useMt() {
  const { lang } = useLang();
  const mt: Mt = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.mi[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, mt };
}

const TALLER = "taller";

const fileToDataUrl = (f: Blob) => new Promise<string>((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => bad(r.error);
  r.readAsDataURL(f);
});

function hm(minutes: number) {
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}
const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/**
 * Mi espacio · Ponchar. La hora la pone el sistema; la primera del día es entrada y la siguiente salida; se escoge
 * la obra (Taller, las recientes u otra); la ubicación es obligatoria y un toque abre la cámara: la selfie marca.
 * Sin datos se guarda en el celular y se sube sola al volver la conexión.
 */
/** `backHref`: abierta desde Ebony Manager (/ponchar, `token` «me»): flecha para volver y sin invitar a instalar. */
export function PunchApp({ token, employeeId, phone, name, photoUrl, birthday, ctx, backHref, requests }: { token: string; employeeId: string; /** El WhatsApp de Ebony. */ phone: string; name: string; photoUrl: string | null; birthday: boolean; ctx: PunchContext; backHref?: string; /** Con la pestaña de Solicitudes abajo. */ requests: boolean }) {
  const { lang, mt } = useMt();
  const [kind, setKind] = React.useState<"in" | "out">(ctx.kind);
  const [last, setLast] = React.useState(ctx.last);
  // Sin lugar escogido: cada vez hay que tocar dónde está (si no, todo saldría «Taller»).
  const [place, setPlace] = React.useState("");
  const [picking, setPicking] = React.useState(false);
  // Ponchar a un compañero (con este celular): a nombre de otro, siempre en línea y por revisar.
  const [mate, setMate] = React.useState<PunchContext["team"][number] | null>(null);
  const [pickingMate, setPickingMate] = React.useState(false);
  const ownKind = React.useRef(kind);
  const [geo, setGeo] = React.useState<{ state: "pending" | "ok" | "denied" | "unavailable"; lat?: number; lng?: number; accuracy?: number }>({ state: "pending" });
  // La hora en pantalla es la del celular: arranca vacía y se llena al montar (el servidor no la sabe).
  const [now, setNow] = React.useState<Date | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [camera, setCamera] = React.useState(false);
  const [done, setDone] = React.useState<{ kind: "in" | "out"; minutes: number; place: string; offline: boolean; review: boolean; mate: string | null } | null>(null);
  // Sin conexión y sin espacio en el celular: esta no quedó en ninguna parte.
  const [unsaved, setUnsaved] = React.useState<{ kind: "in" | "out"; atMs: number; place: string } | null>(null);
  const [queue, setQueue] = React.useState<Queued[]>([]);
  const queued = queue.filter((q) => !q.rejected).length;
  const [online, setOnline] = React.useState(true);
  // La hora real: la del servidor al abrir con conexión, más lo que corrió desde entonces (no el reloj del teléfono).
  const anchor = React.useRef<{ server: number; perf: number } | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const extra = React.useMemo(() => {
    const ids = new Set(ctx.recent.map((r) => r.id));
    return ctx.all.find((p) => p.id === place && !ids.has(p.id)) ?? null;
  }, [ctx, place]);
  const placeName = place === TALLER ? mt("taller") : (ctx.all.find((p) => p.id === place)?.name ?? "");
  const placeProject: PunchProject | null = place === TALLER ? null : (ctx.all.find((p) => p.id === place) ?? null);

  const flush = React.useCallback(async () => setQueue(await flushQueue({ token, employeeId })), [token, employeeId]);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la hora (y si hay GPS) solo se sabe en el celular, al montar.
    setNow(new Date());
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    const goOnline = () => {
      setOnline(true);
      void flush();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    // El service worker guarda esta pantalla para que abra sin datos.
    void navigator.serviceWorker?.register("/sw.js").catch(() => undefined);
    void (async () => {
      setOnline(navigator.onLine);
      setQueue(readQueue());
      try {
        const r = await fetch("/api/m/time", { cache: "no-store" });
        const { now } = (await r.json()) as { now: number };
        anchor.current = { server: now, perf: performance.now() };
        setOnline(true);
        void flush();
      } catch {
        setOnline(false);
      }
    })();
    let watch: number | null = null;
    if ("geolocation" in navigator)
      watch = navigator.geolocation.watchPosition(
        (p) => setGeo({ state: "ok", lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        (e) => setGeo({ state: e.code === e.PERMISSION_DENIED ? "denied" : "unavailable" }),
        { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
      );
    else setGeo({ state: "unavailable" });
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      if (watch !== null) navigator.geolocation.clearWatch(watch);
    };
  }, [flush]);

  async function onPhoto(file: File) {
    if (geo.state !== "ok" || geo.lat == null || geo.lng == null) return;
    setBusy(true);
    try {
      const small = await shrinkImage(file, 720);
      const a = anchor.current;
      const item: Queued = {
        token,
        employeeId,
        name,
        place: placeName,
        photo: await fileToDataUrl(small),
        data: {
          clientId: crypto.randomUUID(),
          kind,
          projectId: place === TALLER ? null : place,
          atTaller: place === TALLER,
          lat: geo.lat,
          lng: geo.lng,
          accuracy: geo.accuracy ?? null,
          clientAtMs: a ? a.server + (performance.now() - a.perf) : Date.now(),
          offline: false,
          timeVerified: !!a,
          ...(mate ? { forEmployeeId: mate.id } : {}),
        },
      };
      const r = navigator.onLine ? await send(item) : ({ ok: false, network: true, error: "" } as const);
      if (mate) {
        // La de un compañero no se guarda en el celular: sin internet no se puede.
        if (!r.ok) return void toast.error(r.network ? mt("mate_needs_internet") : r.error, { duration: 8000 });
        return setDone({ kind, minutes: r.minutes ?? nowMinutes(), place: placeName, offline: false, review: true, mate: mate.name });
      }
      if (r.ok) {
        setDone({ kind, minutes: r.minutes ?? nowMinutes(), place: placeName, offline: false, review: !!r.reviewReason, mate: null });
      } else if (r.network) {
        if (!enqueue({ ...item, data: { ...item.data, offline: true } })) return setUnsaved({ kind, atMs: Number(item.data.clientAtMs), place: placeName });
        setQueue(readQueue());
        setDone({ kind, minutes: nowMinutes(), place: placeName, offline: true, review: false, mate: null });
      } else {
        toast.error(r.error, { duration: 8000 });
        return;
      }
      setLast({ kind, minutes: nowMinutes(), place: placeName });
    } catch {
      toast.error(mt("err_generic"));
    } finally {
      setBusy(false);
    }
  }

  const today = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-PA", { weekday: "long", day: "numeric", month: "long" }).format(now ?? new Date());

  if (unsaved)
    return (
      <main role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          <TriangleAlert className="size-10" />
        </div>
        <h1 className="text-2xl font-semibold text-foreground">{mt(unsaved.kind === "in" ? "unsaved_in" : "unsaved_out")}</h1>
        <p className="text-base text-muted-foreground">
          {formatDateTimeCompact(lang, new Date(unsaved.atMs).toISOString())} · {unsaved.place}
        </p>
        <p className="max-w-sm rounded-xl bg-destructive/10 px-3 py-2 text-sm text-foreground">{mt("unsaved_body")}</p>
        <WhatsAppPunch phone={phone} name={name} kind={unsaved.kind} atMs={unsaved.atMs} place={unsaved.place} reason={mt("wa_no_space")} />
        <Button variant="ghost" className="h-12 w-full max-w-sm rounded-full text-base" onClick={() => setUnsaved(null)}>
          {mt("back")}
        </Button>
      </main>
    );

  if (done)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <div className={`flex size-20 items-center justify-center rounded-full ${done.kind === "in" ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
          <Check className="size-10" />
        </div>
        <h1 className="text-2xl font-semibold text-foreground">{mt(done.kind === "in" ? "done_in" : "done_out")}</h1>
        <p className="text-base text-muted-foreground">
          {done.mate ? `${done.mate} · ` : ""}
          {hm(done.minutes)} · {done.place}
        </p>
        {done.mate ? (
          <p className="rounded-xl bg-muted px-3 py-2 text-sm text-foreground">{mt("done_mate")}</p>
        ) : done.offline ? (
          <p className="rounded-xl bg-warning/15 px-3 py-2 text-sm text-foreground">{mt("done_offline", { n: queued })}</p>
        ) : done.review ? (
          <p className="rounded-xl bg-warning/15 px-3 py-2 text-sm text-foreground">{mt("done_review")}</p>
        ) : (
          <p className="text-sm text-muted-foreground">{mt("done_ok")}</p>
        )}
        <Button
          variant="outline"
          className="mt-4 h-12 w-full max-w-sm rounded-full text-base"
          onClick={() => {
            if (done.mate) {
              setMate(null);
              setKind(ownKind.current);
            } else setKind(done.kind === "in" ? "out" : "in");
            setPlace("");
            setDone(null);
          }}
        >
          {mt("done_button")}
        </Button>
      </main>
    );

  const selfieLabel = mate ? mt(kind === "in" ? "mate_selfie_in" : "mate_selfie_out", { name: mate.name.split(" ")[0] }) : mt(kind === "in" ? "selfie_in" : "selfie_out");

  if (camera)
    return (
      <PunchCamera
        title={mate ? mt("mate_for", { name: mate.name }) : placeName}
        action={mt(kind === "in" ? "cam_take_in" : "cam_take_out")}
        onBack={() => setCamera(false)}
        onPhoto={(f) => {
          setCamera(false);
          void onPhoto(f);
        }}
      />
    );
  if (picking)
    return (
      <Picker
        title={mt("other_project")}
        placeholder={mt("search_ph")}
        items={ctx.all}
        mt={mt}
        onBack={() => setPicking(false)}
        onPick={(id) => {
          setPlace(id);
          setPicking(false);
        }}
      />
    );
  if (pickingMate)
    return (
      <Picker
        title={mt("mate_pick_title")}
        placeholder={mt("mate_search_ph")}
        items={ctx.team.map((m) => ({ id: m.id, name: m.name, place: m.name }))}
        mt={mt}
        onBack={() => setPickingMate(false)}
        onPick={(id) => {
          const m = ctx.team.find((x) => x.id === id)!;
          ownKind.current = kind;
          setMate(m);
          setKind(m.kind);
          setPlace("");
          setPickingMate(false);
        }}
      />
    );

  const options: { id: string; name: string; hint: string }[] = [
    { id: TALLER, name: mt("taller"), hint: "" },
    ...ctx.recent.map((r) => ({ id: r.id, name: r.name, hint: r.daysAgo === 0 ? mt("hint_today") : r.daysAgo === 1 ? mt("hint_yesterday") : mt("hint_days", { n: r.daysAgo }) })),
    ...(extra ? [{ id: extra.id, name: extra.name, hint: "" }] : []),
  ];

  return (
    <main className={`mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-background px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] text-foreground ${requests ? "pb-[calc(env(safe-area-inset-bottom)+5rem)]" : "pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"}`}>
      {birthday && <Confetti />}
      {backHref && (
        <Link href={backHref} className="-mb-2 flex w-fit items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" /> Ebony Manager
        </Link>
      )}
      <Hero name={name} photoUrl={photoUrl} birthday={birthday} now={now} last={last} today={today} mt={mt} />

      {!backHref && <InstallCard mt={mt} />}

      <RejectedPunches queue={queue} phone={phone} />

      {(!online || queued > 0) && (
        <div className="flex items-start gap-2 rounded-xl bg-warning/15 px-3 py-2.5 text-sm text-foreground">
          <CloudOff className="mt-0.5 size-4 shrink-0" />
          <span>{!online ? mt("offline_banner") : queued === 1 ? mt("queued_one") : mt("queued_many", { n: queued })}</span>
        </div>
      )}

      {mate && (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/50 px-4 py-3">
          <Users className="size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{mt("mate_for", { name: mate.name })}</p>
            <p className="text-xs text-muted-foreground">{mt("mate_hint")}</p>
          </div>
          <Button
            variant="ghost"
            className="h-11 px-2 text-primary"
            onClick={() => {
              setMate(null);
              setKind(ownKind.current);
            }}
          >
            {mt("mate_cancel")}
          </Button>
        </div>
      )}

      {/* Entrada o salida: la que toca ya viene escogida; el color solo vive aquí (verde entrada, naranja salida). */}
      <section className="flex flex-col gap-2" aria-label={mt("will_mark")}>
        <p className="text-sm font-semibold">{mt("will_mark")}</p>
        <div role="radiogroup" className="grid grid-cols-2 gap-1.5 rounded-2xl border border-border bg-card p-1.5">
          {(["in", "out"] as const).map((k) => {
            const on = kind === k;
            const Icon = k === "in" ? LogIn : LogOut;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(k)}
                className={`flex h-14 items-center justify-center gap-2 rounded-xl text-base font-bold tracking-wide transition-colors ${
                  on ? (k === "in" ? "bg-success text-success-foreground shadow-sm" : "bg-warning text-warning-foreground shadow-sm") : "text-muted-foreground hover:bg-muted/50"
                }`}
              >
                <Icon className="size-5" />
                {mt(k === "in" ? "kind_in" : "kind_out")}
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-2" aria-label={mt("where")}>
        <p className="text-sm font-semibold">{mt("where")}</p>
        {options.map((o) => {
          const on = o.id === place;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => setPlace(o.id)}
              aria-pressed={on}
              className={`flex min-h-12 items-center gap-3 rounded-2xl border px-4 text-left text-[15px] transition-colors hover:bg-muted/40 ${on ? "border-primary bg-primary/5" : "border-border bg-card"}`}
            >
              <span className={`size-[18px] shrink-0 rounded-full ${on ? "border-[6px] border-primary" : "border-2 border-muted-foreground/40"}`} />
              <span className="flex-1">{o.name}</span>
              {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
            </button>
          );
        })}
        <div className="flex items-center justify-between px-1">
          <Button variant="ghost" className="h-11 px-1 text-primary" onClick={() => setPicking(true)}>
            + {mt("other_project")}
          </Button>
          {placeProject && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${placeProject.place}, Panamá`)}`}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-1 text-sm font-medium text-primary"
            >
              <Navigation className="size-4" />
              {mt("directions")}
            </a>
          )}
        </div>
      </section>

      <div className="flex-1" />

      {geo.state === "ok" && geo.lat != null && geo.lng != null ? (
        <>
          <OsmMap points={[{ id: "yo", lat: geo.lat, lng: geo.lng }]} label={mt("map_label")} />
          <p className="flex items-center gap-1.5 text-sm text-success">
            <MapPin className="size-4" />
            {mt("geo_ok", { m: Math.round(geo.accuracy ?? 0) })}
          </p>
        </>
      ) : geo.state === "pending" ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-4" />
          {mt("geo_pending")}
        </p>
      ) : (
        <div className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-foreground">
          <p className="font-semibold">{mt("geo_off_title")}</p>
          <p className="text-muted-foreground">{mt(/iPhone|iPad/.test(navigator.userAgent) ? "geo_off_ios" : "geo_off_android")}</p>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void onPhoto(f);
        }}
      />
      <Button className="h-15 rounded-full text-[17px]" disabled={busy || geo.state !== "ok" || !place} onClick={() => (hasInnerCamera(navigator) ? setCamera(true) : fileRef.current?.click())}>
        <Camera className="size-5" />
        {busy ? mt("saving") : !place ? mt("pick_place") : selfieLabel}
      </Button>
      {!mate && ctx.team.length > 0 && (
        <Button variant="ghost" className="-mt-2 h-11 text-muted-foreground" onClick={() => (online ? setPickingMate(true) : toast.error(mt("mate_needs_internet")))}>
          <Users className="size-4" />
          {mt("mate_button")}
        </Button>
      )}
      {requests && <BottomTabs base={token === "me" ? "/ponchar" : `/m/${token}`} active="punch" />}
    </main>
  );
}

/** Abre el WhatsApp de Ebony con los datos de la ponchada ya escritos. */
function WhatsAppPunch({ phone, name, kind, atMs, place, reason }: { phone: string; name?: string; kind: unknown; atMs: number; place?: string; reason: string }) {
  const { lang, mt } = useMt();
  const what = [mt(kind === "in" ? "entry_in" : "entry_out"), formatDateTimeCompact(lang, new Date(atMs).toISOString()), place].filter(Boolean).join(" · ");
  const url = whatsappUrl(phone, [mt("wa_punch"), name, what, reason].filter(Boolean).join("\n"));
  if (!url) return null;
  return (
    <Button asChild variant="outline" className="h-12 w-full max-w-sm rounded-full text-base">
      <a href={url} target="_blank" rel="noreferrer">
        <WhatsAppIcon className="size-5" />
        {mt("wa_send")}
      </a>
    </Button>
  );
}

/** Las ponchadas que el servidor rechazó: siguen en el celular, se reintentan solas y se pueden avisar por WhatsApp. */
function RejectedPunches({ queue, phone }: { queue: Queued[]; phone: string }) {
  const { lang, mt } = useMt();
  const items = queue.filter((q) => q.rejected);
  if (!items.length) return null;
  return (
    <section role="alert" className="flex flex-col gap-3 rounded-2xl bg-destructive/10 px-4 py-3 text-left text-sm text-foreground">
      <div className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div>
          <p className="font-semibold">{items.length === 1 ? mt("rejected_one") : mt("rejected_many", { n: items.length })}</p>
          <p className="text-muted-foreground">{mt("rejected_body")}</p>
        </div>
      </div>
      {items.map((q) => (
        <div key={String(q.data.clientId)} className="flex flex-col gap-2 border-t border-border pt-3">
          <p className="font-medium">
            {[mt(q.data.kind === "in" ? "entry_in" : "entry_out"), formatDateTimeCompact(lang, new Date(Number(q.data.clientAtMs)).toISOString()), q.place].filter(Boolean).join(" · ")}
          </p>
          <p className="text-muted-foreground">{q.rejected}</p>
          <WhatsAppPunch phone={phone} name={q.name} kind={q.data.kind} atMs={Number(q.data.clientAtMs)} place={q.place} reason={q.rejected!} />
        </div>
      ))}
    </section>
  );
}

/** En la pantalla de «Este enlace ya no sirve»: lo que quedó en el celular con el enlace viejo, que si no nadie vería. */
export function LeftoverPunches({ phone }: { phone: string }) {
  const [queue, setQueue] = React.useState<Queued[]>([]);
  React.useEffect(() => {
    void flushQueue().then(setQueue);
  }, []);
  return <RejectedPunches queue={queue} phone={phone} />;
}

/** Lista con buscador a pantalla completa: para «Otro proyecto» y para escoger al compañero. */
function Picker({ title, placeholder, items: all, mt, onBack, onPick }: { title: string; placeholder: string; items: PunchProject[]; mt: Mt; onBack: () => void; onPick: (id: string) => void }) {
  const [q, setQ] = React.useState("");
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const list = all.filter((p) => !q.trim() || fold(`${p.name} ${p.place}`).includes(fold(q.trim())));
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 bg-background px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-6 text-foreground">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="size-11" aria-label={mt("back")} onClick={onBack}>
          <ChevronLeft className="size-5" />
        </Button>
        <h1 className="text-lg font-semibold">{title}</h1>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="h-12 pl-9" aria-label={title} />
      </div>
      <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" className="flex min-h-12 w-full flex-col justify-center px-4 py-2 text-left hover:bg-muted/40" onClick={() => onPick(p.id)}>
              <span className="text-[15px]">{p.name}</span>
              {p.place !== p.name && <span className="text-xs text-muted-foreground">{p.place}</span>}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{mt("no_results")}</li>}
      </ul>
    </main>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Lo de arriba: saludo (o el cumpleaños), la hora en vivo con segundos y cómo va el día: en turno con el tiempo
 * corriendo, ya salió o todavía no poncha. Tarjeta del color de la marca con una cuadrícula y un resplandor que se
 * mueve lento.
 */
function Hero({ name, photoUrl, birthday, now, last, today, mt }: {
  name: string;
  photoUrl: string | null;
  birthday: boolean;
  now: Date | null;
  last: PunchContext["last"];
  today: string;
  mt: Mt;
}) {
  const first = name.split(" ")[0];
  const h = now?.getHours() ?? 8;
  const greet = birthday ? mt("bday", { name: first }) : mt(h < 12 ? "hello_morning" : h < 18 ? "hello_afternoon" : "hello_evening", { name: first });
  const secsToday = now ? h * 3600 + now.getMinutes() * 60 + now.getSeconds() : 0;
  const onShift = last?.kind === "in" ? Math.max(0, secsToday - last.minutes * 60) : null;
  return (
    <section
      className="relative overflow-hidden rounded-3xl bg-primary px-5 pt-4 pb-5 text-primary-foreground shadow-lg"
    >
      <style>{`@keyframes ebony-drift{0%{transform:translate(0,0) scale(1)}100%{transform:translate(-90px,50px) scale(1.25)}}`}</style>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.13]"
        style={{
          backgroundImage: "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage: "radial-gradient(ellipse at 80% 0%, black 10%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at 80% 0%, black 10%, transparent 75%)",
        }}
      />
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-12 size-48 rounded-full bg-current/20 blur-3xl motion-safe:animate-[ebony-drift_7s_ease-in-out_infinite_alternate]" />
      <div className="relative flex items-center gap-3">
        <span className="rounded-full bg-background ring-2 ring-current/40">
          <PersonAvatar name={name} photoUrl={photoUrl} size="lg" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-semibold">{now ? greet : first}</p>
          <p className="min-h-4 text-xs opacity-80 first-letter:uppercase">{now ? today : ""}</p>
        </div>
      </div>
      <div className="relative mt-4 flex h-15 items-end gap-2">
        {now && (
          <>
            <span className="font-mono text-6xl leading-none font-semibold tracking-tighter tabular-nums">
              {((h + 11) % 12) + 1}
              <span className="animate-pulse">:</span>
              {pad(now.getMinutes())}
            </span>
            <span className="mb-1 flex flex-col text-sm leading-tight opacity-80">
              <span className="font-mono tabular-nums">{pad(now.getSeconds())}</span>
              <span>{h < 12 ? "a. m." : "p. m."}</span>
            </span>
          </>
        )}
      </div>
      <p className="relative mt-1 text-[11px] tracking-wide uppercase opacity-70">{mt("time_note")}</p>
      <div className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-current/15 px-3 py-1.5 text-sm font-medium backdrop-blur">
        {!now ? (
          <span className="h-5" />
        ) : onShift !== null ? (
          <>
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-current" />
            </span>
            {mt("on_shift")}
            <span className="font-mono tabular-nums">
              {Math.floor(onShift / 3600)}:{pad(Math.floor((onShift % 3600) / 60))}:{pad(onShift % 60)}
            </span>
          </>
        ) : last ? (
          <>
            <span className="size-2.5 rounded-full bg-current opacity-70" />
            {mt("last_out", { time: hm(last.minutes), place: last.place })}
          </>
        ) : (
          <>
            <span className="size-2.5 rounded-full bg-current opacity-60" />
            {mt("last_none")}
          </>
        )}
      </div>
    </section>
  );
}

/** Invitación a instalar Ponchar (Android: botón del sistema; iPhone: los toques). «Ahora no» la esconde 3 días. */
function InstallCard({ mt }: { mt: Mt }) {
  const { mode, later, install } = useInstallInvite("ebony.punch.install.dismissedAt", 3);
  if (mode === "hidden") return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Download className="size-5" />
        </span>
        <div className="min-w-0 flex-1 text-sm leading-snug">
          <p className="font-semibold text-foreground">{mt("install_title")}</p>
          {mode === "ios" ? (
            <p className="mt-0.5 text-muted-foreground">
              {mt("install_ios_1")}{" "}
              <span className="font-medium whitespace-nowrap text-foreground">
                <Share className="inline size-3.5 -translate-y-px text-primary" /> {mt("install_share")}
              </span>{" "}
              {mt("install_ios_2")}{" "}
              <span className="font-medium whitespace-nowrap text-foreground">
                <SquarePlus className="inline size-3.5 -translate-y-px" /> {mt("install_ios_3")}
              </span>
              .
            </p>
          ) : (
            <p className="mt-0.5 text-muted-foreground">{mt(mode === "prompt" ? "install_body" : "install_android")}</p>
          )}
        </div>
        <button type="button" onClick={later} aria-label={mt("install_later")} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      {mode === "prompt" && (
        <Button className="h-11 rounded-full" onClick={() => void install()}>
          <Download className="size-4" />
          {mt("install_btn")}
        </Button>
      )}
    </div>
  );
}
