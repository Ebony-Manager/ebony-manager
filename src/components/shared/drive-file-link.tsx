"use client";

import * as React from "react";

import type { DriveItem } from "@/lib/google/drive";
import { PreviewDialog } from "./drive-files";

/** El tipo del archivo por su extensión (para saber si se puede ver dentro de la app). */
function mimeFromName(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "application/pdf";
  if (["jpg", "jpeg", "png", "webp", "gif", "heic"].includes(ext)) return `image/${ext === "jpg" ? "jpeg" : ext}`;
  if (["mp4", "mov", "webm"].includes(ext)) return `video/${ext === "mov" ? "quicktime" : ext}`;
  return "application/octet-stream";
}

/**
 * Un archivo de Drive como enlace que se abre en la ventana de la app (con «cerrar»), no en una pestaña nueva:
 * en la app instalada del celular la pestaña nueva tapaba todo y no había cómo volver (Carlos, 4 dic).
 */
export function DriveFileLink({
  id,
  name,
  className,
  title,
  mimeType,
  children,
}: {
  id: string;
  name: string;
  className?: string;
  title?: string;
  /** Si se sabe (ej. fotos): sin esto se adivina por la extensión del nombre. */
  mimeType?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const item: DriveItem = { id, name, mimeType: mimeType ?? mimeFromName(name), isFolder: false, size: null, modifiedTime: "", webViewLink: null, hasThumbnail: false, md5: null };
  return (
    <>
      <button type="button" className={`text-left ${className ?? ""}`} title={title} onClick={() => setOpen(true)}>
        {children}
      </button>
      <PreviewDialog item={open ? item : null} onClose={() => setOpen(false)} />
    </>
  );
}
