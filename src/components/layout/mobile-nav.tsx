"use client";

import { NavLink } from "@/components/shared/nav-link";
import { usePathname } from "next/navigation";
import { Menu, type LucideIcon } from "lucide-react";
import { useLang } from "@/context/language-context";
import { useAuth } from "@/context/auth-context";
import { t, strings } from "@/lib/i18n";
import { PendingBadge } from "@/components/shared/pending-badge";
import { haptic } from "@/lib/haptics";
import {
  orderNavigation,
  RAIL_ITEMS,
  NAV_PANELS,
  ALMACEN_PANEL,
  PERSONAL_PANEL,
  SETTINGS_PANEL,
  canSeeNavItem,
  isNavItemActive,
  panelHome,
  type NavPanel,
  MOBILE_TABS,
} from "./nav-items";
import type { PendingCounts } from "./sidebar";

// Navegación en el celular (< lg). Arriba no hay barra: el título lo pone cada pantalla (con la campana, ver
// PageHeader) y, en Almacén / Personal / Settings / Ventas, sus pestañas son la primera fila de la página. Abajo: los
// módulos a un toque, como en las apps del teléfono, y "Más" abre el menú completo (con Notificaciones y el
// perfil). En computadora no se ve nada de esto: manda el rail de la izquierda (sidebar.tsx).

interface Destination {
  key: string;
  href: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  pending: number;
}



function useNav(pending: PendingCounts) {
  const { lang } = useLang();
  const { role, modules } = useAuth();
  const pathname = usePathname();
  const access = { role, modules };
  const pendingFor = (href: string) => (href === "/personal/staff" ? pending.intakes : href === "/personal/pagos" ? pending.moneyRequests : 0);
  const visiblePanel = (panel: NavPanel) => ({ ...panel, items: panel.items.filter((i) => canSeeNavItem(i, access)) });

  const destinations: Destination[] = [];
  for (const item of RAIL_ITEMS.filter((i) => canSeeNavItem(i, access))) {
    destinations.push({
      key: item.href,
      href: item.href,
      icon: item.icon,
      label: t(lang, item.label),
      active: isNavItemActive(item, pathname),
      pending: 0,
    });
  }
  for (const panel of [ALMACEN_PANEL, PERSONAL_PANEL, SETTINGS_PANEL].map(visiblePanel)) {
    const first = panelHome(panel, access);
    if (!first) continue;
    destinations.push({
      key: panel.key,
      href: first.href,
      icon: panel.icon,
      label: t(lang, panel.title),
      active: panel.items.some((i) => isNavItemActive(i, pathname)),
      pending: panel.items.reduce((sum, i) => sum + pendingFor(i.href), 0),
    });
  }


  const panel = NAV_PANELS.map(visiblePanel).find((p) => p.items.some((i) => isNavItemActive(i, pathname)));
  return { lang, pathname, destinations: orderNavigation(destinations, "mobile", access), panel, pendingFor };
}

/**
 * Arriba en el celular ya no hay barra: solo esta franja del alto de la hora y la batería, del color de la página.
 * Va `sticky top-0` a propósito: desde iOS 26, la app instalada en el iPhone pone un velo borroso bajo la hora salvo
 * que arriba haya algo fijo (fixed/sticky), opaco y de ancho completo; entonces pinta esa zona de su color. Sin la
 * franja, además, el contenido pasaría por debajo de la hora al desplazarse.
 */
export function MobileStatusShield() {
  return <div aria-hidden className="sticky top-0 z-30 h-[env(safe-area-inset-top)] shrink-0 bg-background lg:hidden print:hidden" />;
}

/** Pestañas de Ventas (en la computadora van dentro de la página, ver `CotizacionTabs`). */
const VENTAS_TABS = [
  { href: "/cotizacion/seguimiento", label: strings.ventas.tab_seguimiento, exact: false },
  { href: "/cotizacion", label: strings.ventas.tab_cotizaciones, exact: true },
  { href: "/cotizacion/clientes", label: strings.ventas.tab_clientes, exact: false },
];

/**
 * Celular: las pestañas de una sección (Almacén, Personal, Settings y Ventas) como primera fila de la página; se van
 * al desplazarse, como el resto. Las fichas y subpantallas (con flecha de volver) no las llevan.
 */
export function MobileSectionTabs({ pending }: { pending: PendingCounts }) {
  const { lang, pathname, panel, pendingFor } = useNav(pending);
  const inVentas = VENTAS_TABS.some((v) => (v.exact ? pathname === v.href : pathname.startsWith(v.href)));
  const items = inVentas
    ? VENTAS_TABS.map((v) => ({ href: v.href, label: t(lang, v.label), active: v.exact ? pathname === v.href : pathname.startsWith(v.href), pending: 0 }))
    : panel && panel.items.length > 1
      ? panel.items.map((i) => ({ href: i.href, label: t(lang, i.label), active: isNavItemActive(i, pathname), pending: pendingFor(i.href) }))
      : null;
  if (!items) return null;
  return (
    <SectionTabsRow items={items} pendingTitle={t(lang, strings.nav.pending)} />
  );
}

/**
 * La fila de pestañas de una sección en el celular (subrayadas, deslizables, a todo el ancho). La usa la barra general
 * (`MobileSectionTabs`) y las secciones que deciden sus pestañas por permiso dentro de la página (Taller).
 */
export function SectionTabsRow({ items, pendingTitle }: { items: { href: string; label: string; active: boolean; pending: number }[]; pendingTitle: string }) {
  return (
    // Pestañas subrayadas: llevan a otra pantalla de la sección (los filtros de cada pantalla son controles
    // segmentados grises, ver SegmentedFilter).
    <nav className="flex gap-5 overflow-x-auto border-b border-border px-4 pt-1 [scrollbar-width:none] lg:hidden print:hidden [&::-webkit-scrollbar]:hidden">
      {items.map((item) => (
        <NavLink
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`flex h-10 shrink-0 items-center gap-1.5 border-b-2 text-[14px] whitespace-nowrap transition-colors ${
            item.active ? "border-primary font-semibold text-foreground" : "border-transparent font-medium text-muted-foreground"
          }`}
        >
          {item.label}
          <PendingBadge count={item.pending} title={pendingTitle} />
        </NavLink>
      ))}
    </nav>
  );
}

/** Barra de abajo (solo celular): los módulos a un toque y "Más" para el menú completo. */
export function MobileBottomNav({ pending, onOpenMenu }: { pending: PendingCounts; onOpenMenu: () => void }) {
  const { lang, destinations } = useNav(pending);
  const tabs = destinations.slice(0, MOBILE_TABS);
  const hidden = destinations.slice(MOBILE_TABS);
  const hiddenActive = hidden.some((d) => d.active);
  const hiddenPending = hidden.reduce((sum, d) => sum + d.pending, 0);

  const item = "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] leading-none transition-colors";
  const color = (active: boolean) => (active ? "font-semibold text-primary" : "text-sidebar-foreground/55");

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
      aria-label={t(lang, strings.nav.menu)}
    >
      <div className="flex h-[var(--mobile-nav-h)] items-stretch px-1">
        {tabs.map((d) => {
          const Icon = d.icon;
          return (
            <NavLink key={d.key} href={d.href} onClick={() => haptic()} aria-current={d.active ? "page" : undefined} className={`${item} ${color(d.active)}`}>
              <span className={`flex h-7 w-12 items-center justify-center rounded-full ${d.active ? "bg-primary/10" : ""}`}>
                <Icon size={21} strokeWidth={d.active ? 2 : 1.6} />
              </span>
              <span className="max-w-full truncate px-0.5">{d.label}</span>
              <PendingBadge count={d.pending} className="absolute top-1 left-1/2 ml-2" title={t(lang, strings.nav.pending)} />
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => {
            haptic();
            onOpenMenu();
          }}
          className={`${item} ${color(hiddenActive)}`}
        >
          <span className={`flex h-7 w-12 items-center justify-center rounded-full ${hiddenActive ? "bg-primary/10" : ""}`}>
            <Menu size={21} strokeWidth={hiddenActive ? 2 : 1.6} />
          </span>
          <span>{t(lang, strings.nav.more)}</span>
          <PendingBadge count={hiddenPending} className="absolute top-1 left-1/2 ml-2" title={t(lang, strings.nav.pending)} />
        </button>
      </div>
    </nav>
  );
}
