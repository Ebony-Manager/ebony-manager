import "server-only";

import { dispatchPendingEmail } from "./email";
import { dispatchPendingPush } from "./push";

/**
 * Manda lo pendiente de los avisos: el push al celular y el correo (los tipos que lo llevan).
 * Se llama después de las acciones que crean avisos y en el cron diario. Una parte que falla no frena a la otra.
 */
export async function dispatchNotices(): Promise<{ push: number; email: number }> {
  const [push, email] = await Promise.allSettled([dispatchPendingPush(), dispatchPendingEmail()]);
  if (push.status === "rejected") console.error("Push pendiente falló", push.reason);
  if (email.status === "rejected") console.error("Correos pendientes fallaron", email.reason);
  return { push: push.status === "fulfilled" ? push.value : 0, email: email.status === "fulfilled" ? email.value : 0 };
}
