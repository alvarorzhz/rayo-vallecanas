// Service worker del Rayo Vallecañas.
// - Recursos estáticos: caché primero.
// - Páginas: red primero; sin conexión se muestra la última versión vista o /offline.
// - Cualquier petición que no sea GET (ventas, cobros…) va SIEMPRE a la red: nunca se encola
//   ni se reintenta offline, para evitar duplicidades.
const VERSION = "rv-v2";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
// 4.49.1 · Fotos de perfil y de las fichas (Supabase). Cada subida tiene nombre nuevo, así que se guardan
// para siempre en su propio cajón, que no se borra al cambiar de versión. Se queda con las últimas 300.
const PHOTOS = "rv-fotos";
const PHOTO_PATH = /\/storage\/v1\/object\/public\/(avatars|player-photos)\//;
const PHOTO_MAX = 300;
const PRECACHE = ["/offline", "/escudo.png", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/badge-96.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION) && k !== PHOTOS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    if (PHOTO_PATH.test(url.pathname)) event.respondWith(photo(req));
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(png|jpg|jpeg|svg|webp|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(STATIC).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") event.respondWith(navigate(req));
});

function photo(req) {
  return caches.open(PHOTOS).then((c) =>
    c.match(req).then(
      (hit) =>
        hit ||
        // Se pide en modo CORS (Supabase lo permite) para guardar la foto de verdad y no una respuesta «opaca»,
        // que en Chrome cuenta como ~7 MB de espacio cada una. Si falla, se pide como lo pediría el <img>.
        fetch(req.url, { mode: "cors", credentials: "omit" }).catch(() => fetch(req)).then((res) => {
          if (res.ok) {
            c.put(req, res.clone())
              .then(() => c.keys())
              .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - PHOTO_MAX)).map((k) => c.delete(k))))
              .catch(() => {});
          }
          return res;
        }),
    ),
  );
}

// 4.30.4 · Si la red no contesta en este tiempo, se enseña la última versión vista (o «Sin conexión», con botón
// para reintentar) en vez de dejar la pantalla en blanco esperando.
const NAV_TIMEOUT = 10000;

function navigate(req) {
  const fromCache = () => caches.match(req).then((hit) => hit || caches.match("/offline"));
  const net = fetch(req).then((res) => {
    // Safari (la app instalada del iPhone) no acepta que el service worker le dé una página que llegó tras
    // una redirección (p. ej. «/» → «/login» con la sesión caducada) y se queda en blanco: se rehace como
    // una redirección normal para que el navegador la siga él.
    if (res.redirected) return Response.redirect(res.url, 303);
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(PAGES).then((c) => c.put(req, copy));
    }
    return res;
  });
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), NAV_TIMEOUT);
  });
  return Promise.race([net, slow])
    .then((res) => res || fromCache().then((hit) => hit || net))
    .catch(() => fromCache().then((hit) => hit || Response.error()))
    .finally(() => clearTimeout(timer));
}

// ------------------------------------------------------------------ Notificaciones push
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Rayo Vallecañas", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Rayo Vallecañas";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/icon-192.png",
    badge: data.badge || "/icons/badge-96.png",
    tag: data.tag,
    data: { url: data.url || "/", reply: data.reply || null },
  };
  // Botones (Voy / No voy). Donde el sistema no los admite (Safari, iPhone) simplemente no salen
  // y tocar el aviso abre la app como siempre.
  if (Array.isArray(data.actions) && data.actions.length && data.reply) options.actions = data.actions.slice(0, 2);
  event.waitUntil(Promise.all([self.registration.showNotification(title, options), refreshBadge()]));
});

// 4.46.0 · El número del icono de la app: cuántas cosas de «Te toca» esperan respuesta (se pregunta a la app).
// Si no hay sesión (la respuesta no es el JSON esperado), se quita.
function refreshBadge() {
  if (!("setAppBadge" in self.navigator)) return Promise.resolve();
  return fetch("/api/pendientes", { cache: "no-store", credentials: "same-origin", redirect: "manual" })
    .then((res) => (res.ok ? res.json() : { count: 0 }))
    .then((j) => {
      const n = Math.max(0, Math.min(99, Math.floor(Number(j && j.count) || 0)));
      return n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge();
    })
    .catch(() => undefined);
}


// Abre (o enfoca) la app en esa dirección
function openApp(path) {
  const url = new URL(path || "/", self.location.origin).href;
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin) && "focus" in w) {
        w.navigate(url);
        return w.focus();
      }
    }
    return self.clients.openWindow(url);
  });
}

// Contesta (convocatoria o votación) sin abrir la app y confirma con otro aviso. Si falla, abre la app.
const REPLY_ENDPOINTS = ["/api/convocatoria/responder", "/api/votacion/responder"];
function replyFromNotification(n, reply) {
  const d = n.data || {};
  const endpoint = REPLY_ENDPOINTS.includes(d.reply.endpoint) ? d.reply.endpoint : REPLY_ENDPOINTS[0];
  return fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: d.reply.token, reply }),
  })
    .then((res) => res.json().catch(() => ({})).then((j) => ({ ok: res.ok && j.ok, j })))
    .then(({ ok, j }) =>
      self.registration.showNotification(ok ? j.title : j.failTitle || "No se pudo apuntar tu respuesta", {
        body: ok ? j.body : (j.error || "Sin conexión") + ". Toca para contestar en la app.",
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        tag: n.tag || undefined,
        silent: ok,
        data: { url: d.url || "/" },
      }),
    )
    .then(() => {
      // Si la app está abierta, que se refresque para enseñar la respuesta
      return Promise.all([
        refreshBadge(),
        self.clients.matchAll({ type: "window" }).then((wins) => wins.forEach((w) => w.postMessage({ type: "callup-replied" }))),
      ]);
    })
    .catch(() => openApp(d.url));
}

self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  n.close();
  const d = n.data || {};
  if ((event.action === "yes" || event.action === "no" || /^o[0-5]$/.test(event.action || "")) && d.reply && d.reply.token) {
    event.waitUntil(replyFromNotification(n, event.action));
    return;
  }
  event.waitUntil(openApp(d.url));
});
