import { requestCode } from "@/services/money-app";

// Enlace compartido, paso 1: cédula y celular. Responde igual coincidan o no.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { cedula?: unknown; celular?: unknown } | null;
  if (typeof b?.cedula !== "string" || typeof b.celular !== "string") return Response.json({ problem: "invalid" }, { status: 400 });
  try {
    const { ok } = await requestCode(b.cedula, b.celular);
    return ok ? Response.json({ ok: true }) : Response.json({ problem: "too_many" }, { status: 429 });
  } catch (err) {
    console.error("Solicitudes: código", err);
    return Response.json({ problem: "error" }, { status: 500 });
  }
}
