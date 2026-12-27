import { createElement } from "react";
import { ImageResponse } from "next/og";
import { __iconNode as i_banknote } from "lucide-react/dist/esm/icons/banknote.mjs";
import { __iconNode as i_boxes } from "lucide-react/dist/esm/icons/boxes.mjs";
import { __iconNode as i_briefcase } from "lucide-react/dist/esm/icons/briefcase.mjs";
import { __iconNode as i_calendar } from "lucide-react/dist/esm/icons/calendar.mjs";
import { __iconNode as i_calendar_days } from "lucide-react/dist/esm/icons/calendar-days.mjs";
import { __iconNode as i_circle_check } from "lucide-react/dist/esm/icons/circle-check.mjs";
import { __iconNode as i_circle_dashed } from "lucide-react/dist/esm/icons/circle-dashed.mjs";
import { __iconNode as i_clock } from "lucide-react/dist/esm/icons/clock.mjs";
import { __iconNode as i_factory } from "lucide-react/dist/esm/icons/factory.mjs";
import { __iconNode as i_folder } from "lucide-react/dist/esm/icons/folder.mjs";
import { __iconNode as i_hammer } from "lucide-react/dist/esm/icons/hammer.mjs";
import { __iconNode as i_hand_coins } from "lucide-react/dist/esm/icons/hand-coins.mjs";
import { __iconNode as i_map_pin } from "lucide-react/dist/esm/icons/map-pin.mjs";
import { __iconNode as i_package } from "lucide-react/dist/esm/icons/package.mjs";
import { __iconNode as i_package_x } from "lucide-react/dist/esm/icons/package-x.mjs";
import { __iconNode as i_paint_bucket } from "lucide-react/dist/esm/icons/paint-bucket.mjs";
import { __iconNode as i_palette } from "lucide-react/dist/esm/icons/palette.mjs";
import { __iconNode as i_plug_zap } from "lucide-react/dist/esm/icons/plug-zap.mjs";
import { __iconNode as i_send } from "lucide-react/dist/esm/icons/send.mjs";
import { __iconNode as i_triangle_alert } from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import { __iconNode as i_unplug } from "lucide-react/dist/esm/icons/unplug.mjs";
import { __iconNode as i_user } from "lucide-react/dist/esm/icons/user.mjs";

/**
 * Los íconos de la app (lucide) en PNG para los correos: Gmail y Outlook no muestran SVG.
 * `/email/icon/<nombre>-<color>.png` (color hex sin #). Con `-chip` lleva el fondo suave del tono
 * (el cuadrito de color de la app). Termina en .png: el proxy de la sesión no la toca (es pública).
 */
const ICONS: Record<string, [string, Record<string, string>][]> = {
  "banknote": i_banknote,
  "boxes": i_boxes,
  "briefcase": i_briefcase,
  "calendar": i_calendar,
  "calendar-days": i_calendar_days,
  "circle-check": i_circle_check,
  "circle-dashed": i_circle_dashed,
  "clock": i_clock,
  "factory": i_factory,
  "folder": i_folder,
  "hammer": i_hammer,
  "hand-coins": i_hand_coins,
  "map-pin": i_map_pin,
  "package": i_package,
  "package-x": i_package_x,
  "paint-bucket": i_paint_bucket,
  "palette": i_palette,
  "plug-zap": i_plug_zap,
  "send": i_send,
  "triangle-alert": i_triangle_alert,
  "unplug": i_unplug,
  "user": i_user,
};

export async function GET(_req: Request, { params }: { params: Promise<{ spec: string }> }) {
  const { spec } = await params;
  const m = /^([a-z-]+?)-([0-9a-f]{6})(-chip)?\.png$/.exec(spec);
  const node = m ? ICONS[m[1]] : undefined;
  if (!m || !node) return new Response("No existe", { status: 404 });
  const color = `#${m[2]}`;
  const chip = !!m[3];
  const box = chip ? 96 : 48;
  const icon = chip ? 52 : 48;
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: box, height: box, alignItems: "center", justifyContent: "center", borderRadius: chip ? 24 : 0, background: chip ? `${color}1f` : "transparent" }}>
        <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          {node.map(([tag, { key, ...attrs }]) => createElement(tag, { key, ...attrs }))}
        </svg>
      </div>
    ),
    { width: box, height: box, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
