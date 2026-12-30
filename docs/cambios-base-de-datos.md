# Registro de cambios de la base de datos

Va junto al registro de la app (`src/lib/sistema/changelog.ts`, lo que se ve en *Novedades*): aquí solo están las versiones que **cambiaron la base de datos**, con su migración. Las versiones que no salen aquí no traen SQL.

**Cómo se apunta un cambio** (en el mismo PR que la migración):

1. Añade una fila arriba del todo con la migración, la versión de la app, qué cambia y si toca datos o solo funciones.
2. Deja «En producción» como **Pendiente** hasta que el SQL se haya ejecutado en el *SQL Editor* de producción; entonces cámbialo por la fecha.
3. Una prueba (`src/lib/__tests__/docs.test.ts`) falla si alguna migración de `supabase/migrations/` no aparece en esta tabla.
4. (4.46.6) El SQL que se pega en el *SQL Editor* lleva al final la línea que apunta la migración como ejecutada (`insert into supabase_migrations.schema_migrations …`; la escribe `registerSql()` de `scripts/schema-compare.mjs`). Esa línea **no** va en el archivo de `supabase/migrations/`: el Supabase local y la CI ya la apuntan solos y chocaría.
5. Antes de fusionar, se comprueba que producción quedó igual que el repositorio (abajo).

Producción: proyecto Supabase `cakmcerhielecrfxgdlk`.

### ¿Tiene producción lo mismo que el repositorio? (4.46.6)

`public.schema_fingerprint()` devuelve la huella (md5) de cada pieza: funciones con sus permisos, políticas, columnas, disparadores, índices, tipos, tablas, cajones de archivos y migraciones apuntadas. Solo lee el catálogo y solo la llama la clave de servicio. `scripts/comparar-bd.mjs` compara la del Supabase local (todas las migraciones del repositorio) con la de producción:

```
npx supabase start
PROD_SUPABASE_URL=https://cakmcerhielecrfxgdlk.supabase.co PROD_SERVICE_ROLE_KEY=… node scripts/comparar-bd.mjs
# o con la huella de producción guardada en un archivo (una pieza por línea, «tipo|nombre|huella»):
node scripts/comparar-bd.mjs --prod huella-produccion.txt
```

Dice qué es distinto, qué falta, qué sobra y qué migraciones están sin apuntar (y, si el esquema coincide, el SQL para apuntarlas). Diferencias que son normales: el cajón `backups` (lo crea la primera copia) y las 9 primeras migraciones de producción, que se apuntaron con otro nombre (salen como `migracion-antigua`). Las funciones se comparan sin comentarios `--` ni saltos de línea de Windows, que el SQL Editor cambia sin que importe.

Primera comparación (2026-12-03, antes de la 4.46.6): de 1.391 piezas, todas iguales salvo `session_bundle()`, que se ejecutó en producción antes de fusionar su PR (4.46.4, #169); no había ninguna migración apuntada desde la del 5 de noviembre. Tras ejecutar el SQL de la 4.46.6, el comparador da producción = repositorio, con las 69 migraciones apuntadas.

| Migración | Versión | Qué cambia | Toca datos | En producción |
|---|---|---|---|---|
| `20261230000570_sale_retry.sql` | 5.48.0 | Una venta no se repite si se corta la red: `lottery_sales.request_id` (único) y `lottery_register_sale()` con `p_request_id` opcional, que devuelve la venta ya guardada. Eliminar un partido jugado o con acta, solo superadministradores (`matches_delete`). `finance_import_campaign()` y la fecha por defecto de `finance_movements` van con el día de Madrid | No (columna nueva vacía) | **Pendiente** |
| `20261230000560_buyer_names.sql` | 5.47.4 | Cada papeleta conserva el nombre de su comprador: `lottery_register_sale()` solo reutiliza la ficha si coinciden también el nombre (`buyer_name_key()`, sin tildes, mayúsculas ni espacios de más) y ya no la renombra | **Sí:** las ventas cuya ficha se renombró recuperan el nombre y el teléfono de ese día, según la auditoría (fichas nuevas en `buyers` y `buyer_id` de esas ventas) | 2026-12-30 |
| `20261225000550_mixed_zone.sql` | 5.42.0 | Zona mixta de La Voz: tabla `mixed_zone` (una pregunta por jugador y partido, con su respuesta de 140 letras), `answer_mixed_zone()` (contesta solo el preguntado), `review_mixed_zone()` (la redacción quita; solo el superadministrador saca a la web) y `news_public_zone()`, abierta a `anon`, con las respuestas aprobadas de las crónicas públicas (nombre deportivo, pregunta y respuesta) | Tabla nueva | 2026-12-25 |
| `20261225000540_web_viva.sql` | 5.40.0 | La web del club con más vida: `club_public()` devuelve también los cinco últimos resultados y el máximo goleador (mote, dorsal y goles); tabla `web_messages` para «Juega con nosotros», con `send_web_message()` y `purge_web_messages()` (solo clave de servicio) y `answer_web_message()`; `track_web_visit()` cuenta la página `juega` | Tabla nueva + funciones | 2026-12-25 |
| `20261225000530_match_weather.sql` | 5.35.0 | El tiempo que hizo en cada partido: tabla `match_weather` (una fila por partido jugado con hora; la escribe solo el servidor con datos de Open-Meteo y la lee quien puede ver Partidos) | Tabla nueva | 2026-12-25 |
| `20261225000520_league_tables.sql` | 5.32.0 | La clasificación de cada liga, guardada en la app: tabla `league_tables` (una fila por competición; la escribe solo el servidor al leer futormes y la lee quien puede ver Partidos) | Tabla nueva | 2026-12-24 |
| `20261224000510_web_visits.sql` | 5.22.0 | Visitas de la web del club: tabla `web_visits` (sumas por día, página, procedencia y dispositivo; sin persona ni IP; solo la lee el superadministrador) y `track_web_visit()`, que solo llama la clave de servicio desde `/api/visita` | Tabla nueva | 2026-12-24 |
| `20261222000500_club_season_public.sql` | 5.18.0 | Calendario, resultados y clasificación en la web del club: `club_season_public()`, abierta a `anon`, devuelve los partidos de la última temporada (rival, día, hora, campo y marcador), la liga que hay que leer y los escudos de los rivales; ningún dato de jugadores | Función nueva | 2026-12-22 |
| `20261222000490_club_public.sql` | 5.15.0 | Web pública del club: `club_public()`, abierta a `anon`, devuelve el próximo partido y el último resultado solo durante las 24 horas siguientes a acabar (rival, día, hora, campo y marcador; ningún dato de jugadores ni de la convocatoria) | Función nueva | 2026-12-22 |
| `20261222000460_press_mp3.sql` | 5.11.1 | La voz de Don Rayo en MP3: el cajón `news-press` admite `audio/mpeg` además de WAV, y cambiar solo `press_audio_url` ya no mueve `news_articles.updated_at` (`news_articles_touch` con condición), para que convertir los audios no haga parecer viejo un borrador guardado en el móvil | Solo cajón y disparador | 2026-12-22 |
| `20261221000450_live_break.sql` | 5.5.0 | El descanso en el acta en vivo: columna `matches.live_break_at` (para el minutero, Inicio pone «Descanso» y sale el aviso con el marcador) | Columna nueva | 2026-12-21 |
| `20261221000440_rayos_de_oro.sql` | 5.4.0 | Gala «Rayos de Oro»: `gala_editions`, `gala_votes`, `gala_scripts` y las funciones `gala_is_open`, `gala_vote`, `gala_voters`, `gala_results`, `gala_people`, `gala_reasons` y `gala_reason_hide`. Cada uno solo lee sus votos; resultados sin recuento y solo con la gala abierta | Tablas nuevas + la gala de 2026 | 2026-12-21 |
| `20261219000430_locker_room.sql` | 5.2.0 | El vestuario del partido: columnas `matches.locker_room` (hasta 30 letras), `locker_room_by` y `locker_room_at`, y `set_locker_room()` (security definer): lo apunta, corrige o borra un gestor cualquier día con el partido pendiente, o un jugador con «Voy» el día del partido (hora de Madrid); devuelve si ha cambiado algo, para avisar solo entonces | Columnas + función nueva | 2026-12-19 |
| `20261219000420_live_keeper.sql` | 5.1.0 | Cambios de portero: `match_live_events.kind` admite `keeper` («se pone de portero», con jugador obligatorio: `match_live_events_keeper_player`); `squad_members_full` da portería a cero a todos los que fueron de portero en un partido sin goles en contra (antes solo al titular) | Solo restricción y vista | 2026-12-19 |
| `20261214000410_finance_search.sql` | 4.70.0 | Buscador de Movimientos sin tildes: `finance_search(finance_movements)`, campo calculado de PostgREST con concepto, persona, observaciones y categoría pasados por `search_text()` (no es columna: no sale en `select *`, la auditoría ni las copias; security invoker). El importe lo filtra la app con `amount_cents` | Función nueva | 2026-12-14 |
| `20261214000400_usage_more.sql` | 4.69.0 | Más estadísticas de uso: tabla `usage_hourly` (pantallas por día y hora, sin persona; la rellena `track_usage()`), tabla `push_opens` (quién abre cada aviso; escribe `push_opened()`), columna `push_log.reached` (personas a las que llegó) con permiso de `update (devices, reached)` para el servidor, y `usage_weeks()` (días por persona y semana; security invoker) | Tablas nuevas + columna + funciones | Pendiente |
| `20261214000390_news_reads.sql` | 4.68.0 | Quién ha leído cada artículo de La Voz: tabla `news_reads` (artículo + persona, primera y última lectura; solo la lee el superadministrador) y `mark_news_read()` (security definer, solo artículos publicados, nunca falla) | Tabla nueva + función | 2026-12-14 |
| `20261212000380_sales_search.sql` | 4.63.0 | Un solo buscador en Sorteos → Ventas: extensión `unaccent`, `search_text()` (minúsculas y sin tildes) y `lottery_sales_search()` (referencia, comprador, vendedor y números de la venta; security invoker) | Funciones nuevas + extensión | 2026-12-12 |
| `20261211000370_club_founder.sql` | 4.61.0 | El impulsor del club: `profiles.is_founder` (uno solo, índice `profiles_one_founder`); `guard_founder` (nadie, ni él, le cambia perfil, acceso o baja; solo él sus datos; la marca solo con la clave de servicio), `guard_founder_permissions` (sin permisos a medida) y `club_founder()` para la insignia | Columna + disparadores + función nueva | 2026-12-11 |
| `20261210000355_squad_stats_actas_mandan.sql` | 4.59.3 | Los partidos del cromo salen de las actas: `squad_members_full` solo suma lo que la web de la liga tenga de más si quedan partidos de liga jugados sin acta en la app, y nunca más partidos jugados que esos | Solo la vista | 2026-12-10 |
| `20261210000360_amistosos_fuera.sql` | 4.59.4 | Los amistosos no cuentan en las cifras de la temporada: `squad_members_full` y `rating_season` descartan `competition = 'friendly'` (copa y torneo sí cuentan) | Vista y función | 2026-12-10 |
| `20261209000340_season_closed.sql` | 4.57.0 | Dar la temporada por terminada: `app_settings.season_closed` | Columna | 2026-12-09 |
| `20261203000330_raffle_winner.sql` | 4.51.0 | Anunciar el ganador de la rifa: `raffle_draws()` nueva (rifas sorteadas para todo el equipo, el comprador solo a quien gestiona sorteos); `lottery_campaigns.prize_delivered_at` y `prize_photo_url` (premio entregado, con `raffle_delivery_guard`), cajón público `raffle-photos` y `raffle_public` las devuelve | Columnas + función nueva + cajón | 2026-12-03 |
| `20261203000320_schema_fingerprint.sql` | 4.46.6 | `schema_fingerprint()`: huella del esquema para comparar producción con el repositorio (solo clave de servicio, solo lee el catálogo). Con ella se apuntan como ejecutadas en `supabase_migrations.schema_migrations` todas las migraciones anteriores | Función nueva + apunta migraciones | 2026-12-03 |
| `20261203000310_session_bundle.sql` | 4.46.4 | La sesión en una sola consulta (auditoría de rendimiento, hallazgo 3): `session_bundle()` nueva devuelve perfil, permisos, sesión viva y mandos de una vez; los permisos se calculan con las mismas reglas que `user_has_perm` sin 44 llamadas sueltas. `my_permissions`, `session_alive` y `user_has_perm` no cambian | Solo funciones (una nueva) | 2026-12-03 |
| `20261202000300_permission_hardening.sql` | 4.46.1 | Permisos (auditoría de seguridad): `can_manage_user()` nueva; a un gestor solo lo cambia el superadmin y nadie salvo él se cambia a sí mismo perfil, acceso o permisos a medida (`guard_profile_update`, políticas de `user_permissions`); desde la sesión ya no se tocan `must_change_password`, `email` ni `removed_at` de `profiles`; `log_export` pide permiso y como mucho 4 KB; `member_list` sin cuentas deshabilitadas ni perfil para los jugadores; `time_capsules_guard` sin EXECUTE; `notifications_update` con WITH CHECK | Solo funciones y políticas | 2026-12-03 |
| `20261202000290_raffle_public_reserved.sql` | 4.45.1 | La página pública de la rifa enseña los reservados: `raffle_public` devuelve `reserved` (con el nombre del vendedor sin acceso, o null si se reservó a mano), solo mientras está a la venta | Solo funciones | 2026-12-02 |
| `20261202000280_external_sellers.sql` | 4.45.0 | Vendedores sin acceso (un bar patrocinador): `lottery_external_sellers`, `lottery_booklets.released_at`, sus talonarios reservan los números (disparador en `lottery_shares`), `lottery_setup_external_seller`, `lottery_release_booklet`; `lottery_register_sale` apunta sus ventas sin teléfono del comprador (se quita la obligación de la tabla `buyers`); `lottery_update_booklet`, `lottery_booklet_assign` y `guard_profile_update` al día | Tabla y columna nuevas + funciones (lo que ya hay no cambia) | 2026-12-02 |
| `20261201000270_sale_taken_numbers.sql` | 4.43.1 | Números ya vendidos: al vender números elegidos a mano, `lottery_register_sale` dice cuáles están vendidos o no existen (antes «No hay suficientes participaciones»). Vender dos veces el mismo número ya era imposible | Solo funciones | 2026-12-01 |
| `20261201000260_poll_options.sql` | 4.43.0 | Votaciones con varias opciones: `polls.options` (null = sí/no), `poll_votes.choice` (`vote` pasa a admitir null; cada voto lleva uno de los dos), `poll_cast_choice`/`poll_vote_choice`, `poll_cast` rechaza las de opciones, `poll_board` devuelve `options`, `tally` y `my_choice`; las opciones no cambian si ya hay votos | Columnas nuevas + funciones (las votaciones que ya hay no cambian) | 2026-12-01 |
| `20261130000250_campaign_to_finances.sql` | 4.42.0 | Sorteos que no van a Finanzas: `lottery_campaigns.to_finances` (todos los que ya existen quedan en sí); `finance_import_campaign` lo respeta y `finance_campaign_status` lo devuelve | Columna nueva + funciones | 2026-11-30 |
| `20261130000240_cron_runs.sql` | 4.39.0 | Panel de salud: `cron_runs` apunta cada vez que corre una tarea automática (cuándo, cuánto tardó, si fue bien y un resumen). Solo la ve el superadministrador y solo escribe el servidor | Tabla nueva | 2026-11-30 |
| `20261129000230_player_suspensions.sql` | 4.38.1 | Sanciones del comité apuntadas a mano en la ficha: `player_suspensions` (partidos y motivo) y `is_manager_role()` (solo gestores y superadmin la apuntan) | Tabla nueva + función | 2026-11-29 |
| `20261128000220_birthday_plus.sql` | 4.35.0 | Cumpleaños: dedicatoria en `birthday_wishes.message` (se puede editar), `birthday_wishers` la devuelve, y `birthday_greetings` (la felicitación de Don Rayo, una por jugador y año, la escribe el servidor) | Columna + tabla nueva + función | 2026-11-29 |
| `20261128000210_match_report_atomic.sql` | 4.32.5 | El acta del partido se guarda y se borra de una sola vez (`save_match_report`, `delete_match_report`): si algo falla a medias, la anterior se queda entera | Solo funciones | 2026-11-28 |
| `20261127000200_audit_compact.sql` | 4.32.2 | Auditoría más ligera: solo los campos que cambian (columna `changed`), datos privados de jugadores ocultos, textos largos recortados y `purge_audit_log()` (2 años, la llama la copia de los lunes); compacta lo que ya había | Columna nueva + datos compactados | 2026-11-27 |
| `20261125000190_booklet_pick.sql` | 4.31.1 | Talonarios a medida: elegir números dentro del talonario, corregir y quitar talonarios | Solo funciones | 2026-11-25 |
| `20261125000180_app_control.sql` | 4.31.0 | Mandos de la app: tabla `app_settings`, mantenimiento, mensaje fijo, apartados, cerrar sesiones, forzar actualización | Tabla nueva | 2026-11-25 |
| `20261125000170_remove_member.sql` | 4.30.7 | Dar de baja usuarios borrando sus datos (`remove_member`, `profiles.removed_at`) | Columna nueva | 2026-11-25 |
| `20261125000160_raffle_draw_closed.sql` | 4.30.6 | La rifa solo se sortea con las ventas cerradas | Solo funciones | 2026-11-25 |
| `20261125000150_callup_newcomers.sql` | 4.30.5 | Los fichajes entran solos en la convocatoria abierta | Disparador nuevo | 2026-11-25 |
| `20261123000140_polls_live.sql` | 4.29.1 | Votaciones «en directo» | Columna nueva | 2026-11-23 |
| `20261123000131_material.sql` | 4.29.0 | Inventario de material: `material_items`, `material_lots` | Tablas nuevas | 2026-11-23 |
| `20261123000130_material_module.sql` | 4.29.0 | Módulo de permisos «Material» (va aparte: un valor nuevo de enum no se puede usar en la misma transacción) | Enum | 2026-11-23 |
| `20261123000120_mvp_tiebreak_rating.sql` | 4.28.3 | Desempate del MVP: votos → nota → goles → gestor | Solo funciones | 2026-11-23 |
| `20261123000110_member_list_grant.sql` | 4.28.2 | Vuelven los nombres en la auditoría (permiso de `member_list`) | Solo permisos | 2026-11-23 |
| `20261122000100_ratings_top3.sql` | 4.28.1 | Al cerrar, solo se ve la nota del podio | Solo funciones | 2026-11-22 |
| `20261120000090_goals_by_league.sql` | 4.28.0 | Apertura y Clausura en la misma temporada: objetivos por liga | Columna nueva | 2026-11-22 |
| `20261119000080_don_rayo.sql` | 4.27.0 | Rueda de prensa de Don Rayo y cajón `news-press` | Columnas + cajón | 2026-11-20 |
| `20261119000070_time_capsule.sql` | 4.26.0 | Cápsula del tiempo: `time_capsules`, `capsule_predictions`, `capsule_messages` | Tablas nuevas | 2026-11-19 |
| `20261118000060_rls_initplan.sql` | 4.21.1 | Velocidad: permisos una vez por consulta (`(select has_perm(...))`) | Políticas | 2026-11-18 |
| `20261117000050_advisor_fixes.sql` | 4.20.3 | Avisos de seguridad de Supabase (disparadores, `member_list`, políticas) | Políticas y funciones | 2026-11-17 |
| `20261117000043_stability_fixes.sql` | 4.20.1 | Referencias de venta repetidas entre sorteos y borrar sorteo pasado a Finanzas | Solo funciones | 2026-11-17 |
| `20261117000042_season_goals.sql` | 4.20.0 | Objetivos de temporada: `season_goals` | Tabla nueva | 2026-11-17 |
| `20261117000041_raffle_handovers.sql` | 4.20.0 | Cuentas de los vendedores: `lottery_handovers` | Tabla nueva | 2026-11-17 |
| `20261116000040_app_errors.sql` | 4.19.0 | Registro de fallos: `app_errors` | Tabla nueva | 2026-11-17 |
| `20261115000039_usage.sql` | 4.16.0 | Uso de la app: `usage_daily`, `track_usage` | Tabla nueva | 2026-11-15 |
| `20261114000038_player_ratings.sql` | 4.13.0 | Notas de los jugadores: `player_ratings` | Tabla nueva | 2026-11-14 |
| `20261114000037_live_birthdays.sql` | 4.12.0 | Acta en vivo (`match_live_events`) y felicitaciones (`birthday_wishes`) | Tablas nuevas | 2026-11-14 |
| `20261113000036_news_reactions.sql` | 4.10.0 | Reacciones en La Voz: `news_reactions` | Tabla nueva | 2026-11-13 |
| `20261112000035_porra.sql` | 4.9.0 | La porra: `match_predictions` | Tabla nueva | 2026-11-12 |
| `20261111000034_news_promo.sql` | 4.3.0 | Piezas de promoción para patrocinadores | Columnas | 2026-11-11 |
| `20261111000033_news_interviews.sql` | 4.2.0 | Entrevistas que contesta el jugador: `news_interviews` | Tabla nueva | 2026-11-11 |
| `20261111000032_news_public.sql` | 4.1.0 | Noticias públicas (`news_public*`) | Columnas + funciones | 2026-11-11 |
| `20261111000031_news.sql` | 4.0.0 | La Voz del Rayo: `news_articles`, cajón `news-photos` | Tabla nueva | 2026-11-11 |
| `20261111000030_news_module.sql` | 4.0.0 | Módulo de permisos «La Voz del Rayo» | Enum | 2026-11-11 |
| `20261111000029_last_seen.sql` | 3.28.2 | Última conexión y sesiones abiertas: `user_activity`, `session_activity`, `session_alive` | Tablas nuevas | 2026-11-11 |
| `20261111000028_league_competitions.sql` | 3.27.0 | Liga reutilizable: `league_competitions`, `matches.league_competition`, estadísticas por competición | Tabla + columnas | 2026-11-11 |
| `20261108000027_audit_access.sql` | 3.21.0 | Auditoría detallada (antes/ahora) y `access_log` | Tabla + disparadores | 2026-11-08 |
| `20261108000026_mvp_votes.sql` | 3.20.0 | MVP votado por el equipo: `mvp_polls`, `mvp_votes` | Tablas nuevas | 2026-11-08 |
| `20261108000025_polls.sql` | 3.17.0 | Votaciones sí/no: `polls`, `poll_votes`, `push_log` | Tablas nuevas | 2026-11-08 |
| `20261108000021_sponsors.sql` | 3.14.0 | Patrocinadores: `sponsors`, `sponsor_agreements`, `sponsor_installments`, `sponsor_settings` | Tablas nuevas | 2026-11-08 |
| `20261108000020_sponsors_module.sql` | 3.14.0 | Módulo de permisos «Patrocinadores» | Enum | 2026-11-08 |
| `20261108000019_raffle_public.sql` | 3.11.0 | Página pública de la rifa, acta (`lottery_raffle_events`) y huella | Tabla nueva | 2026-11-08 |
| `20261107000018_custom_roles.sql` | 3.3.0 | Perfiles a medida: `custom_roles`, `custom_role_permissions` | Tablas nuevas | 2026-11-07 |
| `20261106000017_match_reports.sql` | 3.2.0 | Actas: `match_appearances`, `match_goals` | Tablas nuevas | 2026-11-06 |
| `20261106000016_callups.sql` | 3.1.0 | Convocatorias: `match_callups` | Tabla nueva | 2026-11-06 |
| `20261106000015_league_sync.sql` | 3.0.2 | Sincronizar con futormes: `league_sync` | Tabla nueva | 2026-11-06 |
| `20261106000014_matches.sql` | 3.0.0 | Partidos: `matches`, `rivals`, cajón `rival-crests` | Tablas nuevas | 2026-11-06 |
| `20261106000013_security_review.sql` | 2.2.1 | Revisión de seguridad antes de la fase 4 | Políticas | 2026-11-06 |
| `20261106000012_squad_docs_fees.sql` | 2.2.0 | Documentos y cuotas: `player_documents`, `squad_fee_plans`, `squad_fee_overrides`, cajón `player-docs` | Tablas nuevas | 2026-11-06 |
| `20261106000011_squad_private_module.sql` | 2.2.0 | Módulo de permisos «Datos personales» | Enum | 2026-11-06 |
| `20261106000010_squad_f7_stats.sql` | 2.0.0 | Fútbol 7: posiciones y estadísticas por temporada | Columnas | 2026-11-06 |
| `20261106000009_squad.sql` | 2.0.0 | Plantilla: `players`, `player_private`, `squad_members`, cajón `player-photos` | Tablas nuevas | 2026-11-06 |
| `20261106000008_finances.sql` | 1.7.0 | Finanzas: `finance_*`, cajón `finance-docs` | Tablas nuevas | 2026-11-06 |
| `20261105000007_push_backup.sql` | 1.6.0 | Contraseña provisional, avisos push (`push_subscriptions`, `app_secrets`) y copia | Tablas nuevas | 2026-11-05 |
| `20261105000006_roles_avatars.sql` | 1.5.0 | Fuera el perfil «Responsable deportivo», fotos de perfil (cajón `avatars`) | Datos + cajón | 2026-11-05 |
| `20261105000005_archive_delete.sql` | 1.2.0 | Archivar y eliminar campañas | Columnas + funciones | 2026-11-05 |
| `20261105000004_raffle.sql` | 1.1.0 | Modo rifa (números del 1 al N) | Columnas + funciones | 2026-11-05 |
| `20261105000003_hardening.sql` | 1.0.0 | Endurecimiento según los avisos de Supabase | Permisos de funciones | 2026-11-05 |
| `20261104000002_lottery.sql` | 1.0.0 | Lotería: campañas, compradores, ventas, participaciones, cobros, justificantes | Tablas nuevas | 2026-11-04 |
| `20261104000001_core.sql` | 1.0.0 | Núcleo: usuarios (`profiles`), perfiles, permisos y auditoría | Tablas nuevas | 2026-11-04 |

Las fechas de «En producción» de las migraciones anteriores a la 4.12.0 son las de su versión: el historial de git se reagrupó en la 4.12.0 y no conserva el día exacto en que se ejecutaron.
