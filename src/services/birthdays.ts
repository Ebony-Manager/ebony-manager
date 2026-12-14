import "server-only";

import { adminClient } from "@/lib/notifications/push";
import { todayInPanama } from "@/lib/contractors/contractor-loans";

export interface BirthdayPerson {
  name: string;
  photoUrl: string | null;
  /** Es quien está usando la app: a esa persona se le felicita a ella («¡Feliz cumpleaños!»), no «Hoy cumple…». */
  isMe: boolean;
}

/**
 * Quién cumple hoy (empleados y contratistas activos) con su foto de Personal, para el aviso de cumpleaños. Solo
 * nombre y foto: la fecha de nacimiento no sale de aquí. Con la llave de servicio porque lo ve todo el equipo, tenga
 * o no Personal (la foto va firmada por un día).
 */
export async function getTodayBirthdays(myEmail?: string | null): Promise<BirthdayPerson[]> {
  const md = todayInPanama().slice(5);
  const db = adminClient();
  const [{ data: emps }, { data: cons }, { data: me }] = await Promise.all([
    db.from("payroll_employees").select("id, name, birth_date, photo_path").eq("status", "ACTIVE").not("birth_date", "is", null),
    db.from("contractors").select("id, name, birth_date, photo_path").eq("status", "ACTIVE").not("birth_date", "is", null),
    myEmail ? db.from("allowed_emails").select("employee_id, contractor_id").ilike("email", myEmail).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const today = [
    ...(emps ?? []).map((p) => ({ ...p, bucket: "employee-photos", isMe: !!me?.employee_id && me.employee_id === p.id })),
    ...(cons ?? []).map((p) => ({ ...p, bucket: "contractor-photos", isMe: !!me?.contractor_id && me.contractor_id === p.id })),
  ].filter((p) => p.birth_date!.slice(5) === md);
  return Promise.all(
    today.map(async (p) => {
      if (!p.photo_path) return { name: p.name, photoUrl: null, isMe: p.isMe };
      const { data } = await db.storage.from(p.bucket).createSignedUrl(p.photo_path, 86_400);
      return { name: p.name, photoUrl: data?.signedUrl ?? null, isMe: p.isMe };
    }),
  );
}
