import { availableActions } from "../engine/availableActions";
import { isAllowed } from "../engine/choices";
import type { Action, GameState, StateEvent } from "../engine/types";
import type {
  Ballot, Channel, GameEvent, GameView, PlayerView, Role, RoomSettings, RoomView,
} from "../shared/types";

const ONLINE_SECONDS = 30;
const MESSAGE_LIMIT = 100;

export interface RoomData {
  now: string; // bazanın saatı
  room: { code: string; hostId: string | null; settings: RoomSettings };
  // Çıxanlar da daxil, giriş sırası ilə.
  players: { id: string; name: string; lastSeenAt: string; leftAt: string | null }[];
  game: { id: string; phaseId: string; phaseEndsAt: string | null; state: GameState } | null;
  actions: Action[]; // yalnız hazırkı mərhələnin
  messages: {
    id: number; gameId: string | null; channel: Channel;
    playerId: string; text: string; createdAt: string;
  }[];
}

export function secondsAway(now: string, player: { lastSeenAt: string }): number {
  return (Date.parse(now) - Date.parse(player.lastSeenAt)) / 1000;
}

export function isOnline(now: string, player: { lastSeenAt: string; leftAt: string | null }): boolean {
  return player.leftAt === null && secondsAway(now, player) < ONLINE_SECONDS;
}

// Baxanın bu oyundakı yeri. Lobbidə və tamaşaçıda role null-dur.
interface Viewer {
  id: string;
  role: Role | null;
  isAlive: boolean;
  isDead: boolean;
  isLiveMafia: boolean;
}

// Brauzerə gedən hər şey buradan çıxır. Gizlilik cədvəli: ARCHITECTURE.md §5.4.
export function buildRoomView(viewerId: string, data: RoomData): RoomView {
  const { room, game } = data;
  const state = game?.state ?? null;
  const viewer = findViewer(viewerId, state);

  return {
    code: room.code,
    serverTime: data.now,
    meId: viewerId,
    settings: room.settings,
    players: playersFor(viewer, data),
    game: game && gameFor(viewer, game, data),
    messages: messagesFor(viewer, data),
    canWriteTo: channelsFor(viewer, state),
    voice: { room: null, canSpeak: false }, // 3-cü mərhələ
  };
}

function findViewer(id: string, state: GameState | null): Viewer {
  const me = state?.players.find((p) => p.id === id);
  return {
    id,
    role: me?.role ?? null,
    isAlive: me?.alive === true,
    isDead: me?.alive === false,
    isLiveMafia: me?.alive === true && isMafia(me.role),
  };
}

function isMafia(role: Role): boolean {
  return role === "mafia" || role === "don";
}

function visibleRole(
  viewer: Viewer, playerId: string, state: GameState, settings: RoomSettings,
): Role | null {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return null;
  const isVisible =
    player.id === viewer.id
    || state.phase === "finished"
    || (!player.alive && settings.revealRoleOnDeath)
    || (viewer.isLiveMafia && isMafia(player.role));
  return isVisible ? player.role : null;
}

function playersFor(viewer: Viewer, { now, room, players, game }: RoomData): PlayerView[] {
  const inGame = (id: string) => game?.state.players.find((p) => p.id === id);
  return players
    .filter((p) => p.leftAt === null || inGame(p.id))
    .map((p) => {
      const player = inGame(p.id);
      return {
        id: p.id,
        name: p.name,
        isHost: p.id === room.hostId,
        online: isOnline(now, p),
        status: !player ? "waiting" : player.alive ? "alive" : "dead",
        role: game && visibleRole(viewer, p.id, game.state, room.settings),
      };
    });
}

function gameFor(
  viewer: Viewer, game: NonNullable<RoomData["game"]>, { room, actions }: RoomData,
): GameView {
  const { state } = game;
  // Çıxanın və çıxana yönələn seçim edilməmiş sayılır.
  const counted = actions.filter((a) => isAllowed(state, a));
  const ballots = (kind: "vote" | "mafia_kill"): Ballot[] => counted
    .filter((a) => a.kind === kind)
    .map((a) => ({ voterId: a.playerId, targetId: a.targetId }));

  return {
    id: game.id,
    phaseId: game.phaseId,
    phase: state.phase,
    round: state.round,
    phaseEndsAt: game.phaseEndsAt,
    myRole: viewer.role,
    actions: availableActions(state, viewer.id).map((option) => {
      const mine = counted.find((a) => a.playerId === viewer.id && a.kind === option.kind);
      return { ...option, chosen: mine !== undefined, chosenId: mine?.targetId ?? null };
    }),
    ready: actions.some((a) => a.playerId === viewer.id && a.kind === "ready"),
    votes: state.phase === "vote_result" ? state.votes : ballots("vote"),
    mafiaVotes: viewer.isLiveMafia ? ballots("mafia_kill") : [],
    events: state.events.flatMap((e) => eventFor(viewer, e, state, room.settings) ?? []),
    winner: state.winner,
  };
}

// null: baxan bu hadisəni görməməlidir. Sahələr bir-bir köçürülür ki, artıq heç nə getməsin.
function eventFor(
  viewer: Viewer, event: StateEvent, state: GameState, settings: RoomSettings,
): GameEvent | null {
  const { id, round } = event;
  switch (event.type) {
    case "died":
    case "lynched":
    case "left": {
      const { type, playerId } = event;
      return { id, round, type, playerId, role: visibleRole(viewer, playerId, state, settings) };
    }
    case "nobody_died":
    case "nobody_lynched":
      return { id, round, type: event.type };
    case "blocked":
      return event.playerId === viewer.id ? { id, round, type: "blocked" } : null;
    case "commissar_result": {
      const { type, playerId, result } = event;
      return viewer.role === "commissar" ? { id, round, type, playerId, result } : null;
    }
  }
}

// Lobbi və oyun chatı ayrıdır: lobbinin mesajlarında gameId null-dur.
function messagesFor(viewer: Viewer, { players, game, messages }: RoomData): RoomView["messages"] {
  const gameId = game?.id ?? null;
  const canRead: Record<Channel, boolean> = {
    all: true,
    mafia: viewer.isLiveMafia,
    dead: viewer.isDead,
  };
  return messages
    .filter((m) => m.gameId === gameId && canRead[m.channel])
    .slice(-MESSAGE_LIMIT) // süzgəcdən sonra: gizli mesajlar həddi yemir
    .map(({ id, channel, playerId, text, createdAt }) => ({
      id, channel, playerId, text, createdAt,
      name: players.find((p) => p.id === playerId)?.name ?? "",
    }));
}

// SPEC.md §4 cədvəli.
function channelsFor(viewer: Viewer, state: GameState | null): Channel[] {
  if (!state || state.phase === "finished") return ["all"];
  if (viewer.isDead) return ["dead"];
  if (!viewer.isAlive) return [];
  if (state.phase === "discussion" || state.phase === "voting") return ["all"];
  if (state.phase === "night" && viewer.isLiveMafia) return ["mafia"];
  return [];
}
