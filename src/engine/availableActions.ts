import type { ActionKind, AvailableAction } from "../shared/types";
import type { GameState } from "./types";

// Edilmiş seçimi engine bilmir, chosen və chosenId-ni server doldurur.
export function availableActions(state: GameState, playerId: string): AvailableAction[] {
  const me = state.players.find((p) => p.id === playerId);
  if (!me?.alive) return [];

  const alive = state.players.filter((p) => p.alive);
  const others = alive.filter((p) => p.id !== me.id).map((p) => p.id);
  if (state.phase === "voting") return [action("vote", others)];
  if (state.phase !== "night") return [];

  const notMafia = alive.filter((p) => p.role !== "mafia" && p.role !== "don").map((p) => p.id);
  const firstNight = state.round === 1; // qətl və həkim yoxdur

  switch (me.role) {
    case "citizen":
      return [action("suspect", others)];
    case "mafia":
    case "don":
      return [firstNight ? action("suspect", others) : action("mafia_kill", notMafia)];
    case "commissar": // iki hərəkətdən biri, son seçilən sayılır
      return firstNight
        ? [action("commissar_check", others)]
        : [action("commissar_check", others), action("commissar_kill", others)];
    case "doctor": {
      if (firstNight) return [action("suspect", others)];
      const canSave = state.doctorSelfSaveUsed ? others : alive.map((p) => p.id);
      return [action("doctor_save", canSave.filter((id) => id !== state.lastDoctorTargetId))];
    }
    case "mistress":
      return [action("mistress_block", others.filter((id) => id !== state.lastMistressTargetId))];
    case "maniac":
      return [firstNight ? action("suspect", others) : action("maniac_kill", others)];
  }
}

function action(kind: ActionKind, targetIds: string[]): AvailableAction {
  return { kind, targetIds, chosen: false, chosenId: null };
}
