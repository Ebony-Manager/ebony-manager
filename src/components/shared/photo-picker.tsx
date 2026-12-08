"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ImagePlus, Loader2, X } from "lucide-react";

import { shrinkImage } from "@/lib/ui/shrink-image";

/** Una foto ya subida a Drive. `preview` = vista local de la recién tomada (sin pedirla a Drive). */
export interface PickedPhoto {
  id: string;
  name: string;
  mimeType: string | null;
  preview: string | null;
}

type StartUpload = (name: string, mimeType: string, size: number) => Promise<{ ok: true; data: string } | { ok: false; error: string }>;

/** Miniatura de una foto de Drive (pasa por la app, con el permiso de quien la mira). */
const thumb = (id: string) => `/api/drive/file/${id}?thumb=1`;

/**
 * Agregar fotos (cámara o galería) que se suben al momento: cada una se achica y va directo del navegador a Drive, a
 * la carpeta que abre `startUpload` (así guardar después es rápido). Muestra las ya puestas con su «quitar».
 * Lo usan Recepción (fotos de lo recibido y etiquetas) y Caja menuda (recibos).
 */
export function PhotoPicker({
  value,
  onChange,
  startUpload,
  addLabel,
  uploadingLabel,
  removeLabel,
  invalid = false,
}: {
  value: PickedPhoto[];
  onChange: (next: PickedPhoto[]) => void;
  startUpload: StartUpload;
  addLabel: string;
  uploadingLabel: string;
  removeLabel: string;
  invalid?: boolean;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(0);
  // Lo último que hay (las fotos se suben de a una y cada una se agrega a lo que ya estaba).
  const latest = React.useRef(value);
  React.useEffect(() => {
    latest.current = value;
  }, [value]);

  const upload = async (picked: File[]) => {
    setBusy((n) => n + picked.length);
    for (const original of picked) {
      try {
        const file = original.type.startsWith("image/") ? await shrinkImage(original) : original;
        const type = file.type || "application/octet-stream";
        const session = await startUpload(file.name, type, file.size);
        if (!session.ok) throw new Error(session.error);
        const res = await fetch(session.data, { method: "PUT", headers: { "Content-Type": type }, body: file });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json().catch(() => null)) as { id?: string } | null;
        if (!json?.id) throw new Error("Drive no devolvió el archivo");
        const next = [...latest.current, { id: json.id, name: file.name, mimeType: type, preview: URL.createObjectURL(file) }];
        latest.current = next;
        onChange(next);
      } catch (err) {
        toast.error(`${original.name}: ${err instanceof Error ? err.message : "Error"}`, { duration: 8000 });
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {value.map((p) => (
        <div key={p.id} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local de la foto recién tomada. */}
          <img src={p.preview ?? thumb(p.id)} alt={p.name} className="size-16 rounded-md border border-border object-cover" />
          <button
            type="button"
            aria-label={removeLabel}
            onClick={() => onChange(value.filter((x) => x.id !== p.id))}
            className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        // ui-allow: foto (botón de agregar foto)
        className={`flex size-16 flex-col items-center justify-center gap-0.5 rounded-md border border-dashed text-center text-[10px] leading-tight text-muted-foreground hover:bg-muted/40 ${invalid ? "border-destructive" : "border-border"}`}
      >
        {busy > 0 ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
        {busy > 0 ? uploadingLabel : addLabel}
      </button>
    </div>
  );
}
