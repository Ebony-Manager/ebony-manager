"use client";

import * as React from "react";

/**
 * Al llegar a una ficha con `#id` en la dirección (ej. desde Pagos → Préstamos), baja hasta ese bloque. Hace falta
 * porque la página se desplaza dentro del contenedor de la app, no en la ventana, y en el teléfono el navegador no
 * salta solo. Se pone dentro del bloque que lleva ese `id`.
 */
export function ScrollToHash({ id }: { id: string }) {
  React.useEffect(() => {
    if (window.location.hash !== `#${id}`) return;
    // Un momento para que la ficha termine de pintarse (fotos, bloques de arriba) antes de bajar.
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" }), 150);
    return () => window.clearTimeout(t);
  }, [id]);
  return null;
}
