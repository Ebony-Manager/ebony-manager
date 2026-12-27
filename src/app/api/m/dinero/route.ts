import { leaveMoney, resolveMoneyWho, submitMoneyRequest } from "@/services/money-app";

// Solicitudes de dinero: enviar una (POST) y salir del enlace compartido (DELETE). Sin sesión: manda el enlace personal
// (`token`, «me» con sesión) o, sin él, la entrada por código. Ver services/money-app.ts.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ problem: "invalid" }, { status: 400 });
  try {
    const who = await resolveMoneyWho(typeof body.token === "string" ? body.token : null);
    if (!who) return Response.json({ problem: "session" }, { status: 401 });
    const problem = await submitMoneyRequest(who, { type: body.type, amountCents: body.amountCents, installments: body.installments, reason: body.reason });
    return problem ? Response.json({ problem }, { status: 422 }) : Response.json({ ok: true });
  } catch (err) {
    console.error("Solicitudes: no se pudo guardar", err);
    return Response.json({ problem: "error" }, { status: 500 });
  }
}

export async function DELETE() {
  await leaveMoney();
  return Response.json({ ok: true });
}
