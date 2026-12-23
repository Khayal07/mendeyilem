import type { Action, GameState } from "../engine/types";
import type { Channel, RoomSettings } from "../shared/types";
import type { RoomData } from "./buildRoomView";
import { supabase } from "./supabase";

// Bazaya bütün müraciətlər buradadır. SQL funksiyaları: supabase/migrations.

type StoredGame = NonNullable<RoomData["game"]> & { version: number };

export interface RoomSnapshot extends RoomData {
  playerId: string; // tokenin sahibi
  room: RoomData["room"] & { id: string; version: number };
  game: StoredGame | null;
}

type ReadResult = ({ status: "OK" } & RoomSnapshot) | { status: "NOT_FOUND" | "UNAUTHORIZED" };

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as T;
}

// after = null: mesajlar lazım deyil.
export const readRoom = (code: string, tokenHash: string, after: number | null) =>
  rpc<ReadResult>("read_room", { p_code: code, p_token_hash: tokenHash, p_after: after });

interface NewPlayer { id: string; name: string; tokenHash: string }

export const createRoom = (code: string, settings: RoomSettings, host: NewPlayer) =>
  rpc<boolean>("create_room", {
    p_code: code, p_settings: settings,
    p_player: host.id, p_name: host.name, p_token_hash: host.tokenHash,
  });

export const joinRoom = (code: string, player: NewPlayer) =>
  rpc<"OK" | "NOT_FOUND" | "ROOM_FULL" | "NAME_TAKEN">("join_room", {
    p_code: code, p_player: player.id, p_name: player.name, p_token_hash: player.tokenHash,
  });

export const leaveRoom = (
  { room, game }: RoomSnapshot, playerId: string, hostId: string | null, state: GameState | null,
) =>
  rpc<boolean>("leave_room", {
    p_room: room.id, p_version: room.version, p_player: playerId, p_host: hostId,
    p_game_version: game?.version ?? null, p_state: state,
  });

export const startGame = ({ room }: RoomSnapshot, state: GameState, seconds: number | null) =>
  rpc<boolean>("start_game", {
    p_room: room.id, p_version: room.version, p_state: state, p_seconds: seconds,
  });

export const submitAction = (game: StoredGame, { playerId, kind, targetId }: Action) =>
  rpc<boolean>("submit_action", {
    p_game: game.id, p_phase: game.phaseId, p_player: playerId, p_kind: kind, p_target: targetId,
  });

export const commitGame = (game: StoredGame, state: GameState, seconds: number | null) =>
  rpc<boolean>("commit_game", {
    p_game: game.id, p_version: game.version, p_state: state, p_seconds: seconds,
  });

export const postMessage = (
  { room, game, playerId }: RoomSnapshot, channel: Channel, text: string,
) =>
  rpc<"OK" | "TOO_FAST">("post_message", {
    p_room: room.id, p_game: game?.id ?? null, p_player: playerId, p_channel: channel, p_text: text,
  });

// Bitmiş mərhələ üçün də işləyir.
export async function hasReady(phaseId: string, playerId: string): Promise<boolean> {
  const { data, error } = await supabase().from("actions").select("kind")
    .eq("phase_id", phaseId).eq("player_id", playerId).eq("kind", "ready");
  if (error) throw new Error(`actions: ${error.message}`);
  return data.length > 0;
}

// false = otaq oxunandan sonra dəyişib.
export async function updateRoom(
  { room }: RoomSnapshot,
  changes: { settings: RoomSettings } | { host_id: string | null } | { game_id: null },
): Promise<boolean> {
  const { data, error } = await supabase().from("rooms")
    .update({ ...changes, version: room.version + 1 })
    .eq("id", room.id).eq("version", room.version)
    .select("id");
  if (error) throw new Error(`rooms: ${error.message}`);
  return data.length === 1;
}

// Oyunçular, oyunlar, seçimlər və mesajlar cascade ilə silinir. Silinən otaqların sayını qaytarır.
export async function deleteRoomsBefore(cutoff: Date): Promise<number> {
  const { count, error } = await supabase().from("rooms")
    .delete({ count: "exact" }).lt("last_active_at", cutoff.toISOString());
  if (error) throw new Error(`rooms: ${error.message}`);
  if (count === null) throw new Error("rooms: silinənlərin sayı gəlmədi");
  return count;
}
