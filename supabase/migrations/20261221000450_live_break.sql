-- 5.5.0 · El descanso en el acta en vivo.
--
-- Hasta ahora el directo solo sabía cuándo empieza cada parte. live_break_at guarda cuándo se pita el descanso:
-- el minutero se para, Inicio pone «Descanso» y la app avisa al equipo con el marcador (una sola vez).
-- La escribe quien lleva el acta en vivo, con las políticas de siempre de matches (matches.update).

alter table public.matches
  add column if not exists live_break_at timestamptz;   -- descanso (acaba la primera parte)
