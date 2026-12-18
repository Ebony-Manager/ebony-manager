"use client";

import { NavLink } from "@/components/shared/nav-link";
import { usePathname } from "next/navigation";
import { Bell, X } from "lucide-react";
import { useLang } from "@/context/language-context";
import { useAuth } from "@/context/auth-context";
import { t, strings } from "@/lib/i18n";
import { PendingBadge } from "@/components/shared/pending-badge";
import { EbonyMark } from "@/components/brand/ebony-logo";
import { orderNavigation, RAIL_ITEMS, ALMACEN_PANEL, PERSONAL_PANEL, SETTINGS_PANEL, canSeeNavItem, isNavItemActive, panelHome, type NavPanel } from "./nav-items";
import { UserMenu } from "./user-menu";

const railButton = "w-11 h-11 flex items-center justify-center rounded-md transition-colors duration-100";
const railActive = "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm";
const railIdle = "text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

/** Cuántos pendientes hay por revisar (indicadores rojos del menú). */
export interface PendingCounts {
  /** "Nuevos registros" (JotForm) → Personal. */
  intakes: number;
  /** "Solicitudes de dinero" (JotForm) → Planilla. */
  moneyRequests: number;
  /** Avisos de la app sin ver (solo admin). */
  notices: number;
  /** Tiene su enlace de ponchar activo: «Ponchar» en la barra del celular (abre /ponchar). */
  selfPunch?: boolean;
}

export function Sidebar({ isOpen, onClose, pending }: { isOpen: boolean; onClose: () => void; pending: PendingCounts }) {
  const { lang } = useLang();
  const { role, modules } = useAuth();
  const pathname = usePathname();
  const access = { role, modules };
  const railItems = RAIL_ITEMS.filter((i) => canSeeNavItem(i, access));

  // Cada panel con solo los ítems que este usuario puede abrir.
  const visible = (panel: NavPanel) => ({ ...panel, items: panel.items.filter((i) => canSeeNavItem(i, access)) });
  const almacenPanel = visible(ALMACEN_PANEL);
  const personalPanel = visible(PERSONAL_PANEL);
  const settingsPanel = visible(SETTINGS_PANEL);
  const openPanel = [almacenPanel, personalPanel, settingsPanel].find((p) => p.items.some((i) => isNavItemActive(i, pathname)));
  // Qué ítem del panel lleva cada indicador.
  const pendingFor = (href: string) => href === "/personal/staff" ? pending.intakes : href === "/personal/pagos" ? pending.moneyRequests : 0;
  const panelPending = (panel: NavPanel) => panel.items.reduce((sum, i) => sum + pendingFor(i.href), 0);

  // Ícono del rail para un panel: un Link normal al primer ítem que el
  // usuario ve (no un toggle); el panel crema de al lado aparece solo, según
  // la ruta. Sin ítems visibles, no hay ícono.
  function panelLink(panel: NavPanel) {
    const first = panelHome(panel, access);
    if (!first) return null;
    const Icon = panel.icon;
    return (
      <NavLink
        key={panel.key}
        href={first.href}
        onClick={onClose}
        title={t(lang, panel.title)}
        aria-label={t(lang, panel.title)}
        className={`relative ${railButton} ${openPanel?.key === panel.key ? railActive : railIdle}`}
      >
        <Icon size={23} className="shrink-0" strokeWidth={1.5} />
        <PendingBadge count={panelPending(panel)} className="absolute -top-1 -right-1" title={t(lang, strings.nav.pending)} />
      </NavLink>
    );
  }

  const ordered = orderNavigation([
    ...railItems.map((item) => ({ key: item.href, item, panel: null })),
    ...[personalPanel, almacenPanel].map((panel) => ({ key: panel.key, item: null, panel })),
  ], "desktop", access);

  return (
    <>
      {isOpen && <div className="fixed inset-0 bg-black/50 z-20 lg:hidden" onClick={onClose} />}

      <div
        className={`
          fixed top-0 left-0 h-full z-30 flex print:hidden
          transition-transform duration-200 ease-in-out
          lg:relative lg:translate-x-0 lg:z-auto
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Rail de íconos — colores de barra lateral del tema (--sidebar-*). */}
        <aside className="relative w-[68px] h-full flex flex-col items-center shrink-0 bg-sidebar border-r border-sidebar-border py-4">
          <button
            onClick={onClose}
            aria-label={t(lang, strings.nav.close_menu)}
            title={t(lang, strings.nav.close_menu)}
            className="lg:hidden absolute top-1.5 right-1.5 text-sidebar-foreground/50 hover:text-sidebar-foreground"
          >
            <X size={14} />
          </button>

          <EbonyMark size={36} className="mb-[22px]" />

          <nav className="flex-1 flex flex-col items-center gap-1.5">
            {ordered.map((entry) => {
              if (entry.panel) return panelLink(entry.panel);
              const { href, icon: Icon, label } = entry.item!;
              const isActive = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <NavLink
                  key={href}
                  href={href}
                  onClick={onClose}
                  title={t(lang, label)}
                  aria-label={t(lang, label)}
                  className={`${railButton} ${isActive ? railActive : railIdle}`}
                >
                  <Icon size={23} className="shrink-0" strokeWidth={1.5} />
                </NavLink>
              );
            })}
          </nav>

          {/* Al pie: Settings (engranaje) y el acceso al perfil. */}
          <div className="mt-auto flex flex-col items-center gap-1.5">
            <NavLink
                href="/notificaciones"
                title={t(lang, strings.nav.notificaciones)}
                aria-label={t(lang, strings.nav.notificaciones)}
                className={`relative ${railButton} ${pathname === "/notificaciones" ? railActive : railIdle}`}
              >
                <Bell size={22} strokeWidth={1.6} />
                <PendingBadge count={pending.notices} className="absolute -top-1 -right-1" title={t(lang, strings.nav.pending)} />
              </NavLink>
            {panelLink(settingsPanel)}
            <UserMenu />
          </div>
        </aside>

        {/* Panel del ícono activo (Personal o Settings) — solo
            dentro de sus rutas, y solo con los ítems que el usuario puede abrir. */}
        {openPanel && (
          <aside className="w-56 h-full flex flex-col shrink-0 bg-sidebar border-r border-sidebar-border">
            <div className="px-5 pt-[22px] pb-4">
              <h2 className="text-[15px] font-bold text-sidebar-foreground">{t(lang, openPanel.title)}</h2>
            </div>
            <div className="h-px bg-sidebar-border mx-5 mb-3.5" />

            <nav className="flex-1 py-1 px-3 overflow-y-auto space-y-0.5">
              {openPanel.items.map((item) => {
                const { href, icon: Icon, label } = item;
                const isActive = isNavItemActive(item, pathname);
                return (
                  <NavLink
                    key={href}
                    href={href}
                    onClick={onClose}
                    className={`
                      flex items-center gap-[11px] rounded-md px-3 py-[9px] text-[13.5px]
                      transition-colors duration-100
                      ${
                        isActive
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                          : "font-medium text-sidebar-foreground/60 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                      }
                    `}
                  >
                    <Icon size={18} className="shrink-0" strokeWidth={1.7} />
                    <span>{t(lang, label)}</span>
                    <PendingBadge count={pendingFor(href)} className="ml-auto" title={t(lang, strings.nav.pending)} />
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        )}
      </div>
    </>
  );
}
