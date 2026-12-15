/**
 * La hoja de una solicitud de muestras como imagen (PNG) para mandarla por WhatsApp a un proveedor: proyecto, cada
 * color con su cuadrito y su código, la fecha y las notas. Sin nombres internos ni costos. Se dibuja en un canvas.
 */
export interface ShareSample {
  name: string;
  /** Tipo y detalle (ej. «Sherwin-Williams», «Chapilla · Roble»). */
  detail: string;
  hex: string | null;
}

export interface ShareSheet {
  heading: string;
  project: string;
  /** Ya armado: «Para el 19-Dic-26». */
  due: string | null;
  samples: ShareSample[];
  notesLabel: string;
  notes: string | null;
  brand: string;
}

const W = 1080;
const PAD = 64;
const ROW = 132;
const SW = 96;

/** Corta el texto con «…» para que quepa en `max` px. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Parte un texto en líneas de hasta `max` px (palabra por palabra). */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function renderSampleSheet(sheet: ShareSheet): Promise<Blob> {
  const font = (size: number, weight = 400) => `${weight} ${size}px Inter, "Helvetica Neue", Arial, sans-serif`;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font(30);
  const noteLines = sheet.notes ? wrap(measure, sheet.notes, W - PAD * 2 - 48) : [];
  const headerH = 250 + (sheet.due ? 50 : 0);
  const notesH = noteLines.length ? 110 + noteLines.length * 42 : 0;
  const H = headerH + sheet.samples.length * ROW + notesH + PAD + 60;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  // Encabezado
  let y = PAD + 30;
  ctx.fillStyle = "#6b7280";
  ctx.font = font(28, 600);
  ctx.fillText(sheet.brand.toUpperCase(), PAD, y);
  y += 62;
  ctx.fillStyle = "#111827";
  ctx.font = font(50, 700);
  ctx.fillText(fit(ctx, sheet.heading, W - PAD * 2), PAD, y);
  y += 54;
  ctx.fillStyle = "#374151";
  ctx.font = font(36, 500);
  ctx.fillText(fit(ctx, sheet.project, W - PAD * 2), PAD, y);
  if (sheet.due) {
    y += 50;
    ctx.fillStyle = "#6b7280";
    ctx.font = font(30);
    ctx.fillText(sheet.due, PAD, y);
  }
  y += 44;
  ctx.fillStyle = "#e5e7eb";
  ctx.fillRect(PAD, y, W - PAD * 2, 2);
  y += 20;

  // Muestras
  sheet.samples.forEach((s, i) => {
    const top = y + i * ROW + (ROW - SW) / 2;
    roundRect(ctx, PAD, top, SW, SW, 18);
    ctx.fillStyle = s.hex ?? "#f3f4f6";
    ctx.fill();
    ctx.strokeStyle = "#d1d5db";
    ctx.lineWidth = 2;
    ctx.stroke();
    if (!s.hex) {
      ctx.fillStyle = "#9ca3af";
      ctx.font = font(44, 600);
      ctx.textAlign = "center";
      ctx.fillText("?", PAD + SW / 2, top + SW / 2 + 16);
      ctx.textAlign = "left";
    }
    const tx = PAD + SW + 32;
    const max = W - tx - PAD;
    ctx.fillStyle = "#111827";
    ctx.font = font(38, 600);
    ctx.fillText(fit(ctx, `${i + 1}. ${s.name}`, max), tx, top + 44);
    ctx.fillStyle = "#6b7280";
    ctx.font = font(28);
    ctx.fillText(fit(ctx, s.detail, max), tx, top + 86);
  });
  y += sheet.samples.length * ROW;

  // Notas
  if (noteLines.length) {
    y += 30;
    roundRect(ctx, PAD, y, W - PAD * 2, 70 + noteLines.length * 42, 20);
    ctx.fillStyle = "#f9fafb";
    ctx.fill();
    ctx.fillStyle = "#374151";
    ctx.font = font(28, 600);
    ctx.fillText(sheet.notesLabel, PAD + 24, y + 46);
    ctx.font = font(30);
    noteLines.forEach((l, i) => ctx.fillText(l, PAD + 24, y + 92 + i * 42));
  }

  return new Promise((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error("No se pudo crear la imagen."))), "image/png"));
}

/**
 * Comparte la imagen (en el celular abre la hoja de compartir: WhatsApp, etc.). Donde no se puede compartir un
 * archivo (computadora), la descarga. Devuelve qué pasó.
 */
export async function shareOrDownload(blob: Blob, fileName: string, text: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], fileName, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return "downloaded";
}
