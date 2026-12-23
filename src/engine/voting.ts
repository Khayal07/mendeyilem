import { isAllowed, leaders } from "./choices";
import type { Action, GameState, StateEvent } from "./types";

// Qalib və mərhələ burada dəyişmir.
export function resolveVoting(state: GameState, actions: Action[]): GameState {
  const { round } = state;
  const votes = actions.filter((a) => a.kind === "vote" && isAllowed(state, a));

  const top = leaders(state, votes);
  const lynchedId = top.length === 1 ? top[0] : null;
  const event: StateEvent = lynchedId
    ? { id: `${round}:lynched:${lynchedId}`, round, type: "lynched", playerId: lynchedId }
    : { id: `${round}:nobody_lynched`, round, type: "nobody_lynched" };
  const events = [...state.events, event];

  const someoneGone = events.some(
    (e) => e.round === round && (e.type === "died" || e.type === "lynched" || e.type === "left"),
  );

  return {
    ...state,
    players: state.players.map((p) => (p.id === lynchedId ? { ...p, alive: false } : p)),
    events,
    votes: votes.map(({ playerId, targetId }) => ({ voterId: playerId, targetId })),
    quietRounds: someoneGone || round === 1 ? 0 : state.quietRounds + 1,
  };
}
