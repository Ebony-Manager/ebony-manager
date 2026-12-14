// Mi espacio · la hora del servidor: el celular la toma al abrir con conexión, para que la hora de una ponchada sin
// datos no dependa del reloj del teléfono.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
