import { AppShell } from "@/components/layout/app-shell";
import { requireProfile } from "@/lib/auth/dal";
import { hasAnyModule, hasModule } from "@/lib/auth/modules";
import { getUnseenNoticeCount } from "@/services/notifications";
import { getPendingCounts } from "@/services/money-requests";
import { resolveSelf } from "@/services/punch-app";

/**
 * Auth gate for every real module route. Server-side now: `requireProfile`
 * verifies the Supabase session against the Auth server and redirects to
 * /login when there's none (proxy.ts already did an optimistic redirect;
 * this is the authoritative check). Pages that expose data still rely on
 * Postgres RLS as the last line — this layout is not the only defense.
 *
 * También trae cuántos "Nuevos registros" y "Solicitudes de dinero" esperan
 * revisión, para los indicadores rojos del menú (solo a quien ve Planilla o
 * Contratistas; la RLS de cada tabla repite la regla), y al admin cuántos
 * avisos no ha visto (Settings → Notificaciones).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const [counts, notices, self] = await Promise.all([
    hasAnyModule(profile, ["planilla", "contratistas"])
      ? getPendingCounts(hasModule(profile, "dinero_aprobar")).catch(() => ({ moneyRequests: 0, intakes: 0 }))
      : { moneyRequests: 0, intakes: 0 },
    getUnseenNoticeCount().catch(() => 0),
    resolveSelf().catch(() => null),
  ]);
  const pending = { ...counts, notices, selfPunch: !!self };

  return <AppShell pending={pending}>{children}</AppShell>;
}
