import { createHash, randomBytes, randomInt } from "node:crypto";

// Qarışan simvollar (0 O 1 I L) yoxdur.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

export const newRoomCode = (): string =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

// null: belə kod ola bilməz.
export function parseRoomCode(input: string): string | null {
  const code = input.toUpperCase();
  const isValid = code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
  return isValid ? code : null;
}

export const newToken = (): string => randomBytes(32).toString("base64url");

// Bazada yalnız bu saxlanır.
export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const bearerToken = (request: Request): string | null =>
  request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1] ?? null;
