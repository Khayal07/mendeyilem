import type { ActiveRoom } from "./game-view";
import type { Ballot } from "@/shared/types";

export type VoteCommand = { phaseId: string; kind: "vote"; targetId: string | null };

export function votingAction(room: ActiveRoom) {
  if (room.game.phase !== "voting" || room.game.myRole === null
    || !room.players.some((player) => player.id === room.meId && player.status === "alive")) return undefined;
  return room.game.actions.find((action) => action.kind === "vote");
}

export function votesByTarget(votes: readonly Ballot[]) {
  const totals = new Map<string | null, number>();
  for (const ballot of votes) totals.set(ballot.targetId, (totals.get(ballot.targetId) ?? 0) + 1);
  return totals;
}
