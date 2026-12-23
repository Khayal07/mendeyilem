import { randomUUID } from "node:crypto";
import { removePlayer } from "../engine/phases";
import type { JoinRequest, JoinResponse, MessageRequest, OkResponse } from "../shared/api";
import type { RoomSettings, RoomView } from "../shared/types";
import { buildRoomView, isOnline, secondsAway } from "./buildRoomView";
import * as db from "./db";
import { ApiError } from "./http";
import { OK, readRoom, requireHost, ROOM_ATTEMPTS, roomCode, withRetry } from "./member";
import { hashToken, newRoomCode, newToken } from "./token";
import { advanceAfterWrite } from "./transition";

const HOST_AWAY_SECONDS = 60;
const REMOVE_AWAY_SECONDS = 60;
// Oyunun sonunda hamı birdən çıxır və hər dəfə yalnız biri yaza bilir.
// Əsl Postgres-də 12 nəfər üçün ən çoxu 12 cəhd lazım olub.
const LEAVE_ATTEMPTS = 25;
const MAX_CODE_ATTEMPTS = 5;

const DEFAULT_SETTINGS: RoomSettings = {
  mode: "online",
  revealRoleOnDeath: true,
  mafiaCount: "auto",
  roles: { doctor: true, don: true, mistress: true, maniac: true },
  votingSeconds: 120,
  voice: false, // 3-cü mərhələyə qədər
};

export async function createRoom({ name }: JoinRequest): Promise<JoinResponse> {
  const { token, player } = newPlayer(name);
  for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) {
    const code = newRoomCode();
    if (await db.createRoom(code, DEFAULT_SETTINGS, player)) return { code, token, playerId: player.id };
  }
  throw new ApiError("INTERNAL");
}

export async function joinRoom(input: string, { name }: JoinRequest): Promise<JoinResponse> {
  const code = roomCode(input);
  const { token, player } = newPlayer(name);
  const result = await db.joinRoom(code, player);
  if (result !== "OK") throw new ApiError(result);
  return { code, token, playerId: player.id };
}

export async function getState(request: Request, code: string, after: number): Promise<RoomView> {
  const data = await readRoom(request, code, after);
  const hostId = chooseHost(data, data.players);
  // Yazı alınmasa, başqa sorğu qabaqlayıb: nəticəsi növbəti sorğuda görünəcək.
  if (hostId !== data.room.hostId && await db.updateRoom(data, { host_id: hostId })) {
    data.room.hostId = hostId;
  }
  return buildRoomView(data.playerId, data);
}

export async function changeSettings(
  request: Request, code: string, settings: RoomSettings,
): Promise<OkResponse> {
  return withRetry(ROOM_ATTEMPTS, async () => {
    const data = await readRoom(request, code);
    requireHost(data);
    if (data.game) throw new ApiError("NOT_ALLOWED", "Ayarlar yalnız lobbidə dəyişir");
    return db.updateRoom(data, { settings });
  });
}

export async function sendMessage(
  request: Request, code: string, { channel, text }: MessageRequest,
): Promise<OkResponse> {
  const data = await readRoom(request, code);
  if (!buildRoomView(data.playerId, data).canWriteTo.includes(channel)) {
    throw new ApiError("NOT_ALLOWED", "İndi bu chata yaza bilməzsən");
  }
  const result = await db.postMessage(data, channel, text);
  if (result !== "OK") throw new ApiError(result);
  return OK;
}

export async function leaveRoom(request: Request, code: string): Promise<OkResponse> {
  return withRetry(LEAVE_ATTEMPTS, async () => {
    const data = await readRoom(request, code);
    return takeOut(data, data.playerId);
  });
}

export async function removeFromRoom(
  request: Request, code: string, targetId: string,
): Promise<OkResponse> {
  return withRetry(LEAVE_ATTEMPTS, async () => {
    const data = await readRoom(request, code);
    requireHost(data);
    if (targetId === data.playerId) throw new ApiError("NOT_ALLOWED", "Özünü çıxara bilməzsən");

    const target = data.players.find((p) => p.id === targetId && p.leftAt === null);
    if (!target) throw new ApiError("NOT_ALLOWED", "Bu oyunçu otaqda deyil");

    const isPlaying = data.game !== null && data.game.state.phase !== "finished";
    if (isPlaying && secondsAway(data.now, target) < REMOVE_AWAY_SECONDS) {
      throw new ApiError("NOT_ALLOWED", "Oyun gedərkən yalnız əlaqəsi kəsilən oyunçunu çıxarmaq olar");
    }
    return takeOut(data, targetId);
  });
}

// Çıxış və çıxarılma.
async function takeOut(data: db.RoomSnapshot, playerId: string): Promise<boolean> {
  const { game } = data;
  const state = game && removePlayer(game.state, playerId);
  const hostId = chooseHost(data, data.players.filter((p) => p.id !== playerId));
  if (!await db.leaveRoom(data, playerId, hostId, state)) return false;

  // Çıxan "Hazıram" basmayan və ya səs verməyən son adam ola bilər. Tokeni artıq yaramır, yenidən oxumaq da lazım
  // deyil: leave_room versiyanı yoxlayıb, yəni yeni vəziyyət məlumdur. Bu arada başqası yazıbsa,
  // keçidi o yoxlayır, ona görə bir cəhd bəsdir.
  if (game && state) {
    const after = { ...data, game: { ...game, state, version: game.version + 1 } };
    await advanceAfterWrite(async () => after, 1);
  }
  return true;
}

// Hazırkı host qalır, yoxdursa ən əvvəl girmiş onlayn oyunçu (players giriş sırası ilədir).
function chooseHost(
  { now, room }: db.RoomSnapshot, players: db.RoomSnapshot["players"],
): string | null {
  const present = players.filter((p) => p.leftAt === null);
  const host = present.find((p) => p.id === room.hostId);
  if (host && secondsAway(now, host) < HOST_AWAY_SECONDS) return host.id;
  return present.find((p) => isOnline(now, p))?.id ?? null;
}

function newPlayer(name: string) {
  const token = newToken();
  return { token, player: { id: randomUUID(), name, tokenHash: hashToken(token) } };
}
