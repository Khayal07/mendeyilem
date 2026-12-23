-- Mən Deyiləm: cədvəllər, atomik yazılar, icazələr. İzahı ARCHITECTURE.md §4-dədir.

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid,
  settings jsonb not null,
  game_id uuid,
  version int not null default 0,
  last_active_at timestamptz not null default now()
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms on delete cascade,
  name text not null,
  token_hash text not null unique,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz
);
create unique index players_name on public.players (room_id, lower(name)) where left_at is null;
create index players_room on public.players (room_id);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms on delete cascade,
  state jsonb not null,
  phase_id uuid not null default gen_random_uuid(),
  phase_ends_at timestamptz,
  version int not null default 0
);

create table public.actions (
  phase_id uuid not null,
  game_id uuid not null references public.games on delete cascade,
  player_id uuid not null references public.players on delete cascade,
  kind text not null,
  target_id uuid,
  primary key (phase_id, player_id, kind)
);

create table public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms on delete cascade,
  game_id uuid references public.games on delete cascade,
  channel text not null,
  player_id uuid not null references public.players on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);
create index messages_room on public.messages (room_id, id);

-- Policy yoxdur: baza yalnız serverin açarı ilə oxunur.
alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.games enable row level security;
alter table public.actions enable row level security;
alter table public.messages enable row level security;


-- Seçim və ya səs. false = gec qaldın, mərhələ bitib.
create function public.submit_action(
  p_game uuid, p_phase uuid, p_player uuid, p_kind text, p_target uuid
) returns boolean language plpgsql set search_path = '' as $$
begin
  update public.games set version = version + 1
   where id = p_game and phase_id = p_phase and clock_timestamp() < phase_ends_at;
  if not found then return false; end if;

  -- "Hazıram" basandan sonra seçim dəyişmir
  if exists (select 1 from public.actions
              where phase_id = p_phase and player_id = p_player and kind = 'ready') then
    return false;
  end if;

  insert into public.actions (phase_id, game_id, player_id, kind, target_id)
  values (p_phase, p_game, p_player, p_kind, p_target)
  on conflict (phase_id, player_id, kind) do update set target_id = excluded.target_id;
  return true;
end $$;

-- Mərhələ keçidi. false = başqası qabaqladı və ya yeni seçim gəldi, yenidən oxu.
-- p_seconds = null: mərhələnin müddəti yoxdur (finished).
create function public.commit_game(p_game uuid, p_version int, p_state jsonb, p_seconds int)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.games
     set state = p_state, version = version + 1, phase_id = gen_random_uuid(),
         phase_ends_at = clock_timestamp() + make_interval(secs => p_seconds)
   where id = p_game and version = p_version;
  return found;
end $$;

-- Otaq və host birlikdə. false = kod tutulub, başqa kod seç.
create function public.create_room(
  p_code text, p_settings jsonb, p_player uuid, p_name text, p_token_hash text
) returns boolean language plpgsql set search_path = '' as $$
declare
  v_room uuid;
begin
  insert into public.rooms (code, settings, host_id) values (p_code, p_settings, p_player)
  on conflict (code) do nothing
  returning id into v_room;
  if v_room is null then return false; end if;

  insert into public.players (id, room_id, name, token_hash)
  values (p_player, v_room, p_name, p_token_hash);
  return true;
end $$;

-- Giriş. Otağın sətri kilidlənir, ona görə yoxlama ilə yazı arasında başqası girə bilmir.
create function public.join_room(p_code text, p_player uuid, p_name text, p_token_hash text)
returns text language plpgsql set search_path = '' as $$
declare
  v_room uuid;
begin
  select id into v_room from public.rooms
   where code = p_code and last_active_at > now() - interval '24 hours'
     for update;
  if not found then return 'NOT_FOUND'; end if;

  if (select count(*) from public.players where room_id = v_room and left_at is null) >= 20 then
    return 'ROOM_FULL';
  end if;
  if exists (select 1 from public.players
              where room_id = v_room and left_at is null and lower(name) = lower(p_name)) then
    return 'NAME_TAKEN';
  end if;

  insert into public.players (id, room_id, name, token_hash)
  values (p_player, v_room, p_name, p_token_hash);
  update public.rooms set version = version + 1, last_active_at = now() where id = v_room;
  return 'OK';
end $$;

-- Oyun yaranır və otağa bağlanır. false = versiya köhnədir və ya oyun artıq var.
create function public.start_game(p_room uuid, p_version int, p_state jsonb, p_seconds int)
returns boolean language plpgsql set search_path = '' as $$
declare
  v_game uuid := gen_random_uuid();
begin
  update public.rooms set game_id = v_game, version = version + 1, last_active_at = now()
   where id = p_room and version = p_version and game_id is null;
  if not found then return false; end if;

  insert into public.games (id, room_id, state, phase_ends_at)
  values (v_game, p_room, p_state, clock_timestamp() + make_interval(secs => p_seconds));
  return true;
end $$;

-- Çıxış və ya çıxarılma. Yeni hostu və vəziyyəti server hesablayır.
-- Lobbidə p_game_version və p_state null-dur. false = nəsə dəyişib, yenidən oxu.
create function public.leave_room(
  p_room uuid, p_version int, p_player uuid, p_host uuid, p_game_version int, p_state jsonb
) returns boolean language plpgsql set search_path = '' as $$
declare
  v_game uuid;
begin
  -- Bütün yoxlamalar yazılardan əvvəldir: false qayıdanda heç nə yazılmamış olur.
  select game_id into v_game from public.rooms
   where id = p_room and version = p_version
     for update;
  if not found then return false; end if;
  if not exists (select 1 from public.players
                  where id = p_player and room_id = p_room and left_at is null) then
    return false;
  end if;

  if v_game is not null then
    -- Mərhələ dəyişibsə, bu yalnız finished ola bilər: yeni phase_id, vaxt yoxdur.
    update public.games
       set state = p_state, version = version + 1,
           phase_id = case when state->>'phase' = p_state->>'phase' then phase_id
                           else gen_random_uuid() end,
           phase_ends_at = case when state->>'phase' = p_state->>'phase' then phase_ends_at end
     where id = v_game and version = p_game_version;
    if not found then return false; end if;
  end if;

  update public.players set left_at = now() where id = p_player;
  update public.rooms set host_id = p_host, version = version + 1, last_active_at = now()
   where id = p_room;
  return true;
end $$;


-- İcazələr. Əvvəl hamıdan hər şey alınır, sonra serverə yalnız lazım olan verilir.
revoke all on table public.rooms, public.players, public.games, public.actions, public.messages
  from public, anon, authenticated, service_role;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.rooms to service_role;
grant select, insert, update on table public.players, public.games, public.actions to service_role;
grant select, insert on table public.messages to service_role;

-- Postgres yeni funksiyanı hamıya açır, ona görə "public"dən də alınmalıdır.
revoke execute on function
  public.submit_action, public.commit_game, public.create_room,
  public.join_room, public.start_game, public.leave_room
  from public, anon, authenticated;
grant execute on function
  public.submit_action, public.commit_game, public.create_room,
  public.join_room, public.start_game, public.leave_room
  to service_role;
