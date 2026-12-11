import { redirect } from "next/navigation";

// Recepción ahora es la primera etapa de Taller → Producción (Carlos, 11 dic). Los enlaces viejos llevan allá.
export default function RecepcionPage() {
  redirect("/taller/produccion");
}
