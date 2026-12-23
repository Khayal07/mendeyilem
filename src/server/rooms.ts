import { randomInt, randomUUID } from "node:crypto";
import { removePlayer } from "../engine/phases";
import type { JoinRequest, JoinResponse, MessageRequest, OkResponse } from "../shared/api";
import type { RoomSettings, RoomView } from "../shared/types";
import { buildRoomView, ONLINE_SECONDS, secondsAway } from "./buildRoomView";
import * as db from "./db";
import { ApiError } from "./http";
import { bearerToken, hashToken, newRoomCode, newToken, parseRoomCode } from "./token";

const HOST_AWAY_SECONDS = 60;
const REMOVE_AWAY_SECONDS = 60;
const SETTINGS_ATTEMPTS = 3;
// Oyunun sonunda hamı birdən çıxır və hər dəfə yalnız biri yaza bilir.
// Əsl Postgres-də 12 nəfər üçün ən çoxu 12 cəhd lazım olub.
const LEAVE_ATTEMPTS = 25;
const MAX_CODE_ATTEMPTS = 5;

const DEFAULT_SETTINGS: RoomSettings = {
  mode: "online",
  revealRoleOnDeath: true,
  mafiaCount: "auto",
  roles: { doctor: true, don: true, mistress: true, maniac: true },
  discussionSeconds: 180,
  voice: false, // 3-cü mərhələyə qədər
};

const OK: OkResponse = { ok: true };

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
  return withRetry(SETTINGS_ATTEMPTS, async () => {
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

// Çıxış və çıxarılma. Bu, gecədə "Hazıram" basmayan son adam idisə, gecə tamamlanır (isNightComplete),
// amma keçid hələ burada deyil: /advance ilə birlikdə növbəti PR-da əlavə olunur.
function takeOut(data: db.RoomSnapshot, playerId: string): Promise<boolean> {
  const state = data.game && removePlayer(data.game.state, playerId);
  const hostId = chooseHost(data, data.players.filter((p) => p.id !== playerId));
  return db.leaveRoom(data, playerId, hostId, state);
}

// Hazırkı host qalır, yoxdursa ən əvvəl girmiş onlayn oyunçu (players giriş sırası ilədir).
function chooseHost(
  { now, room }: db.RoomSnapshot, players: db.RoomSnapshot["players"],
): string | null {
  const present = players.filter((p) => p.leftAt === null);
  const host = present.find((p) => p.id === room.hostId);
  if (host && secondsAway(now, host) < HOST_AWAY_SECONDS) return host.id;
  return present.find((p) => secondsAway(now, p) < ONLINE_SECONDS)?.id ?? null;
}

function requireHost({ playerId, room }: db.RoomSnapshot): void {
  if (playerId !== room.hostId) throw new ApiError("NOT_HOST");
}

// Yalnız otaqda olan oyunçu üçün. after verilməyibsə, mesajlar oxunmur.
async function readRoom(
  request: Request, code: string, after: number | null = null,
): Promise<db.RoomSnapshot> {
  const token = bearerToken(request);
  if (!token) throw new ApiError("UNAUTHORIZED");
  const result = await db.readRoom(roomCode(code), hashToken(token), after);
  if (result.status !== "OK") throw new ApiError(result.status);
  return result;
}

function roomCode(input: string): string {
  const code = parseRoomCode(input);
  if (!code) throw new ApiError("NOT_FOUND");
  return code;
}

function newPlayer(name: string) {
  const token = newToken();
  return { token, player: { id: randomUUID(), name, tokenHash: hashToken(token) } };
}

// false: oxu ilə yazı arasında otaq və ya oyun dəyişib. Hər cəhd yenidən oxuyur və yoxlayır.
// Təsadüfi gözləmə toqquşanları bir-birindən ayırır.
async function withRetry(
  maxAttempts: number, attempt: () => Promise<boolean>,
): Promise<OkResponse> {
  for (let i = 0; i < maxAttempts; i++) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, randomInt(10, 61)));
    if (await attempt()) return OK;
  }
  throw new ApiError("INTERNAL");
}
