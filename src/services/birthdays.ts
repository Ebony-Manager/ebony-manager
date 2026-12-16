import "server-only";

import { unstable_cache } from "next/cache";

import { adminClient } from "@/lib/notifications/push";
import { todayInPanama } from "@/lib/contractors/contractor-loans";

export interface BirthdayPerson {
  name: string;
  photoUrl: string | null;
  /** Es quien está usando la app: a esa persona se le felicita a ella («¡Feliz cumpleaños!»), no «Hoy cumple…». */
  isMe: boolean;
}

type DayPerson = { name: string; photoUrl: string | null; employeeId: string | null; contractorId: string | null };

/**
 * Quién cumple el día `md` («MM-DD», hora de Panamá): una sola búsqueda al día para todo el equipo (queda guardada en
 * el servidor con el día en la llave; al día siguiente la llave cambia). Antes se buscaba en cada pantalla
 * (~900 consultas al día; ver docs/OPTIMIZACION.md, 16 dic). La foto va firmada por un día: se usa solo ese día.
 */
const peopleBornOn = unstable_cache(
  async (md: string): Promise<DayPerson[]> => {
    const db = adminClient();
    const [{ data: emps }, { data: cons }] = await Promise.all([
      db.from("payroll_employees").select("id, name, birth_date, photo_path").eq("status", "ACTIVE").not("birth_date", "is", null),
      db.from("contractors").select("id, name, birth_date, photo_path").eq("status", "ACTIVE").not("birth_date", "is", null),
    ]);
    const today = [
      ...(emps ?? []).map((p) => ({ ...p, bucket: "employee-photos", employeeId: p.id, contractorId: null })),
      ...(cons ?? []).map((p) => ({ ...p, bucket: "contractor-photos", employeeId: null, contractorId: p.id })),
    ].filter((p) => p.birth_date!.slice(5) === md);
    return Promise.all(
      today.map(async (p) => {
        const photoUrl = p.photo_path ? ((await db.storage.from(p.bucket).createSignedUrl(p.photo_path, 86_400)).data?.signedUrl ?? null) : null;
        return { name: p.name, photoUrl, employeeId: p.employeeId, contractorId: p.contractorId };
      }),
    );
  },
  ["birthdays-of-day"],
  { revalidate: 86_400 },
);

/**
 * Quién cumple hoy (empleados y contratistas activos) con su foto de Personal, para el aviso de cumpleaños. Solo
 * nombre y foto: la fecha de nacimiento no sale de aquí. Con la llave de servicio porque lo ve todo el equipo, tenga
 * o no Personal. Lo pide el aviso una vez al día por equipo (`BirthdayBanner`), no cada pantalla.
 */
export async function getTodayBirthdays(myEmail?: string | null): Promise<BirthdayPerson[]> {
  const people = await peopleBornOn(todayInPanama().slice(5));
  if (people.length === 0) return [];
  // «Soy yo» solo hace falta si alguien cumple hoy.
  const { data: me } = myEmail
    ? await adminClient().from("allowed_emails").select("employee_id, contractor_id").ilike("email", myEmail).maybeSingle()
    : { data: null };
  return people.map((p) => ({
    name: p.name,
    photoUrl: p.photoUrl,
    isMe: (!!me?.employee_id && me.employee_id === p.employeeId) || (!!me?.contractor_id && me.contractor_id === p.contractorId),
  }));
}
