import * as db from "./db";
import { ApiError } from "./http";
import { bearerToken, hashToken } from "./token";

const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000; // read_room və join_room da bu vaxtdan sonra otağı bağlı sayır

export async function deleteOldRooms(request: Request): Promise<{ deleted: number }> {
  requireCronSecret(request);
  const cutoff = new Date(Date.now() - ROOM_LIFETIME_MS);
  return { deleted: await db.deleteRoomsBefore(cutoff) };
}

// CRON_SECRET təyin olunmayıbsa, yol hamıya bağlıdır. Hash-lər müqayisə olunur ki,
// cavabın vaxtından açar tapılmasın.
function requireCronSecret(request: Request): void {
  const secret = process.env.CRON_SECRET;
  const token = bearerToken(request);
  if (!secret || !token || hashToken(token) !== hashToken(secret)) {
    throw new ApiError("UNAUTHORIZED", "Açar düzgün deyil");
  }
}
