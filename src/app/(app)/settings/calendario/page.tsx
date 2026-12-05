import { requireAdmin } from "@/lib/auth/dal";
import { calendarCheck, getCalendarSettings } from "@/lib/google/calendar";
import { adminClient } from "@/lib/notifications/push";
import { CalendarioClient } from "./calendario-client";

// Settings → Calendario: la cuenta de Google de Ebony donde la app escribe las entregas de proveedores y los
// cumpleaños (ver lib/google/calendar.ts). Solo admin.
export const dynamic = "force-dynamic";

export default async function CalendarioPage() {
  await requireAdmin();
  const settings = await getCalendarSettings();
  const check = settings.owner ? await calendarCheck(settings.owner) : null;
  const { data: counts } = await adminClient().from("calendar_events").select("kind");
  const n = (k: string) => (counts ?? []).filter((c) => c.kind === k).length;
  return (
    <CalendarioClient
      settings={settings}
      check={check}
      counts={{ entregas: n("entrega"), cumples: n("cumple_empleado") + n("cumple_contratista") }}
    />
  );
}
