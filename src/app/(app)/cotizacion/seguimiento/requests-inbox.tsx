"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ExternalLink, Mail, Paperclip, Phone, Trash2, UserCheck } from "lucide-react";

import type { Client, SalesRequest } from "@/types/ventas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/page-header";
import { formatDateCompact } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { discardSalesRequestAction, fetchRequestAttachmentsAction } from "../ventas-actions";
import { useTv } from "../ventas-common";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { ICON } from "@/lib/ui/concepts";
import { cn } from "@/lib/utils";

const REASONS = ["reason_not_quote", "reason_duplicate", "reason_spam", "reason_other"] as const;

/**
 * La bandeja de solicitudes de cotización que llegaron por correo a ventas@ (las registra la tarea programada de
 * Claude unas veces al día). Cada una: quién, qué quiere, dónde, el resumen y el correo original. «Formalizar» abre la
 * oportunidad nueva ya llenada; «Descartar» pide el motivo.
 */
export function RequestsInbox({
  open,
  requests,
  clients,
  onClose,
  onFormalize,
}: {
  open: boolean;
  requests: SalesRequest[];
  clients: Map<string, Client>;
  onClose: () => void;
  onFormalize: (r: SalesRequest) => void;
}) {
  const { tv } = useTv();
  return (
    // ui-allow: sin-campos (lista para revisar; descartar pide su motivo en la misma tarjeta)
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="size-4 text-primary" />
            {tv("req_title")}
          </DialogTitle>
          <DialogDescription>{tv("req_hint")}</DialogDescription>
        </DialogHeader>
        {requests.length === 0 ? (
          <EmptyState>{tv("req_empty")}</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {requests.map((r) => (
              <RequestCard key={r.id} r={r} client={r.matchedClientId ? (clients.get(r.matchedClientId) ?? null) : null} onFormalize={() => onFormalize(r)} />
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RequestCard({ r, client, onFormalize }: { r: SalesRequest; client: Client | null; onFormalize: () => void }) {
  const { tv } = useTv();
  const { lang } = useLang();
  const [discarding, setDiscarding] = React.useState(false);
  const [reason, setReason] = React.useState<string>("");
  const [busy, setBusy] = React.useState(false);
  const where = [r.location, r.building, r.unit].filter(Boolean).join(" · ");
  const kind = r.senderKind === "diseñadora" ? tv("req_kind_designer") : r.senderKind === "otro" ? tv("req_kind_other") : tv("req_kind_client");

  async function fetchFiles() {
    setBusy(true);
    const res = await fetchRequestAttachmentsAction(r.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error, { duration: 8000 });
    if (res.data > 0) toast.success(tv("req_files_fetched", { n: res.data }));
    else toast(tv("req_files_none"));
  }

  // Sin motivo: el selector se marca en rojo con su mensaje (como los demás formularios), no solo un aviso.
  const [missingReason, setMissingReason] = React.useState(false);
  async function discard() {
    if (!reason) return void setMissingReason(true);
    setBusy(true);
    const res = await discardSalesRequestAction(r.id, tv(reason as (typeof REASONS)[number]));
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tv("req_discarded"));
  }

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{r.fromName || r.fromEmail || "—"}</p>
          <p className="text-xs text-muted-foreground">
            {kind}
            {r.firm ? ` · ${r.firm}` : ""}
            {r.receivedAt ? ` · ${formatDateCompact(lang, r.receivedAt.slice(0, 10))}` : ""}
          </p>
        </div>
        {/* Lo que pide puede ser largo: en varias líneas (en el teléfono se salía de la tarjeta). */}
        {r.what && (
          <Badge variant="secondary" className="max-w-full justify-start rounded-lg text-left whitespace-normal">
            {r.what}
          </Badge>
        )}
      </div>
      {r.summary && <p className="whitespace-pre-line text-sm text-foreground">{r.summary}</p>}
      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        {where && (
          <span className="flex items-center gap-1">
            <ICON.location className="size-3 shrink-0" />
            {where}
          </span>
        )}
        {(r.fromEmail || r.phone) && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {r.fromEmail && (
              <span className="flex items-center gap-1">
                <Mail className="size-3" />
                {r.fromEmail}
              </span>
            )}
            {r.phone && (
              <span className="flex items-center gap-1">
                <Phone className="size-3" />
                {r.phone}
              </span>
            )}
          </span>
        )}
        {r.attachments && r.files.length === 0 && (
          <span className="flex flex-wrap items-center gap-1">
            <Paperclip className="size-3" />
            {r.attachments}
            <button type="button" className="ml-1 font-medium text-primary hover:underline disabled:opacity-50" disabled={busy} onClick={() => void fetchFiles()}>
              {tv("req_fetch_files")}
            </button>
          </span>
        )}
        {client && (
          <span className="flex items-center gap-1 text-success">
            <UserCheck className="size-3" />
            {tv("req_in_directory", { name: client.name })}
          </span>
        )}
      </div>
      {/* Los adjuntos ya en Drive: se ven aquí mismo; al formalizar pasan a la carpeta de la oportunidad. */}
      {r.files.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {r.files.map((f) => (
            <DriveFileLink key={f.id} id={f.id} name={f.name} className="inline-flex max-w-full items-center gap-1.5 text-sm text-primary hover:underline">
              <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{f.name}</span>
            </DriveFileLink>
          ))}
        </div>
      )}
      {discarding ? (
        <div className="flex flex-wrap items-start gap-2 border-t border-border pt-2">
          <div className="flex min-w-48 flex-1 flex-col gap-1">
          <Select
            value={reason || undefined}
            onValueChange={(v) => {
              setReason(v);
              setMissingReason(false);
            }}
          >
            <SelectTrigger className={cn("h-8 w-full text-xs", missingReason && "border-destructive")} aria-invalid={missingReason}>
              <SelectValue placeholder={tv("req_reason_ph")} />
            </SelectTrigger>
            <SelectContent>
              {REASONS.map((k) => (
                <SelectItem key={k} value={k}>
                  {tv(k)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {missingReason && <p className="text-xs text-destructive">{tv("req_pick_reason")}</p>}
          </div>
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setDiscarding(false);
                setMissingReason(false);
              }}
            >
              {tv("req_cancel")}
            </Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void discard()}>
              {tv("req_discard_yes")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          {r.gmailLink ? (
            <Button asChild size="sm" variant="link" className="h-auto px-0">
              <a href={r.gmailLink} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                {tv("req_open_mail")}
              </a>
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setDiscarding(true)}>
              <Trash2 className="size-3.5" />
              {tv("req_discard")}
            </Button>
            <Button size="sm" onClick={onFormalize}>
              {tv("req_formalize")}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
