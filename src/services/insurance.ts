import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { InsuranceTask } from "@/types/insurance";

/**
 * Seguro del personal (`public.insurance_tasks`): a quién falta agregar (cumplió un mes) o sacar (se le dio de baja).
 * Los pendientes los crea la base (cron diario y cambio de estado del empleado); aquí se leen y se marcan.
 */
export async function getInsuranceTasks(): Promise<InsuranceTask[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("insurance_tasks")
    .select("id, employee_id, kind, employee:payroll_employees!inner(name, start_date, end_date)")
    .is("outcome", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    kind: r.kind === "baja" ? "baja" : "alta",
    name: r.employee.name,
    date: r.kind === "baja" ? r.employee.end_date : r.employee.start_date,
  }));
}

export async function resolveInsuranceTask(id: string, done: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_insurance_task", { p_id: id, p_done: done });
  if (error) throw new Error(error.message);
}
