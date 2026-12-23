import { randomInt } from "node:crypto";
import type { OkResponse } from "../shared/api";
import * as db from "./db";
import { ApiError } from "./http";
import { bearerToken, hashToken, parseRoomCode } from "./token";

// Otaq və oyun yollarının ortaq addımları: tokenlə oxu, host yoxlaması, təkrar cəhd.

export const ROOM_ATTEMPTS = 3;
export const OK: OkResponse = { ok: true };

// Yalnız otaqda olan oyunçu üçün. after verilməyibsə, mesajlar oxunmur.
export async function readRoom(
  request: Request, code: string, after: number | null = null,
): Promise<db.RoomSnapshot> {
  const token = bearerToken(request);
  if (!token) throw new ApiError("UNAUTHORIZED");
  const result = await db.readRoom(roomCode(code), hashToken(token), after);
  if (result.status !== "OK") throw new ApiError(result.status);
  return result;
}

export function roomCode(input: string): string {
  const code = parseRoomCode(input);
  if (!code) throw new ApiError("NOT_FOUND");
  return code;
}

export function requireHost({ playerId, room }: db.RoomSnapshot): void {
  if (playerId !== room.hostId) throw new ApiError("NOT_HOST");
}

// false: oxu ilə yazı arasında otaq və ya oyun dəyişib. Hər cəhd yenidən oxuyur və yoxlayır.
export async function withRetry(
  maxAttempts: number, attempt: () => Promise<boolean>,
): Promise<OkResponse> {
  for (let i = 0; i < maxAttempts; i++) {
    if (i > 0) await randomPause();
    if (await attempt()) return OK;
  }
  throw new ApiError("INTERNAL");
}

// Toqquşanları bir-birindən ayırır.
export const randomPause = () =>
  new Promise<void>((resolve) => { setTimeout(resolve, randomInt(10, 61)); });
