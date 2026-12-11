"use client";

import * as React from "react";
import Link from "next/link";

/**
 * `Link` para lo que siempre está a la vista (menú, barra del teléfono, «Volver», campana): no se precarga al
 * aparecer en pantalla, sino al pasar el mouse, al enfocarlo o al empezar a tocarlo. Con `Link` normal, cada
 * pantalla abierta pedía en segundo plano todas las rutas del menú (~10) y repetía cada pocos minutos: era la mayor
 * parte de las «Function Invocations» y del CPU de Vercel (plan Hobby, 4 h / 30 días). Ver docs/OPTIMIZACION.md.
 * Es el patrón «prefetch on hover» de la guía de Next (01-app/01-getting-started/04-linking-and-navigating).
 */
export const NavLink = React.forwardRef<HTMLAnchorElement, React.ComponentProps<typeof Link>>(function NavLink(
  { onMouseEnter, onFocus, onTouchStart, prefetch, ...props },
  ref,
) {
  const [armed, setArmed] = React.useState(false);
  return (
    <Link
      ref={ref}
      {...props}
      prefetch={armed ? (prefetch ?? null) : false}
      onMouseEnter={(e) => {
        setArmed(true);
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        setArmed(true);
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        setArmed(true);
        onTouchStart?.(e);
      }}
    />
  );
});
