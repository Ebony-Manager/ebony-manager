self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Ebony Manager", {
      body: data.body || "Tienes una notificación nueva.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { href: data.href || "/dashboard" },
      tag: data.tag || undefined,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data && event.notification.data.href ? event.notification.data.href : "/dashboard";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client) {
          client.navigate(href);
          return client.focus();
        }
      }
      return clients.openWindow(href);
    }),
  );
});

// Mi espacio (/m/…): que la pantalla de ponchar abra sin datos. La página va a la red primero y, sin conexión, sale la
// última guardada; los archivos de la app (/_next/static, que nunca cambian de contenido) se sirven de lo guardado.
// Solo lo de Mi espacio: el resto de la app no se toca.
const PUNCH_CACHE = "mi-espacio-v1";

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate" && url.pathname.startsWith("/m/")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PUNCH_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error())),
    );
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            // Solo lo que pidió Mi espacio se guarda (el resto de la app sigue como siempre).
            if (res.ok && event.clientId) {
              const copy = res.clone();
              self.clients.get(event.clientId).then((client) => {
                if (client && new URL(client.url).pathname.startsWith("/m/")) caches.open(PUNCH_CACHE).then((c) => c.put(req, copy));
              });
            }
            return res;
          }),
      ),
    );
  }
});
