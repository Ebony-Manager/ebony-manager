"use client";

import * as React from "react";
import { Hammer } from "lucide-react";

import { DriveFiles } from "@/components/shared/drive-files";
import { LoadingBlock } from "@/components/shared/loading-block";
import { EmptyState } from "@/components/shared/page-header";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { FormSection } from "@/components/shared/form-section";
import { formatDateCompact } from "@/lib/planilla/format";
import { PhotoStrip, useRt } from "@/app/(app)/taller/recepcion/reception-shared";
import { ensureShopPresentationFolderAction, getProjectPresentationsAction } from "../../drive-actions";

/**
 * Presentación en taller: fotos y videos del mueble presentado completo en
 * taller (como se va a instalar), de evidencia. Viven en Drive, en la carpeta
 * del proyecto → PRESENTACION EN TALLER; se suben desde el teléfono o la compu.
 * Arriba, las que se tomaron al autorizar el pase a pintura o a embalaje en Producción, por orden e ítem.
 */
export function ProjectPresentation({ projectId, driveEnabled }: { projectId: string; driveEnabled: boolean }) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.proyectos) => t(lang, strings.proyectos[k]);
  const [folder, setFolder] = React.useState<{ id: string | null; error: string | null } | null>(null);

  const { rt } = useRt();
  const [reviews, setReviews] = React.useState<Awaited<ReturnType<typeof getProjectPresentationsAction>>>([]);
  React.useEffect(() => {
    let alive = true;
    getProjectPresentationsAction(projectId)
      .then((r) => alive && setReviews(r))
      .catch((err) => console.error("Presentación: no se pudieron cargar las de producción", err));
    return () => {
      alive = false;
    };
  }, [projectId]);

  React.useEffect(() => {
    if (!driveEnabled) return;
    let alive = true;
    void ensureShopPresentationFolderAction(projectId).then((res) => {
      if (alive) setFolder(res.ok ? { id: res.data.folderId, error: null } : { id: null, error: res.error });
    });
    return () => {
      alive = false;
    };
  }, [projectId, driveEnabled]);

  const create = React.useCallback(async () => {
    const res = await ensureShopPresentationFolderAction(projectId);
    return res.ok ? res.data : null;
  }, [projectId]);

  return (
    <div className="flex flex-col gap-3">
      {reviews.length > 0 && (
        <FormSection icon={Hammer} title={rt("presentations_title")}>
          {reviews.map((r) => (
            <div key={`${r.orderId}-${r.date}`} className="flex flex-col gap-3 rounded-lg border border-border p-3">
              <p className="text-sm">
                <span className="font-medium text-foreground tabular-nums">{r.code}</span>
                <span className="text-muted-foreground"> · {formatDateCompact(lang, r.date.slice(0, 10))}</span>
              </p>
              {r.items.map((i) => (
                <div key={i.itemId} className="flex flex-col gap-1.5">
                  <p className="text-xs text-foreground">
                    {i.name}
                    {i.area && <span className="text-muted-foreground"> · {i.area}</span>}
                  </p>
                  <PhotoStrip photos={i.photos} />
                </div>
              ))}
            </div>
          ))}
        </FormSection>
      )}
      <p className="max-w-2xl text-xs text-muted-foreground">{tt("presentation_hint")}</p>
      {driveEnabled && folder === null ? (
        <LoadingBlock variant="cards" rows={2} />
      ) : (
        <>
          {folder?.error && <EmptyState>{folder.error}</EmptyState>}
          <DriveFiles enabled={driveEnabled} folderId={folder?.id ?? null} onCreate={create} />
        </>
      )}
    </div>
  );
}
