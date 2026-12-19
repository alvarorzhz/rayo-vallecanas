-- 5.2.0 · El vestuario del partido.
--
-- Al llegar al campo (La Aldehuela) nos dan un vestuario. Quien llega primero lo apunta en el partido y
-- la app avisa a los que van. Columnas en matches:
-- · locker_room: el vestuario tal cual lo escriben («3», «Vestuario B»…), hasta 30 letras; null = sin apuntar.
-- · locker_room_by / locker_room_at: quién lo apuntó y cuándo (también queda en la auditoría de matches).
-- set_locker_room(partido, vestuario) lo apunta, lo corrige o lo borra (texto vacío):
-- · gestores (matches.update): cualquier día, con el partido pendiente;
-- · jugadores: solo el día del partido (hora de Madrid), si la convocatoria está publicada y han dicho «Voy».
-- Devuelve si ha cambiado algo, para que la app solo avise cuando hay vestuario nuevo.

alter table public.matches
  add column locker_room text check (locker_room is null or char_length(locker_room) between 1 and 30),
  add column locker_room_by uuid references public.profiles (id) on delete set null,
  add column locker_room_at timestamptz;

create or replace function public.set_locker_room(p_match uuid, p_room text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_room text := nullif(left(regexp_replace(trim(coalesce(p_room, '')), '\s+', ' ', 'g'), 30), '');
  v_m    public.matches%rowtype;
  v_ok   boolean;
begin
  if auth.uid() is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  select * into v_m from public.matches where id = p_match for update;
  if not found then
    raise exception 'No existe ese partido' using errcode = 'P0002';
  end if;
  if v_m.status <> 'scheduled' then
    raise exception 'Este partido ya no está pendiente' using errcode = '42501';
  end if;
  v_ok := public.has_perm('matches', 'update');
  if not v_ok then
    v_ok := public.has_perm('matches', 'read')
      and v_m.callup_published_at is not null
      and v_m.match_date = (now() at time zone 'Europe/Madrid')::date
      and exists (select 1 from public.match_callups c join public.players p on p.id = c.player_id
                   where c.match_id = p_match and c.reply = 'yes' and p.user_id = auth.uid());
  end if;
  if not v_ok then
    raise exception 'El vestuario lo apuntan el día del partido los que van, o un gestor' using errcode = '42501';
  end if;
  if v_room is not distinct from v_m.locker_room then
    return false;
  end if;
  update public.matches
     set locker_room = v_room,
         locker_room_by = case when v_room is null then null else auth.uid() end,
         locker_room_at = case when v_room is null then null else now() end
   where id = p_match;
  return true;
end;
$$;
revoke all on function public.set_locker_room(uuid, text) from public, anon;
grant execute on function public.set_locker_room(uuid, text) to authenticated;
