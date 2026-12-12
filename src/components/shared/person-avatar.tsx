"use client";

import * as React from "react";

/**
 * El círculo de una persona (empleado o contratista), igual en toda la app: su FOTO si ya se subió
 * una y, si no, su inicial en azul sobre azul clarito (colores del tema, claro y oscuro). Carlos pidió
 * homologarlo (18 nov): antes el empleado sin foto salía sobre un color propio y el contratista en azul.
 * Lo usan `EmployeeAvatar` (Planilla) y `ContractorAvatar` (Contratistas, Taller, Herramientas).
 */
export function PersonAvatar({
  name,
  photoUrl = null,
  size = "sm",
}: {
  name: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const dims = size === "xl" ? "size-24 text-3xl" : size === "lg" ? "size-16 text-2xl" : size === "md" ? "size-10 text-sm" : "size-7 text-[11px]";
  // Si la foto no carga (p. ej. la de Google cambió), se ve la inicial en vez de una imagen rota.
  const [failed, setFailed] = React.useState<string | null>(null);
  if (photoUrl && failed !== photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- dirección propia /api/foto (o firmada); next/image no aplica.
      <img src={photoUrl} alt={name} title={name} referrerPolicy="no-referrer" onError={() => setFailed(photoUrl)} className={`${dims} shrink-0 rounded-full object-cover`} />
    );
  }
  return (
    <div title={name} className={`flex ${dims} shrink-0 items-center justify-center rounded-full bg-primary/15 font-semibold text-primary`}>
      {initial}
    </div>
  );
}
