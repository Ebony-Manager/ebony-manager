"use server";

import { requireProfile } from "@/lib/auth/dal";
import { getTodayBirthdays, type BirthdayPerson } from "@/services/birthdays";

/** Quién cumple hoy, para el aviso de cumpleaños. Lo llama el aviso una sola vez al día en cada equipo. */
export async function getTodayBirthdaysAction(): Promise<BirthdayPerson[]> {
  const profile = await requireProfile();
  return getTodayBirthdays(profile.email).catch(() => []);
}
