# Arquitectura

> Actualizado en la versión 5.40.0. Si cambias una pieza de las que salen aquí (un servicio nuevo, una tarea automática, otra forma de entrar), actualiza este documento en el mismo PR.

## De un vistazo

```mermaid
flowchart LR
  subgraph Dispositivos
    M["Móvil / ordenador<br/>PWA instalada o navegador"]
    SW["Service worker<br/>public/sw.js<br/>(abrir al momento, sin conexión + avisos)"]
    M --- SW
  end

  subgraph Vercel["Vercel · región Frankfurt (fra1)"]
    PX["src/proxy.ts<br/>sesión y rutas públicas"]
    RSC["Pantallas (App Router)<br/>Server Components + Server Actions"]
    API["Rutas /api<br/>exportaciones, imágenes, respuestas desde avisos"]
    CRON["Vercel Cron → /api/cron/*<br/>(vercel.json)"]
    BLOB[("Vercel Blob<br/>copias semanales<br/>opcional")]
  end

  subgraph Supabase["Supabase · Frankfurt (plan gratis)"]
    AUTH["Auth<br/>email + contraseña"]
    PG[("Postgres<br/>tablas + RLS + funciones")]
    ST[("Storage<br/>fotos, escudos, justificantes,<br/>documentos, copias")]
  end

  subgraph Fuera["Servicios de fuera"]
    FUT["futormes.com<br/>calendario, resultados, clasificación"]
    GEM["Google Gemini<br/>borradores de La Voz y voz de Don Rayo"]
    MET["Open-Meteo<br/>tiempo del partido<br/>y de ahora en la web"]
    IDX["IndexNow (Bing y otros)<br/>noticias públicas nuevas"]
    PUSH["Servicios push del navegador<br/>(Apple, Google, Mozilla)"]
  end

  M -- HTTPS --> PX --> RSC
  M --> API
  RSC -- "sesión del usuario (anon key + cookie)" --> PG
  RSC --> AUTH
  API --> PG
  API --> ST
  CRON -- "CRON_SECRET" --> API
  RSC -- "service role (solo servidor)" --> PG
  RSC --> FUT
  RSC --> GEM
  RSC --> MET
  RSC --> IDX
  RSC -- "web-push (claves VAPID)" --> PUSH --> SW
  CRON --> BLOB
  CRON --> ST
```

## Las piezas

| Pieza | Qué hace | Dónde está |
|---|---|---|
| **Next.js 16 (App Router)** | Pinta las pantallas en el servidor y ejecuta las acciones de los formularios (Server Actions). Casi no hay lógica en el navegador. | `src/app/`, `src/components/` |
| **Proxy** | En cada petición renueva la sesión de Supabase y manda al login a quien no la tiene, salvo en las rutas públicas (lista `PUBLIC_PATHS`: `/rifa`, `/noticias`, `/club`, `/privacidad`, `/reparar`, `/mantenimiento`, `/api/cron`, respuestas desde avisos…). A quien no ha entrado nunca en ese navegador (sin cookie `rv-app`) le enseña en la portada `/` la web del club, y `/club` le lleva a `/`; quien usa la app ve esa web en `/club` (5.24.1). Al abrir la app con la copia guardada, el service worker solo le pregunta (cabecera `x-rv-check`) si la sesión vale y de qué despliegue es: contesta 204 con `X-Rv-Build` sin preparar la pantalla, y la copia nueva se guarda unos segundos después (4.70.4). Solo se guardan pantallas buenas: si lo que llega es un fallo, un «no existe» o una redirección (Next los manda con un 200), no se guarda (5.11.2). | `src/proxy.ts`, `public/sw.js` |
| **Supabase Auth** | Entrar con email y contraseña. El registro abierto está apagado: solo entra quien da de alta un gestor. | `src/lib/sistema/session.ts`, `src/app/login`, `src/app/auth` |
| **Postgres + RLS** | Toda la seguridad está también en la base de datos: cada tabla tiene políticas que preguntan a `has_perm()`. Aunque alguien manipule la app, solo lee y cambia lo que su perfil permite. | `supabase/migrations/` |
| **Funciones SQL (RPC)** | Lo delicado (vender números, cobrar, sortear, votar, dar de baja…) se hace dentro de una función SQL, en una sola transacción. | ver [base-de-datos.md](base-de-datos.md#funciones-sql-críticas) |
| **Storage** | Cajones de archivos. Públicos (se ven con el enlace): `avatars`, `player-photos`, `rival-crests`, `sponsor-logos`, `news-photos`, `news-press` (voz de Don Rayo, en MP3 desde la 5.11.1: `src/lib/noticias/voice-store.ts`). Privados (solo con permiso): `finance-docs`, `player-docs`, `sponsor-docs` y `backups` (lo crea la primera copia). | migraciones (`insert into storage.buckets`) |
| **Última vista** | Al cambiar de pantalla se enseña al momento lo último que se vio en ella (el HTML ya pintado, sin poder tocarse salvo los enlaces) mientras llega la de verdad, que se pide igual que siempre. En memoria, 25 pantallas; las pestañas de la barra, además, en la caché `rv-v2-pages` del móvil, marcadas con la persona y la versión, 3 días como mucho, y se borran en el login. Si una pantalla no llega en 12 s, «Está tardando demasiado» con «Recargar»; si lo que no arranca es la app, lo mismo desde un script del `<head>` (`STUCK_SCRIPT`). Los dos se apuntan en `/api/fallo-carga` (5.21.0). También sale si no llega la recarga por versión nueva, que antes se vuelve a pedir una vez si se ha perdido por el camino (`reload-watch.ts`, 5.47.2); si la app se abrió con la copia guardada y el servidor no contesta, se queda la copia con el aviso «No se ha podido poner al día» (`quick-open.tsx`), y sin red ni copia el service worker da su propia pantalla con «Recargar» (5.36.3). | `src/components/last-view.tsx`, `src/lib/sistema/last-view.ts`, `src/lib/auditoria/error-log.ts` |
| **Web Push** | Avisos al móvil. Las claves VAPID se generan solas la primera vez y se guardan en `app_secrets`. | `src/lib/push/push.ts`, `public/sw.js` |
| **Buscadores** | Solo la portada `/` (la web del club), `/club/partidos`, `/club/clasificacion`, `/club/juega` y `/noticias` se indexan; cada una declara su dirección única y el mapa del sitio lleva solo esas (5.24.1) (`robots.ts`, `sitemap.ts`, `next.config.ts`). Al hacer pública, cambiar o cerrar una noticia se avisa a Bing y otros con IndexNow (5.17.0). La clave es el `.txt` de `public/`: no es secreta y no se borra. | `src/lib/noticias/indexnow.ts`, `src/lib/noticias/seo.ts` |
| **Visitas de la web** | La web pública suma cada página abierta en `web_visits` (5.22.0), sin servicios de fuera ni datos de la persona. La cookie `rv-visita` caduca a medianoche y solo dice que ese navegador ya ha entrado hoy; con `rv-app` (equipo) o si es un robot, no cuenta. | `src/components/web-visit-tracker.tsx`, `src/app/api/visita/route.ts`, `src/lib/auditoria/web-visits.ts` |
| **Mensajes de la web** | «Juega con nosotros» (`/club/juega`, 5.40.0) guarda el mensaje con `send_web_message()` y avisa a quien puede editar usuarios; se leen en *Gestión → Avisos → Mensajes de la web*. Contra el spam: casilla trampa y topes en la base de datos. | `src/app/club/juega/`, `src/lib/web/web-messages.ts`, `src/app/(app)/admin/mensajes/` |
| **Vercel Cron** | Tareas programadas (abajo). Cada una comprueba la cabecera `Authorization: Bearer CRON_SECRET`; si falta `CRON_SECRET` en el servidor, todas se rechazan (503) en lugar de quedar abiertas (4.32.1). | `vercel.json`, `src/app/api/cron/`, `src/lib/sistema/cron.ts` |
| **Copias** | Copia completa cada lunes (tablas + archivos) en Vercel Blob o, si no hay, en el cajón `backups`; se guardan 8. | `src/lib/sistema/backup.ts`, ver [recuperacion.md](recuperacion.md) |

### Tres formas de hablar con la base de datos

1. **Con la sesión de la persona** (`src/lib/supabase/server.ts`, clave *anon* + cookie). Es lo normal: manda RLS.
2. **Con la clave de servicio** (`src/lib/supabase/admin.ts`, `SUPABASE_SERVICE_ROLE_KEY`). Se salta RLS, así que solo se usa en el servidor y para cosas concretas: dar de alta usuarios, mandar avisos, tareas automáticas, copias, respuestas desde los botones de los avisos y el registro de accesos.
3. **Sin sesión** (clave *anon*). Solo para lo público: la página de la rifa (`raffle_public`, `raffle_public_check`), las noticias públicas (`news_public*`), la web del club (`club_public`, `club_season_public`) y el estado de mantenimiento (`app_public_status`).

### Responder desde el aviso sin iniciar sesión

Los botones «Voy / No voy» de una convocatoria y «Sí / No» de una votación llevan un **token firmado** (HMAC con una clave guardada en `app_secrets`). La ruta `/api/convocatoria/responder` o `/api/votacion/responder` comprueba el token y responde en nombre de esa persona con la clave de servicio. Código: `src/lib/push/signed-token.ts`.

Desde 4.60.0 el gestor puede mandar la convocatoria por WhatsApp, uno a uno (botón en la convocatoria, sin API de Meta: se abre su propio WhatsApp con el texto escrito). Cada mensaje lleva un enlace personal `/convocatoria/<token>` (uso `callup_wa`, firmado para el partido y la **ficha** del jugador, así que vale también sin cuenta). Abrir la página no cambia nada; al pulsar Voy / Duda / No voy, `replyFromLink` guarda con la clave de servicio. Se puede cambiar la respuesta mientras la convocatoria siga abierta. Código: `src/lib/convocatorias/callup-wa.ts`, `src/lib/convocatorias/callup-wa-server.ts`, `src/app/convocatoria/[token]/`.

### Avisos que se abren (4.69.0)

Cada aviso se apunta en `push_log` antes de salir y lleva su número (`pid`) dentro. Al tocarlo, el service worker (`public/sw.js`, `markOpened`) llama a `/api/avisos/abierto` con la sesión de la persona, que lo apunta en `push_opens` con `push_opened()` (una vez por aviso y persona). Si no hay sesión no se apunta nada. Lo ve el superadministrador en *Gestión → Uso → Avisos y botones*.

### Marcador en el aviso (5.5.0)

Con el acta en vivo, `notifyLive()` (`src/app/(app)/partidos/live-actions.ts`) avisa de cada gol, del descanso y del final. Todos los avisos de un partido llevan la misma etiqueta (`partido-<id>`), así que en la pantalla bloqueada solo queda el último. Solo salen el día del partido y no le llegan a quien lleva el acta. Textos: `src/lib/partidos/live-push.ts`.

### La liga: quién manda (5.3.1, 5.29.0, 5.32.0)

futormes se lee cada mañana, el día del partido varias veces y con el botón. `mergeMatch()` (`src/lib/liga/league-plan.ts`) compara con la última lectura (`league_sync.last_summary.seen`): lo que un gestor haya corregido a mano se respeta, y solo entra lo que la liga publique nuevo. Con el acta guardada no se toca nada; si la liga da otro marcador, llega un aviso. Las pantallas esperan a la web de la liga 0,8 s como mucho y, si no contesta, enseñan la clasificación guardada en `league_tables` con su fecha.

### Lo que habla y se guarda una vez

La voz de Don Rayo (crónicas, cumpleaños, balance, gala) se graba **una vez para todos** y se guarda en `news-press`: el plan gratis de Gemini tiene pocas grabaciones al día. Las notas del balance y los premios de la gala salen de los datos, nunca de la IA, que recibe apodos y cifras. Código: `src/lib/temporada/balance*.ts`, `src/lib/temporada/rayos-oro*.ts`.

### Animaciones que se ven una vez (5.30.0, 5.31.0)

Qué toca y cuándo está en `src/lib/temporada/relevo.ts` (reglas puras, con pruebas) y `relevo-server.ts` (datos); las escenas, en `src/components/relevo/`. Lo visto se apunta en la cuenta de la persona (`user_metadata`), para que no se repita en otro dispositivo. Si coinciden varias, sale una al día.

### Calendario de partidos (4.32.4)

En **Perfil → Partidos en tu calendario** cada persona saca un enlace personal `/api/calendario/<token>.ics` para suscribirse desde Google, Apple u Outlook. El móvil lo lee sin sesión, así que el token va firmado (HMAC con la clave `calendar_feed_secret` de `app_secrets`) y no caduca, pero deja de valer si a esa persona le cierran las sesiones, cambia la contraseña, la desactivan o pierde el permiso de ver partidos (mismo historial de accesos que los botones de los avisos). Sale lo jugado en los últimos 400 días y todo lo que queda. Código: `src/lib/partidos/calendar-token.ts`, `src/lib/partidos/ics.ts`, `src/app/api/calendario/`.

La afición tiene el suyo, igual para todos y sin firma: `/club/calendario.ics` (5.28.0), con los botones en `/club/partidos`. Sale de `club_season_public()`, así que solo lleva lo que ya enseña la web (rival, día, hora, campo y marcador; ni notas ni jugadores), no pasa por el proxy y Vercel guarda la respuesta 15 minutos. Con la web cerrada al público contesta 503 para que los calendarios conserven lo que tenían. Código: `src/app/club/calendario.ics/route.ts` y `clubCalendar()` de `ics.ts`.

### Formularios (5.28.0)

React vacía los campos de un `<form action={…}>` al acabar, también si el servidor contesta con un error. Por eso los formularios con `useActionState` usan `<KeepForm action={…} state={…}>` (`src/components/keep-form.tsx`), que solo los vacía si han ido bien (y lo hace montándolos de nuevo, no con `reset()`, para que casillas y desplegables enseñen lo recién guardado). Los logos y escudos se eligen con `ImageInput` (`src/components/image-input.tsx`), que los reduce para que quepan en el envío (Next corta en 1 MB).

### Modo oscuro (5.0.0)

Cada persona elige en Mi perfil → Aspecto: Automático (sigue al móvil), Claro u Oscuro. La elección se guarda en su cuenta (`user_metadata.tema` de Supabase Auth, sin tabla nueva) y en el dispositivo (`localStorage` `rv-tema`). Un script en el `<head>` (`TEMA_SCRIPT`, `src/lib/sistema/tema.ts`) pone la clase `oscuro` en `<html>` antes de pintar, así no hay destello claro. Los colores de noche están en `src/app/oscuro.css`, sin capa, para ganar a las utilidades de Tailwind; lo que debe seguir claro (papel de La Voz, `.siempre-claro`) recupera allí sus colores de día. Las páginas públicas (rifa, noticias, convocatoria, privacidad) se quedan siempre claras.

### Pantallas anchas (5.38.0)

Desde 1080 px (iPad en horizontal y ordenador) hay sitio para dos columnas junto al menú: es el corte `ancho:` de Tailwind (`--breakpoint-ancho` en `globals.css`). Por debajo, una sola columna, como siempre. `Columns` y `Block` (`src/components/columns.tsx`) reparten los bloques en dos columnas y, en el móvil, los ponen en el orden de su número. Lo que en el ancho va dentro de otra tarjeta se escribe con `OnlyAt` (`src/components/wide.tsx`), que deja una sola copia; `FoldCard openWide` es un apartado que entra abierto si hay sitio.

## Tareas automáticas (`vercel.json`)

Las horas de Vercel Cron van en **UTC** (en invierno, una hora menos que en Madrid).

| Ruta | Cuándo (UTC) | Qué hace |
|---|---|---|
| `/api/cron/cumple` | todos los días 07:30 | Don Rayo graba la felicitación de quien cumple años hoy (texto y voz de Gemini, una vez por jugador y año) |
| `/api/cron/convocatorias` | todos los días 08:00 | Recordatorio a quien no ha respondido a la convocatoria (dos días antes, la víspera y el mismo día; `src/lib/convocatorias/callup-remind.ts`), plazos de patrocinio que vencen y cumpleaños (el día y la víspera). El 24 de diciembre, aviso de la felicitación de Navidad (`src/lib/fiestas/navidad-push.ts`). También borra los mensajes de la web de hace 3 meses (5.40.0) |
| `/api/cron/liga` | lunes 07:00 | Comprueba que la web de la liga se sigue leyendo bien (no guarda nada) |
| `/api/cron/fichajes` | todos los días 09:00 | Avisa si hay jugadores nuevos del Rayo en futormes |
| `/api/cron/resultado?vuelta=diaria` | todos los días 07:00 | Sincroniza con futormes haya partido o no: horarios, campos, resultados y estadísticas (5.29.0). Si la competición está terminada, no la sincroniza. Siempre guarda la clasificación de las ligas de la temporada en `league_tables` (5.32.0). En todas las vueltas guarda además en `match_weather` el tiempo que hizo en los partidos jugados que aún no lo tengan (5.35.0, Open-Meteo) |
| `/api/cron/resultado?vuelta=1…4` | 13:00, 16:00, 19:00 y 21:30 | El día del partido, busca el resultado en futormes y avisa «Ya están los datos del partido» |
| `/api/cron/mvp` | todos los días 23:15 | Cierra la votación del MVP y las notas |
| `/api/cron/mvp-recordatorio?turno=verano·invierno` | 21:00 y 22:00 | Si la votación del MVP cierra mañana, a las 23:xx de Madrid avisa a quien aún no ha votado (solo actúa la que cae en las 23 de Madrid; una vez por votación) |
| `/api/cron/capsula` | todos los días 23:40 | Avisa cuando se abre la cápsula del tiempo y recuerda escribir antes de que se cierre |
| `/api/cron/gala?turno=manana·gala` | todos los días 08:15 y 12:00 | Gala «Rayos de Oro»: aviso de que se vota, recordatorio del 29, repaso de frases, guion y voz de Don Rayo con la votación cerrada (también por detrás, desde Inicio: `galaVoiceTick`) y aviso de que empieza. Fuera de diciembre no hace nada |
| `/api/cron/copia` | lunes 03:00 | Copia de seguridad completa; antes pasa a MP3 las voces que sigan en WAV, y avisa si la copia se acerca a los 50 MB que admite Supabase |

## Cómo viaja un cambio

1. Rama `claude/…` → PR. GitHub Actions (`.github/workflows/tests.yml`) pasa las pruebas de lógica, tipos, lint, las pruebas contra un Supabase local (`tests/db`) y la app entera con Playwright (`e2e`).
2. Si el PR trae una migración nueva, se ejecuta **antes** a mano en el *SQL Editor* de producción y se apunta en [cambios-base-de-datos.md](cambios-base-de-datos.md).
3. Al fusionar en `main`, Vercel despliega solo. La app avisa a cada móvil de que hay versión nueva (*Novedades*).

## Estructura del código

```
supabase/migrations/   Esquema, RLS, funciones y auditoría (una migración por versión con SQL)
supabase/seed.sql      Datos de ejemplo para el Supabase local (nunca llegan a producción)
src/proxy.ts           Sesión y rutas públicas
src/app/(app)/         Pantallas con sesión: (inicio), partidos, plantilla, loteria, mis-ventas, finanzas,
                       la-voz, votaciones, perfil, novedades, admin (Gestión: usuarios, perfiles, avisos,
                       material, auditoria, uso, copia, mandos,
                       salud, ensayo)
src/app/login, auth/   Entrar, salir, invitaciones y recuperar contraseña
src/app/rifa/          Página pública de las rifas
src/app/noticias/      Noticias públicas de La Voz del Rayo; /seccion/[tipo] y /buscar (5.45.0, no se indexan). El número especial de cada liga (5.46.0) va solo en la app: `la-voz/especial/[liga]`
src/app/club/          Web pública del club: foto con el cielo de ahora, próximo partido (o, durante un día, el resultado), últimos resultados y goleador; /juega (escribir al club), /partidos (calendario y resultados), /calendario.ics (para suscribirse), /clasificacion; quiénes somos y acceso a La Voz (sale en Google)
src/app/convocatoria/  Responder a la convocatoria desde el enlace personal de WhatsApp
src/app/privacidad/    Política de la web y de quien compra lotería; /equipo, la del equipo
src/app/mantenimiento, reparar, offline/   Pantalla de obras, reparación de la app en el móvil y sin conexión
src/app/oscuro.css     Colores del modo oscuro
src/app/api/           Exportaciones, imágenes, copia, respuestas desde avisos y tareas automáticas
src/lib/               Lógica de cada módulo (pura y con pruebas en __tests__), consultas (*-queries.ts),
                       una carpeta por dominio (desde 4.65.1):
  comun/               Utilidades que usan varios dominios (fechas, formatos, errores de BD, buscador…)
  supabase/            Clientes de la base de datos (sesión, servicio, público, navegador)
  partidos/            Partidos, directo, acta y acta express, vestuario, post partido, calendario, tiempo,
                       sanciones, porra, datos de la web del club
  convocatorias/       Convocatoria y sus avisos por push y WhatsApp
  mvp/                 Votación del MVP y notas del partido
  liga/                futormes: lectura, sincronización, clasificación, «¿Subimos?», escudos
  plantilla/           Jugadores, logros, medallas y Bota de oro, rachas, cuadro de honor, cumpleaños
  temporada/           Objetivos, resumen de temporada, Wrapped, cápsula, parón, balance de Don Rayo,
                       gala Rayos de Oro, animaciones de una vez (relevo)
  fiestas/             Días señalados, sorpresas, estadística absurda (absurdo*.ts), fiesta de cumpleaños
  noticias/            La Voz del Rayo, su editor con IA, Don Rayo, Gemini y voz, SEO
  loteria/             Rifa y lotería: ventas, justificante, bombo, ganador
  finanzas/            Movimientos, filtros, cuotas, patrocinadores
  push/                Avisos al móvil y tokens de sus botones
  votaciones/          Votaciones y su aviso
  web/                 Mensajes de «Juega con nosotros»
  imagenes/            Imágenes para compartir (partido, cromo, clasificación, noticia, rifa, gala) y su caché
  material/            Inventario de material
  auditoria/           Auditoría, accesos, uso, visitas de la web y registro de fallos
  sistema/             Mandos, sesión, perfiles y lista de personas, tutorial, versiones, tareas automáticas, copias, cabecera
src/components/        Componentes de pantalla compartidos
src/assets/fonts/      Letras de las imágenes para compartir
tests/db/              Pruebas contra el Supabase local
e2e/                   La app entera con Playwright, un fichero por perfil y formularios (helpers.mjs = lo común)
scripts/               Datos simulados de futormes, restauración de copias, comparación de la base de datos
                       con producción, elección de las pruebas de cada PR, música de la gala e imágenes de arranque del iPhone
public/                Escudo, iconos de la PWA, imágenes de arranque del iPhone (arranque/), logos, música, service worker y las claves de Google y Bing (no borrarlas)
docs/                  Esta documentación
```
