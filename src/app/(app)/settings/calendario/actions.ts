"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { deleteOldBirthdays, findOldBirthdays, getCalendarSettings, setupCalendars, syncCalendar, type OldBirthday } from "@/lib/google/calendar";

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  await requireAdmin();
  try {
    const data = await fn();
    revalidatePath("/settings/calendario");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

/** Guarda la cuenta de Google, crea los dos calendarios (si faltan) y los llena. */
export async function setupCalendarAction(owner: string) {
  const email = owner.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false as const, error: "Escribe el correo de la cuenta de Google." };
  return run(async () => {
    await setupCalendars(email);
    return await syncCalendar();
  });
}

export async function syncCalendarAction() {
  return run(() => syncCalendar());
}

export async function findOldBirthdaysAction(): Promise<Result<OldBirthday[]>> {
  return run(async () => findOldBirthdays(await getCalendarSettings()));
}

export async function deleteOldBirthdaysAction(events: { calendarId: string; id: string }[]) {
  return run(async () => {
    const s = await getCalendarSettings();
    if (!s.owner) throw new Error("Falta la cuenta de Google.");
    // Solo se borran eventos que la búsqueda de cumpleaños viejos encuentra (no cualquier id que llegue).
    const valid = new Set((await findOldBirthdays(s)).map((e) => `${e.calendarId}|${e.id}`));
    return deleteOldBirthdays(s.owner, events.filter((e) => valid.has(`${e.calendarId}|${e.id}`)));
  });
}
