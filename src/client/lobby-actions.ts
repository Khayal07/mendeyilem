import type { RoomSettings } from "@/shared/types";

export type LobbyAction =
  | { kind: "send"; text: string }
  | { kind: "settings"; settings: RoomSettings }
  | { kind: "remove"; playerId: string }
  | { kind: "start" };

export type LobbyActionResult = { error?: string; notice?: string };
