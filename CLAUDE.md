# CLAUDE.md · Rayo Vallecañas

Normas para trabajar en este repositorio. Qué hace la app y cómo se monta: [README.md](README.md). Detalle técnico: [docs/](docs/).

## Qué es

PWA de gestión del Rayo Vallecañas, equipo amateur de **fútbol 7** (F7 4ª División, grupo I, Salamanca). Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 + Supabase (Postgres con RLS, Auth, Storage) en Vercel (Frankfurt), todo en planes gratis. Producción: <https://rayo-vallecanas.vercel.app>. Alvaro es el superadministrador y el «impulsor del club».

## Idioma y tono

- Código, comentarios, nombres de rama aparte, textos de la app, entradas del registro, PRs y documentación: **en español**.
- Los textos que ven los jugadores van en palabras de jugador (qué notan ellos), sin jerga técnica. Lo técnico va en las entradas `{ staff: "…" }` del registro o en los comentarios.
- Identidad: rojo, negro, dorado y blanco; aire futbolístico, cuidado y limpio, sin publicidad recargada. Cada pestaña a lo suyo (Plantilla no enseña datos de partidos).

## Cómo se trabaja

1. Rama `claude/…`, PR contra `main`. Claude crea el PR y lo fusiona él mismo cuando las pruebas pasan, salvo que traiga SQL (punto 3).
2. **Probar de verdad antes de sacar versión**, pero **solo lo que toca el cambio** (norma de Alvaro; tabla en «Pruebas»). Nada de parches a ciegas para que Alvaro los pruebe, y nada de repasar la app entera por un rótulo.
3. **SQL:** Claude no toca la base de datos de producción. Si el PR trae migración, Alvaro ejecuta el SQL en el *SQL Editor* de producción **antes** de fusionar. Se le da el SQL listo para pegar, con la línea final de `registerSql()` (`scripts/schema-compare.mjs`) que apunta la migración; esa línea **no** va en el archivo de `supabase/migrations/`.
4. Con varios hilos en paralelo, cada uno usa el número de versión que le toca: comprueba `src/lib/sistema/changelog.ts` en `main` y los PRs abiertos antes de elegirlo.
5. Las ideas nuevas se plantean antes de programarlas; cada fase grande, en conversación aparte.

## Versiones (obligatorio en cada cambio de la app)

- Sube `version` en `package.json` y añade una entrada **arriba** en `src/lib/sistema/changelog.ts` (MAYOR.MENOR.PARCHE: fase · función nueva · arreglo). La fecha, en hora de Madrid.
- Cambio en texto = lo ven todos. `{ staff: "…" }` = solo gestores y superadministradores; di ahí si lleva SQL o no («Sin SQL.» / «Con SQL: …»).
- `quiet: true` = retoque que no abre la ventana de Novedades.
- `src/lib/__tests__/changelog.test.ts` exige orden, fechas que no retroceden y **ningún hueco** en la numeración. Si un número reservado acaba saliendo con otro, añade una entrada «Mantenimiento interno» con `quiet: true` para ese número.
- Los componentes de cliente importan de `src/lib/sistema/changelog-core.ts`, nunca de `changelog.ts` (pesa más de 220 KB y entraría en todas las pantallas).
- Si cambia mucho el recorrido de bienvenida, sube `TOUR_VERSION` en `src/lib/sistema/tour.ts`.

## Base de datos

- El esquema es la suma de `supabase/migrations/` en orden. Nombre: `AAAAMMDDNNNNNN_que_hace.sql` (p. ej. `20261212000380_sales_search.sql`); el número debe quedar después del último.
- Cada migración nueva se apunta en `docs/cambios-base-de-datos.md` (fila arriba, «En producción» = **Pendiente** hasta que Alvaro la ejecute, luego la fecha). Cada tabla nueva se explica en `docs/base-de-datos.md`. `src/lib/__tests__/docs.test.ts` falla si falta algo.
- Tras ejecutarla en producción, `node scripts/comparar-bd.mjs` dice si producción = repositorio.
- Seguridad en la base de datos: cada tabla con RLS que pregunta a `has_perm()`. Lo delicado (vender números, cobrar, sortear, votar, acta, bajas) va en una función SQL de una sola transacción.
- Guardas que no hay que saltarse: un gestor solo lo cambia el superadministrador; nadie se cambia a sí mismo perfil, acceso o permisos; el impulsor (`profiles.is_founder`) no se puede degradar, deshabilitar ni dar de baja, y su marca solo se toca desde el SQL Editor.
- Los jugadores **nunca** acceden a Finanzas, datos privados de la plantilla ni patrocinadores (`PLAYER_BLOCKED` en `src/lib/sistema/roles.ts`, también bloqueado en SQL).
- Supabase no lanza excepciones: usa `must(res, "qué")` de `src/lib/comun/db-result.ts` para lo importante y `logDbError(res, "dónde")` para lo accesorio. `db-result.test.ts` falla si se escribe en la base de datos sin mirar el resultado.

## Código

- `src/app/(app)/`: pantallas con sesión (Inicio, partidos, plantilla, loteria, mis-ventas, finanzas, la-voz, votaciones, perfil, novedades, admin = Gestión). Públicas: `club/` (web del club, también en `/` sin sesión), `rifa/`, `noticias/`, `convocatoria/[token]`, `privacidad/` (y `privacidad/equipo`), `mantenimiento/`, `reparar/`, `offline/`. Rutas públicas declaradas en `src/proxy.ts`.
- `src/lib/`: lógica de cada módulo, pura y con pruebas en `src/lib/__tests__/` (los libs con pruebas se importan entre sí con rutas relativas `./x.ts` o `../dominio/x.ts`); consultas en `*-queries.ts` y `*-server.ts`. Una carpeta por dominio (`partidos/`, `liga/`, `loteria/`, `finanzas/`, `push/`, `sistema/`…, lista en `docs/arquitectura.md`); `comun/` solo para lo que usan varios dominios. Un fichero nuevo va a la carpeta de su dominio, no suelto en `src/lib/`.
- Fechas: «qué día/hora es en Madrid» siempre con `src/lib/comun/dates.ts` (`madridDay`, `madridNow`, `madridToUtc`); la temporada de una fecha, con `seasonOf` de `src/lib/comun/season.ts`. Para enseñar fechas y horas en pantalla, `madridFormat({ … })` del mismo fichero. No crees formateadores propios con `timeZone: "Europe/Madrid"` ni uses `getHours()`/`getFullYear()` del servidor (va en UTC). Las fechas sin hora («2026-11-08») se calculan con `T12:00:00Z` y se formatean en UTC.
- Permisos en el servidor: `getSession()`, `requirePerm(módulo, acción)` y `requireOn(apartado)` de `src/lib/sistema/session.ts`. La sesión, permisos y mandos llegan en una sola petición (`session_bundle()`).
- Clave de servicio (`src/lib/supabase/admin.ts`) solo en el servidor y para lo justo (altas, avisos, tareas automáticas, copias, enlaces firmados). Lo normal es la sesión de la persona (`src/lib/supabase/server.ts`), bajo RLS.
- Formularios con `useActionState`: `<KeepForm action state>` (`src/components/keep-form.tsx`), no `<form action>` a secas, que React lo vacía aunque falle (salvo si los campos van con estado propio). Imágenes de formulario, con `ImageInput`. Importes, con `parseEuros` (`src/lib/comun/format.ts`).
- Todo lo visible se comprueba en claro y en **oscuro** (`src/app/oscuro.css`); lo que deba quedarse claro lleva `.siempre-claro`. Las páginas públicas van siempre en claro.
- Lo que sale sin sesión (`club_public()`, `club_season_public()`, `/club/calendario.ics`) no lleva jugadores, notas ni convocatorias, salvo el máximo goleador en `club_public()`: solo mote, dorsal y goles. Si cambia qué datos se guardan o se enseñan, se actualiza la política que toque en `src/app/privacidad/`.
- Enlaces sin sesión (botones de avisos, convocatoria por WhatsApp, calendario `.ics`): firmados con `src/lib/push/signed-token.ts` / `token-guard.ts`; caducan y se anulan al cerrar las sesiones de esa persona.
- Tareas automáticas: `vercel.json` (horas en UTC) → `src/app/api/cron/*`, protegidas con `CRON_SECRET` (`src/lib/sistema/cron.ts`, fallan cerradas con 503). Si añades una, regístrala también en el panel Salud (`src/lib/sistema/cron-jobs.ts`) y en `docs/arquitectura.md`.
- Variable de entorno nueva → `docs/variables-de-entorno.md` y `.env.example` (lo exige `docs.test.ts`).
- Ahorro (plan gratis de Vercel): en la barra, la cabecera, el pie e Inicio, `CalmLink` en vez de `next/link`; no precargar pantallas enteras, nada de sondeos rápidos, animaciones con CSS/GPU y quietas con «reducir movimiento». No usar `experimental.viewTransition` (pasa React al canal experimental).
- IA: Gemini (`src/lib/noticias/gemini.ts`) recibe solo **apodos**, nunca nombres. La clave lleva signos: no la «limpies».
- Si cambias una pieza de la arquitectura (servicio nuevo, tarea automática, otra forma de entrar), actualiza `docs/arquitectura.md` en el mismo PR.

## Pruebas

**Cuánto probar.** `npm run pruebas:que` mira lo que cambia la rama y dice qué pasar; GitHub hace lo mismo en cada PR.

| Cambio | Qué se prueba |
|---|---|
| Un rótulo, un comentario, documentación | `npm test`, tipos y lint. Sin Supabase, sin arrancar la app, sin capturas |
| Una parte (p. ej. La Voz) | Lo de esa parte y las pantallas donde sale. Capturas solo de lo que cambia a la vista |
| Un estilo general o un componente común | Que se abran todas las pantallas, sin repetir todos los recorridos |
| Lo delicado: SQL, entrar y permisos, dinero, rifa, `lib/comun`, dependencias | Todo |

- En local, una vez y solo lo de la parte (`E2E_PARTES=voz npm run test:e2e`); si algo falla, se repite solo lo que falló. Si no ha cambiado ningún fichero desde que pasó, no se repite. La tanda del PR la pasa GitHub: no hace falta pasarla antes entera en local.
- Al traer `main` a la rama por otra versión que entró antes, basta con que GitHub pase lo suyo: no se vuelve a repasar a mano.
- La app entera se pasa sola cada madrugada si ese día entró algo en `main`, y en las versiones de estabilización. Si la de madrugada falla, se arregla antes de sacar otra versión.
- Prueba nueva en `e2e/`: dile a qué partes pertenece con `{ toca: ["voz"] }` (partes en `scripts/elegir-pruebas.mjs`). Sin `toca`, se pasa siempre.

```bash
npm run pruebas:que           # qué pide este cambio (respecto a main)
npm test                      # lógica, sin base de datos (incluye registro de versiones y documentación)
npx tsc --noEmit && npm run lint
npx supabase start            # Supabase local con supabase/seed.sql (necesita Docker)
npm run test:db               # contra el Supabase local; se niega si la URL no es localhost
npm run build && npm start &  # para la prueba de humo
npm run test:e2e              # Playwright: flujos de verdad por perfil (e2e/superadmin, gestor, jugador, publico, formularios)
npm run test:live             # lee la web de la liga de verdad (futormes)
```

GitHub Actions (`.github/workflows/tests.yml`) pasa en cada PR la lógica, los tipos y el lint, y contra un Supabase local lo que pida el cambio. Usuarios de ejemplo (contraseña `Rayo1234!`): `alvaro@rayo.test` (superadmin), `ruben@rayo.test` (gestor), `dani@rayo.test` y `javi@rayo.test` (jugadores).

Trampas del entorno local:
- Para que Node llegue a futormes desde el contenedor: arranca con `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.
- Gemini sin clave real: un servidor falso y `GEMINI_API_KEY=x GEMINI_BASE_URL=http://127.0.0.1:PUERTO`.
- No mezcles `next dev` y `next start` sobre el mismo `.next`. Para parar: `pkill -f next-server`.
- Si se cae Docker: `npx supabase stop && npx supabase start`. Justo tras `supabase db reset` alguna prueba puede fallar por reconexión: repítela.
- Para probar una tarea automática: `CRON_SECRET` cualquiera en `.env.local` y `curl -H "Authorization: Bearer <clave>" http://localhost:3000/api/cron/…`.

## Liga

Datos de futormes (`src/lib/liga/league-*.ts`): calendario, resultados y clasificación con histórico por competición (Apertura y Clausura en la misma temporada). Se sincroniza sola cada mañana (`/api/cron/resultado?vuelta=diaria`). Las actas de la app y lo corregido a mano mandan sobre la web (`mergeMatch()` en `league-plan.ts`). Cuando cambie la división habrá un enlace nuevo de futormes.

## Pendiente conocido

Email (falta dominio + Resend) y WhatsApp Business oficial. Ambos tienen plan B (WhatsApp con el mensaje escrito, PDF).
