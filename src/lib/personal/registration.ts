import { BANK_NAMES, formatBankAccount, formatPhone, normalizeBankName, parseIdNumber, titleCase } from "@/lib/personal/jotform-intake";
import { isCountryCode } from "@/lib/countries";
import type { WorkKind } from "@/lib/personal/rules";

/** Registro de personal nuevo (/registro): lo que se escribe, qué falta y cómo se guarda. Lo usan la pantalla y el servidor. */

export const SHIRT_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
export const OTHER_BANK = "otro";
export { BANK_NAMES };

export const EMPTY_REGISTRATION = {
  kind: "",
  firstName: "",
  lastName: "",
  birthDate: "",
  phone: "",
  email: "",
  address: "",
  shirtSize: "",
  idType: "cedula",
  idNumber: "",
  nationality: "PA",
  bankName: "",
  bankOther: "",
  bankAccountType: "",
  bankAccountNumber: "",
  emergencyName: "",
  emergencyPhone: "",
  emergencyRelation: "",
};
export type RegistrationForm = typeof EMPTY_REGISTRATION;
export type RegistrationField = keyof RegistrationForm;

const digits = (s: string) => s.replace(/\D/g, "").length;

/** Los campos que faltan o están mal. `today` en YYYY-MM-DD. */
export function registrationProblems(f: RegistrationForm, today: string): RegistrationField[] {
  const bad: RegistrationField[] = [];
  const check = (key: RegistrationField, ok: boolean) => void (ok || bad.push(key));
  const adult = `${Number(today.slice(0, 4)) - 14}${today.slice(4)}`;
  check("kind", f.kind === "employee" || f.kind === "contractor");
  check("firstName", !!f.firstName.trim());
  check("lastName", !!f.lastName.trim());
  check("birthDate", /^\d{4}-\d{2}-\d{2}$/.test(f.birthDate) && f.birthDate >= "1930-01-01" && f.birthDate <= adult && !Number.isNaN(Date.parse(f.birthDate)));
  check("phone", digits(f.phone) >= 7);
  check("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()));
  check("address", f.address.trim().length >= 5);
  check("shirtSize", SHIRT_SIZES.includes(f.shirtSize));
  check("idType", f.idType === "cedula" || f.idType === "pasaporte");
  check("idNumber", f.idType === "cedula" ? parseIdNumber(f.idNumber).idDocumentType === "cedula" : f.idNumber.trim().length >= 5);
  check("nationality", isCountryCode(f.nationality));
  check("bankName", BANK_NAMES.includes(f.bankName) || f.bankName === OTHER_BANK);
  check("bankOther", f.bankName !== OTHER_BANK || !!f.bankOther.trim());
  check("bankAccountType", f.bankAccountType === "ahorro" || f.bankAccountType === "corriente");
  check("bankAccountNumber", digits(f.bankAccountNumber) >= 5);
  check("emergencyName", !!f.emergencyName.trim());
  check("emergencyPhone", digits(f.emergencyPhone) >= 7);
  check("emergencyRelation", !!f.emergencyRelation.trim());
  return bad;
}

/** Lo que mandó el navegador, solo con los campos conocidos y sin textos enormes. */
export function readRegistration(raw: unknown): RegistrationForm {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...EMPTY_REGISTRATION };
  for (const key of Object.keys(out) as RegistrationField[]) out[key] = typeof o[key] === "string" ? (o[key] as string).slice(0, 200) : "";
  return out;
}

/** Ya validado → la fila de la bandeja, con el mismo formato que las fichas. */
export function registrationRow(f: RegistrationForm) {
  const bankName = f.bankName === OTHER_BANK ? normalizeBankName(f.bankOther) : f.bankName;
  return {
    work_kind: f.kind as WorkKind,
    first_name: titleCase(f.firstName),
    last_name: titleCase(f.lastName),
    birth_date: f.birthDate,
    phone: formatPhone(f.phone),
    email: f.email.trim().toLowerCase(),
    address: f.address.trim(),
    shirt_size: f.shirtSize,
    id_number: parseIdNumber(f.idNumber).idNumber,
    id_document_type: f.idType,
    nationality: f.nationality,
    bank_name: bankName,
    bank_account_type: f.bankAccountType,
    bank_account_number: formatBankAccount(f.bankAccountNumber, bankName),
    emergency_contact_name: titleCase(f.emergencyName),
    emergency_contact_phone: formatPhone(f.emergencyPhone),
    emergency_contact_relation: f.emergencyRelation.trim(),
  };
}
