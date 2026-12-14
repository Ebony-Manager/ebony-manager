import "server-only";

import { adminClient } from "@/lib/notifications/push";
import { todayInPanama } from "@/lib/contractors/contractor-loans";

export interface BirthdayPerson {
  name: string;
  photoUrl: string | null;
}

/**
 * Quién cumple hoy (empleados y contratistas activos) con su foto de Personal, para el aviso de cumpleaños. Solo
 * nombre y foto: la fecha de nacimiento no sale de aquí. Con la llave de servicio porque lo ve todo el equipo, tenga
 * o no Personal (la foto va firmada por un día).
 */
export async function getTodayBirthdays(): Promise<BirthdayPerson[]> {
  const md = todayInPanama().slice(5);
  const db = adminClient();
  const [{ data: emps }, { data: cons }] = await Promise.all([
    db.from("payroll_employees").select("name, birth_date, photo_path").eq("status", "ACTIVE").not("birth_date", "is", null),
    db.from("contractors").select("name, birth_date, photo_path").eq("status", "ACTIVE").not("birth_date", "is", null),
  ]);
  const today = [
    ...(emps ?? []).map((p) => ({ ...p, bucket: "employee-photos" })),
    ...(cons ?? []).map((p) => ({ ...p, bucket: "contractor-photos" })),
  ].filter((p) => p.birth_date!.slice(5) === md);
  return Promise.all(
    today.map(async (p) => {
      if (!p.photo_path) return { name: p.name, photoUrl: null };
      const { data } = await db.storage.from(p.bucket).createSignedUrl(p.photo_path, 86_400, { transform: { width: 240 } });
      return { name: p.name, photoUrl: data?.signedUrl ?? null };
    }),
  );
}
