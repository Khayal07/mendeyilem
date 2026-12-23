export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeCode(value: string) {
  return value.trim().toUpperCase();
}

export function isRoomCode(value: string) {
  return value.length === 5 && Array.from(value).every((symbol) => ROOM_CODE_ALPHABET.includes(symbol));
}
