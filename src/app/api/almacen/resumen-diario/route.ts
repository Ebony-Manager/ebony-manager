import { createClient as createAnonClient } from "@supabase/supabase-js";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { buildSummaryEmail, type DailySummary } from "@/lib/almacen/daily-summary";
import type { Database } from "@/types/database";
import { adminClient, ensureOverduePurchaseNotices } from "@/lib/notifications/push";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { fetchPanamaHolidays, yearsToSync } from "@/lib/holidays/feriados-io";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { errText, recordRun } from "@/lib/integrations/record";
import { noticesFrom } from "@/lib/email/send";
import { syncCalendar } from "@/lib/google/calendar";

/**
 * Resumen diario del Almacén por correo (Resend).
 *
 * - El cron de Vercel (vercel.json) lo llama todos los días a las 7:00 de
 *   Panamá con `Authorization: Bearer CRON_SECRET`. Manda solo si en
 *   Settings → Notificaciones está prendido, si hoy es uno de los días
 *   elegidos y si hay algo que avisar.
 * - Un admin con sesión puede: `?activar=1` (una vez: guarda el hash del
 *   CRON_SECRET en la base, sin copiarlo a mano), `?ver=1` (ver el correo en
 *   el navegador) y `?enviar=1` (mandarlo ya, para probar).
 *
 * Variables en Vercel: CRON_SECRET, RESEND_API_KEY y RESEND_FROM
 * (ej. "Ebony Manager <almacen@tudominio.com>", de un dominio verificado en Resend).
 */
export const maxDuration = 30;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const url = new URL(request.url);
  const isCron = !!secret && request.headers.get("authorization") === `Bearer ${secret}`;

  if (!isCron) {
    await requireAdmin();
    if (!secret) return new Response("Falta CRON_SECRET en Vercel.", { status: 500 });
    if (url.searchParams.get("activar") === "1") {
      const { error } = await (await createClient()).rpc("set_inventory_summary_token", { p_token: secret });
      if (error) return new Response(error.message, { status: 500 });
      return new Response("Resumen diario activado. Ya puedes probarlo con ?ver=1 o ?enviar=1.");
    }
  }

  const anon = createAnonClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await anon.rpc("inventory_daily_summary", { p_token: secret! });
  if (error) {
    const hint = error.message.includes("TOKEN_INVALIDO") ? " Falta activarlo: abre esta dirección con ?activar=1 (admin)." : "";
    if (isCron) await recordRun(anon, secret!, "cron", false, `No se pudo leer el resumen: ${error.message}`);
    return new Response(`No se pudo leer el resumen: ${error.message}.${hint}`, { status: 500 });
  }
  const summary = data as unknown as DailySummary;
  const email = buildSummaryEmail(summary, url.origin);

  // El mismo cron diario crea los avisos de pedidos atrasados y despacha
  // cualquier push pendiente, aunque el correo del resumen esté apagado.
  if (isCron) {
    // Cada parte anota su resultado (Settings → Conexiones); una que falla no frena a las demás.
    const step = async (key: string, run: () => Promise<string | void>) => {
      try {
        const detail = await run();
        await recordRun(anon, secret!, `cron:${key}`, true, detail || null);
      } catch (err) {
        console.error(`cron ${key}`, errText(err));
        await recordRun(anon, secret!, `cron:${key}`, false, errText(err));
      }
    };
    const rpcOk = async (r: PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await r;
      if (error) throw new Error(error.message);
    };
    await recordRun(anon, secret!, "cron", true, "corrió");
    await step("compras_atrasadas", async () => `${await ensureOverduePurchaseNotices()} avisos nuevos`);
    // Un aviso por herramienta vencida (no se repite); el token es el mismo del resumen.
    await step("herramientas_vencidas", () => rpcOk(anon.rpc("inventory_tool_overdue_notices", { p_token: secret! })));
    // Taller: recordatorio diario al pintor de las solicitudes de muestras que todavía no empieza.
    await step("muestras_sin_empezar", async () => {
      const { data, error } = await anon.rpc("taller_not_started_notices", { p_token: secret! });
      if (error) throw new Error(error.message);
      return `${data ?? 0} recordatorios`;
    });
    // Personal: quien cumplió un mes y sigue activo queda pendiente de agregar al seguro (una vez por persona).
    await step("seguro_personal", async () => {
      const { data, error } = await anon.rpc("insurance_month_reminders", { p_token: secret! });
      if (error) throw new Error(error.message);
      return `${data ?? 0} por agregar`;
    });
    // Diseño: recordatorio diario a la diseñadora de sus órdenes devueltas «Por corregir» (uno por persona y día).
    await step("ordenes_por_corregir", async () => {
      const { data, error } = await anon.rpc("production_order_fix_reminders", { p_token: secret! });
      if (error) throw new Error(error.message);
      return `${data ?? 0} recordatorios`;
    });
    // Diseño: desde 5 días antes de que venza una reserva con tableros sin usar, cada día (cobro por almacenaje).
    await step("reservas_por_vencer", async () => {
      const { data, error } = await anon.rpc("material_reserve_expiry_reminders", { p_token: secret! });
      if (error) throw new Error(error.message);
      return `${data ?? 0} avisos`;
    });
    // Los lunes: el seguimiento semanal de cotizaciones a quienes tienen Cotización (la función decide si es lunes).
    await step("seguimiento_ventas", () => rpcOk(anon.rpc("sales_weekly_follow_up", { p_token: secret! })));
    // Feriados de feriados.io (lo nuevo o cambiado queda por confirmar y avisa al admin).
    // Si la API falla, no se toca nada: la lista guardada sigue mandando.
    if (process.env.FERIADOS_API_KEY?.trim()) {
      await step("feriados", async () => {
        const out: string[] = [];
        for (const year of yearsToSync(todayInPanama())) {
          const items = await fetchPanamaHolidays(year);
          const { data, error } = await anon.rpc("sync_holidays", { p_token: secret!, p_year: year, p_items: items as unknown as never });
          if (error) throw new Error(error.message);
          out.push(`${year}: ${items.length} días, ${data ?? 0} por confirmar`);
        }
        return out.join(" · ");
      });
    }
    // Vigilante del correo de ventas: la tarea programada de Claude anota cada revisión («correo_ventas»). Si deja de
    // correr (más de un día hábil sin revisar), se marca la falla y llega el aviso «Falla de una conexión» al admin.
    await step("vigilante_correo", async () => {
      const { data } = await adminClient().from("integration_runs").select("last_ok_at").eq("key", "correo_ventas").maybeSingle();
      if (!data?.last_ok_at) return "todavía sin configurar";
      const dow = new Date(`${todayInPanama()}T12:00:00Z`).getUTCDay();
      if (dow === 0) return "domingo";
      const hours = (Date.now() - Date.parse(data.last_ok_at)) / 3_600_000;
      // Lunes: la última del sábado son ~38 h; los demás días, más de un día.
      if (hours <= (dow === 1 ? 62 : 26)) return `al día (hace ${Math.round(hours)} h)`;
      await recordRun(anon, secret!, "correo_ventas", false, `La revisión programada del correo de ventas no corre desde hace ${Math.round(hours)} horas.`);
      return `atrasada (${Math.round(hours)} h)`;
    });
    // Google Calendar: entregas de proveedores y cumpleaños al día (lo que cambió desde cualquier pantalla).
    await step("calendario", async () => {
      const r = await syncCalendar();
      return r ? `${r.created} nuevos, ${r.updated} cambiados, ${r.deleted} borrados` : "sin configurar";
    });
    // Fotos de las ponchadas: se guardan 30 días; la ponchada (hora, lugar) queda para la planilla.
    await step("fotos_ponchadas", async () => {
      const db = adminClient();
      const cutoff = new Date(Date.parse(`${todayInPanama()}T12:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
      const { data, error } = await db.from("attendance_punches").select("id, photo_path").not("photo_path", "is", null).lt("punch_date", cutoff).limit(500);
      if (error) throw new Error(error.message);
      if (!data.length) return "nada que borrar";
      const { error: rmErr } = await db.storage.from("punch-photos").remove(data.map((p) => p.photo_path!));
      if (rmErr) throw new Error(rmErr.message);
      const { error: upErr } = await db.from("attendance_punches").update({ photo_path: null }).in("id", data.map((p) => p.id));
      if (upErr) throw new Error(upErr.message);
      return `${data.length} fotos borradas`;
    });
    await step("push", async () => {
      const r = await dispatchNotices();
      return `${r.push} push · ${r.email} correos`;
    });
  }

  if (!isCron && url.searchParams.get("ver") === "1") {
    return new Response(email.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  if (!isCron && url.searchParams.get("enviar") !== "1") {
    return Response.json({ uso: "?activar=1 (una vez), ?ver=1 para ver el correo, ?enviar=1 para mandarlo ya", destinatarios: summary.recipients, asunto: email.subject });
  }
  if (isCron && !summary.enabled) return Response.json({ ok: true, enviado: false, motivo: "apagado en Settings → Notificaciones" });
  if (isCron && !summary.days.includes(summary.dow)) return Response.json({ ok: true, enviado: false, motivo: "hoy no es uno de los días elegidos" });
  if (isCron && !email.hasContent) return Response.json({ ok: true, enviado: false, motivo: "nada que avisar" });
  if (summary.recipients.length === 0) return Response.json({ ok: true, enviado: false, motivo: "sin destinatarios" });

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = noticesFrom();
  if (!apiKey || !from) return new Response("Faltan RESEND_API_KEY o RESEND_FROM en Vercel.", { status: 500 });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: summary.recipients, subject: email.subject, html: email.html, text: email.text }),
  });
  if (!res.ok) {
    const msg = `Resend respondió ${res.status}: ${await res.text()}`;
    if (isCron) await recordRun(anon, secret!, "cron:resumen_almacen", false, msg);
    return new Response(msg, { status: 502 });
  }
  if (isCron) await recordRun(anon, secret!, "cron:resumen_almacen", true, `enviado a ${summary.recipients.length}`);
  return Response.json({ ok: true, enviado: true, destinatarios: summary.recipients, asunto: email.subject });
}
