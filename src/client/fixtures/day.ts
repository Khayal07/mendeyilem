import type { Ballot, ChatMessage, PlayerView, Role, Winner } from "@/shared/types";
import { votingAction, type VoteCommand } from "../day-view";
import type { ActiveRoom } from "../game-view";
import { makeGameRoom } from "./game";

export type DayViewer = "alive" | "dead" | "spectator";

export function makeDiscussionRoom(viewer: DayViewer = "alive"): ActiveRoom {
  const room = makeGameRoom({ phase: "morning", round: 1, role: "commissar", viewer });
  const ts = room.serverTime;
  const player = (id: string) => room.players.find((entry) => entry.id === id);
  const dialogue: [string, string][] = [
    ["p1", "Nərmin, niyə hələ heç nə deməmisən?"],
    ["p3", "Əvvəl hamını dinləmək istədim."],
    ["p0", "Məncə, Nərminin dedikləri bir-birini tutmur."],
    ["p4", "Mən də ondan şübhələnirəm."],
  ];
  const messages: ChatMessage[] = dialogue.filter(([id]) => id !== room.meId || viewer === "alive")
    .map(([id, text], index) => ({
      id: index + 1, channel: "all", playerId: id, name: player(id)?.name ?? "Oyunçu",
      text, createdAt: new Date(Date.parse(ts) + (index >= 2 ? 60_000 : 0)).toISOString(),
    }));
  if (viewer === "dead") messages.push({
    id: 5, channel: "dead", playerId: "p6", name: "Rauf",
    text: "Səncə bu raund kimə səs verəcəklər?", createdAt: ts,
  });
  const players: PlayerView[] = room.players.map((entry) => ({
    ...entry, status: viewer === "dead" && entry.id === "p6" ? "dead" : entry.status,
  }));

  return {
    ...room, players, messages,
    canWriteTo: viewer === "alive" ? ["all"] : viewer === "dead" ? ["dead"] : [],
    game: {
      ...room.game, phase: "discussion", phaseId: "preview-discussion-1",
      phaseEndsAt: new Date(Date.parse(ts) + 134_000).toISOString(), events: [],
    },
  };
}

const sampleBallots: Ballot[] = [
  { voterId: "p1", targetId: "p3" },
  { voterId: "p2", targetId: null },
  { voterId: "p3", targetId: "p2" },
  { voterId: "p4", targetId: "p3" },
  { voterId: "p5", targetId: "p3" },
  { voterId: "p6", targetId: "p4" },
];

export function makeVotingRoom(viewer: DayViewer = "alive", selected = false, expired = false): ActiveRoom {
  const room = makeDiscussionRoom(viewer);
  const chosen = viewer === "alive" && selected;
  const votes = sampleBallots.filter((ballot) => viewer !== "dead" || ballot.voterId !== "p6");
  return {
    ...room,
    game: {
      ...room.game, phase: "voting", phaseId: "preview-voting-1",
      phaseEndsAt: new Date(Date.parse(room.serverTime) + (expired ? 0 : 30_000)).toISOString(),
      actions: viewer === "alive" ? [{
        kind: "vote", targetIds: ["p1", "p2", "p3", "p4", "p5", "p6"], chosen, chosenId: chosen ? "p3" : null,
      }] : [],
      votes: chosen ? [{ voterId: room.meId, targetId: "p3" }, ...votes] : votes,
    },
  };
}

export function applyVoteFixture(room: ActiveRoom, command: VoteCommand) {
  const action = votingAction(room);
  if (!action || command.phaseId !== room.game.phaseId) return { error: "Səsvermə artıq açıq deyil." };
  if (command.targetId !== null && !action.targetIds.includes(command.targetId)) return { error: "Bu hədəfə səs verə bilməzsən." };

  const ballot = { voterId: room.meId, targetId: command.targetId };
  const votes = room.game.votes.some(({ voterId }) => voterId === room.meId)
    ? room.game.votes.map((entry) => entry.voterId === room.meId ? ballot : entry) : [...room.game.votes, ballot];
  return { room: { ...room, game: {
    ...room.game, votes,
    actions: room.game.actions.map((entry) => entry.kind === "vote" ? { ...entry, chosen: true, chosenId: command.targetId } : entry),
  } } };
}

export function makeVoteResultRoom(outcome: "lynched" | "tie" | "none" | "hidden" = "lynched"): ActiveRoom {
  const room = makeVotingRoom("alive", true);
  const lynched = outcome === "lynched" || outcome === "hidden";
  const tiedVotes: Ballot[] = room.game.votes.map((entry, index) => ({
    ...entry, targetId: index < 3 ? "p1" : index < 6 ? "p3" : null,
  }));

  return {
    ...room,
    settings: { ...room.settings, revealRoleOnDeath: outcome !== "hidden" },
    players: room.players.map((player) => lynched && player.id === "p3" ? {
      ...player, status: "dead", role: outcome === "lynched" ? "mafia" : null,
    } : player),
    game: {
      ...room.game, phase: "vote_result", phaseId: "preview-vote-result-1",
      phaseEndsAt: new Date(Date.parse(room.serverTime) + 10_000).toISOString(), actions: [],
      votes: outcome === "tie" ? tiedVotes : outcome === "none" ? [] : room.game.votes,
      events: lynched ? [{ id: "result-1", round: room.game.round, type: "lynched", playerId: "p3", role: outcome === "lynched" ? "mafia" : null }]
        : [{ id: "result-1", round: room.game.round, type: "nobody_lynched" }],
    },
  };
}

export function makeFinalRoom(winner: Winner = "town", viewer: "host" | "guest" | "spectator" = "host"): ActiveRoom {
  const room = makeVoteResultRoom();
  const roles: Role[] = ["commissar", "doctor", "citizen", "mafia", "citizen", "mistress", "citizen"];
  const players: PlayerView[] = room.players.map((player, index) => ({ ...player, role: roles[index] ?? null }));
  if (viewer === "spectator") players.push({ id: "observer", name: "Əli", role: null, status: "waiting", online: true, isHost: false });
  const meId = viewer === "host" ? room.meId : viewer === "guest" ? "p1" : "observer";
  return {
    ...room, players, meId, canWriteTo: ["all"],
    messages: [...room.messages, {
      id: 100, channel: "all", playerId: "p1", name: "Aysel", text: "Yaxşı oyun idi!", createdAt: room.serverTime,
    }],
    game: {
      ...room.game, phase: "finished", phaseId: "preview-finished", phaseEndsAt: null,
      myRole: players.find((player) => player.id === meId)?.role ?? null, winner,
    },
  };
}
