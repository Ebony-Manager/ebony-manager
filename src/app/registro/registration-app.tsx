"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Camera, ChevronLeft, CircleCheck, CircleX, Clock, Fingerprint, Hammer, HandHeart, Handshake, IdCard, RotateCcw, ShieldAlert, Smartphone, Timer, Truck, Users, Wrench, type LucideIcon } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { titleCase } from "@/lib/personal/jotform-intake";
import { BANK_NAMES, EMPTY_REGISTRATION, OTHER_BANK, SHIRT_SIZES, registrationProblems, type RegistrationField, type RegistrationForm } from "@/lib/personal/registration";
import { RULES_VERSION, rulesFor, type RuleTopic, type WorkKind } from "@/lib/personal/rules";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { cn } from "@/lib/utils";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { EbonyLogo } from "@/components/brand/ebony-logo";
import { CountrySelect } from "@/components/shared/country-select";
import { Field, useField } from "@/components/shared/field";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { resizeToJpeg } from "@/components/shared/profile-photo-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hasInnerCamera, PunchCamera } from "../m/[token]/punch-camera";
import { SignaturePad } from "./signature-pad";

type Key = keyof typeof strings.registro;
type PhotoKey = "front" | "back" | "selfie";
type ErrorKey = RegistrationField | PhotoKey | "joined" | "signature";
/** Cada foto, ya achicada, como `data:`: así se puede guardar en la pestaña. */
type Photos = Partial<Record<PhotoKey, string>>;
type Done = { name: string; kind: WorkKind };
type Draft = { form: RegistrationForm; step: number; topic: number; submissionId: string; joined: boolean; done: Done | null };

const DRAFT_KEY = "ebony_registro";
const PHOTOS_KEY = "ebony_registro_fotos";
const STEPS: { title: Key; fields: RegistrationField[] }[] = [
  { title: "s_kind", fields: ["kind"] },
  { title: "s_data", fields: ["firstName", "lastName", "birthDate", "phone", "email", "address", "shirtSize"] },
  { title: "s_id", fields: ["idType", "idNumber", "nationality"] },
  { title: "s_bank", fields: ["bankName", "bankOther", "bankAccountType", "bankAccountNumber", "emergencyName", "emergencyPhone", "emergencyRelation"] },
  { title: "s_rules", fields: [] },
  { title: "s_group", fields: [] },
  { title: "s_sign", fields: [] },
];
const ID_STEP = 2;
const RULES_STEP = 4;
const GROUP_STEP = 5;
const TOPIC_ICON: Record<RuleTopic["key"], LucideIcon> = {
  schedule: Clock,
  punch: Fingerprint,
  overtime: Timer,
  projects: Truck,
  safety: ShieldAlert,
  conduct: Handshake,
  tools: Wrench,
  care: HandHeart,
};

/** La cédula por los dos lados en una sola foto, una debajo de la otra: así cabe en el documento de la ficha. */
async function stack(blobs: Blob[]): Promise<Blob> {
  if (blobs.length === 1) return blobs[0];
  const images = await Promise.all(blobs.map((b) => createImageBitmap(b)));
  const width = Math.max(...images.map((i) => i.width));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = images.reduce((s, i) => s + Math.round((i.height * width) / i.width), 0);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  let y = 0;
  for (const i of images) {
    const h = Math.round((i.height * width) / i.width);
    ctx.drawImage(i, 0, y, width, h);
    y += h;
  }
  return toBlob(canvas, "image/jpeg");
}
const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), type, 0.82));
const toDataUrl = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });
const fromDataUrl = async (url: string) => (await fetch(url)).blob();
const sidesOf = (idType: string): PhotoKey[] => (idType === "cedula" ? ["front", "back"] : ["front"]);

function readSaved<T>(key: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function save(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin espacio o en modo privado: se sigue igual, solo que no sobrevive a una recarga.
  }
}

export function RegistrationApp({ phone, whatsapp }: { phone: string; whatsapp: string | null }) {
  const { lang } = useLang();
  const td = (k: Key, vars?: Record<string, string | number>) => Object.entries(vars ?? {}).reduce((s, [name, v]) => s.replace(`{${name}}`, String(v)), t(lang, strings.registro[k]));
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [photos, setPhotos] = React.useState<Photos>({});
  const [camera, setCamera] = React.useState(false);
  const [signature, setSignature] = React.useState<HTMLCanvasElement | null>(null);
  const [padKey, setPadKey] = React.useState(0);
  const [sending, setSending] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<ErrorKey>();

  // Todo se guarda en la pestaña: al abrir la cámara o WhatsApp, algunos Android cierran el navegador y se perdía.
  // Si alguna foto no se pudo guardar, se vuelve a ese paso.
  /* eslint-disable react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador, después de pintar. */
  React.useEffect(() => {
    const saved = readSaved<Partial<Draft>>(DRAFT_KEY);
    const pics = readSaved<Photos>(PHOTOS_KEY) ?? {};
    const form = { ...EMPTY_REGISTRATION, ...saved?.form };
    const complete = [...sidesOf(form.idType), "selfie" as const].every((k) => pics[k]);
    setPhotos(pics);
    setDraft({
      form,
      step: Math.min(saved?.step ?? 0, complete ? STEPS.length - 1 : ID_STEP),
      topic: saved?.topic ?? 0,
      submissionId: saved?.submissionId ?? crypto.randomUUID(),
      joined: saved?.joined ?? false,
      done: saved?.done ?? null,
    });
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  React.useEffect(() => {
    if (draft) save(DRAFT_KEY, draft);
  }, [draft]);
  const step = draft?.step;
  const topicIndex = draft?.topic;
  // Con llaves: en los Chrome nuevos scrollTo devuelve una promesa y React la tomaría como limpieza.
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, topicIndex, camera]);

  if (!draft) return <Screen />;
  if (draft.done) return <Welcome done={draft.done} phone={phone} td={td} />;

  const { form } = draft;
  const kind: WorkKind = form.kind === "contractor" ? "contractor" : "employee";
  const topics = rulesFor(kind);
  const sides = sidesOf(form.idType);
  const patch = (p: Partial<Draft>) => setDraft((d) => d && { ...d, ...p });
  const set = (key: RegistrationField, value: string) => {
    setDraft((d) => d && { ...d, form: { ...d.form, [key]: value } });
    clear(key);
  };
  const go = (to: number) => {
    reset();
    // Sin grupo puesto, ese paso se salta en las dos direcciones.
    patch({ step: to === GROUP_STEP && !whatsapp ? to + Math.sign(to - draft.step) : to });
  };
  const text = (key: RegistrationField, label: Key, props: React.ComponentProps<typeof Input> = {}) => (
    <Field label={td(label)} required error={error(key)}>
      <Input className="h-12 text-base" value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </Field>
  );

  async function take(key: PhotoKey, file: File) {
    try {
      const url = await toDataUrl(await resizeToJpeg(file, key === "selfie" ? 720 : 1400));
      const all = { ...(readSaved<Photos>(PHOTOS_KEY) ?? photos), [key]: url };
      save(PHOTOS_KEY, all);
      setPhotos((p) => ({ ...p, [key]: url }));
      clear(key);
    } catch (err) {
      console.error("Registro: no se pudo leer la foto", err);
      toast.error(td("photo_failed"));
    }
  }

  function next() {
    const bad = registrationProblems(form, todayInPanama());
    const rules: [ErrorKey, boolean, string][] = STEPS[draft!.step].fields.map((f) => [f, bad.includes(f), td(`e_${f}` as Key)]);
    if (draft!.step === ID_STEP) for (const key of [...sides, "selfie"] as const) rules.push([key, !photos[key], td("e_photo")]);
    if (draft!.step === GROUP_STEP) rules.push(["joined", !draft!.joined, td("e_joined")]);
    if (validate(rules)) go(draft!.step + 1);
  }

  async function send() {
    if (sending || !validate([["signature", !signature, td("e_signature")]])) return;
    setSending(true);
    try {
      const body = new FormData();
      body.set("submissionId", draft!.submissionId);
      body.set("form", JSON.stringify(form));
      body.set("lang", lang);
      body.set("document", await stack(await Promise.all(sides.map((s) => fromDataUrl(photos[s]!)))), "documento.jpg");
      body.set("photo", await fromDataUrl(photos.selfie!), "foto.jpg");
      body.set("signature", await toBlob(signature!, "image/png"), "firma.png");
      const res = await fetch("/api/registro", { method: "POST", body });
      const out = (await res.json().catch(() => null)) as { problem?: string } | null;
      if (!res.ok) {
        toast.error(td(out?.problem === "too_many" ? "p_too_many" : out?.problem === "files" ? "p_files" : out?.problem === "invalid" ? "p_invalid" : "p_error"), { duration: 8000 });
        return;
      }
      // Ya está en la oficina: en el teléfono no queda ningún dato.
      sessionStorage.removeItem(PHOTOS_KEY);
      setPhotos({});
      patch({ done: { name: titleCase(form.firstName), kind }, form: EMPTY_REGISTRATION });
    } catch (err) {
      console.error("Registro: no salió", err);
      toast.error(td("p_error"), { duration: 8000 });
    } finally {
      setSending(false);
    }
  }

  if (camera)
    return (
      <PunchCamera
        title={td("selfie")}
        action={td("take_photo")}
        onBack={() => setCamera(false)}
        onPhoto={(f) => {
          setCamera(false);
          void take("selfie", f);
        }}
      />
    );

  const topic = topics[Math.min(draft.topic, topics.length - 1)];
  const inRules = draft.step === RULES_STEP;
  const back = () => {
    if (inRules && draft.topic > 0) patch({ topic: draft.topic - 1 });
    else go(draft.step - 1);
  };

  return (
    <Screen>
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-1">
          {draft.step > 0 && (
            <Button type="button" variant="ghost" size="icon" className="-ml-2 size-11" aria-label={td("back")} disabled={sending} onClick={back}>
              <ChevronLeft className="size-5" />
            </Button>
          )}
          <p className="text-sm text-muted-foreground">
            {inRules ? td("rule_of", { n: draft.topic + 1, total: topics.length }) : td("step_of", { n: draft.step + 1, total: STEPS.length })}
          </p>
        </div>
        <Progress aria-label={td("title")} value={((draft.step + (inRules ? draft.topic / topics.length : 0)) / STEPS.length) * 100} />
      </header>

      {inRules ? (
        <Topic
          key={topic.key}
          topic={topic}
          td={td}
          onNext={() => (draft.topic + 1 < topics.length ? patch({ topic: draft.topic + 1 }) : go(draft.step + 1))}
        />
      ) : (
        <form
          noValidate
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.step === STEPS.length - 1) void send();
            else next();
          }}
        >
          <div className="flex flex-col gap-1">
            {/* La marca en la primera pantalla: pide cédula y cuenta, que se sepa de quién es (revisión 30 dic). */}
            {draft.step === 0 && <EbonyLogo variant="wordmark" tone="black" height={28} className="mb-4 self-start text-foreground" />}
            <h1 className="text-2xl font-semibold text-balance">{td(STEPS[draft.step].title)}</h1>
            {draft.step === 0 && <p className="text-base text-muted-foreground">{td("intro")}</p>}
          </div>

          {draft.step === 0 && (
            <Field label={td("f_kind")} required error={error("kind")}>
              <Choices
                className="grid-cols-1"
                value={form.kind}
                // Cada quien tiene su reglamento: al cambiar, se lee desde el principio.
                onChange={(v) => {
                  set("kind", v);
                  patch({ topic: 0 });
                }}
                options={[
                  { value: "employee", label: td("kind_employee"), hint: td("kind_employee_hint"), icon: Users },
                  { value: "contractor", label: td("kind_contractor"), hint: td("kind_contractor_hint"), icon: Hammer },
                ]}
              />
            </Field>
          )}

          {draft.step === 1 && (
            <>
              {text("firstName", "f_first", { autoComplete: "given-name" })}
              {text("lastName", "f_last", { autoComplete: "family-name" })}
              {text("birthDate", "f_birth", { type: "date", autoComplete: "bday" })}
              {text("phone", "f_phone", { type: "tel", autoComplete: "tel" })}
              {text("email", "f_email", { type: "email", autoComplete: "email" })}
              {text("address", "f_address", { autoComplete: "street-address", placeholder: td("f_address_ph") })}
              <Field label={td("f_shirt")} required error={error("shirtSize")}>
                <Choices className="grid-cols-4" value={form.shirtSize} onChange={(v) => set("shirtSize", v)} options={SHIRT_SIZES.map((s) => ({ value: s, label: s }))} />
              </Field>
            </>
          )}

          {draft.step === ID_STEP && (
            <>
              <Field label={td("f_id_type")} required>
                <Choices
                  className="grid-cols-2"
                  value={form.idType}
                  onChange={(v) => {
                    set("idType", v);
                    clear("idNumber");
                    clear("back");
                  }}
                  options={[
                    { value: "cedula", label: td("cedula") },
                    { value: "pasaporte", label: td("passport") },
                  ]}
                />
              </Field>
              {text("idNumber", "f_id_number", { autoComplete: "off", placeholder: form.idType === "cedula" ? "8-123-4567" : "" })}
              <Field className="[&_button]:h-12!" label={td("f_country")} required error={error("nationality")}>
                <CountrySelect value={form.nationality || null} onChange={(v) => set("nationality", v ?? "")} />
              </Field>
              {sides.map((side) => (
                <Field key={side} label={td(form.idType === "pasaporte" ? "photo_passport" : side === "front" ? "photo_front" : "photo_back")} required error={error(side)}>
                  <PhotoButton photo={photos[side]} icon={IdCard} td={td} onFile={(f) => void take(side, f)} />
                </Field>
              ))}
              <Field label={td("photo_selfie")} required error={error("selfie")} hint={td("photo_selfie_hint")}>
                <PhotoButton photo={photos.selfie} icon={Camera} td={td} selfie onFile={(f) => void take("selfie", f)} onCamera={() => setCamera(true)} />
              </Field>
            </>
          )}

          {draft.step === 3 && (
            <>
              <h2 className="text-base font-semibold">{td("h_bank")}</h2>
              <Field className="[&_button]:h-12!" label={td("f_bank")} required error={error("bankName")}>
                <Select value={form.bankName} onValueChange={(v) => set("bankName", v)}>
                  <SelectTrigger className="h-12 w-full text-base">
                    <SelectValue placeholder={td("choose")} />
                  </SelectTrigger>
                  <SelectContent>
                    {BANK_NAMES.map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                    <SelectItem value={OTHER_BANK}>{td("bank_other")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {form.bankName === OTHER_BANK && text("bankOther", "f_bank_other")}
              <Field label={td("f_account_type")} required error={error("bankAccountType")}>
                <Choices
                  className="grid-cols-2"
                  value={form.bankAccountType}
                  onChange={(v) => set("bankAccountType", v)}
                  options={[
                    { value: "ahorro", label: td("savings") },
                    { value: "corriente", label: td("checking") },
                  ]}
                />
              </Field>
              {text("bankAccountNumber", "f_account", { inputMode: "numeric", autoComplete: "off" })}
              <h2 className="border-t border-border pt-5 text-base font-semibold">{td("h_emergency")}</h2>
              {text("emergencyName", "f_emergency_name", { autoComplete: "off" })}
              {text("emergencyPhone", "f_phone", { type: "tel", autoComplete: "off" })}
              {text("emergencyRelation", "f_relation", { autoComplete: "off", placeholder: td("f_relation_ph") })}
            </>
          )}

          {draft.step === GROUP_STEP && whatsapp && (
            <>
              <p className="text-lg">{td("w_group_hint")}</p>
              <Field label={td("f_group")} required error={error("joined")}>
                <GroupLink
                  href={whatsapp}
                  label={td("w_join")}
                  onOpen={() => {
                    patch({ joined: true });
                    clear("joined");
                  }}
                />
              </Field>
            </>
          )}

          {draft.step === STEPS.length - 1 && (
            <>
              <ul className="flex flex-col gap-2.5">
                {topics.map((r) => (
                  <li key={r.key} className="flex items-center gap-3 text-base">
                    <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
                    {r.title[lang]}
                  </li>
                ))}
              </ul>
              <p className="text-lg font-medium">{td("sign_statement")}</p>
              <Field label={td("f_signature")} required error={error("signature")}>
                <SignaturePad
                  key={padKey}
                  label={td("f_signature")}
                  invalid={!!error("signature")}
                  onChange={(c) => {
                    setSignature(c);
                    clear("signature");
                  }}
                />
              </Field>
              <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>{td("version", { n: RULES_VERSION.number })}</span>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11"
                  disabled={!signature || sending}
                  onClick={() => {
                    setSignature(null);
                    setPadKey((n) => n + 1);
                  }}
                >
                  <RotateCcw className="size-4" />
                  {td("sign_again")}
                </Button>
              </div>
            </>
          )}

          <Button type="submit" className="mt-auto h-13 text-base" disabled={sending}>
            {sending ? td("sending") : td(draft.step === STEPS.length - 1 ? "send" : draft.step === GROUP_STEP ? "joined" : "continue")}
          </Button>
        </form>
      )}
    </Screen>
  );
}

const Screen = ({ children }: { children?: React.ReactNode }) => (
  <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 bg-background px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-foreground">{children}</main>
);

type Td = (k: Key, vars?: Record<string, string | number>) => string;

/** Una regla por pantalla. Las que más se incumplen llevan una pregunta: se sigue al contestarla bien. */
function Topic({ topic, td, onNext }: { topic: RuleTopic; td: Td; onNext: () => void }) {
  const { lang } = useLang();
  const [picked, setPicked] = React.useState<number | null>(null);
  const q = topic.question;
  const right = !q || picked === q.answer;
  const Icon = TOPIC_ICON[topic.key];
  return (
    <section className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Icon className="size-12 text-primary" strokeWidth={1.5} aria-hidden />
        <h1 className="text-3xl leading-tight font-semibold text-balance">{topic.title[lang]}</h1>
      </div>
      <ul className="flex flex-col gap-4">
        {topic.points.map((p) => (
          <li key={p.es} className="border-l-2 border-primary/40 pl-4 text-lg leading-snug">
            {p[lang]}
          </li>
        ))}
      </ul>
      {q && (
        <div className="flex flex-col gap-3 border-t border-border pt-5">
          <h2 className="text-lg font-semibold">{q.ask[lang]}</h2>
          <div role="group" aria-label={q.ask[lang]} className="flex flex-col gap-2">
            {q.options.map((o, i) => (
              <Button
                key={o.es}
                type="button"
                variant="outline"
                aria-pressed={picked === i}
                className={cn(
                  "h-auto min-h-12 justify-between py-3 text-left text-base whitespace-normal",
                  // La escogida, en verde o en rojo; también tapa el fondo azul que el dedo deja pegado al tocar (revisión 30 dic).
                  picked === i && (right ? "border-success bg-success/5 hover:bg-success/5 hover:text-foreground" : "border-destructive bg-destructive/5 text-destructive hover:bg-destructive/5 hover:text-destructive"),
                )}
                onClick={() => setPicked(i)}
              >
                {o[lang]}
                {picked === i && (right ? <CircleCheck className="size-5 text-success" aria-hidden /> : <CircleX className="size-5 text-destructive" aria-hidden />)}
              </Button>
            ))}
          </div>
          <p role="status" className={cn("min-h-6 text-base font-medium", picked !== null && !right && "text-destructive")}>
            {picked !== null && td(right ? "quiz_right" : "quiz_wrong")}
          </p>
        </div>
      )}
      <Button type="button" className="mt-auto h-13 text-base" disabled={!right} onClick={onNext}>
        {td(right ? "understood" : "quiz_first")}
      </Button>
    </section>
  );
}

function Choices({ value, options, onChange, className }: { value: string; options: { value: string; label: string; hint?: string; icon?: LucideIcon }[]; onChange: (v: string) => void; className: string }) {
  const field = useField();
  return (
    <div id={field?.id} role="radiogroup" tabIndex={-1} aria-invalid={field?.invalid} className={cn("grid gap-2 outline-none", className)}>
      {options.map(({ value: v, label, hint, icon: Icon }) => (
        <Button
          key={v}
          type="button"
          variant="outline"
          role="radio"
          aria-checked={v === value}
          className={cn("h-auto min-h-12 gap-3 px-3 text-base whitespace-normal", hint && "justify-start p-4 text-left", v === value && "border-primary bg-primary/10 ring-1 ring-primary")}
          onClick={() => onChange(v)}
        >
          {Icon && <Icon className="size-6 text-primary" aria-hidden />}
          <span>
            {label}
            {hint && <span className="block text-sm font-normal text-muted-foreground">{hint}</span>}
          </span>
        </Button>
      ))}
    </div>
  );
}

/** WhatsApp no avisa si de verdad entró: lo más que se puede exigir es abrir el grupo y decir que ya entró. */
function GroupLink({ href, label, onOpen }: { href: string; label: string; onOpen: () => void }) {
  const field = useField();
  return (
    <Button asChild variant="outline" className="h-14 border-primary text-base text-primary">
      <a id={field?.id} href={href} target="_blank" rel="noreferrer" onClick={onOpen}>
        <WhatsAppIcon className="size-5" />
        {label}
      </a>
    </Button>
  );
}

function PhotoButton({ photo, icon: Icon, td, selfie, onFile, onCamera }: { photo?: string; icon: LucideIcon; td: Td; selfie?: boolean; onFile: (f: File) => void; onCamera?: () => void }) {
  const field = useField();
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={selfie ? "user" : undefined}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
      <Button
        id={field?.id}
        type="button"
        variant="outline"
        aria-invalid={field?.invalid}
        className="h-auto min-h-16 justify-start gap-3 p-3 text-base"
        onClick={() => (onCamera && hasInnerCamera(navigator) ? onCamera() : input.current?.click())}
      >
        {photo && selfie ? (
          <PersonAvatar name={td("selfie")} photoUrl={photo} size="lg" />
        ) : photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto local recién tomada (data:).
          <img src={photo} alt="" className="h-16 w-24 rounded-md object-cover" />
        ) : (
          <Icon className="size-6 text-primary" aria-hidden />
        )}
        {td(photo ? "change_photo" : "take_photo")}
        {photo && <CircleCheck className="ml-auto size-5 text-success" aria-hidden />}
      </Button>
    </>
  );
}

/** Al terminar: su horario y qué sigue. */
function Welcome({ done, phone, td }: { done: Done; phone: string; td: Td }) {
  const { lang } = useLang();
  const employee = done.kind === "employee";
  const office = phone.replace(/\D/g, "");
  const next: { icon: LucideIcon; title: string; lines: string[] }[] = [
    ...(employee ? [{ icon: Clock, title: td("w_hours"), lines: rulesFor("employee")[0].points.slice(0, 2).map((p) => p[lang]) }] : []),
    { icon: Smartphone, title: td("w_next"), lines: [td(employee ? "w_next_employee" : "w_next_contractor")] },
  ];
  return (
    <Screen>
      <EbonyLogo variant="wordmark" tone="black" height={28} className="self-start text-foreground" />
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-semibold text-balance">{td("w_title", { name: done.name })}</h1>
        <p className="text-lg text-muted-foreground">{td("w_sent")}</p>
      </div>
      <ul className="flex flex-col gap-5">
        {next.map(({ icon: Icon, title, lines }) => (
          <li key={title} className="flex items-start gap-3">
            <Icon className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden />
            <div>
              <h2 className="text-base font-semibold">{title}</h2>
              {lines.map((l) => (
                <p key={l} className="text-base text-muted-foreground">
                  {l}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {office.length >= 8 && (
        <Button asChild variant="ghost" className="mt-auto h-12 text-base">
          <a href={`https://wa.me/${office.length === 8 ? `507${office}` : office}`} target="_blank" rel="noreferrer">
            {td("w_questions")}
          </a>
        </Button>
      )}
    </Screen>
  );
}
