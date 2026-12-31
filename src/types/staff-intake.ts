import type { IntakeFields } from "@/lib/personal/jotform-intake";
import type { WorkKind } from "@/lib/personal/rules";

/** Un registro (de la app o de JotForm) esperando revisión en Staff. */
export interface StaffIntake extends IntakeFields {
  id: string;
  submissionId: string;
  /** Cuándo llegó (ISO). */
  receivedAt: string;
  /** Lo que solo trae el registro de la app: cómo dijo que trabaja, su talla y sus archivos en `staff-documents`. */
  workKind: WorkKind | null;
  shirtSize: string | null;
  idDocumentPath: string | null;
  photoPath: string | null;
  rulesPath: string | null;
  /** Enlaces de 1 hora a esos archivos (solo en la bandeja). */
  links?: { document: string | null; photo: string | null; rules: string | null };
}

/** El reglamento que firmó al registrarse, para su ficha. */
export interface SignedRules {
  url: string;
  /** `YYYY-MM-DD`. */
  signedOn: string;
}
