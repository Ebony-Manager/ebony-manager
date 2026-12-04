import { requireAdmin } from "@/lib/auth/dal";
import { serviceAccountClientId } from "@/lib/google/drive";
import { GMAIL_SCOPE, gmailCheck, salesMailbox } from "@/lib/google/gmail";

/**
 * Diagnóstico (solo admin) de la lectura de adjuntos de ventas@: los datos para autorizarla en Google Workspace
 * y si ya funciona. Ver lib/google/gmail.ts.
 */
export async function GET() {
  await requireAdmin();
  const check = await gmailCheck();
  return Response.json({
    funciona: check.ok,
    detalle: check.detail,
    buzon: salesMailbox(),
    para_autorizar_en_google_workspace: {
      donde: "admin.google.com → Seguridad → Acceso y control de datos → Controles de API → Delegación de todo el dominio → Agregar nuevo",
      id_de_cliente: serviceAccountClientId(),
      permisos_oauth: GMAIL_SCOPE,
    },
  });
}
