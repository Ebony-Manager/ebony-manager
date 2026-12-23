"use client";

import * as React from "react";

import { EbonyLogo } from "@/components/brand/ebony-logo";
import { formatMoney, lineAmount, lineQty, pricedLines, clientDiscountView, sectionLabel, sectionTotals } from "@/lib/cotizador/pricing";
import { strings, t } from "@/lib/i18n";
import type { PdfDetail, Quote, QuoteImage } from "@/types/cotizador";
import { photoUrl, THUMB_WIDTH } from "@/lib/photo-url";
import { UNIT_LABEL } from "./line-row";
import { quoteHeading, validUntil } from "@/lib/cotizador/owner";
import { locationGroups } from "@/lib/cotizador/items";
import type { DocumentSettings } from "@/lib/settings/documents";
import { TermsBody } from "@/components/shared/terms-view";
import toast from "react-hot-toast";
import { Download, Landmark, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLang } from "@/context/language-context";
import { downloadQuotePdf } from "./quote-pdf";

/**
 * Lo que ve el cliente: una línea por ítem con su descripción, como la
 * cotización que hoy sale de Alegra. Se muestra en el idioma elegido
 * para la cotización (no en el de la interfaz). El nivel de detalle
 * —precio por ítem, por renglón o solo el total— se elige por cotización.
 *
 * Al mostrar precio por renglón, la utilidad y los extras del ítem se
 * reparten proporcionalmente entre sus renglones: el cliente nunca ve
 * costos ni márgenes, y la suma sigue dando el total del ítem.
 */
export function ClientView({
  quote,
  docs,
  onDetail,
  images = [],
}: {
  quote: Quote;
  /** Empresa, banco y Condiciones Generales (las de la cotización si ya se envió). */
  docs: DocumentSettings;
  onDetail: (d: PdfDetail) => void;
  images?: QuoteImage[];
}) {
  const { company, payment, terms } = docs;
  // La primera imagen de cada ítem va a su izquierda.
  const firstImage = new Map<string, QuoteImage>();
  for (const im of [...images].sort((a, b) => a.sortOrder - b.sortOrder)) if (!firstImage.has(im.sectionId)) firstImage.set(im.sectionId, im);
  const tt = (k: keyof typeof strings.cotizador) => t(quote.lang, strings.cotizador[k]);
  const view = clientDiscountView(quote);
  const totals = view.totals;
  // Con algún ítem de cantidad mayor a 1, se muestran cantidad y precio unitario.
  const hasQty = quote.sections.some((s) => s.qty > 1);
  const detail = quote.pdfDetail;
  // Por área solo si algún ítem tiene ubicación; si ninguno, queda igual que por ítem.
  const byArea = detail === "area" && quote.sections.some((x) => x.location.trim());
  // Por ítem y por área llevan el precio de cada ítem (con «Precio unitario» si alguno va por más de 1).
  const perItem = detail === "section" || byArea;
  const cols = 1 + (detail === "line" || hasQty ? 1 : 0) + (perItem && hasQty ? 1 : 0) + (detail !== "total" ? 1 : 0);
  const fmtDate = (iso: string) =>
    // ui-allow: documento para el cliente: fecha formal
    new Date(`${iso}T12:00:00`).toLocaleDateString(quote.lang === "en" ? "en-US" : "es-PA", { day: "2-digit", month: "2-digit", year: "numeric" });
  const dateLabel = fmtDate(quote.quoteDate);
  const heading = quoteHeading(quote);
  // Los botones van en el idioma de la interfaz; la cotización, en el suyo.
  const { lang } = useLang();
  const ui = (k: keyof typeof strings.cotizador) => t(lang, strings.cotizador[k]);
  const [building, setBuilding] = React.useState(false);
  async function download() {
    setBuilding(true);
    try {
      await downloadQuotePdf(quote, images, docs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBuilding(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="text-xs text-foreground/80">{ui("cv_detail")}</span>
        <Select value={detail} onValueChange={(v) => onDetail(v as PdfDetail)}>
          <SelectTrigger size="sm" className="w-[170px]" aria-label={ui("cv_detail")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="section">{ui("cv_detail_section")}</SelectItem>
            <SelectItem value="area">{ui("cv_detail_area")}</SelectItem>
            <SelectItem value="line">{ui("cv_detail_line")}</SelectItem>
            <SelectItem value="total">{ui("cv_detail_total")}</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => void download()} disabled={building}>
          {building ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
          {building ? ui("pdf_building") : ui("pdf_download")}
        </Button>
      </div>

      <article className="mx-auto w-full max-w-[860px] rounded-lg border border-border bg-card px-5 py-7 sm:px-10 sm:py-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div className="flex flex-col gap-1.5">
            {company.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- el logo subido en Settings, tal cual (SVG o PNG transparente).
              <img src={photoUrl("branding", company.logo.path)} alt={company.legalName} className="h-14 w-auto max-w-[240px] object-contain object-left" />
            ) : (
              <>
                <EbonyLogo variant="wordmark" tone="black" height={34} />
                <span className="text-[10px] tracking-[0.2em] text-foreground/80">custom woodwork</span>
              </>
            )}
          </div>
          <div className="text-right text-xs leading-relaxed text-foreground/80">
            <p className="font-semibold text-foreground">{company.legalName}</p>
            {company.ruc && <p>{company.ruc}</p>}
            {(company.phone || company.email) && <p>{[company.phone, company.email].filter(Boolean).join(" · ")}</p>}
            {company.address && <p>{company.address}</p>}
          </div>
        </header>

        <div className="flex flex-wrap items-end justify-between gap-4 py-5">
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.1em] text-muted-foreground uppercase">{tt("cv_quote")}</p>
            <h2 className="text-xl font-semibold text-balance">{heading.title || "—"}</h2>
            {heading.parties && <p className="text-sm text-foreground/80">{heading.parties}</p>}
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-xs">
            <dt className="text-muted-foreground">{tt("cv_number")}</dt>
            <dd className="text-right font-semibold tabular-nums">{quote.number || "—"}</dd>
            <dt className="text-muted-foreground">{tt("f_date")}</dt>
            <dd className="text-right tabular-nums">{dateLabel}</dd>
            <dt className="text-muted-foreground">{tt("valid_until")}</dt>
            <dd className="text-right tabular-nums">{fmtDate(validUntil(quote.quoteDate, quote.validDays))}</dd>
            <dt className="text-muted-foreground">{tt("cv_delivery")}</dt>
            <dd className="text-right tabular-nums">
              {quote.deliveryDays} {tt("cv_business_days")}
            </dd>
          </dl>
        </div>

        <div className="overflow-x-auto">
          {/* En el teléfono la tabla cabe en la pantalla: la descripción baja de línea y el precio se ve sin deslizar (revisión 23 dic). */}
          <table className="w-full border-collapse text-sm sm:min-w-[520px]">
            <thead>
              <tr className="border-b border-border text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
                <th className="py-2 pr-3 text-left font-semibold">{tt("cv_item")}</th>
                {(detail === "line" || hasQty) && <th className="px-3 py-2 text-right font-semibold">{tt("cv_qty")}</th>}
                {perItem && hasQty && <th className="px-3 py-2 text-right font-semibold">{tt("cv_unit_price")}</th>}
                {detail !== "total" && <th className="py-2 pl-3 text-right font-semibold">{tt("total")}</th>}
              </tr>
            </thead>
            <tbody>
              {locationGroups(quote.sections).flatMap((g) => [
                // Por área: la ubicación con el subtotal de sus ítems (ya con su descuento), y debajo sus ítems.
                byArea ? (
                  <tr key={`area-${g.key}`} className="border-b border-border bg-muted/40">
                    <td colSpan={cols - 1} className="py-2 pr-3 pl-2 text-xs font-semibold tracking-[0.06em] uppercase">{g.label || tt("cv_area_other")}</td>
                    <td className="py-2 pl-3 text-right text-xs font-semibold whitespace-nowrap tabular-nums">
                      {formatMoney(g.sections.reduce((sum, x) => sum + view.itemPrice(sectionTotals(x, quote)), 0))}
                    </td>
                  </tr>
                ) : null,
                ...g.sections.map((s) => {
                const st = sectionTotals(s, quote);
                const hasDiscount = view.itemDiscount(st);
                const cost = st.ebony + st.sub;
                // Por renglón: lo de una unidad, repartido, por la cantidad del ítem.
                const factor = cost > 0 ? (st.unit / cost) * st.qty : 0;
                return (
                  <React.Fragment key={s.id}>
                    <tr className="border-b border-border align-top">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-start gap-3">
                          {firstImage.has(s.id) && (
                            <a href={photoUrl("quote-images", firstImage.get(s.id)!.path)} target="_blank" rel="noreferrer" className="shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de /api/foto (achicada y en caché). */}
                              <img src={photoUrl("quote-images", firstImage.get(s.id)!.path, THUMB_WIDTH)} alt="" className="size-16 rounded-md border border-border object-cover sm:size-20" />
                            </a>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold">
                              {s.kind} · {(byArea && g.label ? s.name : sectionLabel(s)) || tt("sec_unnamed")}
                            </p>
                            {s.description && <p className="mt-0.5 max-w-[62ch] text-xs leading-relaxed text-foreground/80">{s.description}</p>}
                            {hasDiscount && (
                              <p className="mt-1 text-xs font-medium text-foreground tabular-nums">
                                {tt("pdf_discount")}
                                {st.discountPct !== null ? ` ${st.discountPct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%` : ""}: −{formatMoney(st.discount)}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      {(detail === "line" || hasQty) && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{detail === "line" ? (st.qty > 1 ? `× ${st.qty}` : "") : st.qty}</td>
                      )}
                      {perItem && hasQty && <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{formatMoney(st.unit)}</td>}
                      {detail !== "total" && (
                        <td className="py-2.5 pl-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(view.itemPrice(st))}</td>
                      )}
                    </tr>
                    {detail === "line" &&
                      pricedLines(s).map((l) => (
                        <tr key={l.id} className="border-b border-border text-xs text-foreground/80">
                          <td className="py-1.5 pr-3 pl-4">{l.name}</td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">
                            {(lineQty(l) * st.qty).toLocaleString("en-US", { maximumFractionDigits: 2 })} {UNIT_LABEL[l.unit]}
                          </td>
                          <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">{formatMoney(lineAmount(l) * factor)}</td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
                }),
              ])}
            </tbody>
          </table>
        </div>

        {/* Datos para el pago (izquierda) y totales (derecha); en celular, el total primero. */}
        <div className="mt-5 flex flex-col-reverse gap-5 sm:flex-row sm:items-start">
        {/* Datos para el pago, en un recuadro para que se noten. */}
        <section className="flex min-w-0 flex-1 gap-4 rounded-lg border border-border bg-muted/40 p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
            <Landmark className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-foreground">{tt("pay_title")}</h3>
            <dl className="mt-2 grid grid-cols-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-4 sm:gap-y-1">
              <dt className="text-xs text-muted-foreground sm:text-sm">{tt("pay_bank")}</dt>
              <dd className="mb-1.5 font-semibold sm:mb-0">{payment.bank}</dd>
              <dt className="text-xs text-muted-foreground sm:text-sm">{tt(payment.accountType === "ahorros" ? "pay_account_ahorros" : "pay_account")}</dt>
              <dd className="mb-1.5 font-semibold whitespace-nowrap tabular-nums sm:mb-0">{payment.accountNumber}</dd>
              <dt className="text-xs text-muted-foreground sm:text-sm">{tt("pay_holder")}</dt>
              <dd className="font-semibold">{payment.holder}</dd>
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-foreground/80">{quote.lang === "en" ? payment.termsEn : payment.termsEs}</p>
          </div>
        </section>
        <dl className="grid w-full shrink-0 sm:max-w-[280px] grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
          <dt className="text-foreground/80">{tt("subtotal")}</dt>
          <dd className="text-right tabular-nums">{formatMoney(view.subtotal)}</dd>
          {view.discount > 0.004 && (
            <>
              <dt className="text-foreground/80">
                {tt("discount")}
                {view.discountPct !== null ? ` (${view.discountPct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%)` : ""}
              </dt>
              <dd className="text-right tabular-nums">−{formatMoney(view.discount)}</dd>
            </>
          )}
          <dt className="text-foreground/80">ITBMS ({quote.itbmsPct}%)</dt>
          <dd className="text-right tabular-nums">{formatMoney(totals.tax)}</dd>
          <dt className="mt-1 border-t border-border pt-1.5 font-semibold">{tt("total")}</dt>
          <dd className="mt-1 border-t border-border pt-1.5 text-right text-base font-bold tabular-nums">{formatMoney(totals.total)}</dd>
        </dl>
        </div>

        {quote.notes.trim() && <p className="mt-5 text-sm leading-relaxed whitespace-pre-line text-foreground/80">{quote.notes.trim()}</p>}

        {/* Condiciones generales (en el PDF van en hojas aparte). */}
        <details className="mt-6 border-t border-border pt-4 text-xs leading-relaxed text-foreground/80">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">{terms.title}</summary>
          <TermsBody terms={terms} />
        </details>
      </article>
    </div>
  );
}
