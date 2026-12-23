export type Role =
  | "citizen" | "mafia" | "don" | "commissar"
  | "doctor" | "mistress" | "maniac";

export type Phase =
  | "role_reveal" | "night" | "morning"
  | "discussion" | "voting" | "vote_result" | "finished";

export type Winner = "town" | "mafia" | "maniac" | "draw";
export type Channel = "all" | "mafia" | "dead";

export type ActionKind =
  | "mafia_kill" | "don_check" | "commissar_check"
  | "doctor_save" | "mistress_block" | "maniac_kill"
  | "suspect"   // oyuna təsir etməyən seçim
  | "ready"     // gecə seçimini bağlayır
  | "vote";

export interface RoomSettings {
  mode: "online" | "in_person";
  revealRoleOnDeath: boolean;
  mafiaCount: "auto" | 1 | 2 | 3 | 4;
  roles: { doctor: boolean; don: boolean; mistress: boolean; maniac: boolean };
  discussionSeconds: 120 | 180 | 300;
  voice: boolean;        // 3-cü mərhələyə qədər həmişə false
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  online: boolean;
  status: "waiting" | "alive" | "dead"; // waiting = lobbidədir və ya növbəti oyunu gözləyir
  role: Role | null;     // yalnız görməyə icazə varsa dolur
}

export interface AvailableAction {
  kind: ActionKind;
  targetIds: string[];      // icazəli hədəfləri server verir
  chosen: boolean;          // seçim edilib
  chosenId: string | null;  // chosen = true və null: "Heç kim"
}

export interface Ballot {
  voterId: string;
  targetId: string | null;  // null = "Heç kim"
}

export type GameEvent = { id: string; round: number } & (
  | { type: "died" | "lynched" | "left"; playerId: string; role: Role | null }
  | { type: "nobody_died" | "nobody_lynched" | "blocked" }
  | { type: "commissar_result"; playerId: string; result: "mafia" | "maniac" | "clean" }
  | { type: "don_result"; playerId: string; isCommissar: boolean }
);

export interface ChatMessage {
  id: number;
  channel: Channel;
  playerId: string;
  name: string;
  text: string;
  createdAt: string;
}

export interface GameView {
  id: string;
  phaseId: string;          // hər /action sorğusunda geri göndərilir
  phase: Phase;
  round: number;
  phaseEndsAt: string | null;
  myRole: Role | null;      // null = tamaşaçı
  actions: AvailableAction[];
  ready: boolean;           // özüm "Hazıram" basmışam
  votes: Ballot[];          // voting və vote_result
  mafiaVotes: Ballot[];     // gecə yalnız canlı mafiyaya
  events: GameEvent[];
  winner: Winner | null;
}

export interface RoomView {
  code: string;
  serverTime: string;       // taymer buna görə hesablanır
  meId: string;
  settings: RoomSettings;
  players: PlayerView[];
  game: GameView | null;    // null = lobbi
  messages: ChatMessage[];  // ?after= verilibsə yalnız yenilər
  canWriteTo: Channel[];
  voice: { room: string | null; canSpeak: boolean };
}
