/** Pendiente del seguro: agregar a alguien («alta») o sacarlo («baja»). `date`: su ingreso o su salida. */
export interface InsuranceTask {
  id: string;
  person: "employee" | "contractor";
  personId: string;
  kind: "alta" | "baja";
  name: string;
  date: string | null;
}
