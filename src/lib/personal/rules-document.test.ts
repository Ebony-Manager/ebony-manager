import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { buildRulesDocument, fullRules } from "./rules-document";

describe("reglamento completo", () => {
  it("el del contratista no lo trata como empleado", () => {
    expect(JSON.stringify(fullRules("contractor"))).not.toMatch(/salario|empleo|uniforme|camiseta|ponch|jornada|horas extra|indrive|\$|undefined|null/i);
  });

  it("se arman los dos, en pocas hojas", async () => {
    for (const [kind, max] of [["employee", 2], ["contractor", 2]] as const) {
      const pdf = await buildRulesDocument({ kind, version: "Borrador para revisar · 31 de diciembre de 2026" });
      // Para verlos: RULES_OUT=carpeta npx vitest run rules-document
      if (process.env.RULES_OUT) {
        mkdirSync(process.env.RULES_OUT, { recursive: true });
        writeFileSync(`${process.env.RULES_OUT}/Reglamento ${kind === "employee" ? "empleados" : "contratistas"} - borrador.pdf`, pdf);
      }
      expect((await PDFDocument.load(pdf)).getPageCount()).toBeLessThanOrEqual(max);
    }
  });
});
