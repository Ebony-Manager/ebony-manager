// El manifiesto de Mi espacio de cada persona: instalada en el celular («Agregar a pantalla de inicio»), la app abre
// directo con su enlace. Es su enlace: no se guarda en caché compartida.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return new Response("No encontrado", { status: 404 });
  const start = `/m/${token}`;
  return Response.json(
    {
      name: "Ebony · Ponchar",
      short_name: "Ponchar",
      id: start,
      start_url: start,
      scope: start,
      display: "standalone",
      orientation: "portrait",
      lang: "es",
      background_color: "#fdfdff",
      theme_color: "#fdfdff",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "private, no-store" } },
  );
}
