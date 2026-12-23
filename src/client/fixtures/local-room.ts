import type { RoomView } from "@/shared/types";

const prefix = "mendeyilem:fixture:v1:";
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeCode(value: string) {
  return value.trim().toUpperCase();
}

export function isRoomCode(value: string) {
  return value.length === 5 && Array.from(value).every((symbol) => alphabet.includes(symbol));
}

export function readLocalRoom(code: string): RoomView | null {
  try {
    const raw = localStorage.getItem(prefix + code);
    if (!raw) return null;
    const room = JSON.parse(raw) as RoomView;
    return room?.code === code && Array.isArray(room.players) && room.settings && Array.isArray(room.messages)
      && Array.isArray(room.canWriteTo) ? room : null;
  } catch {
    return null;
  }
}

export function saveLocalRoom(room: RoomView) {
  try {
    localStorage.setItem(prefix + room.code, JSON.stringify(room));
    return true;
  } catch {
    return false;
  }
}

export function forgetLocalRoom(code: string) {
  try {
    localStorage.removeItem(prefix + code);
  } catch {
    // The in-memory preview still works when browser storage is unavailable.
  }
}

export function newRoomCode(excluded: string) {
  let code: string;
  do {
    code = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  } while (code === excluded || readLocalRoom(code));
  return code;
}
