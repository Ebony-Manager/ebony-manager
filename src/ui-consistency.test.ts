import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guardia de consistencia de la interfaz (ver UI-RULES.md). Corre junto con
 * todas las pruebas (`npx vitest run`) y falla si alguien vuelve a escribir a
 * mano algo que ya tiene su componente compartido: así un recuadro de "no hay
 * nada", un campo de formulario o un título de bloque no pueden salir distintos
 * en una pantalla nueva.
 *
 * Si una regla estorba en un caso legítimo, se marca ESA línea con un
 * comentario `ui-allow: motivo` (hasta 3 líneas arriba). No se desactiva la regla.
 */

const SRC = join(__dirname);
const files: { path: string; lines: string[] }[] = [];
(function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push({ path: relative(SRC, full).replaceAll("\\", "/"), lines: readFileSync(full, "utf8").split("\n") });
  }
})(SRC);

const allowed = (lines: string[], i: number) => [i, i - 1, i - 2, i - 3].some((k) => k >= 0 && lines[k].includes("ui-allow:"));

function find(test: (line: string, path: string) => boolean): string[] {
  const out: string[] = [];
  for (const f of files) f.lines.forEach((line, i) => test(line, f.path) && !allowed(f.lines, i) && out.push(`${f.path}:${i + 1}`));
  return out;
}

const fix = (what: string, bad: string[]) => `${what}\n  ${bad.join("\n  ")}`;

describe("consistencia de la interfaz", () => {
  it("el vacío (\"todavía no hay…\") es siempre <EmptyState>, no un recuadro punteado a mano", () => {
    const bad = find((l, p) => p !== "components/shared/page-header.tsx" && l.includes("border-dashed") && l.includes("text-center"));
    expect(bad, fix("Usa <EmptyState> de @/components/shared/page-header (o marca `ui-allow: dropzone`/`ui-allow: foto` si es una zona de arrastre o un botón de agregar foto):", bad)).toEqual([]);
  });

  it("«cargando» es siempre <LoadingBlock> (barras grises con la forma del contenido), no un texto suelto", () => {
    const bad = find((l, p) => p !== "components/shared/loading-block.tsx" && /^\s*\{?t[a-z]*\("loading[a-z_]*"\)\}?\s*$|<(p|span|div)[^>]*>\s*\{t[a-z]*\("loading[a-z_]*"\)\}\s*<\/(p|span|div)>|<EmptyState[^>]*>\s*\{t[a-z]*\("loading[a-z_]*"\)\}/.test(l));
    expect(bad, fix("Usa <LoadingBlock variant=\"lines|cards|table\"> de @/components/shared/loading-block:", bad)).toEqual([]);
  });

  it("hay un solo <Field> (components/shared/field.tsx), no definiciones locales", () => {
    const bad = find((l, p) => p !== "components/shared/field.tsx" && /^\s*(export )?function Field\(/.test(l));
    expect(bad, fix("Importa Field de @/components/shared/field:", bad)).toEqual([]);
  });

  it("las fechas y horas usan <Input type=\"date\">, no un <input> crudo (se salen de su columna en el iPhone)", () => {
    const bad = find((l, p) => !p.startsWith("components/ui/") && /<input\b/.test(l) && /type="(date|time|month|week|datetime-local)"/.test(l));
    expect(bad, fix("Usa <Input> de @/components/ui/input:", bad)).toEqual([]);
  });

  it("los títulos de bloque de un formulario o ficha son <FormSection> (con su ícono)", () => {
    const bad = find((l, p) => p !== "app/(app)/cotizacion/[id]/client-view.tsx" && l.includes('<h3 className="text-sm font-semibold text-foreground">'));
    expect(bad, fix("Usa <FormSection icon title> de @/components/shared/form-section:", bad)).toEqual([]);
  });

  it("un concepto tiene un solo ícono: el del menú (Proyecto = Folder)", () => {
    const bad = find((l) => /\bFolderKanban\b/.test(l));
    expect(bad, fix("Proyecto usa el ícono Folder, como el menú principal:", bad)).toEqual([]);
  });

  it("no se usan confirm()/alert() del navegador (borrar es en dos toques: <ConfirmButton>)", () => {
    const bad = find((l) => /\bwindow\.(confirm|alert)\(/.test(l));
    expect(bad, fix("Usa <ConfirmButton> o useConfirm():", bad)).toEqual([]);
  });

  it("los campos son <Field> con asterisco en lo obligatorio: no se escribe «opcional» en los campos — la deuda existente no puede crecer", () => {
    // Deuda anotada al crear la guardia: pantallas por migrar. Si baja, bájala acá; si sube, la prueba falla.
    const BASELINE = 0;
    const bad = find((l) => /placeholder=\{[^}]*(optional|opcional)[^}]*\}|placeholder="[^"]*(opcional|Optional|optional)/.test(l));
    expect(bad.length, fix("Lo obligatorio lleva asterisco (<Field required>); lo opcional no se marca. Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("ningún texto de la app dice «(opcional)»: lo opcional no se marca", () => {
    const text = readFileSync(join(SRC, "lib/i18n.ts"), "utf8");
    const bad = text.split("\n").map((l, i) => `lib/i18n.ts:${i + 1}: ${l.trim()}`).filter((l) => /\((opcional|optional)\)/i.test(l));
    expect(bad, fix("Quita «(opcional)» del texto (UI-RULES §2). Líneas:", bad)).toEqual([]);
  });

  it("la validación es useFormErrors + <Field error>, no un mensaje rojo suelto al final — la deuda existente no puede crecer", () => {
    // Formularios que todavía usan setError(...) (el sistema viejo), por migrar tanda por tanda.
    const BASELINE_FILES = 0;
    const files = new Set(find((l, p) => p.startsWith("app/") && /\bsetError\(/.test(l)).map((x) => x.split(":")[0]));
    expect(files.size, fix("Usa useFormErrors (lib/ui/use-form-errors) y <Field error>. Archivos:", [...files])).toBeLessThanOrEqual(BASELINE_FILES);
  });

  it("los formularios en diálogo avisan antes de descartar cambios (useDiscardGuard) — la deuda existente no puede crecer", () => {
    const BASELINE = 0;
    const bad = find((l) => l.includes("onOpenChange={(o) => !o && onClose()}"));
    expect(bad.length, fix("Usa useDiscardGuard (components/shared/discard-guard); si el diálogo no tiene nada que escribir, marca `ui-allow: sin-campos`. Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("lo que se toca se marca al pasar el mouse con fondo gris (hover:bg-muted/40), no con borde azul", () => {
    const bad = find((l) => /hover:border-ring\b/.test(l));
    expect(bad, fix("Usa hover:bg-muted/40 para filas y tarjetas que se tocan (el borde azul es del foco y de lo elegido). Líneas:", bad)).toEqual([]);
  });

  it("las columnas de un tablero por etapas son <BoardColumn> (raya de color arriba, ícono, nombre y cantidad), no una a mano", () => {
    const bad = find((l, p) => p !== "components/shared/board-column.tsx" && /border-t-\[3px\]|borderTopColor/.test(l));
    expect(bad, fix("Usa <BoardColumn> de @/components/shared/board-column. Líneas:", bad)).toEqual([]);
  });

  it("colores: del tema (bg-primary, text-muted-foreground…), no de la paleta de Tailwind — la deuda existente no puede crecer", () => {
    // Deuda anotada al crear la guardia. Si baja, bájala acá; si sube, la prueba falla.
    // (Los #hex de logos de marca, correos, PDF y el visor 3D son legítimos: no se revisan.)
    const BASELINE = 0;
    const palette = find((l) => /\b(bg|text|border|ring|fill|stroke)-(red|blue|green|amber|yellow|gray|slate|zinc|neutral|emerald|orange|rose|sky|indigo|purple|pink)-\d{2,3}\b/.test(l));
    expect(palette.length, fix("Hay más colores de paleta Tailwind que antes: usa tokens del tema. Líneas:", palette)).toBeLessThanOrEqual(BASELINE);
  });

  // ── Conceptos (UI-RULES §«Cada concepto, una pieza», 11 dic). Cada prueba guarda la deuda de hoy como tope:
  //    lo que ya está se arregla por tandas con Carlos; lo nuevo no puede sumar casos.

  it("una fecha límite (para cuándo, entrega, devolución) se muestra con DueDate / OverdueBadge (components/shared/due-date), no como texto", () => {
    const BASELINE = 0;
    const bad = find((l, p) => p !== "components/shared/due-date.tsx" && /formatDateCompact\([^)]*\b(dueDate|dueOn|deliveryDate|returnBy|deadline)\b/.test(l));
    expect(bad.length, fix("Fecha límite: usa <DueDate> / <OverdueBadge> de @/components/shared/due-date («11-Dic-26 · en 3 días», «Se entrega hoy», «Atrasada · 2 días», con gender y verb). Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("quitar algo de un formulario (una fila, una selección) es una X, no la palabra «Quitar»", () => {
    const BASELINE = 0;
    const bad = find((l) => /^\s*\{[a-z]+\("remove[a-z_]*"\)\}\s*$/.test(l));
    expect(bad.length, fix("Usa una X roja chica (como «Contacto 1» en Directorio) con aria-label; borrar algo guardado es <ConfirmButton>. Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("un estado o aviso en cápsula es <StatusBadge>, no un fondo de color hecho a mano", () => {
    const BASELINE = 0;
    const bad = find(
      (l, p) =>
        !p.startsWith("components/ui/") &&
        p !== "components/shared/status-badge.tsx" &&
        /<span[^>]*className="[^"]*\brounded(-md|-full|-lg)?\b[^"]*\bbg-(success|warning|destructive|info|primary)\/(5|10|15|20)\b[^"]*\btext-(success|warning|destructive|info|primary)\b/.test(l),
    );
    expect(bad.length, fix("Usa <StatusBadge status=…> (con su ícono y tono de lib/ui/status). Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("las fechas de pantalla salen de formatDateCompact / formatDateTimeCompact, no de toLocaleDateString", () => {
    const BASELINE = 0;
    const bad = find((l, p) => p.startsWith("app/") && /toLocale(Date)?String\(\s*(lang|quote\.lang|"es|"en)[^)]*\{[^}]*(day|month|weekday)/.test(l) || (p.startsWith("app/") && /\.toLocaleDateString\(/.test(l) && !l.includes("en-CA")));
    expect(bad.length, fix("Una fecha se ve igual en toda la app («6-Nov-26»): usa formatDateCompact de lib/planilla/format. Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("los textos no usan «(s)» para el plural: van dos textos, uno para 1 y otro para varios", () => {
    const BASELINE = 0;
    const text = readFileSync(join(SRC, "lib/i18n.ts"), "utf8").split("\n");
    const bad = text.map((l, i) => (/es: "[^"]*\w\((s|es)\)/.test(l) ? `lib/i18n.ts:${i + 1}` : null)).filter(Boolean) as string[];
    expect(bad.length, fix("Pon dos textos (x_1 y x_n) en lib/i18n.ts. Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("lo atrasado se dice siempre igual: «Atrasado / Atrasada · n días», con concordancia (no «Vencido», «Vencida» ni «n días tarde»)", () => {
    const BASELINE = 0;
    const text = readFileSync(join(SRC, "lib/i18n.ts"), "utf8").split("\n");
    const bad = text.map((l, i) => (/es: "[^"]*(\b[Vv]encid[oa]s?\b|d[ií]as? tarde)/.test(l) ? `lib/i18n.ts:${i + 1}` : null)).filter(Boolean) as string[];
    expect(bad.length, fix("Usa «Atrasado · n días» (OverdueBadge). Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });
  const screen = (p: string) => /^(app|components)\/.*\.tsx$/.test(p);

  it("una persona se ve con <PersonAvatar> (foto redonda o su inicial), no con un círculo hecho a mano", () => {
    const BASELINE = 0;
    const bad = find((l, p) => screen(p) && p !== "components/shared/person-avatar.tsx" && ((l.includes("<img") && l.includes("rounded-full")) || /\b(name|display|nombre)\w*\??\.?\[0\]\??\.toUpperCase\(\)/i.test(l)));
    expect(bad.length, fix("Usa <PersonAvatar name photoUrl size> de @/components/shared/person-avatar. Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("el dinero sale de formatCents / formatMoney («$1,703.23»), no se arma a mano con «$»", () => {
    const BASELINE = 0;
    const bad = find((l, p) => screen(p) && /`\$\$\{|["'`]\$["'`]\s*\+|minimumFractionDigits/.test(l));
    expect(bad.length, fix("Usa formatCents (lib/planilla/payroll-period) o formatMoney (lib/cotizador/pricing). Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("un documento de Drive se abre con <DriveFileLink> / <DriveFiles>, no con un enlace a drive.google.com armado a mano", () => {
    const BASELINE = 0;
    const bad = find((l, p) => screen(p) && p !== "components/shared/drive-files.tsx" && l.includes("drive.google.com"));
    expect(bad.length, fix("Usa <DriveFileLink> (se abre dentro de la app, con «cerrar»). Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  it("el botón de agregar del título (un «+») lleva ADD_BUTTON_CLASS + AddLabel: en el teléfono es un «+» redondo", () => {
    const BASELINE = 0;
    const bad: string[] = [];
    for (const f of files.filter((f) => screen(f.path))) {
      f.lines.forEach((line, i) => {
        if (!line.includes("<Plus")) return;
        const b = [i - 1, i - 2, i - 3].find((k) => k >= 0 && f.lines[k].includes("<Button"));
        if (b === undefined || f.lines[b].includes("ADD_BUTTON_CLASS") || allowed(f.lines, b)) return;
        const above = f.lines.slice(Math.max(0, b - 14), b).join("\n");
        if (above.includes("action={") && f.lines.slice(Math.max(0, b - 25), b).join("\n").includes("<PageHeader")) bad.push(`${f.path}:${b + 1}`);
      });
    }
    expect(bad.length, fix("Pon className={ADD_BUTTON_CLASS} y el texto en <AddLabel> (components/shared/page-header). Líneas:", bad)).toBeLessThanOrEqual(BASELINE);
  });

  // Historial (tarjeta que abre y cierra tocando la cabecera) no tiene un patrón fiable en el código: se revisa a mano al barrer.
});
