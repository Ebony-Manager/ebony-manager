import { readRegistration } from "@/lib/personal/registration";
import { submitRegistration } from "@/services/registration";

// Registro de personal nuevo (/registro), sin sesión. Ver services/registration.ts.
export const dynamic = "force-dynamic";

const STATUS = { invalid: 422, files: 422, too_many: 429 } as const;

export async function POST(request: Request) {
  try {
    const body = await request.formData().catch(() => null);
    const bytes = async (key: string) => {
      const f = body?.get(key);
      return f instanceof File ? new Uint8Array(await f.arrayBuffer()) : new Uint8Array();
    };
    let form: unknown = null;
    try {
      form = JSON.parse(String(body?.get("form") ?? ""));
    } catch {
      return Response.json({ problem: "invalid" }, { status: 422 });
    }
    const [document, photo, signature] = await Promise.all([bytes("document"), bytes("photo"), bytes("signature")]);
    const res = await submitRegistration({
      submissionId: String(body?.get("submissionId") ?? ""),
      form: readRegistration(form),
      lang: body?.get("lang") === "en" ? "en" : "es",
      document,
      photo,
      signature,
    });
    return res.ok ? Response.json({ whatsapp: res.whatsapp }) : Response.json({ problem: res.problem }, { status: STATUS[res.problem] });
  } catch (err) {
    console.error("Registro: no se pudo guardar", err);
    return Response.json({ problem: "error" }, { status: 500 });
  }
}
