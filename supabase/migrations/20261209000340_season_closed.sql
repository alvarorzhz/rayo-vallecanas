-- =====================================================================
-- 4.57.0 · Dar la temporada por terminada
--
-- app_settings.season_closed: la temporada que el superadministrador ha dado por
-- terminada («2026/27») desde Partidos → Liga. Mientras no haya un partido nuevo
-- programado, Inicio enseña «Cargando la siguiente temporada» y nada de la anterior.
-- Si nadie la cierra, la app hace lo mismo sola desde el 1 de septiembre (temporada
-- nueva sin partidos). Solo la cambia un superadministrador (política de 4.31.0) y
-- queda en la auditoría (disparador de 4.31.0).
-- =====================================================================

alter table public.app_settings
  add column if not exists season_closed text check (season_closed ~ '^\d{4}/\d{2}$');
