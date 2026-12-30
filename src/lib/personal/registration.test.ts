import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";

import { EMPTY_REGISTRATION, readRegistration, registrationProblems, registrationRow, type RegistrationForm } from "./registration";
import { rulesFor } from "./rules";
import { buildRulesPdf } from "./rules-pdf";

const TODAY = "2026-12-30";
const good: RegistrationForm = {
  ...EMPTY_REGISTRATION,
  kind: "employee", firstName: "ana  MARÍA", lastName: "de la cruz", birthDate: "1995-04-02", phone: "60001234", email: " Ana@Mail.com ",
  address: "Vía España, casa 4", shirtSize: "M", idNumber: "8-123-4567", bankName: "Banco General", bankAccountType: "ahorro",
  bankAccountNumber: "0400001234567", emergencyName: "luis cruz", emergencyPhone: "6000-0000", emergencyRelation: "Papá",
};

describe("registro de personal", () => {
  it("vacío: marca todo lo obligatorio; completo: nada", () => {
    expect(registrationProblems(EMPTY_REGISTRATION, TODAY)).toEqual(expect.arrayContaining(["kind", "firstName", "phone", "idNumber", "bankName", "emergencyRelation"]));
    expect(registrationProblems(good, TODAY)).toEqual([]);
  });

  it("cédula sin guiones, menor de edad laboral y otro banco sin nombre no pasan", () => {
    expect(registrationProblems({ ...good, idNumber: "81234567" }, TODAY)).toEqual(["idNumber"]);
    expect(registrationProblems({ ...good, idType: "pasaporte", idNumber: "AX123456" }, TODAY)).toEqual([]);
    expect(registrationProblems({ ...good, birthDate: "2015-01-01" }, TODAY)).toEqual(["birthDate"]);
    expect(registrationProblems({ ...good, bankName: "otro" }, TODAY)).toEqual(["bankOther"]);
  });

  it("guarda con el formato de las fichas", () => {
    expect(registrationRow(good)).toMatchObject({
      first_name: "Ana María", last_name: "De la Cruz", phone: "6000-1234", email: "ana@mail.com",
      bank_account_number: "04-00-00-123456-7", id_document_type: "cedula", work_kind: "employee",
    });
  });

  it("del navegador solo entran campos conocidos y de texto", () => {
    expect(readRegistration({ firstName: 5, status: "created", lastName: "x".repeat(900) })).toEqual({ ...EMPTY_REGISTRATION, idType: "", nationality: "", lastName: "x".repeat(200) });
  });

  it("el contratista no firma horario, ponchada ni horas extra", () => {
    expect(rulesFor("contractor").map((r) => r.key)).toEqual(["safety", "conduct", "tools", "care"]);
    expect(rulesFor("employee")).toHaveLength(8);
    expect(JSON.stringify(rulesFor("contractor"))).not.toMatch(/salario|empleo|camiseta/);
    for (const { question } of rulesFor("employee")) if (question) expect(question.options[question.answer]).toBeTruthy();
  });

  it("el reglamento y la firma van en la misma hoja, también con letras fuera de lo común", async () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const pdf = await buildRulesPdf({ kind: "employee", lang: "es", name: "Ana Čapek 李", idNumber: "8-123-4567", signedAt: new Date("2026-12-30T15:00:00Z"), signature: png });
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });
});
