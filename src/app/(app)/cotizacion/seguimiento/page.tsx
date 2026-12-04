import { requireModule } from "@/lib/auth/dal";
import { getClients, getOpportunities, getSalesPeople, getSalesProjects } from "@/services/ventas";
import { getDesignerCandidates } from "@/services/project-designers";
import { getPendingSalesRequests } from "@/services/sales-requests";
import { driveEnabled } from "@/lib/google/drive";
import { PipelineView } from "./pipeline-view";

// Cotización → Seguimiento: lo que llega para cotizar (reemplaza la lista
// "Prospectos" de ClickUp). Todos los que tienen Cotización ven todo.
export const dynamic = "force-dynamic";

export default async function SeguimientoPage({ searchParams }: { searchParams: Promise<{ abrir?: string; solicitudes?: string }> }) {
  const profile = await requireModule("cotizacion");
  const [{ abrir, solicitudes }, opportunities, clients, people, projects, designerCandidates, requests] = await Promise.all([
    searchParams,
    getOpportunities(),
    getClients(),
    getSalesPeople(),
    getSalesProjects(),
    getDesignerCandidates().catch(() => []),
    getPendingSalesRequests().catch(() => []),
  ]);
  return <PipelineView opportunities={opportunities} clients={clients} people={people} projects={projects} designerCandidates={designerCandidates} openId={abrir ?? null} requests={requests} openRequests={solicitudes === "1"} driveEnabled={driveEnabled()} currentUserId={profile.id} />;
}
