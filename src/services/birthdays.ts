import "server-only";

import { adminClient } from "@/lib/notifications/push";
import { todayInPanama } from "@/lib/contractors/contractor-loans";

/**
 * Quién cumple hoy (empleados y contratistas activos), para el banner de arriba de la app. Solo nombres: la fecha
 * de nacimiento no sale de aquí. Con la llave de servicio porque lo ve todo el equipo, tenga o no Personal.
 */
export async function getTodayBirthdays(): Promise<string[]> {
  const md = todayInPanama().slice(5);
  const db = adminClient();
  const [{ data: emps }, { data: cons }] = await Promise.all([
    db.from("payroll_employees").select("name, birth_date").eq("status", "ACTIVE").not("birth_date", "is", null),
    db.from("contractors").select("name, birth_date").eq("status", "ACTIVE").not("birth_date", "is", null),
  ]);
  return [...(emps ?? []), ...(cons ?? [])].filter((p) => p.birth_date!.slice(5) === md).map((p) => p.name);
}
