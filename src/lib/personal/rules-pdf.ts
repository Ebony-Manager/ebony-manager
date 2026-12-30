import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

import { safe } from "@/lib/personal/documents-pdf";
import { RULES_VERSION, rulesFor, type WorkKind } from "@/lib/personal/rules";

const W = 612; // carta, en puntos
const H = 792;
const M = 40;
const INK = rgb(0.1, 0.1, 0.1);
const SOFT = rgb(0.4, 0.4, 0.4);

/** El reglamento firmado: el texto completo tal como lo leyó, quién, cuándo y su firma. Es la constancia de su ficha. */
export async function buildRulesPdf(p: { kind: WorkKind; lang: "es" | "en"; name: string; idNumber: string; signedAt: Date; signature: Uint8Array }): Promise<Uint8Array> {
  const es = p.lang === "es";
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const signature = await doc.embedPng(p.signature);
  let page = doc.addPage([W, H]);
  let y = H - M;

  const room = (h: number) => {
    if (y - h < M) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };
  const write = (text: string, size: number, font: PDFFont, { x = M, color = INK, gap = 4 } = {}) => {
    let line = "";
    const flush = () => {
      room(size + gap);
      page.drawText(line, { x, y: y - size, size, font, color });
      y -= size + gap;
    };
    for (const word of safe(text, font).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(next, size) > W - M - x) {
        flush();
        line = word;
      } else line = next;
    }
    if (line) flush();
  };

  const date = new Intl.DateTimeFormat(es ? "es-PA" : "en-US", { dateStyle: "long", timeStyle: "short", timeZone: "America/Panama" }).format(p.signedAt).replace(/\s/g, " ");
  write(es ? "Reglamento de Ebony Custom Woodwork" : "Ebony Custom Woodwork rules", 18, bold, { gap: 6 });
  write(
    `${es ? (p.kind === "employee" ? "Empleados" : "Contratistas") : p.kind === "employee" ? "Employees" : "Contractors"} · ${es ? "Versión" : "Version"} ${RULES_VERSION.number} (${RULES_VERSION.date})`,
    10,
    regular,
    { color: SOFT }
  );
  y -= 8;
  rulesFor(p.kind).forEach((topic, i) => {
    room(48);
    y -= 6;
    write(`${i + 1}. ${topic.title[p.lang]}`, 12, bold);
    for (const point of topic.points) write(`•  ${point[p.lang]}`, 10, regular, { x: M + 12, gap: 2 });
  });

  room(145);
  y -= 16;
  write(es ? "Leí el reglamento, lo entendí y me comprometo a cumplirlo." : "I have read and understood the rules and agree to follow them.", 11, bold, { gap: 10 });
  const scale = Math.min(220 / signature.width, 50 / signature.height);
  y -= signature.height * scale;
  page.drawImage(signature, { x: M, y, width: signature.width * scale, height: signature.height * scale });
  y -= 4;
  page.drawLine({ start: { x: M, y }, end: { x: M + 220, y }, thickness: 0.7, color: SOFT });
  y -= 4;
  write(p.name, 11, bold);
  write(`${es ? "Documento" : "ID"}: ${p.idNumber}`, 10, regular, { color: SOFT });
  write(`${es ? "Firmado el" : "Signed on"} ${date}`, 10, regular, { color: SOFT });
  return doc.save();
}
