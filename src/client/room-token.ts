const prefix = "mendeyilem:token:";
const fallback = new Map<string, string | null>();

export function readRoomToken(code: string) {
  if (fallback.has(code)) return fallback.get(code) ?? null;
  try {
    return localStorage.getItem(prefix + code);
  } catch {
    return null;
  }
}

export function saveRoomToken(code: string, token: string) {
  try {
    localStorage.setItem(prefix + code, token);
    fallback.delete(code);
  } catch {
    fallback.set(code, token);
  }
}

export function forgetRoomToken(code: string, token: string) {
  if (readRoomToken(code) !== token) return;
  try {
    localStorage.removeItem(prefix + code);
    fallback.delete(code);
  } catch {
    fallback.set(code, null);
  }
}
