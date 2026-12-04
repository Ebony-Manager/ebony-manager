// Las piezas de los correos de avisos, con el lenguaje visual de la app: el
// cuadrito de color con el ícono del módulo, la cápsula de estado (ícono + tono,
// como <StatusBadge>), la persona con su foto o su inicial (como <PersonAvatar>),
// la tarjeta de datos con sus íconos y las listas (ítems, muestras con su color).
// Todo en tablas y estilos en línea: así se ve igual en Gmail, Outlook y el celular.
// Los íconos son PNG servidos por /email/icon (los correos no muestran SVG).

import { EMAIL_LOGO_URL } from "./branded";

export type Tone = "ok" | "warn" | "error" | "info" | "muted";

/** Los tonos del tema (globals.css, modo claro) en hex: los correos no entienden oklch. */
export const TONE_HEX: Record<Tone, string> = {
  ok: "2c965d",
  warn: "d6810c",
  error: "ef4444",
  info: "0b72f9",
  muted: "62627a",
};

const C = {
  page: "#f4f4f6",
  card: "#ffffff",
  ink: "#0d0d12",
  text: "#3b3b48",
  muted: "#62627a",
  faint: "#9a9aab",
  line: "#e2e2ee",
  soft: "#f7f7fb",
};

const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface Person {
  name: string;
  /** Foto (URL pública o firmada). Sin foto: su inicial, como en la app. */
  photo?: string | null;
  /** Debajo del nombre: «Envió la orden», «Diseñadora»… */
  caption?: string | null;
}

export interface Fact {
  icon: string;
  label: string;
  value: string;
}

export interface ListRow {
  text: string;
  sub?: string | null;
  /** Color de la muestra (#hex) o del ítem: un circulito. */
  swatch?: string | null;
  /** Cápsula a la derecha. */
  badge?: { label: string; tone: Tone; icon: string } | null;
}

export interface EmailModel {
  /** Módulo (línea chica arriba del título). */
  kicker: string;
  title: string;
  /** El asunto (sin el emoji): si falta, el título y el proyecto. */
  subject?: string;
  /** El emoji del asunto, si no es el de su tipo (ej. la orden aprobada ✅ o devuelta ⚠️). */
  emoji?: string;
  /** Ícono grande del aviso, en su cuadrito de color. */
  icon: { name: string; tone: Tone };
  /** La cápsula de estado (como en la app). */
  status?: { label: string; tone: Tone; icon: string } | null;
  /** Una línea que dice qué pasó. */
  lead?: string | null;
  /** Quién lo hizo. */
  by?: (Person & { label: string }) | null;
  /** Nota destacada (la corrección pedida, el error de la conexión). */
  note?: { text: string; tone: Tone; by?: Person | null; label?: string } | null;
  /** Tarjeta de datos (proyecto, cliente, ubicación…). */
  cardTitle?: { icon: string; text: string; /** Título de la tarjeta (por defecto «Proyecto»). */ label?: string } | null;
  facts?: Fact[];
  list?: { title: string; icon: string; rows: ListRow[]; more?: number } | null;
  people?: { title: string; list: Person[] } | null;
  button: { href: string; label: string };
  footnote: string;
}

export function iconUrl(site: string, name: string, tone: Tone | string, chip = false) {
  const hex = (TONE_HEX as Record<string, string>)[tone] ?? tone.replace("#", "");
  return `${site}/email/icon/${name}-${hex}${chip ? "-chip" : ""}.png`;
}

function img(src: string, size: number, alt = "", radius = 0) {
  return `<img src="${esc(src)}" width="${size}" height="${size}" alt="${esc(alt)}" style="display:block;border:0;outline:none;${radius ? `border-radius:${radius}px;` : ""}">`;
}

/** La cápsula de estado: fondo suave del tono, su ícono y el texto (como <StatusBadge>). */
export function pill(site: string, p: { label: string; tone: Tone; icon: string }) {
  const hex = TONE_HEX[p.tone];
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-table;border-collapse:separate;"><tr><td style="background:#${hex}1a;border:1px solid #${hex}40;border-radius:999px;padding:3px 10px 3px 8px;white-space:nowrap;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:5px;vertical-align:middle;">${img(iconUrl(site, p.icon, p.tone), 13)}</td><td style="font-family:${FONT};font-size:12px;font-weight:600;color:#${hex};vertical-align:middle;line-height:16px;">${esc(p.label)}</td></tr></table>
</td></tr></table>`;
}

/** La persona: su foto redonda o su inicial en azul sobre azul clarito (como <PersonAvatar>). */
export function avatar(p: Person, size = 36) {
  if (p.photo) return img(p.photo, size, p.name, size / 2);
  const initial = esc(p.name.trim().charAt(0).toUpperCase() || "?");
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="${size}" height="${size}" align="center" valign="middle" style="width:${size}px;height:${size}px;border-radius:${size / 2}px;background:#dbe8fe;color:#0b72f9;font-family:${FONT};font-size:${Math.round(size * 0.42)}px;font-weight:700;line-height:${size}px;">${initial}</td></tr></table>`;
}

function personRow(p: Person, label?: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:10px;">${avatar(p)}</td>
<td style="vertical-align:middle;font-family:${FONT};">
${label ? `<div style="font-size:11px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:${C.faint};">${esc(label)}</div>` : ""}
<div style="font-size:14px;font-weight:600;color:${C.ink};">${esc(p.name)}</div>
${p.caption ? `<div style="font-size:12px;color:${C.muted};">${esc(p.caption)}</div>` : ""}
</td></tr></table>`;
}

function section(title: string, icon: string | null, site: string, inner: string) {
  return `<tr><td style="padding:18px 28px 0 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:12px;border-collapse:separate;">
<tr><td style="padding:12px 16px 4px 16px;font-family:${FONT};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
${icon ? `<td style="padding-right:7px;vertical-align:middle;">${img(iconUrl(site, icon, "muted"), 15)}</td>` : ""}
<td style="vertical-align:middle;font-size:12px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:${C.muted};">${esc(title)}</td>
</tr></table></td></tr>
<tr><td style="padding:4px 16px 12px 16px;">${inner}</td></tr>
</table></td></tr>`;
}

export function renderEmail(site: string, m: EmailModel): string {
  const rows: string[] = [];

  // Encabezado: logo.
  rows.push(`<tr><td style="padding:24px 28px 0 28px;"><img src="${EMAIL_LOGO_URL}" width="104" height="28" alt="Ebony" style="display:block;border:0;"></td></tr>`);

  // El aviso: cuadrito con el ícono, módulo, título y la cápsula.
  rows.push(`<tr><td style="padding:22px 28px 0 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td width="56" style="width:56px;vertical-align:top;padding-right:14px;">${img(iconUrl(site, m.icon.name, m.icon.tone, true), 48, "", 12)}</td>
<td style="vertical-align:top;font-family:${FONT};">
<div style="font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:${C.muted};padding-top:2px;">${esc(m.kicker)}</div>
<div style="font-size:20px;font-weight:700;line-height:1.25;color:${C.ink};padding:2px 0 8px 0;">${esc(m.title)}</div>
${m.status ? pill(site, m.status) : ""}
</td></tr></table></td></tr>`);

  if (m.lead) rows.push(`<tr><td style="padding:16px 28px 0 28px;font-family:${FONT};font-size:15px;line-height:1.55;color:${C.text};">${esc(m.lead)}</td></tr>`);

  if (m.by) rows.push(`<tr><td style="padding:16px 28px 0 28px;">${personRow(m.by, m.by.label)}</td></tr>`);

  if (m.note) {
    const hex = TONE_HEX[m.note.tone];
    rows.push(`<tr><td style="padding:16px 28px 0 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr><td style="background:#${hex}12;border-left:3px solid #${hex};border-radius:8px;padding:12px 14px;font-family:${FONT};">
${m.note.label ? `<div style="font-size:11px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:#${hex};padding-bottom:4px;">${esc(m.note.label)}</div>` : ""}
<div style="font-size:14px;line-height:1.5;color:${C.ink};">${esc(m.note.text)}</div>
${m.note.by ? `<div style="padding-top:10px;">${personRow({ ...m.note.by })}</div>` : ""}
</td></tr></table></td></tr>`);
  }

  if (m.facts?.length || m.cardTitle) {
    const facts = (m.facts ?? [])
      .map(
        (f) => `<tr>
<td width="22" style="width:22px;padding:5px 8px 5px 0;vertical-align:top;">${img(iconUrl(site, f.icon, "muted"), 15)}</td>
<td style="padding:5px 10px 5px 0;vertical-align:top;font-family:${FONT};font-size:13px;color:${C.muted};white-space:nowrap;">${esc(f.label)}</td>
<td style="padding:5px 0;vertical-align:top;font-family:${FONT};font-size:13px;font-weight:600;color:${C.ink};">${esc(f.value)}</td></tr>`,
      )
      .join("");
    const head = m.cardTitle ? `<div style="font-family:${FONT};font-size:16px;font-weight:700;color:${C.ink};padding:2px 0 6px 0;">${esc(m.cardTitle.text)}</div>` : "";
    rows.push(section(m.cardTitle?.label ?? "Proyecto", m.cardTitle?.icon ?? "folder", site, `${head}<table role="presentation" cellpadding="0" cellspacing="0" width="100%">${facts}</table>`));
  }

  if (m.list?.rows.length) {
    const items = m.list.rows
      .map(
        (r, i) => `<tr>
<td width="20" style="width:20px;padding:8px 10px 8px 0;vertical-align:middle;${i ? `border-top:1px solid ${C.line};` : ""}">${
          r.swatch
            ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="16" height="16" style="width:16px;height:16px;border-radius:8px;background:${esc(r.swatch)};border:1px solid ${C.line};"></td></tr></table>`
            : `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="7" height="7" style="width:7px;height:7px;border-radius:4px;background:${C.faint};"></td></tr></table>`
        }</td>
<td style="padding:8px 0;vertical-align:middle;font-family:${FONT};${i ? `border-top:1px solid ${C.line};` : ""}">
<div style="font-size:14px;font-weight:600;color:${C.ink};">${esc(r.text)}</div>
${r.sub ? `<div style="font-size:12px;color:${C.muted};">${esc(r.sub)}</div>` : ""}</td>
<td align="right" style="padding:8px 0 8px 8px;vertical-align:middle;${i ? `border-top:1px solid ${C.line};` : ""}">${r.badge ? pill(site, r.badge) : ""}</td></tr>`,
      )
      .join("");
    const more = m.list.more ? `<div style="font-family:${FONT};font-size:12px;color:${C.muted};padding-top:4px;">y ${m.list.more} más</div>` : "";
    rows.push(section(m.list.title, m.list.icon, site, `<table role="presentation" cellpadding="0" cellspacing="0" width="100%">${items}</table>${more}`));
  }

  if (m.people?.list.length) {
    const ppl = m.people.list.map((p) => `<tr><td style="padding:5px 0;">${personRow(p)}</td></tr>`).join("");
    rows.push(section(m.people.title, "palette", site, `<table role="presentation" cellpadding="0" cellspacing="0">${ppl}</table>`));
  }

  rows.push(`<tr><td style="padding:22px 28px 0 28px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:${C.ink};">
<a href="${esc(m.button.href)}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${esc(m.button.label)} &rarr;</a>
</td></tr></table></td></tr>`);

  rows.push(`<tr><td style="padding:24px 28px 26px 28px;">
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.faint};border-top:1px solid ${C.line};padding-top:14px;">Ebony Custom Woodwork · Panamá<br>${esc(m.footnote)}</p></td></tr>`);

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(m.title)}</title></head>
<body style="margin:0;padding:0;background:${C.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${C.card};border-radius:16px;overflow:hidden;border-collapse:separate;">
${rows.join("\n")}
</table></td></tr></table></body></html>`;
}
