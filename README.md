# ⚡ Rayo Vallecañas · Plataforma de gestión

App web instalable (PWA) para llevar todo el Rayo Vallecañas, equipo amateur de **fútbol 7**, en un único sitio: sorteos, dinero, plantilla, partidos, patrocinadores, material, periódico del club y avisos al móvil. Sustituye a los Excel y a los procesos a mano.

- **Producción:** <https://rayo-vallecanas.vercel.app>
- **Versión actual:** la de `package.json` (5.x desde diciembre de 2026). El historial de la app está en la propia app (*Novedades*) y en `src/lib/sistema/changelog.ts`; el de la base de datos, en [docs/cambios-base-de-datos.md](docs/cambios-base-de-datos.md).
- **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage, RLS) · Web Push · Vercel (región Frankfurt). Google Gemini (plan gratis) para los borradores de La Voz y la voz de Don Rayo.
- **Para quien programa (o para Claude):** las normas de trabajo del repositorio están en [CLAUDE.md](CLAUDE.md).

## Documentación técnica

| Documento | Qué cuenta |
|---|---|
| [Arquitectura](docs/arquitectura.md) | Diagrama de las piezas, cómo habla la app con la base de datos, tareas automáticas y estructura del código |
| [Base de datos](docs/base-de-datos.md) | Relaciones principales por módulo y funciones SQL críticas (qué hacen y qué no tocar) |
| [Cambios de la base de datos](docs/cambios-base-de-datos.md) | Cada migración, con su versión de la app y si ya está en producción |
| [Variables de entorno](docs/variables-de-entorno.md) | Obligatorias, opcionales y de pruebas, y qué pasa si falta cada una |
| [Recuperación de copias](docs/recuperacion.md) | Qué copias hay y el procedimiento, probado, para volver a montar la app desde una copia |

Unas pruebas (`npm test`) fallan si una migración, una tabla o una variable de entorno nueva no está apuntada en estos documentos. `scripts/comparar-bd.mjs` comprueba que producción tiene el mismo esquema que el repositorio (ver [cambios de la base de datos](docs/cambios-base-de-datos.md)).

## Qué hace la app

La barra inferior del móvil tiene seis apartados: **Inicio · Partidos · Plantilla · Sorteos · Finanzas · Gestión**. Cada persona ve solo lo que le permiten sus permisos.

### Inicio
- Portada centrada en el partido, en tres momentos: semana normal, víspera/día de partido (**Especial Matchday**, con cuenta atrás, el tiempo previsto y la previa de Don Rayo) y post partido (resultado en una tarjeta, «La jornada», hitos del partido, MVP y la siguiente convocatoria). Con el acta en vivo, el marcador va en directo. La portada cambia con el cielo que va a hacer (lluvia, niebla, sol, luna…).
- **«Te toca»**: en una sola lista lo que cada uno tiene pendiente (convocatoria, votaciones en una línea, MVP y notas, cuota…). Más la noticia destacada de La Voz y los cumpleaños, con dedicatorias y velas.
- **Animaciones que se ven una vez** al entrar: bienvenida a un fichaje, primer gol, partido 50 o 100, mañana de partido, fin del Apertura, estreno de la Clausura, fin de temporada y vuelta en septiembre.
- Los **amistosos** llevan su propia portada clara de pretemporada; entre temporadas (o entre Apertura y Clausura) sale «Cargando la temporada…» con el Wrapped y el cromo de lo jugado.
- Logos de patrocinadores (discretos, se pueden apagar), tutorial de bienvenida, ventana de novedades al actualizar y el número de pendientes en el icono de la app.

### Partidos
- Calendario y resultados de liga, copa, amistosos y torneos, todo en una vista con la **clasificación** al lado; rivales con escudo (se le quita el fondo solo, también desde una captura), color y campo. Los amistosos no suman a las cifras de la temporada.
- **Sincronización con la liga** (futormes): calendario, resultados y **clasificación**, con histórico por competición y filtro (Apertura y Clausura en la misma temporada). Se pone al día **sola cada mañana**, además del botón; la última clasificación queda guardada por si la web de la liga no contesta. Lo corregido a mano manda sobre la liga. El día del partido mira más veces y avisa «Ya están los datos del partido». Aviso de jugadores nuevos en la liga.
- **Convocatorias**: lista, hora y lugar de quedada, notas; Voy / No voy / Duda con comentario, también desde el propio aviso del móvil o desde un **enlace personal por WhatsApp** que el gestor manda uno a uno (sin cuenta de WhatsApp Business). Recordatorio automático (dos días antes, la víspera y el mismo día) e historial. Si el partido cambia de día, se vuelve a preguntar a todos. Los fichajes entran solos en la convocatoria abierta.
- **Calendario suscrito**: cada persona saca en *Perfil* un enlace `.ics` para ver los partidos en Google, Apple u Outlook.
- **Vestuario**: el primero que llega lo apunta el día del partido y a los que van les salta un aviso.
- **Acta en vivo** durante el partido: minutero, descanso, «Pitido final», cambios de portero, locutor que canta los goles y **avisos al móvil con el marcador** en cada gol, en el descanso y al final.
- **Acta express**: el acta en un minuto desde el móvil, ya rellena con la convocatoria, el directo y la web de la liga. La **acta completa** sigue ahí para los casos raros: alineación, goles, asistencias, tarjetas (con ciclo de amarillas), portero y goles encajados. Las estadísticas se calculan solas y mandan sobre lo que diga la web de la liga.
- **Sanciones del comité** en la ficha del jugador (solo gestores) y tarjeta roja en el cromo.
- **MVP** y **notas 1–10** de cada partido: vota todo el equipo, haya jugado o no, a los que jugaron (nadie a sí mismo). Se ve el podio al cerrar, con desempate por votos, nota, goles o un gestor, y gala animada. El superadministrador puede cerrarla ya, reabrirla o cambiar la hora de cierre.
- **La porra** (con su clasificación en Estadísticas), **objetivos de temporada**, rachas, «¿Subimos? ¿Ganamos?» (simulación de la liga), **cápsula del tiempo** de la temporada, **Rayo Wrapped**, resumen de temporada de cada jugador y el **balance de Don Rayo**, con boletín de notas, en el parón.
- **Rayos de Oro**: gala de fin de año con premios votados en secreto, sobres, discurso de Don Rayo y palmarés.
- **Fin de liga y de temporada** (*Partidos → Liga*): paso de Apertura a Clausura y cierre de la temporada, que también entra solo el 1 de septiembre.
- **Imágenes para compartir** en WhatsApp o Instagram, en formato publicación o historia: convocatoria con cromos, «Hoy jugamos», resultado, clasificación, tu cromo, portada y citas de La Voz y cartel de la rifa.
- **El tiempo** que hizo en cada partido y, en Estadísticas, cómo se le da al equipo jugar con lluvia, frío o niebla.
- Buscador por rival, con el balance de todos los partidos contra él.

### Plantilla
- Fichas estilo **cromo** con foto, posición, dorsal, logros y estadísticas por temporada, agrupadas por líneas. El cromo luce la **Bota de oro** (máximo goleador) o la medalla del **Club de los 10, 50 o 100** partidos.
- Datos personales y contactos de emergencia (solo con permiso), documentos con caducidad (DNI, ficha, reconocimiento médico…).
- Historia del club, **presentación animada de fichajes**, preparar la temporada nueva (junio–agosto) y exportación a Excel/PDF.
- Los cromos, lo primero: orden, línea, estado y temporada van en el botón de filtros, junto a la lupa (busca sin tildes por nombre, apodo o dorsal); fichar, historia, documentos, exportar y preparar temporada, en el botón «···».

### La Voz del Rayo
- El periódico del club: crónicas, previas, entrevistas que contesta el propio jugador, la zona mixta (una pregunta tras el partido), comunicados y promociones de patrocinadores, con aspecto de diario deportivo, reacciones con emoji y buscador en la hemeroteca.
- **Editor** a pantalla completa, tal como se va a leer, con borradores que se guardan solos y se siguen desde otro dispositivo. El botón IA (Gemini, solo con apodos, nunca nombres) redacta, corrige, acorta y propone titulares, siempre con «Deshacer».
- **Don Rayo**, el presidente IA: rueda de prensa con voz en la crónica y la previa, felicita los cumpleaños, usa la «estadística absurda» y canta el bombo de la rifa.

### Web pública del club
- En la portada `/` para quien no ha entrado nunca en la app, y en `/club` para quien ya la usa: próximo partido, resultado durante un día, últimos resultados, goleador, «Juega con nosotros» para escribir al club (`/club/juega`), quiénes somos, calendario y resultados (`/club/partidos`), clasificación (`/club/clasificacion`) y las noticias que un superadministrador hace públicas (`/noticias`). Ningún dato de la convocatoria ni de la plantilla.
- La afición puede llevarse los partidos a su calendario (`/club/calendario.ics`), que se actualiza solo.
- Son las **únicas páginas que Google puede guardar** (`robots.ts`, `sitemap.ts`); la app y las rifas van con *noindex*.

### Sorteos (lotería y rifas)
- Campañas de **lotería** (un número) o **rifa** (números del 1 al N): precio, importe jugado, donativo, fecha, premio.
- Numeración automática, por **talonarios** (eligiendo números dentro del talonario) o a mano. Venta desde el móvil, sin números repetidos aunque vendan muchos a la vez; cuadrícula con los vendidos en rojo y tachados.
- **Vendedores sin acceso a la app** (un bar o un patrocinador): se les reserva un talonario, se imprimen **papeletas en PDF** con QR y luego se apunta lo vendido de una vez.
- Buscador de ventas sin tildes (referencia, comprador, vendedor o número).
- Cobros totales o parciales, anulaciones controladas, cuentas y ranking de vendedores y **Mis ventas** para cada vendedor.
- **Justificante** para el comprador en PDF o por WhatsApp con el mensaje ya escrito.
- **Página pública de la rifa**: transparencia, «comprueba tu número», cómo se hace el sorteo y acta con huella digital; solo se sortea con las ventas cerradas. Bombo animado cantado por Don Rayo.
- Lo cobrado pasa a Finanzas con un botón, salvo en los sorteos marcados para no llevar la recaudación. Exportación a Excel.

### Finanzas
- Ingresos y gastos con categorías, justificantes adjuntos, saldo inicial y temporadas (septiembre–agosto).
- Los movimientos no se borran: se anulan con motivo y queda registrado.
- **Cuotas** de los jugadores (con cuotas especiales y botón para recordarlas) y **Patrocinadores** (acuerdos por temporada, plazos de cobro y avisos de vencimiento).
- Buscador de movimientos por texto, categoría o importe. Informes con filtros y exportación a Excel y PDF. Los jugadores **nunca** acceden a Finanzas (bloqueado también en la base de datos).

### Gestión
Cuatro cajones: **Equipo**, **Avisos**, **Material** y **Control**.
- **Equipo**: lista por grupos (al mando, jugadores y sin acceso) con filtros y WhatsApp directo, aviso de los jugadores que aún no tienen usuario, altas con contraseña provisional, deshabilitar accesos, bajas que borran los datos personales («Antiguo miembro»), y buscador sin tildes. Quien no puede entrar escribe su nombre y pulsa «Avisar a un gestor» en «¿Has olvidado la contraseña?» (no hace falta saber el email).
- **Perfiles y permisos**: superadministrador, gestor y jugador, más **perfiles a medida** y excepciones por persona (ver, crear, editar, borrar en cada módulo), con quién tiene cada perfil y una comparación entre ellos. A un gestor solo lo cambia el superadministrador, y nadie se cambia a sí mismo el perfil.
- **Impulsor del club**: Alvaro lleva la insignia y nadie (ni él) le puede quitar el superadministrador, el acceso ni darle de baja (`profiles.is_founder`, solo desde el SQL Editor).
- **Avisos**: mensajes push al equipo, **votaciones** de sí/no o de 2 a 6 opciones (también «en directo», con voto desde el aviso si hay dos opciones) y registro de todo lo enviado.
- **Material**: inventario del club (equipaciones por talla y dorsal, balones, petos, botiquín…), quién tiene cada cosa, aviso «Lo que falta» y compra apuntada en Finanzas. Cada jugador ve en su ficha solo lo suyo.
- **Control** (solo superadministrador):
  - *Auditoría*, separada en tres (`auditKind()` en `src/lib/auditoria/audit.ts`): **funcional** (partidos, cuotas, rifa, finanzas, patrocinadores, material… con el valor anterior y el nuevo), **administrativa** (usuarios, perfiles y permisos, bajas, Mandos, exportaciones y copias) y **seguridad** (entradas, fallos, cambios de contraseña y sesiones cerradas con dispositivo e IP, más las sesiones abiertas con botón para cerrarlas). Solo guarda los campos que cambian, se limpia a los 2 años y permite **deshacer** un cambio, recuperar un borrado o deshacer un alta.
  - *Salud*: cómo fueron las tareas automáticas (última vez, si fue bien, cuánto tardó), botón para lanzarlas a mano, fallos de la semana y última copia.
  - *Ensayo*: probar un aviso (solo te llega a ti), el bombo, la gala del MVP, los Rayos de Oro, el ¡GOOOL! o las animaciones de Inicio sin guardar nada.
  - *Uso*: qué pantallas abre el equipo y a qué horas, quién se descuelga, qué avisos se abren, fallos de la app y visitas de la web del club (sin datos de quien entra). En cada artículo de La Voz, quién lo ha leído.
  - *Copia de seguridad*: Excel o JSON a mano y copia automática cada lunes con los archivos, con aviso si se acerca al tope de espacio, ver [docs/recuperacion.md](docs/recuperacion.md).
  - *Mandos*: modo mantenimiento, mensaje fijo para todos, apagar apartados, cerrar sesión a todos, forzar actualización y «ver como» otro perfil.

### Para todos
- PWA instalable con el escudo, en móvil y ordenador. Se **abre al momento** con la última pantalla vista y se pone al día sola (`public/sw.js` + `components/quick-open.tsx`); se actualiza sola cuando sale versión nueva. Al volver a una pantalla sale al instante lo último que se vio. Pantallas ya vistas sin conexión, `/reparar` si la app se queda en blanco y pantallas propias de 404 («Fuera de juego») y de fallo.
- **Modo oscuro**: automático, claro u oscuro, en *Mi perfil → Aspecto*; se guarda en la cuenta.
- Los formularios no pierden lo escrito si algo falla al guardar.
- **Avisos al móvil** (Web Push) configurables por cada persona; cambiar la contraseña en *Perfil*.
- *Novedades* con buscador; cada uno ve solo los cambios que le tocan (los de gestión, solo gestores).
- Detalles de identidad: días señalados (Navidad, Inocentes, Halloween…), animaciones (boleto, sello PAGADO, hucha, silbato, portería a cero…) y vibración corta al confirmar.
- Dos políticas de privacidad: la de la web y quien compra lotería (`/privacidad`) y la del equipo (`/privacidad/equipo`). Identidad del club: rojo, negro, dorado y blanco.

## Seguridad
- Toda la seguridad está también en la base de datos (**RLS** de Postgres): aunque alguien manipule la app, solo lee y cambia lo que su perfil permite.
- Registro abierto desactivado: solo entra quien da de alta un gestor.
- Auditoría automática (disparadores) de todas las tablas importantes; no se puede modificar desde la app.
- Lo delicado (vender, cobrar, sortear, votar, acta, bajas) va en funciones SQL de una sola transacción.
- Los enlaces que funcionan sin sesión (botones de los avisos, convocatoria por WhatsApp, calendario) van **firmados**, caducan y dejan de valer al cerrar las sesiones de esa persona o cambiar su contraseña.
- Las tareas automáticas exigen `CRON_SECRET`: sin ella responden 503 en lugar de quedar abiertas.
- Más detalle en [docs/arquitectura.md](docs/arquitectura.md) y [docs/base-de-datos.md](docs/base-de-datos.md).

## Puesta en marcha

### 1. Supabase
1. Crea un proyecto en [supabase.com](https://supabase.com) (región UE, p. ej. Frankfurt).
2. Aplica las migraciones de `supabase/migrations/` en orden (`npx supabase link` + `npx supabase db push`, o pegándolas en el SQL Editor).
3. **Authentication → Providers → Email**: desactiva *Allow new users to sign up*.
4. **Authentication → URL Configuration**: Site URL = la URL de la app; añade `https://TU-DOMINIO/auth/callback` a Redirect URLs.
5. **El primer usuario que se cree será superadministrador.** Créalo en *Authentication → Users → Add user*; al resto se les da de alta desde *Gestión → Usuarios*. (Si vas a restaurar una copia, no crees ninguno: sigue [docs/recuperacion.md](docs/recuperacion.md).)

### 2. Variables de entorno
Copia `.env.example` a `.env.local` (y en Vercel, *Settings → Environment Variables*). Obligatorias: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` y, en producción, `CRON_SECRET` (sin ella las tareas automáticas no se ejecutan). Las opcionales (Gemini, Vercel Blob, email, WhatsApp) y qué pasa sin cada una: [docs/variables-de-entorno.md](docs/variables-de-entorno.md).

### 3. Tareas automáticas
Vercel Cron, definido en `vercel.json`: recordatorios de convocatorias, plazos y cumpleaños, la liga al día cada mañana, comprobación semanal de su web, fichajes nuevos, búsqueda del resultado el día del partido, recordatorio y cierre del MVP, cápsula del tiempo, gala de fin de año y copia semanal. Horarios en [docs/arquitectura.md](docs/arquitectura.md#tareas-automáticas-verceljson).

### 4. Desarrollo local
```bash
npm install
npx supabase start          # Postgres + Auth locales (requiere Docker); carga los datos de ejemplo
cp .env.example .env.local  # con las claves que imprime supabase start
npm run dev
```
`supabase start` (y `supabase db reset`) cargan `supabase/seed.sql`: un equipo inventado con plantilla, partidos, cuentas, sorteos y votaciones. Usuarios de ejemplo, todos con contraseña `Rayo1234!`: `alvaro@rayo.test` (superadministrador), `ruben@rayo.test` (gestor), `dani@rayo.test` y `javi@rayo.test` (jugadores). Esos datos nunca llegan a producción.

### Pruebas
```bash
npm test             # lógica de cada módulo (node --test), sin base de datos; incluye que la documentación esté al día
npm run test:db      # contra el Supabase local (supabase start): sorteos, vendedores sin acceso, Finanzas, convocatorias,
                     # votaciones, MVP, acta, sanciones, amistosos, cápsula, bajas, permisos, impulsor, mandos,
                     # buscadores, gala, vestuario, web del club y sus visitas, huella del esquema y la sincronización
                     # con la liga (con la web de la liga simulada)
npm run test:live    # la web de la liga de verdad: comprueba que se sigue leyendo bien
npm run build && npm start &
npm run test:e2e     # la app entera con Playwright: un fichero por perfil (superadmin, gestor, jugador, sin sesión) y otro de formularios
npx tsc --noEmit && npm run lint
```
En cada PR, GitHub Actions pasa las pruebas de lógica, los tipos y el lint, y elige según lo que cambia (`npm run pruebas:que`, `scripts/elegir-pruebas.mjs`) las de la base de datos y las de Playwright: solo las partes tocadas, y todas en lo delicado. La app entera se pasa cada madrugada si ese día entró algo en `main`; también se puede lanzar a mano desde *Actions → Pruebas → Run workflow*. `test:db` se niega a correr si la dirección de Supabase no es localhost: escribe datos de prueba.

### 5. Despliegue
Cada cambio que entra en `main` se despliega en Vercel. Si un cambio trae SQL nuevo:
1. Se apunta en [docs/cambios-base-de-datos.md](docs/cambios-base-de-datos.md) como **Pendiente**.
2. Alvaro lo ejecuta en el *SQL Editor* de producción (con la línea final que apunta la migración como ejecutada).
3. Se comprueba con `node scripts/comparar-bd.mjs` que producción quedó igual que el repositorio, se pone la fecha y **después** se fusiona.

## Versiones
Cada cambio de la app sube la versión en `package.json` y añade una entrada arriba en `src/lib/sistema/changelog.ts` (MAYOR.MENOR.PARCHE: fase nueva · función nueva · arreglo). Lo que se ve en *Novedades* sale de ahí:
- Los cambios en texto normal los ven todos, en palabras de jugador; lo técnico o de gestión va en `{ staff: "…" }` y solo lo ven gestores y superadministradores.
- `quiet: true` no abre la ventana de novedades (retoques sin importancia).
- No puede haber huecos en la numeración (lo comprueba `changelog.test.ts`): si un número reservado sale con otro, va una entrada «Mantenimiento interno» con `quiet: true`.

Si la versión trae una migración, va también en [docs/cambios-base-de-datos.md](docs/cambios-base-de-datos.md).

## Pendiente
- Email (falta dominio propio + Resend) y WhatsApp Business oficial.
- Página pública de patrocinadores e importación del Excel antiguo de cuentas (aplazadas).
