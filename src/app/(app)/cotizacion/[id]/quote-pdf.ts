import type { jsPDF as JsPDF } from "jspdf";

import { WORDMARK_PATH, WORDMARK_VIEWBOX } from "@/components/brand/ebony-logo";
import { formatMoney, lineAmount, lineQty, pricedLines, clientDiscountView, sectionLabel, sectionTotals } from "@/lib/cotizador/pricing";
import { locationGroups } from "@/lib/cotizador/items";
import { quoteHeading, quoteWho, validUntil } from "@/lib/cotizador/owner";
import { richSegments } from "@/lib/cotizador/terms";
import { DEFAULT_DOCUMENTS, type DocumentSettings, type LogoFile } from "@/lib/settings/documents";
import { strings, t } from "@/lib/i18n";
import type { Quote, QuoteImage } from "@/types/cotizador";
import { photoUrl } from "@/lib/photo-url";
import { UNIT_LABEL } from "./line-row";

// PDF de la cotización para el cliente: lo mismo que "Vista para el cliente"
// (encabezado de Ebony, para quién, ítems con el detalle elegido, totales,
// notas y forma de pago) y, en hojas aparte, las Condiciones Generales. Se
// arma en el navegador; la librería se carga solo al pedirlo.

const INK: [number, number, number] = [20, 20, 20];
const MUTED: [number, number, number] = [110, 110, 110];
const RULE: [number, number, number] = [225, 225, 222];
const SOFT: [number, number, number] = [246, 245, 243];

/** El logo (vector) como PNG nítido para el PDF. */
function logoPng(heightPt: number): { data: string; w: number; h: number } | null {
  if (typeof document === "undefined") return null;
  const [vx, vy, vw, vh] = WORDMARK_VIEWBOX.split(" ").map(Number);
  const scale = 4;
  const hPx = Math.round(heightPt * scale);
  const wPx = Math.round((vw / vh) * hPx);
  const canvas = document.createElement("canvas");
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(wPx / vw, hPx / vh);
  ctx.translate(-vx, -vy);
  ctx.fillStyle = "#141414";
  ctx.fill(new Path2D(WORDMARK_PATH));
  return { data: canvas.toDataURL("image/png"), w: (vw / vh) * heightPt, h: heightPt };
}

/**
 * El logo subido en Settings (PNG o SVG), redibujado en un canvas como PNG
 * nítido (4×) y del tamaño que cabe en la caja, sin deformarlo. null si no
 * se pudo cargar (sale el de siempre).
 */
async function uploadedLogoPng(logo: LogoFile, boxW: number, boxH: number): Promise<{ data: string; w: number; h: number } | null> {
  if (typeof document === "undefined") return null;
  const fit = Math.min(boxW / logo.width, boxH / logo.height);
  const w = logo.width * fit;
  const h = logo.height * fit;
  try {
    const img = new Image();
    img.src = photoUrl("branding", logo.path);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * 4);
    canvas.height = Math.round(h * 4);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL("image/png"), w, h };
  } catch {
    return null;
  }
}

/** El ícono de banco de la app (Landmark de lucide) en un círculo oscuro, como PNG. */
function bankIconPng(sizePt: number): string | null {
  if (typeof document === "undefined") return null;
  const px = Math.round(sizePt * 4);
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#141414";
  ctx.beginPath();
  ctx.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2);
  ctx.fill();
  const icon = px * 0.5;
  ctx.translate((px - icon) / 2, (px - icon) / 2);
  ctx.scale(icon / 24, icon / 24);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of ["M10 18v-7", "M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z", "M14 18v-7", "M18 18v-7", "M3 22h18", "M6 18v-7"]) {
    ctx.stroke(new Path2D(d));
  }
  return canvas.toDataURL("image/png");
}

/** Texto con partes en negrita (`**así**`), en renglones de ancho `width`. Devuelve la y final. */
function richText(doc: JsPDF, text: string, x: number, y: number, width: number, lineH: number, fit: (y: number, h: number) => number): number {
  const words: { w: string; bold: boolean }[] = [];
  for (const seg of richSegments(text)) {
    for (const piece of seg.text.split(/(\s+)/)) if (piece) words.push({ w: piece, bold: seg.bold });
  }
  const lines: { w: string; bold: boolean }[][] = [[]];
  let lineW = 0;
  for (const word of words) {
    doc.setFont("helvetica", word.bold ? "bold" : "normal");
    const ww = doc.getTextWidth(word.w);
    const isSpace = !word.w.trim();
    if (!isSpace && lineW + ww > width && lines[lines.length - 1].length > 0) {
      lines.push([]);
      lineW = 0;
    }
    if (isSpace && lines[lines.length - 1].length === 0) continue;
    lines[lines.length - 1].push(word);
    lineW += ww;
  }
  for (const line of lines) {
    y = fit(y, lineH);
    let cx = x;
    for (const word of line) {
      doc.setFont("helvetica", word.bold ? "bold" : "normal");
      doc.text(word.w, cx, y);
      cx += doc.getTextWidth(word.w);
    }
    y += lineH;
  }
  return y;
}

/** La primera imagen de cada ítem, lista para el PDF (JPEG ~600 px). */
async function loadItemImages(images: readonly QuoteImage[]): Promise<Map<string, { data: string; w: number; h: number }>> {
  const first = new Map<string, QuoteImage>();
  for (const im of [...images].sort((a, b) => a.sortOrder - b.sortOrder)) if (!first.has(im.sectionId)) first.set(im.sectionId, im);
  const out = new Map<string, { data: string; w: number; h: number }>();
  await Promise.all(
    [...first.values()].map(async (im) => {
      try {
        const res = await fetch(photoUrl("quote-images", im.path, 600));
        if (!res.ok) return;
        const bitmap = await createImageBitmap(await res.blob());
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
        out.set(im.sectionId, { data: canvas.toDataURL("image/jpeg", 0.85), w: bitmap.width, h: bitmap.height });
        bitmap.close();
      } catch {
        // Sin la imagen, el ítem sale igual.
      }
    })
  );
  return out;
}

export async function buildQuotePdf(quote: Quote, images: readonly QuoteImage[] = [], docs: DocumentSettings = DEFAULT_DOCUMENTS): Promise<JsPDF> {
  const { company, payment, terms } = docs;
  const [{ jsPDF }, { default: autoTable }, itemImages] = await Promise.all([import("jspdf"), import("jspdf-autotable"), loadItemImages(images)]);
  const tq = (k: keyof typeof strings.cotizador) => t(quote.lang, strings.cotizador[k]);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const margin = 44;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - margin * 2;
  const bottom = pageH - 48;
  // El logo subido en Settings (ya trae lo de "custom woodwork"); si no hay, el de siempre.
  const custom = company.logo ? await uploadedLogoPng(company.logo, 190, 48) : null;
  const logo = custom ?? logoPng(26);
  const fmtDate = (iso: string) =>
    // ui-allow: PDF de la cotización: fecha formal
    new Date(`${iso}T12:00:00`).toLocaleDateString(quote.lang === "en" ? "en-US" : "es-PA", { day: "2-digit", month: "2-digit", year: "numeric" });

  // ── Encabezado de Ebony ──
  if (custom) doc.addImage(custom.data, "PNG", margin, 38, custom.w, custom.h);
  else if (logo) {
    doc.addImage(logo.data, "PNG", margin, 40, logo.w, logo.h);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text("custom woodwork", margin, 80, { charSpace: 1.5 });
  }
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...INK);
  doc.text(company.legalName, pageW - margin, 46, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MUTED);
  [company.ruc, [company.phone, company.email].filter(Boolean).join(" · "), company.address].filter(Boolean).forEach((l, i) =>
    doc.text(l, pageW - margin, 58 + i * 11, { align: "right" })
  );
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.6);
  doc.line(margin, 98, pageW - margin, 98);

  // ── Para quién y datos de la cotización ──
  let y = 122;
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(tq("cv_quote").toUpperCase(), margin, y, { charSpace: 0.8 });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...INK);
  const heading = quoteHeading(quote);
  const who = doc.splitTextToSize(heading.title || "—", contentW * 0.55) as string[];
  doc.text(who, margin, y + 20);
  let ly = y + 20 + (who.length - 1) * 18 + 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  if (heading.parties) {
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(heading.parties, contentW * 0.55) as string[], margin, ly);
    ly += 14;
  }
  const meta: [string, string][] = [
    [tq("cv_number"), quote.number || "—"],
    [tq("f_date"), fmtDate(quote.quoteDate)],
    [tq("valid_until"), fmtDate(validUntil(quote.quoteDate, quote.validDays))],
    [tq("cv_delivery"), `${quote.deliveryDays} ${tq("cv_business_days")}`],
  ];
  doc.setFontSize(9);
  meta.forEach(([k, v], i) => {
    const my = y + 4 + i * 13;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(k, pageW - margin - 110, my, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.text(v, pageW - margin, my, { align: "right" });
  });
  y = Math.max(ly, y + 4 + meta.length * 13) + 12;

  // ── Ítems ──
  const detail = quote.pdfDetail;
  const hasQty = quote.sections.some((s) => s.qty > 1);
  const showQty = detail === "line" || hasQty;
  // Por área solo si algún ítem tiene ubicación; si ninguno, queda igual que por ítem.
  const byArea = detail === "area" && quote.sections.some((x) => x.location.trim());
  const showUnit = (detail === "section" || byArea) && hasQty;
  // Con imágenes, una columna a la izquierda con la del ítem (ocupa todas sus filas).
  const withImages = quote.sections.some((sec) => itemImages.has(sec.id));
  const IMG_W = 64;
  const head = [
    ...(withImages ? [""] : []),
    tq("cv_item"),
    ...(showQty ? [tq("cv_qty")] : []),
    ...(showUnit ? [tq("cv_unit_price")] : []),
    ...(detail !== "total" ? [tq("total")] : []),
  ];
  const cols = head.length;
  const first = withImages ? 1 : 0;
  type Row = { content: string; colSpan?: number; rowSpan?: number; styles?: Record<string, unknown> }[];
  const body: Row[] = [];
  const rowImage = new Map<number, { data: string; w: number; h: number }>();
  const itemEnds = new Set<number>();
  const sub = { fontSize: 8, textColor: MUTED, cellPadding: { top: 1.5, bottom: 1.5, left: 6, right: 6 } };
  const view = clientDiscountView(quote);
  for (const g of locationGroups(quote.sections)) {
  // Por área: una fila con la ubicación y el subtotal de sus ítems (ya con su descuento); debajo, sus ítems sin repetirla.
  // Los ítems sin ubicación van bajo «Otros» (si no, parecen del área de arriba).
  const areaLabel = g.label || tq("cv_area_other");
  const areaRow = byArea;
  if (areaRow) {
    const areaTotal = g.sections.reduce((sum, x) => sum + view.itemPrice(sectionTotals(x, quote)), 0);
    const band = { fontStyle: "bold", fontSize: 8, fillColor: [244, 244, 244] };
    body.push([
      { content: areaLabel.toUpperCase(), colSpan: cols - 1, styles: band },
      { content: formatMoney(areaTotal), styles: { ...band, halign: "right" } },
    ]);
  }
  for (const s of g.sections) {
    const st = sectionTotals(s, quote);
    const title = `${s.kind} · ${(areaRow && g.label ? s.name : sectionLabel(s)) || tq("sec_unnamed")}`;
    const desc = s.description.trim();
    const hasDiscount = view.itemDiscount(st);
    const rows = 1 + (desc ? 1 : 0) + (detail === "line" ? pricedLines(s).length : 0) + (hasDiscount ? 1 : 0);
    const img = itemImages.get(s.id);
    if (img) rowImage.set(body.length, img);
    body.push([
      ...(withImages ? [{ content: "", rowSpan: rows, styles: { cellWidth: IMG_W } }] : []),
      { content: title, styles: { fontStyle: "bold" } },
      ...(showQty ? [{ content: detail === "line" ? (st.qty > 1 ? `× ${st.qty}` : "") : String(st.qty) }] : []),
      ...(showUnit ? [{ content: formatMoney(st.unit) }] : []),
      ...(detail !== "total" ? [{ content: formatMoney(view.itemPrice(st)), styles: { fontStyle: "bold" } }] : []),
    ]);
    if (desc) {
      // Solo en la columna del ítem (hasta antes de "Cantidad").
      body.push([
        { content: desc, styles: { fontSize: 8, textColor: MUTED, cellPadding: { top: 0, bottom: 6, left: 6, right: 8 } } },
        ...Array.from({ length: cols - first - 1 }, () => ({ content: "", styles: { cellPadding: 0, fontSize: 1 } })),
      ]);
    }
    // El descuento del ítem: solo el detalle, debajo de la descripción (el precio de la derecha ya es el rebajado).
    if (hasDiscount) {
      const pct = st.discountPct !== null ? ` ${st.discountPct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%` : "";
      body.push([
        { content: `${tq("pdf_discount")}${pct}: -${formatMoney(st.discount)}`, styles: { ...sub, textColor: INK } },
        ...Array.from({ length: cols - first - 1 }, () => ({ content: "", styles: { ...sub } })),
      ]);
    }
    if (detail === "line") {
      const cost = st.ebony + st.sub;
      const factor = cost > 0 ? (st.unit / cost) * st.qty : 0;
      for (const l of pricedLines(s)) {
        body.push([
          { content: `   ${l.name}`, styles: { ...sub } },
          { content: `${(lineQty(l) * st.qty).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${UNIT_LABEL[l.unit]}`, styles: { ...sub } },
          { content: formatMoney(lineAmount(l) * factor), styles: { ...sub } },
        ]);
      }
    }
    // Con imagen, la última fila del ítem completa la altura (así el título
    // y la descripción quedan juntos, al lado de la imagen).
    if (img) {
      const last = body[body.length - 1];
      const cell = last[last === body[body.length - rows] && withImages ? 1 : 0];
      cell.styles = { ...cell.styles, minCellHeight: Math.max(0, 70 - 20 * (rows - 1)) };
    }
    itemEnds.add(body.length - 1);
  }
  }
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 56, top: 44 },
    head: [head],
    body: body as never,
    theme: "plain",
    rowPageBreak: "avoid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 6, bottom: 6, left: 6, right: 6 }, textColor: INK, valign: "top" },
    headStyles: { fontSize: 7.5, textColor: MUTED, fontStyle: "bold", lineWidth: { bottom: 0.6 }, lineColor: RULE },
    columnStyles: Object.fromEntries(
      head.map((_, i) => [i, i === 0 && withImages ? { cellWidth: IMG_W } : i === first ? {} : { halign: "right", cellWidth: i === cols - 1 ? 68 : head[i] === tq("cv_qty") ? 44 : 58 }])
    ),
    didParseCell: (d) => {
      if (d.section === "head" && d.column.index > first) d.cell.styles.halign = "right";
    },
    didDrawCell: (d) => {
      if (d.section !== "body") return;
      // La imagen del ítem, ajustada a su celda.
      if (withImages && d.column.index === 0) {
        const img = rowImage.get(d.row.index);
        if (img) {
          const maxW = IMG_W - 10;
          const maxH = Math.max(40, Math.min(d.cell.height - 10, 90));
          const k = Math.min(maxW / img.w, maxH / img.h);
          d.doc.addImage(img.data, "JPEG", d.cell.x + 4, d.cell.y + 6, img.w * k, img.h * k);
        }
        return;
      }
      // Una raya entre ítems (después de la descripción o del último renglón).
      if (d.column.index !== first || !itemEnds.has(d.row.index)) return;
      d.doc.setDrawColor(...RULE);
      d.doc.setLineWidth(0.4);
      d.doc.line(margin, d.cell.y + d.cell.height, pageW - margin, d.cell.y + d.cell.height);
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;

  const ensure = (h: number) => {
    if (y + h > bottom) {
      doc.addPage();
      y = 56;
    }
    return y;
  };

  // ── Datos para el pago (izquierda) y totales (derecha), lado a lado ──
  const totals = view.totals;
  const rows: [string, string, boolean][] = [[tq("subtotal"), formatMoney(view.subtotal), false]];
  if (view.discount > 0.004)
    rows.push([
      `${tq("discount")}${view.discountPct !== null ? ` (${view.discountPct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%)` : ""}`,
      `-${formatMoney(view.discount)}`,
      false,
    ]);
  rows.push([`ITBMS (${quote.itbmsPct}%)`, formatMoney(totals.tax), false]);
  rows.push([tq("total"), formatMoney(totals.total), true]);
  const totalsW = 190;
  const boxW = contentW - totalsW - 22;
  const innerX = margin + 52;
  const innerW = boxW - 52 - 14;
  doc.setFontSize(8.5);
  const payLines = doc.splitTextToSize(quote.lang === "en" ? payment.termsEn : payment.termsEs, innerW) as string[];
  // Alto justo: título, 3 datos, la forma de pago y un margen.
  const boxH = 89 + 11 * (payLines.length - 1);
  y += 10;
  ensure(Math.max(boxH, rows.length * 16 + 10) + 8);
  const top = y;

  // Recuadro con los datos del banco (los mismos de siempre).
  doc.setFillColor(...SOFT);
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.6);
  doc.roundedRect(margin, top - 12, boxW, boxH, 6, 6, "FD");
  const icon = bankIconPng(26);
  if (icon) doc.addImage(icon, "PNG", margin + 14, top - 2, 26, 26);
  let py = top + 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.text(tq("pay_title"), innerX, py);
  py += 16;
  doc.setFontSize(9);
  for (const [label, value] of [
    [tq("pay_bank"), payment.bank],
    [tq(payment.accountType === "ahorros" ? "pay_account_ahorros" : "pay_account"), payment.accountNumber],
    [tq("pay_holder"), payment.holder],
  ] as const) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(label, innerX, py);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.text(value, innerX + 92, py);
    py += 13;
  }
  py += 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  for (const line of payLines) {
    doc.text(line, innerX, py);
    py += 11;
  }

  // Totales.
  let ty = top;
  const tx = pageW - margin - totalsW;
  rows.forEach(([k, v, strong], i) => {
    if (strong) {
      doc.setDrawColor(...RULE);
      doc.line(tx, ty - 10, pageW - margin, ty - 10);
    }
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 11.5 : 9.5);
    doc.setTextColor(...(strong ? INK : MUTED));
    doc.text(k, tx, ty);
    doc.setTextColor(...INK);
    doc.text(v, pageW - margin, ty, { align: "right" });
    ty += strong ? 18 : 15;
    if (i === rows.length - 2) ty += 4;
  });
  y = Math.max(top - 12 + boxH, ty) + 18;

  // ── Notas y nota de condiciones ──
  if (quote.notes.trim()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    for (const line of doc.splitTextToSize(quote.notes.trim(), contentW) as string[]) {
      ensure(12);
      doc.text(line, margin, y);
      y += 12;
    }
    y += 6;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  for (const line of doc.splitTextToSize(tq("cv_terms_note"), contentW) as string[]) {
    ensure(11);
    doc.text(line, margin, y);
    y += 11;
  }

  // ── Condiciones generales (hojas aparte) ──
  doc.addPage();
  y = 46;
  // El logo arriba a la derecha, chico; el texto empieza debajo de él (no encima).
  let logoBottom = 0;
  if (logo) {
    const scale = Math.min(0.8, 30 / logo.h);
    const top = 28;
    doc.addImage(logo.data, "PNG", pageW - margin - logo.w * scale, top, logo.w * scale, logo.h * scale);
    logoBottom = top + logo.h * scale;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  doc.text(terms.title, margin, y);
  y = Math.max(y + 18, logoBottom + 14);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  for (const line of doc.splitTextToSize(terms.intro, contentW) as string[]) {
    doc.text(line, margin, y);
    y += 10;
  }
  const bullet = (text: string, indent: number, mark: string) => {
    ensure(10);
    doc.setFont("helvetica", "normal");
    doc.text(mark, margin + indent, y);
    y = richText(doc, text, margin + indent + 10, y, contentW - indent - 10, 10, (cy, h) => {
      if (cy + h <= bottom) return cy;
      doc.addPage();
      return 56;
    });
  };
  for (const section of terms.sections) {
    y += 5;
    ensure(28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(section.title, margin, y);
    y += 12;
    doc.setFontSize(8);
    for (const item of section.items) {
      if (typeof item === "string") bullet(item, 6, "•");
      else {
        bullet(item.text, 6, "•");
        for (const subItem of item.sub) bullet(subItem, 22, "–");
      }
      y += 1;
    }
  }

  // Numeración de páginas.
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(150, 150, 150);
    doc.text(`${quote.number || ""}`, margin, pageH - 24);
    doc.text(`${p} / ${pages}`, pageW - margin, pageH - 24, { align: "right" });
  }
  return doc;
}

/** "COT-2640 Teo Zebede.pdf" (sin caracteres raros). */
export function quotePdfName(quote: Quote): string {
  const who = (quoteWho(quote) || quote.projectName || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9 ._-]+/g, "")
    .trim()
    .slice(0, 50);
  return `${[quote.number || "Cotizacion", who].filter(Boolean).join(" ")}.pdf`;
}

/** Arma el PDF y lo descarga (o lo comparte, en celular). */
export async function downloadQuotePdf(quote: Quote, images: readonly QuoteImage[] = [], docs: DocumentSettings = DEFAULT_DOCUMENTS): Promise<void> {
  const doc = await buildQuotePdf(quote, images, docs);
  const name = quotePdfName(quote);
  const blob = doc.output("blob");
  const file = new File([blob], name, { type: "application/pdf" });
  const isTouch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
