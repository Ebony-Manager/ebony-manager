"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Copy, Link2, MessageCircle, PowerOff, Smartphone } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { formatDate } from "@/lib/planilla/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { createPunchLinkAction, setPunchAccessAction } from "./punch-access-actions";

/** «8888-8888» → «50788888888» (Panamá); con código de país, tal cual. */
function waNumber(phone: string | null): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 8) return `507${digits}`;
  return digits.length >= 10 ? digits : null;
}

/**
 * Ficha del empleado · «Ponchar con el celular»: su enlace personal a Mi espacio (sin Google ni contraseña). Al
 * crearlo se ve una sola vez, para copiarlo o mandarlo por WhatsApp; crear otro deja sin efecto el anterior.
 * Es una ventana que se abre desde el menú del engranaje de la ficha (Carlos, 14 dic: un bloque solo para esto
 * ocupaba mucho).
 */
export function PunchAccessDialog({
  open,
  onOpenChange,
  employeeId,
  employeeName,
  phone,
  status,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeId: string;
  employeeName: string;
  phone: string | null;
  status: { active: boolean; createdAt: string; lastUsedAt: string | null } | null;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla, vars?: Record<string, string>) => {
    let s = t(lang, strings.planilla[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, v);
    return s;
  };
  const [link, setLink] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function create() {
    setBusy(true);
    const res = await createPunchLinkAction(employeeId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    setLink(res.data);
    toast.success(tt("pa_created"));
  }
  async function toggle(active: boolean) {
    setBusy(true);
    const res = await setPunchAccessAction(employeeId, active);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tt(active ? "pa_enabled" : "pa_disabled"));
  }
  const wa = waNumber(phone);
  const message = link ? tt("pa_wa_text", { name: employeeName.split(" ")[0], link }) : "";

  const subtitle = !status
    ? tt("pa_none")
    : !status.active
      ? tt("pa_off")
      : `${tt("pa_on", { date: formatDate(lang, status.createdAt.slice(0, 10)) })}${status.lastUsedAt ? ` · ${tt("pa_last_used", { date: formatDate(lang, status.lastUsedAt.slice(0, 10)) })}` : ` · ${tt("pa_never_used")}`}`;

  const close = (o: boolean) => {
    if (!o) setLink(null);
    onOpenChange(o);
  };

  return (
    // ui-allow: sin-campos (no hay nada que escribir: solo crear, copiar o desactivar el enlace)
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="size-4 text-primary" />
            {tt("pa_title")}
          </DialogTitle>
          <DialogDescription>{subtitle}</DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{tt("pa_once")}</p>
            <p className="break-all rounded-lg bg-muted/50 px-3 py-2 font-mono text-xs text-foreground">{link}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(link).then(() => toast.success(tt("pa_copied")));
                }}
              >
                <Copy className="size-4" />
                {tt("pa_copy")}
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={wa ? `https://wa.me/${wa}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" />
                  {tt("pa_whatsapp")}
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{tt("pa_explain")}</p>
        )}
        <DialogFooter className="gap-2">
          {status?.active && <ConfirmButton icon={PowerOff} label={tt("pa_disable")} confirmLabel={tt("pa_disable_confirm")} onConfirm={() => void toggle(false)} disabled={busy} />}
          {status && !status.active && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void toggle(true)}>
              {tt("pa_enable")}
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => void create()}>
            <Link2 className="size-4" />
            {status ? tt("pa_new") : tt("pa_create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
