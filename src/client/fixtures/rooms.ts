import type { ChatMessage, PlayerView, RoomSettings, RoomView } from "@/shared/types";

export const DEMO_CODE = "K7R4M";

export function defaultSettings(): RoomSettings {
  return {
    mode: "online",
    revealRoleOnDeath: true,
    mafiaCount: "auto",
    roles: { doctor: true, don: true, mistress: true, maniac: true },
    discussionSeconds: 180,
    voice: false,
  };
}

export function lobbyPlayer(id: string, name: string, isHost = false): PlayerView {
  return { id, name, isHost, online: true, status: "waiting", role: null };
}

const sampleNames = ["Kamran", "Aysel", "Murad", "Nərmin", "Tural", "Leyla", "Rauf"];
const sampleTime = "2026-12-23T17:38:00Z";
const samples: ChatMessage[] = [
  { id: 1, channel: "all", playerId: "demo-3", name: "Nərmin", text: "Hamımız buradayıq?", createdAt: sampleTime },
  { id: 2, channel: "all", playerId: "demo-4", name: "Tural", text: "Hə, yeddi nəfərik.", createdAt: "2026-12-23T17:38:20Z" },
  { id: 3, channel: "all", playerId: "demo-0", name: "Kamran", text: "Onda başlayaq!", createdAt: "2026-12-23T17:38:40Z" },
];

function room(code: string, players: PlayerView[], meId: string, messages: ChatMessage[], serverTime: string): RoomView {
  return {
    code, players, meId, messages, serverTime,
    settings: defaultSettings(),
    game: null,
    canWriteTo: meId ? ["all"] : [],
    voice: { room: null, canSpeak: false },
  };
}

export function makeDemoRoom(viewer: "host" | "guest" | "visitor" | "short" = "host"): RoomView {
  const short = viewer === "short";
  const players = sampleNames.slice(0, short ? 4 : 7).map((name, index) => lobbyPlayer(`demo-${index}`, name, index === 0));
  return room(DEMO_CODE, players, viewer === "visitor" ? "" : viewer === "guest" ? "demo-1" : "demo-0", short ? [] : samples, sampleTime);
}

export function makeLocalRoom(code: string, name: string): RoomView {
  return room(code, [lobbyPlayer("local-host", name, true)], "local-host", [], new Date().toISOString());
}
