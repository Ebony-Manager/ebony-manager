import { verifyCode } from "@/services/money-app";

// Enlace compartido, paso 2: el código que llegó al correo.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { code?: unknown } | null;
  try {
    return (await verifyCode(typeof b?.code === "string" ? b.code.trim() : "")) ? Response.json({ ok: true }) : Response.json({ problem: "code" }, { status: 401 });
  } catch (err) {
    console.error("Solicitudes: entrar", err);
    return Response.json({ problem: "error" }, { status: 500 });
  }
}
