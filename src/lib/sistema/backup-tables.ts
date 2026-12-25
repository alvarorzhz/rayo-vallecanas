/**
 * Tablas que entran en la copia de seguridad, con el nombre de la hoja en el Excel.
 * Al crear una tabla nueva en una migración, añádela aquí (una prueba lo comprueba).
 */
export const BACKUP_TABLES: [string, string][] = [
  ["profiles", "Usuarios"],
  ["role_permissions", "Permisos por perfil"],
  ["user_permissions", "Permisos personalizados"],
  ["custom_roles", "Perfiles a medida"],
  ["custom_role_permissions", "Perfiles a medida · permisos"],
  ["app_settings", "Mandos de la app"],
  ["lottery_campaigns", "Campañas"],
  ["lottery_campaign_sellers", "Vendedores asignados"],
  ["lottery_booklets", "Talonarios"],
  ["buyers", "Compradores"],
  ["lottery_sales", "Ventas"],
  ["lottery_shares", "Participaciones y números"],
  ["lottery_payments", "Cobros"],
  ["lottery_raffle_events", "Sorteos · acta"],
  ["notifications", "Justificantes enviados"],
  ["finance_settings", "Finanzas · saldo inicial"],
  ["finance_categories", "Finanzas · categorías"],
  ["finance_movements", "Finanzas · movimientos"],
  ["players", "Plantilla · jugadores"],
  ["player_private", "Plantilla · datos personales"],
  ["squad_members", "Plantilla · temporadas"],
  ["player_documents", "Plantilla · documentos"],
  ["squad_fee_plans", "Plantilla · cuotas"],
  ["squad_fee_overrides", "Plantilla · cuotas especiales"],
  ["rivals", "Partidos · rivales"],
  ["matches", "Partidos"],
  ["match_callups", "Partidos · convocatorias"],
  ["match_appearances", "Partidos · alineaciones"],
  ["match_goals", "Partidos · goles"],
  ["match_weather", "Partidos · el tiempo que hizo"],
  ["mvp_polls", "Partidos · votación MVP"],
  ["mvp_votes", "Partidos · votos MVP"],
  ["player_ratings", "Partidos · notas de los jugadores"],
  ["league_competitions", "Liga · competiciones"],
  ["league_tables", "Liga · clasificaciones"],
  ["league_sync", "Liga · sincronización"],
  ["sponsors", "Patrocinadores"],
  ["sponsor_agreements", "Patrocinadores · acuerdos"],
  ["sponsor_installments", "Patrocinadores · plazos"],
  ["sponsor_settings", "Patrocinadores · ajustes"],
  ["material_items", "Material · artículos"],
  ["material_lots", "Material · piezas"],
  ["match_predictions", "Partidos · porra"],
  ["match_live_events", "Partidos · directo"],
  ["birthday_wishes", "Plantilla · felicitaciones"],
  ["birthday_greetings", "Plantilla · felicitaciones de Don Rayo"],
  ["polls", "Votaciones"],
  ["poll_votes", "Votaciones · votos"],
  ["news_articles", "La Voz del Rayo · noticias"],
  ["news_interviews", "La Voz del Rayo · entrevistas"],
  ["mixed_zone", "La Voz del Rayo · zona mixta"],
  ["news_reactions", "La Voz del Rayo · reacciones"],
  ["news_reads", "La Voz del Rayo · lectores"],
  ["push_log", "Avisos enviados"],
  ["push_opens", "Avisos enviados · abiertos"],
  ["audit_log", "Auditoría"],
  ["access_log", "Auditoría · accesos"],
  ["user_activity", "Auditoría · última conexión"],
  ["session_activity", "Auditoría · sesiones"],
  ["usage_daily", "Uso de la app"],
  ["usage_hourly", "Uso de la app · por horas"],
  ["web_visits", "Visitas de la web del club"],
  ["lottery_handovers", "Sorteos · entregas de los vendedores"],
  ["lottery_external_sellers", "Sorteos · vendedores sin acceso"],
  ["season_goals", "Partidos · objetivos de temporada"],
  ["player_suspensions", "Plantilla · sanciones"],
  ["app_errors", "Uso de la app · fallos"],
  ["cron_runs", "Tareas automáticas"],
  ["time_capsules", "Cápsula del tiempo"],
  ["capsule_predictions", "Cápsula · predicciones"],
  ["capsule_messages", "Cápsula · mensajes"],
  ["gala_editions", "Rayos de Oro · galas"],
];

/**
 * 4.26.0 · Tablas bajo llave: la copia solo se lleva las filas de las cápsulas ya abiertas
 * (si no, el superadministrador podría leer en el Excel lo que aún no se puede leer en la app).
 */
export const BACKUP_SEALED = ["capsule_predictions", "capsule_messages"];

/**
 * Tablas que NO se copian a propósito: claves privadas del servidor, los dispositivos de los avisos y (5.4.0) los
 * votos de los Rayos de Oro con el guion de la gala: el voto y las frases son anónimos también para quien abre el Excel.
 * 5.40.0 · Tampoco los mensajes de la web: se prometen borrados a los 3 meses y en una copia durarían más.
 */
export const BACKUP_SKIPPED = ["app_secrets", "push_subscriptions", "gala_votes", "gala_scripts", "web_messages"];
