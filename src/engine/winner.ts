import type { Winner } from "../shared/types";
import type { GameState } from "./types";

const QUIET_ROUNDS_FOR_DRAW = 3;

// Şərtlərin sırası vacibdir: SPEC §3 "Qalib".
export function checkWinner(state: GameState): Winner | null {
  const alive = state.players.filter((p) => p.alive);
  const mafia = alive.filter((p) => p.role === "mafia" || p.role === "don").length;
  const maniacAlive = alive.some((p) => p.role === "maniac");

  if (alive.length === 0) return "draw";
  if (mafia === 0 && !maniacAlive) return "town";
  if (!maniacAlive && mafia >= alive.length - mafia) return "mafia";
  if (mafia === 0 && alive.length <= 2) return "maniac";
  if (state.quietRounds >= QUIET_ROUNDS_FOR_DRAW) return "draw";
  return null;
}
