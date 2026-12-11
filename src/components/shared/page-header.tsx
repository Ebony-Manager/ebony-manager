"use client";

import { NavLink } from "@/components/shared/nav-link";
import * as React from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, Bell, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { breadcrumbFor } from "@/components/layout/nav-items";
import { useLang } from "@/context/language-context";
import { useAuth } from "@/context/auth-context";
import { useUnreadNotices } from "@/context/notices-context";
import { PendingBadge } from "@/components/shared/pending-badge";
import { t, strings } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Piezas comunes para que todas las pantallas se vean y se ordenen igual:
// márgenes, título con su acción a la derecha, subtítulos de sección,
// selectores con flechas y el recuadro de "no hay nada".

/**
 * Botón de agregar del encabezado («Nueva reserva», «Nueva cotización»…): en el teléfono queda solo el «+» en un botón
 * redondo, para que el título no se parta en dos líneas; en la computadora, con su frase. Va en el `<Button>` y el
 * texto dentro de `<AddLabel>` (si lleva flecha de menú, esta con `max-sm:hidden`).
 */
// `justify-center!`: el contenedor de acciones del encabezado empuja a la derecha lo de adentro de cada botón
// (`[&>*]:justify-end`); sin esto el «+» quedaba corrido a una esquina del círculo.
export const ADD_BUTTON_CLASS = "justify-center! max-sm:size-9 max-sm:gap-0 max-sm:rounded-full max-sm:px-0";
export function AddLabel({ children }: { children: React.ReactNode }) {
  return <span className="max-sm:sr-only">{children}</span>;
}

/** Márgenes y separación de cualquier pantalla del área protegida. */
export const PAGE_CLASS = "flex flex-col gap-5 px-4 pt-4 pb-10 sm:px-7 sm:pt-6";

/**
 * Encabezado de pantalla: (en computadora) la ruta "Personal / Pagos"
 * chiquita arriba, el título, la explicación (solo en computadora) y la
 * acción principal a la derecha, en la misma línea del título; si en el
 * celular no caben, los botones bajan a la fila siguiente (a la derecha). `back` pone un "← Volver a …" encima en la
 * computadora y, en el celular, una flecha ← al lado del título (fichas y subpantallas).
 *
 * En el celular (donde ya no hay barra arriba) la campana de notificaciones va a la derecha del título en las
 * pantallas principales (sin `back`). Al admin, que recibe todas, le sale solo en el Dashboard; también la tiene en «Más».
 */
export function PageHeader({
  title,
  subtitle,
  meta,
  action,
  back,
  crumbs = true,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Dato corto al lado del título (ej. "12 activos"). */
  meta?: React.ReactNode;
  action?: React.ReactNode;
  back?: { href: string; label: string };
  /** Mostrar la ruta del menú encima (computadora). */
  crumbs?: boolean;
  className?: string;
}) {
  const { lang } = useLang();
  const path = breadcrumbFor(usePathname(), lang);
  const showCrumbs = crumbs && !back && path.length > 1;
  const pathname = usePathname();
  const { role } = useAuth();
  const unread = useUnreadNotices();
  const bell = !back && pathname !== "/notificaciones" && (role !== "admin" || pathname === "/dashboard");
  return (
    // flex-wrap + un ancho mínimo para el título: si los botones no caben al lado, bajan a la fila
    // siguiente en vez de taparlo («Inventa…» en el teléfono).
    <div className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      {/* Con flecha, el título necesita más ancho antes de que los botones bajen a la fila siguiente: así no se parte en dos. */}
      <div className={cn("flex min-w-0 flex-1 items-start gap-1", back ? "basis-56" : "basis-40")}>
        {back && <BackArrow href={back.href} label={back.label} />}
        <div className="min-w-0 flex-1">
        {back && <BackLink href={back.href} label={back.label} className="mb-1 max-lg:hidden" />}
        {showCrumbs && <p className="mb-0.5 hidden text-xs text-muted-foreground lg:block">{path.slice(0, -1).join(" / ")}</p>}
        <h1 className="flex flex-wrap items-center gap-x-2 text-xl font-semibold text-foreground">
          {title}
          {meta && <span className="text-sm font-normal text-muted-foreground">{meta}</span>}
        </h1>
        {subtitle && <p className="hidden max-w-2xl text-sm text-muted-foreground sm:block">{subtitle}</p>}
        </div>
      </div>
      {(action || bell) && (
        <div className="ml-auto flex max-w-full shrink-0 items-center gap-2">
          {/* max-w-full: si los botones no caben ni en su propia fila (teléfono angosto), se acomodan en dos en vez de salirse. */}
          {action && <div className="flex max-w-full flex-wrap items-center justify-end gap-2 [&>*]:max-w-full [&>*]:flex-wrap [&>*]:justify-end">{action}</div>}
          {bell && <NoticesBell count={unread} />}
        </div>
      )}
    </div>
  );
}

/**
 * "← Volver" arriba de las fichas y subpantallas: el mismo en todas. En el celular es solo la flecha (las fichas con
 * menú a la derecha la dejan en esa fila; las demás usan `BackArrow` al lado del título).
 */
export function BackLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className={cn("-ml-2 self-start text-muted-foreground", className)}>
      <NavLink href={href} aria-label={label}>
        <ArrowLeft className="size-3.5 max-lg:size-5" />
        <span className="max-lg:sr-only">{label}</span>
      </NavLink>
    </Button>
  );
}

/** Celular: la flecha ← al lado del título de una ficha o subpantalla (en la computadora va `BackLink` encima). */
export function BackArrow({ href, label }: { href: string; label: string }) {
  return (
    <NavLink
      href={href}
      aria-label={label}
      title={label}
      className="-ml-2 flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-muted lg:hidden"
    >
      <ArrowLeft className="size-5" />
    </NavLink>
  );
}

/** La campana del encabezado en el celular: lleva a la bandeja, con el número de no leídas. */
function NoticesBell({ count }: { count: number }) {
  const { lang } = useLang();
  const label = t(lang, strings.nav.notificaciones);
  return (
    <NavLink
      href="/notificaciones"
      aria-label={label}
      title={label}
      className="relative flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground active:bg-muted lg:hidden"
    >
      <Bell size={18} strokeWidth={1.8} />
      <PendingBadge count={count} className="absolute -top-1 -right-1" title={t(lang, strings.nav.pending)} />
    </NavLink>
  );
}

/** Título de una sección dentro de una pantalla, con sus controles a la derecha. */
export function SectionHeader({ title, subtitle, action }: { title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {subtitle && <p className="hidden text-xs text-muted-foreground sm:block">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/**
 * Selector con flechas (quincena, mes, año): el mismo en todas partes.
 * Con `fill`, en el celular ocupa todo el ancho y las flechas quedan en los
 * extremos, fáciles de tocar.
 */
export function Stepper({
  label,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  fill = false,
  className,
}: {
  label: React.ReactNode;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  fill?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1 rounded-lg border border-border bg-card px-1", fill && "w-full sm:w-auto", className)}>
      <Button variant="ghost" size="icon" className="size-8 sm:size-7" onClick={onPrev} disabled={prevDisabled}>
        <ChevronLeft className="size-4" />
      </Button>
      <span className={cn("min-w-0 truncate px-1 text-center text-sm font-medium text-foreground", fill && "flex-1 sm:min-w-52 sm:flex-none")}>
        {label}
      </span>
      <Button variant="ghost" size="icon" className="size-8 sm:size-7" onClick={onNext} disabled={nextDisabled}>
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/**
 * El recuadro punteado de "todavía no hay nada" / "no hay resultados" / "no se
 * pudo cargar": el ÚNICO vacío de la app (ver UI-RULES.md). Texto en el
 * centro y, si hace falta, un botón debajo. `size="page"` para cuando es toda
 * la vista (una lista, una pestaña); por defecto, el de un bloque o diálogo.
 */
export function EmptyState({
  children,
  size = "block",
  icon: Icon,
  className,
}: {
  children: React.ReactNode;
  size?: "block" | "page";
  /** Ícono grande en un círculo, arriba del texto (para el vacío de toda una vista). */
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 text-center text-sm text-muted-foreground",
        size === "page" ? "py-12" : "py-6",
        className,
      )}
    >
      {Icon && (
        <div className="flex size-14 items-center justify-center rounded-full bg-muted">
          <Icon className="size-6 text-primary" />
        </div>
      )}
      {children}
    </div>
  );
}

/** Casilla para mostrar lo oculto ("Mostrar inactivos", "Mostrar historial"): igual en todas las listas. */
export function ShowToggle({ checked, onChange, label, className }: { checked: boolean; onChange: (v: boolean) => void; label: string; className?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none", className)}>
      <input type="checkbox" className="size-3.5 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/**
 * Pestañas dentro de una pantalla (Pagos: Asistencia / Quincena…; Compras:
 * Solicitudes / Pedidos): texto con subrayado, como las de arriba. En el
 * celular se deslizan de borde a borde y la elegida queda a la vista.
 */
export function SubTabs<T extends string>({
  value,
  onChange,
  tabs,
  end,
}: {
  value: T;
  onChange: (value: T) => void;
  tabs: { value: T; label: React.ReactNode; badge?: React.ReactNode }[];
  /** Algo a la derecha de la fila (ej. un enlace). */
  end?: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    ref.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [value]);
  return (
    <div
      ref={ref}
      role="tablist"
      className="-mx-4 flex items-center gap-5 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              "-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-sm whitespace-nowrap transition-colors",
              active ? "border-primary font-semibold text-foreground" : "border-transparent font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.badge}
          </button>
        );
      })}
      {end && <div className="ml-auto shrink-0 pb-2.5 pl-4">{end}</div>}
    </div>
  );
}
