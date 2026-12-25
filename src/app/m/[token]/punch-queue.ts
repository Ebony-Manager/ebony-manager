/**
 * Mi espacio · Ponchar: las ponchadas guardadas en el celular mientras no hay conexión. Una ponchada sale de aquí solo
 * cuando el servidor la recibió o cuando la persona la borra: si el servidor la rechaza, se queda con su motivo.
 */
export const QUEUE_KEY = "ebony.punch.queue.v1";

export interface Queued {
  token: string;
  data: Record<string, unknown>;
  photo: string;
  /** Nombre del lugar, para mostrarla sin la lista de obras. Las guardadas antes del 25 dic no lo traen. */
  place?: string;
  /** Por qué la rechazó el servidor. Sin esto, está por subir. */
  rejected?: string;
}

export type SendResult = { ok: true; minutes: number | null; reviewReason: string | null } | { ok: false; network: boolean; error: string };

export const readQueue = (): Queued[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as Queued[];
  } catch {
    return [];
  }
};

/** `false` = el celular no la guardó (sin espacio o almacenamiento bloqueado); queda lo que había antes. */
const writeQueue = (q: Queued[]): boolean => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
    return true;
  } catch {
    return false;
  }
};

export const enqueue = (item: Queued): boolean => writeQueue([...readQueue(), item]);

export const removeQueued = (clientId: unknown): boolean => writeQueue(readQueue().filter((q) => q.data.clientId !== clientId));

const dataUrlToBlob = (u: string) => fetch(u).then((r) => r.blob());

/** Envía una ponchada. `network` = no hubo conexión (se guarda en la cola); si no, el error del servidor. */
export async function send(item: Queued): Promise<SendResult> {
  const fd = new FormData();
  fd.set("token", item.token);
  fd.set("data", JSON.stringify(item.data));
  fd.set("photo", await dataUrlToBlob(item.photo), "selfie.jpg");
  let res: Response;
  try {
    res = await fetch("/api/m/punch", { method: "POST", body: fd });
  } catch {
    return { ok: false, network: true, error: "" };
  }
  const body = (await res.json().catch(() => ({}))) as { minutes?: number; reviewReason?: string | null; error?: string };
  if (!res.ok) return { ok: false, network: res.status >= 500, error: body.error ?? "Error" };
  return { ok: true, minutes: body.minutes ?? null, reviewReason: body.reviewReason ?? null };
}

/**
 * Sube lo guardado y devuelve lo que queda. Las rechazadas se vuelven a intentar cada vez (el enlace se puede reactivar).
 * La cola se relee en cada paso: mientras una sube, la persona puede ponchar otra y no se debe pisar.
 */
export async function flushQueue(): Promise<Queued[]> {
  for (const item of readQueue()) {
    const r = await send(item);
    if (r.ok) removeQueued(item.data.clientId);
    else if (!r.network) writeQueue(readQueue().map((q) => (q.data.clientId === item.data.clientId ? { ...q, rejected: r.error } : q)));
  }
  return readQueue();
}
