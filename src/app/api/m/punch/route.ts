import { dispatchNotices } from "@/lib/notifications/dispatch";
import { resolveAccess, resolveMate, resolveSelf, savePunch, type PunchInput } from "@/services/punch-app";

// Mi espacio · guardar una ponchada (en línea, o la cola que se guardó sin conexión). Sin sesión: manda el enlace
// personal (`token`); todo lo demás se revisa aquí.
export const dynamic = "force-dynamic";

const MAX_PHOTO = 3 * 1024 * 1024;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Envío inválido." }, { status: 400 });
  }
  // «me»: desde Ebony Manager, con la sesión (ver /ponchar); si no, el enlace personal.
  const token = String(form.get("token") ?? "");
  const employee = token === "me" ? await resolveSelf() : await resolveAccess(token);
  if (!employee) return Response.json({ error: "Este enlace ya no sirve. Pide uno nuevo en la oficina." }, { status: 401 });

  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return Response.json({ error: "Falta la selfie." }, { status: 400 });
  if (photo.size > MAX_PHOTO || !["image/jpeg", "image/png", "image/webp"].includes(photo.type)) return Response.json({ error: "La foto no es válida." }, { status: 400 });

  let raw: Partial<PunchInput>;
  try {
    raw = JSON.parse(String(form.get("data") ?? "{}"));
  } catch {
    return Response.json({ error: "Envío inválido." }, { status: 400 });
  }
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const lat = num(raw.lat);
  const lng = num(raw.lng);
  const clientAtMs = num(raw.clientAtMs);
  if (typeof raw.clientId !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(raw.clientId)) return Response.json({ error: "Envío inválido." }, { status: 400 });
  if (raw.kind !== "in" && raw.kind !== "out") return Response.json({ error: "Envío inválido." }, { status: 400 });
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return Response.json({ error: "Falta la ubicación." }, { status: 400 });
  if (clientAtMs === null) return Response.json({ error: "Envío inválido." }, { status: 400 });
  // Ponchar a un compañero: solo en línea, por alguien activo que no sea el dueño del enlace.
  const mateId = (raw as { forEmployeeId?: unknown }).forEmployeeId;
  let mate: { id: string; name: string } | null = null;
  if (mateId != null) {
    if (raw.offline === true) return Response.json({ error: "Para ponchar a un compañero necesitas internet." }, { status: 400 });
    mate = typeof mateId === "string" ? await resolveMate(employee, mateId) : null;
    if (!mate) return Response.json({ error: "Ese compañero no está en la lista." }, { status: 400 });
  }

  try {
    const res = await savePunch(
      employee,
      {
        clientId: raw.clientId,
        kind: raw.kind,
        projectId: typeof raw.projectId === "string" ? raw.projectId : null,
        atTaller: raw.atTaller === true,
        lat,
        lng,
        accuracy: num(raw.accuracy),
        clientAtMs,
        offline: raw.offline === true,
        timeVerified: raw.timeVerified === true,
      },
      { bytes: Buffer.from(await photo.arrayBuffer()), type: photo.type },
      mate,
    );
    if (!res.duplicate) await dispatchNotices().catch(() => undefined);
    return Response.json(res);
  } catch (err) {
    console.error("Ponchar: no se pudo guardar", err);
    return Response.json({ error: "No se pudo guardar. Intenta otra vez." }, { status: 500 });
  }
}
