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
// 4.70.1 · También los escudos de los rivales (cada subida o limpieza lleva nombre nuevo): así al abrir la app el
// escudo sale al momento y no el genérico mientras llega.
const PHOTOS = "rv-fotos";
const PHOTO_PATH = /\/storage\/v1\/object\/public\/(avatars|player-photos|rival-crests)\//;
const PHOTO_MAX = 300;
const PRECACHE = ["/offline", "/escudo.png", "/icons/icon-192.png", "/icons/badge-96.png"];

// 5.46.0 · Lo que se lee de la caché lleva un tope: si no contesta, `undefined` (como si no hubiera copia) y a la red. En
// Chrome, cerrar una pantalla mientras se guardaba su copia deja a veces la caché entera sin contestar, y la app se
// quedaba esperándola para siempre, también con cobertura.
const CACHE_TIMEOUT = 1500;
// 5.46.1 · Si la red ya ha fallado, lo guardado es lo único que queda: se le da más tiempo (un móvil que acaba de
// despertar puede tardar más de 1,5 s, y salía «La app no acaba de cargar» teniendo la copia).
const CACHE_LAST = 6000;
function soon(read, ms = CACHE_TIMEOUT) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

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
    const saved = caches.match(req);
    event.respondWith(
      soon(saved).then(
        (hit) =>
          hit ||
          fetch(req).then(
            (res) => {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
              return res;
            },
            () => soon(saved, CACHE_LAST).then((late) => late || Response.error()),
          ),
      ),
    );
    return;
  }

  if (req.mode === "navigate") event.respondWith(STALE_OK(url) ? quickOpen(req, event) : navigate(req));
});

function photo(req) {
  return soon(caches.open(PHOTOS)).then((c) =>
    (c ? soon(c.match(req)) : Promise.resolve()).then(
      (hit) =>
        hit ||
        // Se pide en modo CORS (Supabase lo permite) para guardar la foto de verdad y no una respuesta «opaca»,
        // que en Chrome cuenta como ~7 MB de espacio cada una. Si falla, se pide como lo pediría el <img>.
        fetch(req.url, { mode: "cors", credentials: "omit" }).catch(() => fetch(req)).then((res) => {
          if (c && res.ok) {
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

// ------------------------------------------------------------------ 4.56.0 · Abrir al momento
// Al abrir la app (o recargar), si el móvil tiene guardada esa pantalla de hace poco, se enseña YA, sin esperar a
// que el servidor despierte ni a que se renueve la sesión (1-2 s). A la vez se pide la pantalla de verdad; cuando
// llega, se guarda y se le dice a la página qué hacer (components/quick-open.tsx):
//   - «same»: mismo despliegue → la página pide sus datos nuevos sin recargarse (router.refresh).
//   - «build»: hay versión nueva → se recarga (la copia guardada ya es la nueva).
//   - «fail»: el servidor no contesta → se queda la copia, con un aviso para recargar (5.36.3; antes «same», y la app
//     sin cobertura se recargaba sin parar).
//   - «go»: el servidor manda a otro sitio (sesión caducada → login, mantenimiento…) → se va allí.
// La copia guardada lleva window.__rvStale = 1 para que la página sepa que es una copia y enseñe «Actualizando».
// Nunca para el login ni para las páginas públicas, y nunca con una copia de más de 3 días.
const STALE_MAX = 3 * 864e5;
const NO_STALE = /^\/(login|auth|offline|privacidad|rifa|noticias|club|reparar|mantenimiento)(\/|$)/;
const STALE_OK = (url) => !NO_STALE.test(url.pathname);
const NO_SESSION = (path) => path === "/login" || path === "/club";
const STALE_MARK = "<script>window.__rvStale=1</script>";
// 5.11.2 · Next contesta 200 también cuando la pantalla ha fallado, no existe o te manda a otro sitio (sin permiso, la gala
// antes de su hora…): va escrito dentro. Eso no se guarda nunca; si no, el móvil seguiría enseñando el fallo o echándote
// durante días aunque ya estuviera arreglado.
const NOT_A_PAGE = /E\{\\*"digest\\*":|id="__next-page-redirect"/;
// 5.24.1 · Sin haber entrado, en «/» sale la web del club (src/proxy.ts): esa no es la pantalla de Inicio de la app
const IS_WEB = (res) => res.headers.get("x-rv-web") === "1";
/** Guarda la copia de una pantalla, solo si es buena. Si no lo es, quita también la que hubiera. */
function keepPage(c, key, res) {
  if (IS_WEB(res)) return c.delete(key);
  return res.clone().text().then((html) => (NOT_A_PAGE.test(html) ? c.delete(key) : c.put(key, res)));
}
// Resultado de la pantalla de verdad, por dirección, para cuando la página pregunte (se borra al contestar)
const pending = new Map();

function quickOpen(req, event) {
  return soon(caches.open(PAGES)).then((c) =>
    (c ? soon(c.match(req)) : Promise.resolve()).then((hit) => {
      const age = hit ? Date.now() - new Date(hit.headers.get("date") || 0).getTime() : Infinity;
      if (!hit || IS_WEB(hit) || !(age >= 0 && age < STALE_MAX)) return navigate(req);
      const page = soon(hit.text()).then((html) => {
        if (html === undefined) return navigate(req);
        // Una copia mala guardada por una versión anterior: fuera, y a la red
        if (NOT_A_PAGE.test(html)) return soon(c.delete(req)).then(() => navigate(req));
        const result = refreshPage(req, hit, c);
        pending.set(keyOf(req.url), { at: Date.now(), result });
        event.waitUntil(result.catch(() => {}));
        const headers = new Headers(hit.headers);
        headers.delete("content-length");
        const marked = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => h + STALE_MARK) : STALE_MARK + html;
        return new Response(marked, { status: hit.status, statusText: hit.statusText, headers });
      });
      event.waitUntil(page.catch(() => {}));
      return page;
    }),
  );
}

function keyOf(href) {
  const u = new URL(href);
  return u.pathname + u.search;
}

function refreshPage(req, hit, c) {
  // 4.70.4 · Comprobación rápida (src/proxy.ts contesta 204 con la marca del despliegue, sin preparar la pantalla).
  // La copia nueva se guarda después, cuando la app ya se ha puesto al día (mensaje rv-guardar).
  // Se sigue la redirección aquí (y no en el navegador) para saber adónde manda el servidor
  return fetch(req.url, { credentials: "same-origin", redirect: "follow", cache: "no-store", headers: { "x-rv-check": "1" } }).then((res) => {
    if (res.redirected) {
      c.delete(req);
      const to = new URL(res.url);
      // Sesión cerrada o caducada: fuera también las demás copias (eran de esa sesión)
      if (NO_SESSION(to.pathname)) caches.delete(PAGES);
      return { type: "go", url: to.pathname + to.search };
    }
    if (!res.ok || res.type !== "basic") return { type: "fail" };
    const build = (hit.headers.get("x-rv-build") || "") !== (res.headers.get("x-rv-build") || "-");
    // Servidor sin la comprobación rápida (versión anterior): ha mandado la pantalla entera, se guarda como antes
    if (res.status !== 204) return keepPage(c, req, res).then(() => ({ type: build ? "build" : "same" }));
    // Sin marca no se puede comparar: mejor ponerse al día que recargar en bucle
    if (!res.headers.get("x-rv-build")) return { type: "same" };
    // Versión nueva: fuera la copia vieja, así la recarga va a la red (y guarda la nueva) en vez de enseñarla otra vez
    if (build) return c.delete(req).then(() => ({ type: "build" }));
    return { type: "same" };
  });
}

/** 4.70.4 · Guarda la copia de una pantalla (la pide entera) para la próxima vez que se abra la app. */
function savePage(href) {
  return fetch(href, { credentials: "same-origin", redirect: "follow", cache: "no-store" }).then((res) => {
    if (res.redirected || !res.ok || res.type !== "basic") return;
    return caches.open(PAGES).then((c) => keepPage(c, href, res));
  });
}

self.addEventListener("message", (event) => {
  const d = event.data || {};
  // La página que se abrió con la copia pregunta cómo ha ido la de verdad
  if (d.type === "rv-fresh?" && typeof d.key === "string" && event.source) {
    const p = pending.get(d.key);
    pending.delete(d.key);
    for (const [k, v] of pending) if (Date.now() - v.at > 60000) pending.delete(k);
    const reply = (r) => event.source.postMessage({ type: "rv-fresh", key: d.key, result: r.type, url: r.url || null });
    event.waitUntil((p ? p.result : Promise.resolve({ type: "unknown" })).then(reply, () => reply({ type: "fail" })));
  }
  // 4.70.4 · La app ya se ha puesto al día tras abrir con la copia: se guarda la copia nueva sin prisa
  if (d.type === "rv-guardar" && typeof d.key === "string" && d.key.startsWith("/")) {
    const href = new URL(d.key, self.location.origin).href;
    if (STALE_OK(new URL(href))) event.waitUntil(savePage(href).catch(() => {}));
  }
  if (d.type === "rv-nav?" && event.source) event.source.postMessage({ type: "rv-nav", nav: lastNav });
  // Al salir o entrar con otra cuenta no se guarda ninguna pantalla de la sesión anterior
  if (d.type === "rv-clear-pages") event.waitUntil(caches.delete(PAGES));
});

// 4.30.4 · Si la red no contesta en este tiempo, se enseña la última versión vista (o «Sin conexión», con botón
// para reintentar) en vez de dejar la pantalla en blanco esperando.
const NAV_TIMEOUT = 10000;

// 5.36.3 · Lo último de lo último: ni red, ni copia, ni «Sin conexión» guardada (justo después de una actualización se
// borra todo). Antes se quedaba esperando para siempre, sin nada que tocar.
const LAST_RESORT = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#080808"><title>Rayo Vallecañas</title><style>body{margin:0;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;color:#fff;font:16px/1.4 system-ui,-apple-system,sans-serif;background:#080808 linear-gradient(115deg,transparent 0 62%,rgba(210,13,23,.45) 62% 76%,rgba(213,175,50,.45) 76% 78%,transparent 78%)}h1{margin:0;font-size:24px}p{max-width:330px;margin:8px 0 0;opacity:.8}a{display:inline-block;margin:18px 5px 0;padding:12px 20px;border-radius:12px;font-weight:700;text-decoration:none;background:#d20d17;color:#fff}</style></head><body><h1>La app no acaba de cargar</h1><p>Suele ser la cobertura. Dale a «Recargar» y, si sigue igual, prueba en un rato.</p><a href="">Recargar</a><script>addEventListener("online",function(){location.reload()})</script></body></html>`;
const lastResort = () => new Response(LAST_RESORT, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// 5.47.2 · Cómo va la última página pedida: cuándo salió y cuándo contestó el servidor. Con eso la app sabe si una recarga
// por versión nueva se ha perdido por el camino y la pide otra vez (reloadCovered, en components/splash.tsx).
let lastNav = null;

function navigate(req) {
  const nav = (lastNav = { at: Date.now(), answered: null });
  // Las dos a la vez: si la caché no contesta, se espera una sola vez
  const fromCache = () => Promise.all([soon(caches.match(req), CACHE_LAST), soon(caches.match("/offline"), CACHE_LAST)]).then(([hit, off]) => hit || off || lastResort());
  const net = fetch(req).then((res) => {
    nav.answered = Date.now();
    // Safari (la app instalada del iPhone) no acepta que el service worker le dé una página que llegó tras
    // una redirección (p. ej. «/» → «/login» con la sesión caducada) y se queda en blanco: se rehace como
    // una redirección normal para que el navegador la siga él.
    if (res.redirected) {
      // 4.56.0 · Mandado al login: la sesión ya no vale, fuera las copias de sus pantallas
      if (NO_SESSION(new URL(res.url).pathname)) caches.delete(PAGES);
      return Response.redirect(res.url, 303);
    }
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(PAGES).then((c) => keepPage(c, req, copy)).catch(() => {});
    }
    return res;
  });
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), NAV_TIMEOUT);
  });
  return Promise.race([net, slow])
    .then((res) => res || fromCache())
    .catch(() => fromCache())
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
    // 5.5.0 · Un aviso que sustituye a otro (el marcador, gol a gol) vuelve a sonar; si no, Android lo cambia en silencio
    renotify: !!(data.tag && data.renotify),
    data: { url: data.url || "/", reply: data.reply || null, pid: data.pid || null },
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

// 4.69.0 · Apunta que se ha tocado el aviso (Gestión → Uso → Avisos que se abren). Si falla, no pasa nada.
function markOpened(pid) {
  if (!pid) return Promise.resolve();
  return fetch("/api/avisos/abierto", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    redirect: "manual",
    body: JSON.stringify({ pid }),
  }).catch(() => undefined);
}

self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  n.close();
  const d = n.data || {};
  event.waitUntil(markOpened(d.pid));
  if ((event.action === "yes" || event.action === "no" || /^o[0-5]$/.test(event.action || "")) && d.reply && d.reply.token) {
    event.waitUntil(replyFromNotification(n, event.action));
    return;
  }
  event.waitUntil(openApp(d.url));
});
