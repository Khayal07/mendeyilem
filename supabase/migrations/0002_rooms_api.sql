-- Otaq API-si: bir sorğuda oxuma və chat yazısı. İzahı ARCHITECTURE.md §4 və §5.2-dədir.

-- GET /state 2 saniyədən bir gəlir, ona görə hər şey bir sorğudadır. "Buradayam" yazısı da burada olur.
-- p_after = null: mesaj lazım deyil. Kimin nəyi görə bildiyini SQL bilmir, bunu buildRoomView süzür.
create function public.read_room(p_code text, p_token_hash text, p_after bigint)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_room uuid;
  v_player uuid;
begin
  select id into v_room from public.rooms
   where code = p_code and last_active_at > now() - interval '24 hours';
  if not found then return jsonb_build_object('status', 'NOT_FOUND'); end if;

  select id into v_player from public.players
   where room_id = v_room and token_hash = p_token_hash and left_at is null;
  if not found then return jsonb_build_object('status', 'UNAUTHORIZED'); end if;

  -- Kilid sırası: əvvəl rooms, sonra players (leave_room ilə eyni).
  update public.rooms set last_active_at = now()
   where id = v_room and last_active_at < now() - interval '1 minute';
  update public.players set last_seen_at = now()
   where id = v_player and last_seen_at < now() - interval '10 seconds';

  -- Oyun və actions qəsdən bir sorğuda oxunur: hər ikisi eyni andakı vəziyyətdir. Ayrı-ayrı
  -- oxunsaydı, arada gələn seçim games.version-a düşər, amma actions-da görünməyə bilərdi.
  -- Mərhələ keçidi (commit_game) oxunan versiyanın oxunan seçimlərə uyğun olmasına güvənir.
  return (
    select jsonb_build_object(
      'status', 'OK',
      'now', now(),
      'playerId', v_player,
      'room', jsonb_build_object(
        'id', r.id, 'code', r.code, 'hostId', r.host_id, 'settings', r.settings, 'version', r.version
      ),
      'players', (
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'lastSeenAt', p.last_seen_at, 'leftAt', p.left_at
        ) order by p.joined_at, p.id)
          from public.players p where p.room_id = r.id
      ),
      'game', case when g.id is not null then jsonb_build_object(
        'id', g.id, 'phaseId', g.phase_id, 'phaseEndsAt', g.phase_ends_at,
        'version', g.version, 'state', g.state
      ) end,
      'actions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'playerId', a.player_id, 'kind', a.kind, 'targetId', a.target_id
        ))
          from public.actions a where a.phase_id = g.phase_id
      ), '[]'),
      -- Hər kanalın ayrıca son 100 mesajı: mafiya mesajları başqasının limitini yemir.
      'messages', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id, 'gameId', m.game_id, 'channel', m.channel,
          'playerId', m.player_id, 'text', m.text, 'createdAt', m.created_at
        ) order by m.id)
          from unnest(array['all', 'mafia', 'dead']) as c (channel)
          cross join lateral (
            select * from public.messages
             where room_id = r.id and game_id is not distinct from r.game_id
               and messages.channel = c.channel and id > p_after
             order by id desc limit 100
          ) m
      ), '[]')
    )
      from public.rooms r left join public.games g on g.id = r.game_id
     where r.id = v_room
  );
end $$;

-- Chat mesajı, saniyədə 1. Kanala icazəni server yoxlayır.
create function public.post_message(
  p_room uuid, p_game uuid, p_player uuid, p_channel text, p_text text
) returns text language plpgsql set search_path = '' as $$
begin
  -- "for update" mesajların id sırasını yazılma sırası ilə eyni edir. Kilidsiz iki mesaj eyni anda
  -- 10 və 11 id-lərini alıb, əvvəl 11 yazıla bilər. Onda brauzer 11-i görər, after=11 göndərər və
  -- 10-cu mesaj ona heç vaxt gəlməz. id insert vaxtı verilir, ona görə kilid insert-dən əvvəldir.
  perform 1 from public.rooms where id = p_room for update;

  if exists (select 1 from public.messages
              where room_id = p_room and player_id = p_player
                and created_at > clock_timestamp() - interval '1 second') then
    return 'TOO_FAST';
  end if;

  insert into public.messages (room_id, game_id, channel, player_id, text, created_at)
  values (p_room, p_game, p_channel, p_player, p_text, clock_timestamp());
  return 'OK';
end $$;


revoke execute on function public.read_room, public.post_message from public, anon, authenticated;
grant execute on function public.read_room, public.post_message to service_role;
