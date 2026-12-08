import "server-only";

import * as XLSX from "xlsx";

import { adminClient } from "@/lib/notifications/push";
import { sendEmail } from "@/lib/email/send";
import { formatCents } from "@/lib/planilla/payroll-period";

/**
 * Al reponer una caja menuda, el cuadro del período va solo a contabilidad (Carlos, 8 dic): un correo con lo contado,
 * la diferencia, lo repuesto y cada gasto, más un Excel adjunto con lo mismo y el enlace a la foto de cada recibo.
 * A quién: app_settings «caja» → accounting_email (por defecto facturacion@ebonypanama.com).
 */

const DEFAULT_TO = "facturacion@ebonypanama.com";
const CATEGORY: Record<string, string> = { gasolina: "Gasolina", transporte: "InDrive / taxi", suministros: "Suministros", herramienta: "Herramienta", otro: "Otro" };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fileLink = (id: string) => `https://drive.google.com/file/d/${id}/view`;
/** 2026-12-08 → 08/12/2026 */
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

async function accountingEmail(): Promise<string> {
  const { data } = await adminClient().from("app_settings").select("value").eq("key", "caja").maybeSingle();
  const v = (data?.value ?? {}) as Record<string, unknown>;
  return typeof v.accounting_email === "string" && v.accounting_email.includes("@") ? v.accounting_email.trim() : DEFAULT_TO;
}

export async function sendReplenishmentEmail(replenishmentId: string): Promise<{ ok: boolean; error?: string }> {
  const db = adminClient();
  const { data: rep } = await db.from("petty_cash_entries").select("*").eq("id", replenishmentId).maybeSingle();
  if (!rep || rep.kind !== "reposicion") return { ok: false, error: "No se encontró la reposición." };
  const [{ data: box }, { data: rows }] = await Promise.all([
    db.from("petty_cash_boxes").select("name, fund_cents, drive_folder_id").eq("id", rep.box_id).maybeSingle(),
    db.from("petty_cash_entries").select("*, projects(name)").eq("replenishment_id", replenishmentId).order("spent_on").order("created_at"),
  ]);
  if (!box) return { ok: false, error: "No se encontró la caja." };
  type R = NonNullable<typeof rows>[number] & { projects: { name: string } | null };
  const list = (rows ?? []) as R[];
  const expenses = list.filter((r) => r.kind === "gasto");
  const diff = list.find((r) => r.kind === "diferencia");
  const total = expenses.reduce((s, e) => s + e.amount_cents, 0);
  const date = (rep.created_at as string).slice(0, 10);
  const photos = (j: unknown) => (Array.isArray(j) ? j.flatMap((p) => (p && typeof (p as { id?: unknown }).id === "string" ? [(p as { id: string }).id] : [])) : []);

  // Excel: un renglón por gasto, y el resumen abajo.
  const aoa: (string | number)[][] = [
    ["Fecha", "En qué", "Detalle", "Proyecto", "Anotó", "Monto (USD)", "Recibo"],
    ...expenses.map((e) => [
      dmy(e.spent_on),
      CATEGORY[e.category ?? ""] ?? e.category ?? "",
      e.description ?? "",
      e.projects?.name ?? "",
      e.created_by_name ?? "",
      e.amount_cents / 100,
      photos(e.photos).map(fileLink).join(" ") || "Sin foto (anotado desde el chat)",
    ]),
    [],
    ["", "", "", "", "Total gastado", total / 100],
    ["", "", "", "", "Efectivo contado", (rep.counted_cents ?? 0) / 100],
    ...(diff ? [["", "", "", "", diff.description ?? "Diferencia", diff.amount_cents / 100]] : []),
    ["", "", "", "", "Repuesto", rep.amount_cents / 100],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 11 }, { wch: 15 }, { wch: 40 }, { wch: 28 }, { wch: 20 }, { wch: 13 }, { wch: 50 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Gastos");
  const xlsx = XLSX.write(wb, { bookType: "xlsx", type: "buffer" }) as Buffer;

  const summary: [string, string][] = [
    ["Caja", box.name],
    ["Fecha de reposición", dmy(date)],
    ["Repuso", rep.created_by_name ?? "—"],
    ["Gastos del período", `${expenses.length} · ${formatCents(total)}`],
    ["Efectivo contado", formatCents(rep.counted_cents ?? 0)],
    ...(diff ? ([[diff.description ?? "Diferencia", formatCents(diff.amount_cents)]] as [string, string][]) : []),
    ["Repuesto", formatCents(rep.amount_cents)],
    ...(rep.description ? ([["Notas", rep.description]] as [string, string][]) : []),
  ];
  const folder = box.drive_folder_id ? `https://drive.google.com/drive/folders/${box.drive_folder_id}` : null;
  const td = (s: string, right = false) => `<td style="padding:6px 8px;border-bottom:1px solid #eee;${right ? "text-align:right;white-space:nowrap" : ""}">${s}</td>`;
  const table = expenses.length
    ? `<table style="border-collapse:collapse;width:100%;font-size:13px;margin-top:8px">
<tr style="background:#f5f5f5;text-align:left"><th style="padding:6px 8px">Fecha</th><th style="padding:6px 8px">En qué</th><th style="padding:6px 8px">Detalle</th><th style="padding:6px 8px;text-align:right">Monto</th></tr>
${expenses
  .map((e) => {
    const ph = photos(e.photos);
    const detail = esc(e.description ?? "") + (e.projects?.name ? `<br><span style="color:#888">${esc(e.projects.name)}</span>` : "") + (ph.length ? ` <a href="${fileLink(ph[0])}" style="color:#2563eb">recibo</a>` : "");
    return `<tr>${td(dmy(e.spent_on))}${td(esc(CATEGORY[e.category ?? ""] ?? ""))}${td(detail)}${td(formatCents(e.amount_cents), true)}</tr>`;
  })
  .join("\n")}
<tr>${td("")}${td("")}${td("<b>Total</b>")}${td(`<b>${formatCents(total)}</b>`, true)}</tr></table>`
    : `<p style="color:#666">Sin gastos en este período.</p>`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:14px;max-width:640px;color:#111">
<h2 style="font-size:18px;margin:0 0 12px">💵 Reposición de caja menuda · ${esc(box.name)}</h2>
<table style="border-collapse:collapse">${summary.map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#666">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v)}</b></td></tr>`).join("")}</table>
<p style="margin:18px 0 0"><b>Gastos</b></p>${table}
<p style="margin-top:16px;color:#666">Va adjunto el Excel con el detalle y el enlace a cada recibo.${folder ? ` Todas las fotos: <a href="${folder}" style="color:#2563eb">carpeta de la caja en Drive</a>.` : ""}</p>
<p style="margin-top:24px;color:#888;font-size:12px">Ebony Manager · se manda solo al reponer la caja.</p></div>`;
  const text = [
    `Reposición de caja menuda · ${box.name}`,
    "",
    ...summary.map(([k, v]) => `${k}: ${v}`),
    "",
    "Gastos:",
    ...expenses.map((e) => `- ${dmy(e.spent_on)} · ${CATEGORY[e.category ?? ""] ?? ""} · ${e.description ?? ""}${e.projects?.name ? ` (${e.projects.name})` : ""}: ${formatCents(e.amount_cents)}`),
    "",
    "Va adjunto el Excel con el detalle.",
  ].join("\n");
  const fileName = `Caja ${box.name.replace(/^Caja (del |de )?/i, "")} - reposicion ${date}.xlsx`;
  return sendEmail({
    to: [await accountingEmail()],
    subject: `💵 Reposición de caja menuda · ${box.name} · ${dmy(date)} · ${formatCents(rep.amount_cents)}`,
    html,
    text,
    attachments: [{ filename: fileName, content: xlsx }],
  });
}
