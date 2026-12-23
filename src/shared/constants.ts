import type { Phase } from "./types";

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 20;

// Avtomatik mafiya sayı, Don daxil. Real oyunlardan sonra burada dəyişdirilir.
export const MAFIA_TABLE = [
  { minPlayers: 5, mafia: 1 },
  { minPlayers: 9, mafia: 2 },
  { minPlayers: 14, mafia: 3 },
  { minPlayers: 19, mafia: 4 },
] as const;

export const ROLE_MIN_PLAYERS = { doctor: 5, mistress: 7, maniac: 8 } as const;
export const DON_MIN_MAFIA = 2;

// discussion host ayarından gəlir, finished-in müddəti yoxdur.
export const PHASE_SECONDS = {
  role_reveal: 15,
  night: 45,
  morning: 10,
  voting: 30,
  vote_result: 10,
} as const satisfies Record<Exclude<Phase, "discussion" | "finished">, number>;
