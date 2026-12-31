import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { InsuranceTask } from "@/types/insurance";

/**
 * Seguro del personal (`public.insurance_tasks`): a quién falta agregar (cumplió un mes) o sacar (se le dio de baja).
 * Los pendientes los crea la base (cron diario y cambio de estado de la persona); aquí se leen y se marcan.
 */
export async function getInsuranceTasks(): Promise<InsuranceTask[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("insurance_tasks")
    .select("id, kind, employee:payroll_employees(id, name, start_date, end_date), contractor:contractors(id, name, start_date, end_date)")
    .is("outcome", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data.flatMap((r) => {
    const p = r.employee ?? r.contractor;
    if (!p) return [];
    return {
      id: r.id,
      person: r.employee ? ("employee" as const) : ("contractor" as const),
      personId: p.id,
      kind: r.kind === "baja" ? ("baja" as const) : ("alta" as const),
      name: p.name,
      date: r.kind === "baja" ? p.end_date : p.start_date,
    };
  });
}

export async function resolveInsuranceTask(id: string, done: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_insurance_task", { p_id: id, p_done: done });
  if (error) throw new Error(error.message);
}
