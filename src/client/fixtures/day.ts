import type { ChatMessage, PlayerView } from "@/shared/types";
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
