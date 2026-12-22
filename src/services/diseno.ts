import "server-only";
import { paintedFromText } from "@/lib/diseno/text";
import { itemFeatures } from "@/lib/diseno/features";
import { getDesignerPhotos } from "@/services/project-designers";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type ItemUpdate = Database["public"]["Tables"]["project_items"]["Update"];
import type { BoardItem, DesignerOption, ItemEvent, ItemFile, ItemFileKind, ItemStage, ProjectItem, ItemColor, ItemColorEntry, KnownColor, ProjectColorSample } from "@/types/diseno";

/**
 * Diseño · los ítems de cada proyecto y sus etapas. Permiso Diseño, Proyectos o Contratistas (la RLS lo exige
 * igual). Las etapas solo avanzan con sus acciones (ver acciones de Diseño); aquí no se valida el orden.
 */

const ITEM_SELECT =
  "*, project_item_files(id, kind, round, drive_file_id, name, mime_type, size_bytes, created_at), project_item_colors(id, sort_order, location, name, code, family, sample_id, created_at, hex)";

type ItemRow = {
  id: string;
  project_id: string;
  area: string;
  name: string;
  kind: string;
  sort_order: number;
  stage: string;
  stage_since: string;
  needs_paint?: boolean;
  color_name?: string | null;
  color_code?: string | null;
  color_family?: string | null;
  color_sample_id?: string | null;
  round: number;
  area_not_ready: boolean;
  waiting_client: boolean;
  block_id: string | null;
  next_visit: string | null;
  notes: string | null;
  quote_section_id: string | null;
  designer_id: string | null;
  project_item_colors?: ColorRow[] | null;
  project_item_files: { id: string; kind: string; round: number; drive_file_id: string; name: string; mime_type: string | null; size_bytes: number | null; created_at: string }[] | null;
};

export type ColorRow = { id: string; sort_order: number; location: string | null; name: string; code: string | null; family: string | null; sample_id: string | null; created_at: string; hex?: string | null };

/** Los colores de un ítem, en su orden. */
export function mapColors(rows: ColorRow[] | null | undefined): ItemColorEntry[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .map((c) => ({ id: c.id, location: c.location, name: c.name, code: c.code, family: c.family, sampleId: c.sample_id, hex: c.hex ?? null }));
}

function mapItem(r: ItemRow): ProjectItem {
  return {
    id: r.id,
    projectId: r.project_id,
    area: r.area,
    name: r.name,
    kind: r.kind,
    sortOrder: r.sort_order,
    stage: r.stage as ItemStage,
    stageSince: r.stage_since,
    round: r.round,
    areaNotReady: r.area_not_ready,
    needsPaint: r.needs_paint ?? true,
    colors: mapColors(r.project_item_colors),
    waitingClient: r.waiting_client ?? false,
    blockId: r.block_id ?? null,
    nextVisit: r.next_visit,
    notes: r.notes,
    features: itemFeatures(r.notes),
    fromQuote: !!r.quote_section_id,
    designerId: r.designer_id ?? null,
    files: (r.project_item_files ?? [])
      .map(
        (f): ItemFile => ({
          id: f.id,
          kind: f.kind as ItemFileKind,
          round: f.round,
          driveFileId: f.drive_file_id,
          name: f.name,
          mimeType: f.mime_type,
          sizeBytes: f.size_bytes,
          createdAt: f.created_at,
        }),
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

export async function getProjectItems(projectId: string): Promise<ProjectItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_items").select(ITEM_SELECT).eq("project_id", projectId).order("sort_order").order("created_at");
  if (error) throw new Error(error.message);
  return withRecipe(((data ?? []) as unknown as ItemRow[]).map(mapItem));
}

/**
 * Suma a los indicadores de cada ítem lo que dice la receta de su cotización (LED, espejos, metal, tapicería).
 * Si la función todavía no existe o falla, quedan los de la descripción.
 */
async function withRecipe<T extends ProjectItem>(items: T[]): Promise<T[]> {
  const ids = items.filter((i) => i.fromQuote).map((i) => i.id);
  if (ids.length === 0) return items;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_item_recipe_categories", { p_ids: ids });
  if (error || !data) return items;
  const cats = new Map(data.map((r) => [r.item_id, r.categories ?? []]));
  return items.map((i) => (cats.has(i.id) ? { ...i, features: itemFeatures(i.notes, cats.get(i.id)) } : i));
}

export async function getItem(id: string): Promise<ProjectItem | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_items").select(ITEM_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? (await withRecipe([mapItem(data as unknown as ItemRow)]))[0] : null;
}

/** El tablero: los ítems que siguen en diseño (sin los que ya están en producción) de los proyectos activos. */
export async function getBoardItems(): Promise<BoardItem[]> {
  const supabase = await createClient();
  const [{ data, error }, names] = await Promise.all([
    supabase
      .from("project_items")
      .select(`${ITEM_SELECT}, projects!inner(name, status)`)
      .neq("stage", "en_produccion")
      .eq("projects.status", "ACTIVE")
      .order("stage_since"),
    supabase.rpc("project_designer_options"),
  ]);
  const photos = await getDesignerPhotos();
  if (error) throw new Error(error.message);
  const designers = new Map<string, DesignerOption[]>();
  for (const r of names.data ?? []) designers.set(r.project_id, [...(designers.get(r.project_id) ?? []), { id: r.employee_id, name: r.name, photoPath: photos.get(r.employee_id) ?? null }]);
  return withRecipe(
    ((data ?? []) as unknown as (ItemRow & { projects: { name: string } })[]).map((r) => ({
      ...mapItem(r),
      projectName: r.projects.name,
      designers: designers.get(r.project_id) ?? [],
    })),
  );
}

export async function getItemEvents(itemId: string): Promise<ItemEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("item_events", { p_item: itemId });
  if (error) throw new Error(error.message);
  return (data ?? []).map((e) => ({
    id: e.id,
    kind: e.kind as ItemEvent["kind"],
    fromStage: e.from_stage as ItemStage | null,
    toStage: e.to_stage as ItemStage | null,
    detail: e.detail,
    actorId: null,
    actorName: e.actor_name,
    createdAt: e.created_at,
  }));
}

export interface ItemInput {
  area: string;
  name: string;
  kind: string;
  /** null/omitido = la única diseñadora del proyecto (si tiene una) o sin asignar. */
  designerId?: string | null;
}

export async function createItems(projectId: string, items: ItemInput[]): Promise<void> {
  const supabase = await createClient();
  const { data: last } = await supabase.from("project_items").select("sort_order").eq("project_id", projectId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  let next = (last?.sort_order ?? 0) + 1;
  const { error } = await supabase
    .from("project_items")
    .insert(
      items.map((i) => ({
        project_id: projectId,
        area: i.area.trim(),
        name: i.name.trim(),
        kind: i.kind.trim(),
        sort_order: next++,
        // Hecho a mano (sin cotización): lleva pintura solo si el nombre lo dice; la diseñadora lo corrige en la ficha.
        needs_paint: paintedFromText(i.name, i.kind),
        ...(i.designerId ? { designer_id: i.designerId } : {}),
      })),
    );
  if (error) throw new Error(error.message);
}

export async function updateItem(id: string, patch: Partial<ItemInput> & { waitingClient?: boolean; areaNotReady?: boolean; needsPaint?: boolean; nextVisit?: string | null; notes?: string | null }): Promise<void> {
  const supabase = await createClient();
  const row: ItemUpdate = {};
  if (patch.area !== undefined) row.area = patch.area.trim();
  if (patch.name !== undefined) row.name = patch.name.trim();
  if (patch.kind !== undefined) row.kind = patch.kind.trim();
  if (patch.areaNotReady !== undefined) row.area_not_ready = patch.areaNotReady;
  if (patch.needsPaint !== undefined) row.needs_paint = patch.needsPaint;
  if (patch.waitingClient !== undefined) row.waiting_client = patch.waitingClient;
  if (patch.nextVisit !== undefined) row.next_visit = patch.nextVisit;
  if (patch.notes !== undefined) row.notes = patch.notes;
  if (patch.designerId !== undefined) row.designer_id = patch.designerId;
  const { error } = await supabase.from("project_items").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * Agrega (colorId null) o cambia un color del ítem. Con muestra, la base exige que sea del proyecto y esté lista, y
 * toma de ella nombre y código. Las órdenes en curso del ítem se ponen al día solas (trigger).
 */
export async function saveItemColor(colorId: string | null, itemId: string, location: string | null, color: ItemColor): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_item_color", {
    p_id: colorId,
    p_item: itemId,
    p_location: location,
    p_name: color.name,
    p_code: color.code,
    p_family: color.family,
    p_sample: color.sampleId ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Quita un color del ítem. */
export async function deleteItemColor(colorId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("project_item_colors").delete().eq("id", colorId);
  if (error) throw new Error(error.message);
}

/** Las muestras de pintura del proyecto (las listas primero). */
export async function getProjectColorSamples(projectId: string): Promise<ProjectColorSample[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_color_samples", { p_project: projectId });
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    family: s.family,
    code: s.code,
    status: s.status,
    photoFileId: s.photo_file_id,
    requestedAt: s.requested_at,
    items: s.items,
    hex: s.hex ?? null,
  }));
}

/** Los colores ya usados (ítems y muestras de pintura), los más usados primero. */
export async function getKnownColors(): Promise<KnownColor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("known_colors");
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ name: c.name, code: c.code, family: c.family, projects: c.projects, fromSamples: c.from_samples, hex: c.hex ?? null }));
}

/** Asigna (o quita, con null) la diseñadora de varios ítems a la vez: un área entera. */
export async function assignItems(ids: string[], designerId: string | null): Promise<void> {
  if (ids.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("project_items").update({ designer_id: designerId }).in("id", ids);
  if (error) throw new Error(error.message);
}

/** Quién es quien tiene sesión en Personal (null si no está vinculado). */
export async function getMyEmployeeId(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_employee_id");
  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function setItemStage(id: string, stage: ItemStage, round?: number, blockId?: string | null): Promise<void> {
  const supabase = await createClient();
  const row: ItemUpdate = { stage };
  if (blockId !== undefined) row.block_id = blockId;
  if (round !== undefined) row.round = round;
  if (stage !== "por_medir") row.area_not_ready = false;
  const { error } = await supabase.from("project_items").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Borra el ítem y devuelve sus archivos de Drive (para mandarlos a la papelera). */
export async function deleteItem(id: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("project_item_files").select("drive_file_id, linked").eq("item_id", id);
  const { error } = await supabase.from("project_items").delete().eq("id", id);
  if (error) throw new Error(error.message);
  // Los escogidos de Drive son de la diseñadora: nunca se borran.
  return unusedDriveFiles((data ?? []).filter((f) => !f.linked).map((f) => f.drive_file_id));
}

/** De estos archivos de Drive, los que ya ningún ítem usa (un mismo plano puede servir a varios ítems). */
async function unusedDriveFiles(driveIds: string[]): Promise<string[]> {
  if (driveIds.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("project_item_files").select("drive_file_id").in("drive_file_id", driveIds);
  const used = new Set((data ?? []).map((f) => f.drive_file_id));
  return [...new Set(driveIds)].filter((id) => !used.has(id));
}

export async function addItemFiles(
  itemId: string,
  files: { kind: ItemFileKind; round: number; driveFileId: string; name: string; mimeType: string | null; sizeBytes: number | null; linked?: boolean }[],
): Promise<void> {
  if (files.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("project_item_files").insert(
    files.map((f) => ({ item_id: itemId, kind: f.kind, round: f.round, drive_file_id: f.driveFileId, name: f.name, mime_type: f.mimeType, size_bytes: f.sizeBytes, linked: !!f.linked })),
  );
  if (error) throw new Error(error.message);
}

/** Un archivo de un ítem (para validar antes de quitarlo o cambiarlo). */
export async function getItemFile(fileId: string): Promise<{ id: string; itemId: string; kind: ItemFileKind; round: number; driveFileId: string; linked: boolean } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_item_files").select("id, item_id, kind, round, drive_file_id, linked").eq("id", fileId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { id: data.id, itemId: data.item_id, kind: data.kind as ItemFileKind, round: data.round, driveFileId: data.drive_file_id, linked: data.linked } : null;
}

/** La etapa de la orden de producción en la que está el ítem (null si no está en ninguna). */
export async function itemOrderStatus(itemId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("production_order_items").select("production_orders(status)").eq("item_id", itemId).maybeSingle();
  return (data?.production_orders as { status: string } | null)?.status ?? null;
}

export async function removeItemFile(fileId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_item_files").delete().eq("id", fileId).select("drive_file_id, linked").maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.linked) return null;
  // Solo se manda a la papelera si ningún otro ítem usa el mismo archivo.
  return data ? ((await unusedDriveFiles([data.drive_file_id]))[0] ?? null) : null;
}

export async function importQuoteItems(projectId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_quote_items", { p_project: projectId });
  if (error) throw new Error(error.message);
  return (data as number) ?? 0;
}

export async function quoteItemsPending(projectId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_items_pending", { p_project: projectId });
  if (error) throw new Error(error.message);
  return (data as number) ?? 0;
}
