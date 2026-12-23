import type { ActionKind, Ballot, Phase, Role, Winner } from "../shared/types";

// [0, 1) aralığında ədəd qaytarır.
export type Rng = () => number;

export interface Action {
  playerId: string;
  kind: ActionKind;
  targetId: string | null; // null = "Heç kim"
}

export interface GamePlayer {
  id: string;
  role: Role;
  alive: boolean; // oyundan çıxan da false olur
}

// Daxili hadisə, brauzerə birbaşa getmir. "blocked"da playerId bloklanan adamdır.
export type StateEvent = { id: string; round: number } & (
  | { type: "died" | "lynched" | "left" | "blocked"; playerId: string }
  | { type: "nobody_died" | "nobody_lynched" }
  | { type: "commissar_result"; playerId: string; result: "mafia" | "maniac" | "clean" }
  | { type: "don_result"; playerId: string; isCommissar: boolean }
);

export interface GameState {
  phase: Phase;
  round: number;                       // gecə + ondan sonrakı səsvermə, 1-dən başlayır
  players: GamePlayer[];
  events: StateEvent[];
  votes: Ballot[];                     // son səsvermə, vote_result-da göstərilir
  lastDoctorTargetId: string | null;   // iki gecə ardıcıl eyni adam olmaz
  doctorSelfSaveUsed: boolean;         // özünü oyunda bir dəfə seçə bilər
  lastMistressTargetId: string | null; // iki gecə ardıcıl eyni adam olmaz
  quietRounds: number;                 // ardıcıl ölümsüz raundlar, 3 olanda heç-heçə
  winner: Winner | null;               // yalnız finished-də dolur
}
