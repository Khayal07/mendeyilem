import { availableActions } from "./availableActions";
import type { Action, GameState } from "./types";

// Çıxanın seçimi, çıxana yönələn seçim və qaydaya uymayan hədəf sayılmır.
export function isAllowed(state: GameState, { playerId, kind, targetId }: Action): boolean {
  const option = availableActions(state, playerId).find((a) => a.kind === kind);
  return option !== undefined && (targetId === null || option.targetIds.includes(targetId));
}

// Ən çox səs alanlar. "Heç kim" ən çoxdursa və ya bərabərdirsə, yaxud səs yoxdursa, boşdur.
export function leaders(state: GameState, votes: Action[]): string[] {
  const count = (targetId: string | null) => votes.filter((v) => v.targetId === targetId).length;
  const most = Math.max(...state.players.map((p) => count(p.id)));
  if (most === 0 || count(null) >= most) return [];
  return state.players.filter((p) => count(p.id) === most).map((p) => p.id);
}
