import { requireModule } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { getCashBoxes, getCashProjects } from "@/services/caja";
import { CajaView } from "./caja-view";

// Caja menuda: quien maneja una caja (Sebastián en el camión, Karina en la oficina) anota cada gasto con su foto;
// Karina («caja_reponer») ve todas y las repone. Ver la migración 20261208120000_caja_menuda.sql.
export const dynamic = "force-dynamic";

export default async function CajaPage({ searchParams }: { searchParams: Promise<{ caja?: string }> }) {
  const profile = await requireModule("caja");
  const [{ caja }, boxes, projects] = await Promise.all([searchParams, getCashBoxes(), getCashProjects().catch(() => [])]);
  const canReplenish = hasModule(profile, "caja_reponer");
  // Primero la caja propia (la que maneja), si la tiene.
  const mine = boxes.find((b) => b.holderEmail.toLowerCase() === (profile.email ?? "").toLowerCase());
  const initial = boxes.find((b) => b.id === caja)?.id ?? mine?.id ?? boxes[0]?.id ?? null;
  return <CajaView boxes={boxes} projects={projects} canReplenish={canReplenish} meId={profile.id} initialId={initial} />;
}
