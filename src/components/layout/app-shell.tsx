"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar, type PendingCounts } from "@/components/layout/sidebar";
import { MobileBottomNav, MobileSectionTabs, MobileStatusShield } from "@/components/layout/mobile-nav";
import { NoticesProvider } from "@/context/notices-context";
import { MobileMoreSheet } from "@/components/layout/mobile-more-sheet";
import { PullToRefresh } from "@/components/layout/pull-to-refresh";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { InstallBanner } from "@/components/layout/install-banner";
import { PushNudge } from "@/components/layout/push-nudge";
import { BirthdayBanner } from "@/components/layout/birthday-banner";
import type { BirthdayPerson } from "@/services/birthdays";
import { RouteTitle } from "@/components/shared/page-title";
import { syncPushSubscription } from "@/lib/notifications/push-sync";

/**
 * Client chrome for the protected area. Desktop: the rail on the left, no
 * top bar — the profile/language/sign-out menu lives at the bottom of the
 * rail (user-menu.tsx). Phone and portrait tablet (< lg, 1024px): no top bar (only the status-bar shield); the
 * section tabs are the first row of the page, the bell sits next to each screen's title (PageHeader), a bottom tab bar
 * holds the modules, and "Más" opens the whole menu (with Notificaciones and the profile) as a bottom sheet. The content scrolls inside <PullToRefresh> (pull down to
 * refresh). The auth gate itself lives in the (app) server layout.
 */
export function AppShell({ children, pending, birthdays = [] }: { children: React.ReactNode; pending: PendingCounts; birthdays?: BirthdayPerson[] }) {
  const pathname = usePathname();
  // "Más" queda abierto solo en la ruta donde se abrió: al navegar se cierra solo.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const moreOpen = openAt === pathname;
  // Al abrir la app: si la dirección push de este dispositivo cambió, se actualiza.
  useEffect(() => {
    void syncPushSubscription().catch(() => {});
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden bg-background print:block print:h-auto print:overflow-visible print:bg-white">
      {/* App instalada (sin barra de arriba en ningún tamaño): franja fija del color de fondo para que iOS 26 pinte la
          zona de la hora de ese color en vez de un velo borroso. Ver `.ios-top-shield` en globals.css. */}
      <div aria-hidden className="ios-top-shield" />
      <NavigationProgress />
      <RouteTitle />
      {/* En celular el rail no se usa (isOpen siempre false): lo reemplazan las barras y "Más". */}
      <Sidebar isOpen={false} onClose={() => setOpenAt(null)} pending={pending} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible">
        <MobileStatusShield />
        <InstallBanner />
        <PushNudge />
        <PullToRefresh className="flex-1 overflow-y-auto pb-[var(--app-bottom)] print:overflow-visible print:pb-0">
          <MobileSectionTabs pending={pending} />
          <BirthdayBanner people={birthdays} />
          <NoticesProvider count={pending.notices}>{children}</NoticesProvider>
        </PullToRefresh>
        <MobileBottomNav pending={pending} onOpenMenu={() => setOpenAt(pathname)} />
        <MobileMoreSheet open={moreOpen} onClose={() => setOpenAt(null)} pending={pending} />
      </div>
    </div>
  );
}
