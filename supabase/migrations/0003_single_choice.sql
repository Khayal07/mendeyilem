-- Bir mərhələdə oyunçunun yalnız son seçimi qalır: komissar yoxlamaqla vurmaq arasında
-- dəyişəndə əvvəlki seçimi silinir. "Hazıram" seçim deyil, ona toxunulmur.
create or replace function public.submit_action(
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

  if p_kind <> 'ready' then
    delete from public.actions
     where phase_id = p_phase and player_id = p_player and kind <> p_kind;
  end if;

  insert into public.actions (phase_id, game_id, player_id, kind, target_id)
  values (p_phase, p_game, p_player, p_kind, p_target)
  on conflict (phase_id, player_id, kind) do update set target_id = excluded.target_id;
  return true;
end $$;

grant delete on table public.actions to service_role;
