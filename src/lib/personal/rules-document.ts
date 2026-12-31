import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

import { WORDMARK_PATH } from "@/components/brand/ebony-logo";
import { safe } from "@/lib/personal/documents-pdf";
import type { WorkKind } from "@/lib/personal/rules";

/**
 * El reglamento COMPLETO en PDF, uno para empleados y otro para contratistas: junta «Reglas y Políticas» y «Política de
 * horarios, asistencia, proyectos e InDrive». En pantalla (/registro) sale el resumen, de rules.ts.
 * BORRADOR: falta que el equipo apruebe el texto; todavía no lo usa el registro.
 */
interface Section {
  title: string;
  points: (string | { text: string; items: string[] })[];
}

const EMPLOYEE: Section[] = [
  {
    title: "Horario",
    points: [
      { text: "Horario regular del taller:", items: ["Lunes a viernes: 7:30 a.m. a 5:00 p.m.", "Sábado: 8:00 a.m. a 1:30 p.m."] },
      "Debes cumplir con el horario de trabajo establecido.",
      "En instalaciones y proyectos aplica el mismo horario. Llega temprano y listo para trabajar.",
      "El almuerzo es de 12:00 p.m. a 1:00 p.m. En ocasiones se te puede pedir que lo tomes a otra hora, si hay algo importante que atender.",
      "Si vas a faltar o llegar tarde, avísale con anticipación a tu supervisor.",
      "Las tardanzas y las ausencias se descuentan de tu pago.",
    ],
  },
  {
    title: "Asistencia: ponchar entrada y salida",
    points: [
      "Debes ponchar tu entrada y tu salida todos los días.",
      { text: "Entrada: poncha solo cuando estés listo para trabajar. Es decir, cuando ya:", items: ["llegaste al taller,", "guardaste tus pertenencias,", "te cambiaste de ropa, si te toca, y", "estás preparado para empezar."] },
      "Salida: poncha al terminar tus labores, antes de cambiarte de ropa o irte.",
      "En el taller se poncha en el reloj de asistencia.",
      "En instalaciones y proyectos se poncha con la aplicación de la empresa, en tu celular. Tu jornada cuenta desde la hora que ponchas al llegar, cuando ya estás en el proyecto y listo para trabajar.",
    ],
  },
  {
    title: "Horas extra",
    points: [
      "El sistema de asistencia toma en cuenta solo el horario regular.",
      "Todo trabajo fuera de ese horario necesita autorización antes, con el formulario de horas extra en papel.",
      "Las horas extra se reconocen y se pagan solo si fueron autorizadas y registradas en ese formulario. Sin autorización aprobada, no se pagan como tiempo adicional.",
    ],
  },
  {
    title: "Proyectos que siguen al día siguiente",
    points: [
      "Si el proyecto continúa al día siguiente, al terminar la jornada te vas directo a tu casa. No hace falta volver al taller ni a la oficina.",
      { text: "Para volver necesitas autorización antes, y solo se da por necesidad del trabajo:", items: ["entregar o retirar herramientas,", "entregar o retirar materiales, o", "instrucciones específicas de tu supervisor."] },
      "Si vuelves sin autorización, ese traslado no cuenta como tiempo de trabajo y la empresa no paga el InDrive.",
    ],
  },
  {
    title: "InDrive y transporte",
    points: [
      {
        text: "El InDrive debe estar autorizado antes de pedirlo. Se aprueba solo por una necesidad real del trabajo:",
        items: ["transporte de herramientas,", "transporte de materiales,", "gestiones requeridas en el taller,", "instrucciones de tu supervisor, o", "proyectos en zonas lejanas o de difícil acceso en transporte regular (por ejemplo, Santa María)."],
      },
      "Si dos o más personas van al mismo proyecto y la empresa ya coordinó un transporte, todos deben usar ese.",
      "Si llegas tarde y pierdes el transporte coordinado, el InDrive para llegar al proyecto lo pagas tú.",
    ],
  },
  {
    title: "Seguridad e incidentes",
    points: [
      "Informa de inmediato a tu supervisor cualquier accidente o condición de trabajo insegura.",
      "Comunica cualquier incidente o percance, en el armado en el taller o en la instalación donde el cliente. Nunca calles un incidente.",
    ],
  },
  {
    title: "Comunicación",
    points: [
      "Participa activamente en la comunicación interna de la empresa.",
      "Durante las instalaciones, reporta tu avance a las 12:00 p.m. y a las 4:00 p.m. en el grupo de WhatsApp de Instalaciones.",
    ],
  },
  {
    title: "Conducta y presentación",
    points: [
      "Trata siempre con respeto y profesionalismo a tus compañeros y superiores.",
      "No se permite el acoso, la discriminación ni ningún comportamiento ofensivo.",
      "No se permite consumir alcohol, drogas ni tabaco en el taller ni donde el cliente.",
      "El uniforme (camiseta de la empresa) es obligatorio durante todas las horas de trabajo.",
      "No se permite usar joyas, piercings ni otros accesorios, ni en el taller ni en las instalaciones.",
    ],
  },
  {
    title: "Herramientas y equipos",
    points: [
      "Procura tener completas las herramientas de tu caja. Si alguna se daña o se agota, pide el reemplazo lo antes posible.",
      "Si te prestan una herramienta, firma al recibirla y firma otra vez al devolverla.",
      "Usa todas las herramientas y equipos de forma adecuada y con cuidado.",
      "Reporta de inmediato cualquier daño o mal funcionamiento.",
    ],
  },
  {
    title: "Recursos y confidencialidad",
    points: [
      "Usa los recursos de la empresa de manera eficiente y responsable.",
      "Si dañas una herramienta o causas cualquier otro daño por negligencia o a propósito, se podrán aplicar descuentos en tu salario.",
      "Mantén en confidencialidad la información de la empresa y de los clientes.",
    ],
  },
  {
    title: "Si no se cumplen estas reglas",
    points: ["El incumplimiento puede traer medidas disciplinarias, según la gravedad: advertencias, descuentos y la terminación del empleo."],
  },
];

const byTitle = (title: string) => EMPLOYEE.find((s) => s.title === title)!;

// El contratista no lleva horario, ponchada, horas extra ni uniforme: no es empleado. InDrive tampoco va (Carlos, 31 dic).
// Pagos, calidad y transporte vienen de la «Tabla de costos» impresa; los precios NO se ponen aquí: solo van en papel.
const CONTRACTOR: Section[] = [
  {
    title: "Pagos y cobros",
    points: [
      "Los pagos se hacen los días 1 y 16 de cada mes, según el avance del proyecto en fábrica o en instalación.",
      "Entrega tu hoja de cuentas a contabilidad 2 días antes del día de pago. Si la entregas tarde, el pago también sale tarde: 2 días después de entregarla.",
      "Tu tabla de precios te la entrega la oficina impresa.",
    ],
  },
  {
    title: "Entrega y control de calidad",
    points: [
      "Si eres ebanista, eres responsable de entregar el mobiliario completo y con todo instalado, incluidos sus accesorios y herrajes. No incluye instalar las luces: eso lo hace el eléctrico.",
      "Armado: no se paga completo hasta tener el recibido y visto bueno de Control de Calidad.",
      "Instalación: no se paga completa hasta tener el recibido y visto bueno de Control de Calidad y del cliente final.",
      "Los reprocesos que causes se te descuentan, según lo establecido por Ebony.",
    ],
  },
  {
    title: "Instalaciones y transporte",
    points: [
      "Cumple el horario de cada proyecto.",
      "Ebony envía el material y las herramientas al proyecto para empezar la instalación.",
      "Tu transporte para ir y volver de los proyectos va por tu cuenta, también los viajes adicionales.",
    ],
  },
  {
    title: "Seguridad e incidentes",
    points: ["Informa de inmediato a la empresa cualquier accidente o condición de trabajo insegura.", byTitle("Seguridad e incidentes").points[1]],
  },
  { title: "Comunicación", points: [byTitle("Comunicación").points[1]] },
  {
    title: "Conducta",
    points: ["Trata siempre con respeto y profesionalismo a compañeros, supervisores y clientes.", ...byTitle("Conducta y presentación").points.filter((p) => !String(p).includes("uniforme")).slice(1)],
  },
  { title: "Herramientas y equipos", points: byTitle("Herramientas y equipos").points },
  {
    title: "Recursos y confidencialidad",
    points: [
      "Usa los materiales y recursos de la empresa de manera eficiente y responsable.",
      "Si dañas una herramienta o causas cualquier otro daño por negligencia o a propósito, se podrá descontar de tu pago.",
      "Mantén en confidencialidad la información de la empresa y de los clientes.",
    ],
  },
  { title: "Si no se cumplen estas reglas", points: ["El incumplimiento puede traer, según la gravedad: advertencias, descuentos y el fin del acuerdo."] },
];

export const fullRules = (kind: WorkKind): Section[] => (kind === "employee" ? EMPLOYEE : CONTRACTOR);

const W = 612; // carta, en puntos
const H = 792;
const M = 42;
const LEAD = 2.7; // aire entre renglones
const INK = rgb(0.1, 0.1, 0.1);
const SOFT = rgb(0.42, 0.42, 0.42);
const LINE = rgb(0.82, 0.8, 0.77);

export async function buildRulesDocument(p: { kind: WorkKind; version: string; signed?: { name: string; idNumber: string; date: string; signature: Uint8Array } }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Reglamento para ${p.kind === "employee" ? "empleados" : "contratistas"}`);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  const lines = (text: string, size: number, font: PDFFont, width: number) => {
    const out: string[] = [];
    let line = "";
    for (const word of safe(text, font).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(next, size) > width) {
        out.push(line);
        line = word;
      } else line = next;
    }
    return line ? [...out, line] : out;
  };
  const room = (h: number) => {
    if (y - h >= M + 4) return;
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const write = (text: string, x: number, size: number, font: PDFFont, color = INK, bullet?: string) => {
    lines(text, size, font, W - M - x).forEach((l, i) => {
      room(size + LEAD);
      if (bullet && i === 0) page.drawText(bullet, { x: x - 12, y: y - size, size, font, color: SOFT });
      page.drawText(l, { x, y: y - size, size, font, color });
      y -= size + LEAD;
    });
  };

  const parts = (point: Section["points"][number]) => (typeof point === "string" ? { text: point, items: [] } : point);
  const height = (point: Section["points"][number]) => (lines(parts(point).text, 10, regular, W - 2 * M - 14).length + parts(point).items.length) * (10 + LEAD);

  // El arte del logo arranca en (235, 514) dentro de su propio lienzo.
  const k = 26 / 208;
  page.drawSvgPath(WORDMARK_PATH, { x: M - 235 * k, y: y + 514 * k, scale: k, color: INK });
  y -= 32;
  write(p.kind === "employee" ? "Reglamento para empleados" : "Reglamento para contratistas", M, 22, bold);
  y -= 3;
  write(p.version, M, 10, regular, SOFT);
  y -= 6;

  fullRules(p.kind).forEach((s, i) => {
    // El título pasa de hoja junto con su primera regla, y la firma nunca va sola: el último tema pasa con ella.
    room(i === fullRules(p.kind).length - 1 ? 170 : 26 + height(s.points[0]));
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: LINE });
    y -= 8;
    write(`${i + 1}. ${s.title}`, M, 12, bold);
    y -= 3;
    for (const point of s.points) {
      const { text, items } = parts(point);
      room(height(point)); // una lista no se parte entre hojas
      write(text, M + 14, 10, regular, INK, "•");
      for (const item of items) write(item, M + 32, 10, regular, INK, "–");
      y -= 1;
    }
    y -= 4;
  });

  room(110);
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: LINE });
  y -= 14;
  write("Leí el reglamento, lo entendí y me comprometo a cumplirlo.", M, 11, bold);
  if (p.signed) {
    const img = await doc.embedPng(p.signed.signature);
    const scale = Math.min(220 / img.width, 46 / img.height);
    page.drawImage(img, { x: M, y: y - 6 - img.height * scale, width: img.width * scale, height: img.height * scale });
  }
  y -= 50;
  page.drawLine({ start: { x: M, y }, end: { x: M + 220, y }, thickness: 0.7, color: SOFT });
  y -= 6;
  write(p.signed ? p.signed.name : "Nombre y firma", M, 10, p.signed ? bold : regular, p.signed ? INK : SOFT);
  write(p.signed ? `Documento: ${p.signed.idNumber} · Firmado el ${p.signed.date}` : "Documento y fecha", M, 10, regular, SOFT);

  const pages = doc.getPages();
  pages.forEach((pg, i) => pg.drawText(`Ebony Custom Woodwork · Página ${i + 1} de ${pages.length}`, { x: M, y: 30, size: 8.5, font: regular, color: SOFT }));
  return doc.save();
}
