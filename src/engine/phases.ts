import { PHASE_SECONDS } from "../shared/constants";
import type { Phase, RoomSettings } from "../shared/types";
import { isNightComplete, resolveNight } from "./night";
import type { Action, GameState, Rng } from "./types";
import { isVotingComplete, resolveVoting } from "./voting";
import { checkWinner } from "./winner";

// Vaxtın bitdiyini server yoxlayır, burada yalnız növbəti vəziyyət hesablanır.
export function advancePhase(state: GameState, actions: Action[], rng: Rng): GameState {
  switch (state.phase) {
    case "role_reveal":
      return { ...state, phase: "night" };
    case "night":
      return { ...resolveNight(state, actions, rng), phase: "morning" };
    case "morning":
      return finishIfWon(state) ?? { ...state, phase: "discussion" };
    case "discussion":
      return { ...state, phase: "voting" };
    case "voting":
      return { ...resolveVoting(state, actions), phase: "vote_result" };
    case "vote_result":
      return finishIfWon(state) ?? { ...state, phase: "night", round: state.round + 1, votes: [] };
    case "finished":
      return state;
  }
}

export function removePlayer(state: GameState, playerId: string): GameState {
  const isPlaying = state.players.some((p) => p.id === playerId && p.alive);
  if (!isPlaying || state.phase === "finished") return state;

  const { round } = state;
  const after: GameState = {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, alive: false } : p)),
    events: [...state.events, { id: `${round}:left:${playerId}`, round, type: "left", playerId }],
    quietRounds: 0,
  };

  // Elan mərhələlərində qalib mərhələnin sonunda yoxlanılır.
  if (state.phase === "morning" || state.phase === "vote_result") return after;
  return finishIfWon(after) ?? after;
}

// Vaxtı gözləmədən bitən mərhələ: gecə hamı "Hazıram" basıb və ya səsvermədə hamı səs verib.
export function isPhaseComplete(state: GameState, actions: Action[]): boolean {
  return isNightComplete(state, actions) || isVotingComplete(state, actions);
}

// null: mərhələnin bitmə vaxtı yoxdur.
export function phaseSeconds(phase: Phase, settings: RoomSettings): number | null {
  if (phase === "finished") return null;
  if (phase === "voting") return settings.votingSeconds;
  return PHASE_SECONDS[phase];
}

function finishIfWon(state: GameState): GameState | null {
  const winner = checkWinner(state);
  return winner && { ...state, phase: "finished", winner };
}
