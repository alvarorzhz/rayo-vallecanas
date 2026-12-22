-- =====================================================================
-- v5.11.1 · La voz de Don Rayo, en MP3
-- · El cajón news-press admite MP3 además de WAV (los que ya hay se
--   convierten desde la app, al hacer la copia de seguridad).
-- · Cambiar solo la dirección del audio de una noticia no cuenta como
--   editarla: no toca updated_at. Si contara, un borrador sin guardar en
--   el móvil de alguien parecería más viejo que la noticia y se tiraría.
-- =====================================================================

update storage.buckets
   set allowed_mime_types = array['audio/mpeg', 'audio/wav', 'audio/x-wav']
 where id = 'news-press';

drop trigger if exists news_articles_touch on public.news_articles;
create trigger news_articles_touch before update on public.news_articles
  for each row
  when ((to_jsonb(old) - 'press_audio_url') is distinct from (to_jsonb(new) - 'press_audio_url'))
  execute function public.touch_updated_at();
