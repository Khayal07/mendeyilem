import type { AvailableAction, Channel, ChatMessage, GameEvent, GameView, PlayerView, Role } from "@/shared/types";
import { MESSAGE_MAX_LENGTH } from "../../shared/api";
import { isMafia, nightSelections, type ActiveRoom, type NightCommand } from "../game-view";
import { DEMO_CODE, defaultSettings } from "./rooms";

type GamePhase = "role_reveal" | "night" | "morning";
type FixtureOptions = {
  phase: GamePhase;
  role?: Role;
  viewer?: "alive" | "dead" | "spectator";
  round?: number;
  selected?: boolean;
  shooting?: boolean; // komissar vurmağı seçib
  ready?: boolean;
  crowded?: boolean;
  deaths?: "one" | "two";
  personal?: "result" | "blocked";
};

const sampleTime = "2026-12-23T17:38:00Z";
const people = ["Kamran", "Aysel", "Murad", "Nərmin", "Tural", "Leyla", "Rauf", "Əli", "Zəhra", "Əsmər",
  "Elvin", "Ayan", "Nicat", "Səbinə", "Emin", "Fidan", "Cavid", "Fatimə", "Rəşad", "İlahə"];
const kindForRole: Record<Role, AvailableAction["kind"]> = {
  citizen: "suspect", mafia: "mafia_kill", don: "mafia_kill", commissar: "commissar_check",
  doctor: "doctor_save", mistress: "mistress_block", maniac: "maniac_kill",
};

function message(id: number, channel: Channel, playerId: string, name: string, text: string): ChatMessage {
  return { id, channel, playerId, name, text, createdAt: sampleTime };
}

export function makeGameRoom({
  phase, role = "commissar", viewer = "alive", round = 2, selected = false, shooting = false, ready = false, crowded = false, deaths, personal,
}: FixtureOptions): ActiveRoom {
  const meId = "p0";
  const mafia = viewer === "alive" && isMafia(role);
  const myRole = viewer === "spectator" ? null : role;
  const deadIds = deaths === "two" ? ["p4", "p6"] : deaths === "one" ? ["p6"] : [];
  const players: PlayerView[] = people.slice(0, crowded ? 20 : 7).map((name, index) => {
    const id = `p${index}`;
    return {
      id, name, isHost: index === 0, online: true,
      status: index === 0 ? viewer === "spectator" ? "waiting" : viewer : deadIds.includes(id) ? "dead" : "alive",
      role: index === 0 ? myRole : mafia && index === 2 ? role === "don" ? "mafia" : "don" : null,
    };
  });
  const firstNightAction = role === "commissar" || role === "mistress";
  const kind = round === 1 && !firstNightAction ? "suspect" : kindForRole[role];
  const targetIds = crowded ? players.slice(1).map(({ id }) => id)
    : kind === "mafia_kill" ? ["p1", "p3", "p4", "p5", "p6"]
    : kind === "doctor_save" ? ["p0", "p1", "p2", "p3", "p4", "p5", "p6"] : ["p1", "p2", "p3", "p4", "p5", "p6"];
  const events: GameEvent[] = phase === "morning" ? deadIds.length
    ? deadIds.map((playerId) => ({ id: `death-${playerId}`, round, type: "died", playerId, role: deaths === "two" ? "citizen" : null }))
    : [{ id: "quiet", round, type: "nobody_died" }] : [];
  if (phase === "morning" && personal === "result") {
    events.push({ id: "result", round, type: "commissar_result", playerId: "p3", result: "mafia" });
  }
  if (phase === "morning" && personal === "blocked") events.push({ id: "blocked", round, type: "blocked" });

  const duration = phase === "role_reveal" ? 15 : phase === "night" ? 45 : 10;
  const game: GameView = {
    id: "preview-game", phaseId: `preview-${phase}-${round}`, phase, round, myRole,
    phaseEndsAt: new Date(Date.parse(sampleTime) + duration * 1000).toISOString(),
    actions: phase === "night" && viewer === "alive" ? [
      { kind, targetIds, chosen: selected, chosenId: selected ? "p3" : null },
      ...(role === "commissar" && round > 1 ? [{ kind: "commissar_kill" as const, targetIds, chosen: shooting, chosenId: shooting ? "p6" : null }] : []),
    ] : [],
    ready, votes: [], mafiaVotes: mafia && kind === "mafia_kill" && phase === "night" ? [{ voterId: "p2", targetId: "p1" }] : [],
    events, winner: null,
  };

  return {
    code: DEMO_CODE, serverTime: sampleTime, meId, game, players,
    settings: { ...defaultSettings(), revealRoleOnDeath: deaths !== "one" },
    messages: [
      message(1, "all", "p5", "Leyla", "Müzakirədə bu haqda danışarıq."),
      message(2, "all", "p4", "Tural", "Hə, səhəri gözləyək."),
      ...(mafia && phase === "night" ? [message(3, "mafia", "p2", "Murad", "Ayseli seçirəm. Sən necə?")] : []),
      ...(viewer === "dead" ? [message(4, "dead", "p6", "Rauf", "Mən də oyunu izləyirəm.")] : []),
    ],
    canWriteTo: viewer === "dead" ? ["dead"] : mafia && phase === "night" ? ["mafia"] : [],
    voice: { room: null, canSpeak: false },
  };
}

type GameResult = { room: ActiveRoom; error?: never } | { room?: never; error: string };

export function applyNightFixture(room: ActiveRoom, command: NightCommand): GameResult {
  const game = room.game;
  if (game.phase !== "night" || command.phaseId !== game.phaseId || game.ready) return { error: "Gecə seçimi artıq bağlıdır." };
  const selections = nightSelections(game);
  if (!selections.length) return { error: "Bu gecə seçim edə bilməzsən." };
  if (command.kind === "ready") return { room: { ...room, game: { ...game, ready: true } } };
  const action = selections.find((item) => item.kind === command.kind);
  if (!action || command.targetId !== null && !action.targetIds.includes(command.targetId)) {
    return { error: "Bu hədəfi seçə bilməzsən." };
  }
  const mafiaVotes = command.kind === "mafia_kill"
    ? [...game.mafiaVotes.filter((ballot) => ballot.voterId !== room.meId), { voterId: room.meId, targetId: command.targetId }]
    : game.mafiaVotes;
  return { room: { ...room, game: {
    ...game, mafiaVotes,
    actions: game.actions.map((item) => item.kind === command.kind
      ? { ...item, chosen: true, chosenId: command.targetId } : { ...item, chosen: false, chosenId: null }),
  } } };
}

export function sendFixtureGameMessage(room: ActiveRoom, channel: Channel, text: string, now = Date.now()): GameResult {
  if (!room.canWriteTo.includes(channel)) return { error: "Bu chata hazırda yaza bilməzsən." };
  const me = room.players.find((player) => player.id === room.meId);
  const trimmed = text.trim();
  if (!me || !trimmed || trimmed.length > MESSAGE_MAX_LENGTH) return { error: `Mesaj 1–${MESSAGE_MAX_LENGTH} simvol olmalıdır.` };
  if (room.messages.some((entry) => {
    const age = now - Date.parse(entry.createdAt);
    return entry.playerId === me.id && age >= 0 && age < 1000;
  })) return { error: "Bir saniyə gözlə və yenidən göndər." };

  const id = Math.max(0, ...room.messages.map((entry) => entry.id)) + 1;
  const entry = { ...message(id, channel, me.id, me.name, trimmed), createdAt: new Date(now).toISOString() };
  return { room: { ...room, messages: [...room.messages, entry].slice(-100) } };
}
