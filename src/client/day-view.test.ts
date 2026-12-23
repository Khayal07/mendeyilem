import { expect, it } from "vitest";
import { applyVoteFixture, makeVotingRoom } from "./fixtures/day";
import { votingAction, votesByTarget } from "./day-view";

it("səs dəyişəndə oyunçunun bir səsi qalır və «Heç kim» ayrıca sayılır", () => {
  const room = makeVotingRoom("alive", true);
  const next = applyVoteFixture(room, { kind: "vote", phaseId: room.game.phaseId, targetId: null }).room!;
  expect(votingAction(next)).toMatchObject({ chosen: true, chosenId: null });
  expect(next.game.votes.filter(({ voterId }) => voterId === next.meId)).toHaveLength(1);
  expect(votesByTarget(next.game.votes).get(null)).toBe(2);
});

it("hədəf siyahısından kənara, ölü və tamaşaçı adından səs qəbul edilmir", () => {
  const room = makeVotingRoom();
  expect(applyVoteFixture(room, { kind: "vote", phaseId: room.game.phaseId, targetId: room.meId }).error).toBeTruthy();
  for (const viewer of ["dead", "spectator"] as const) {
    const preview = makeVotingRoom(viewer);
    expect(votingAction(preview)).toBeUndefined();
    expect(applyVoteFixture(preview, { kind: "vote", phaseId: preview.game.phaseId, targetId: null }).error).toBeTruthy();
    expect(preview.game.votes.length).toBeGreaterThan(0);
  }
});
