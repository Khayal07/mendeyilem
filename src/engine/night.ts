import type { ActionKind } from "../shared/types";
import { isAllowed, leaders } from "./choices";
import type { Action, GameState, Rng, StateEvent } from "./types";

export function isNightComplete(state: GameState, actions: Action[]): boolean {
  if (state.phase !== "night") return false;
  const ready = new Set(actions.filter((a) => a.kind === "ready").map((a) => a.playerId));
  return state.players.every((p) => !p.alive || ready.has(p.id));
}

// SPEC §3 "Gecənin hesablanması", 1-5-ci addımlar. Qalib və mərhələ burada dəyişmir.
export function resolveNight(state: GameState, actions: Action[], rng: Rng): GameState {
  const { round } = state;
  const roleOf = (id: string) => state.players.find((p) => p.id === id)?.role;
  const chosen = actions.filter((a) => isAllowed(state, a));
  const events: StateEvent[] = [];

  // 1. Blok
  const blockedId = targetOf(chosen, "mistress_block");
  const active = chosen.filter((a) => a.playerId !== blockedId);
  if (blockedId) {
    events.push({ id: `${round}:blocked:${blockedId}`, round, type: "blocked", playerId: blockedId });
  }

  // 2. Komissarın yoxlaması
  const checkedId = targetOf(active, "commissar_check");
  if (checkedId) {
    const role = roleOf(checkedId);
    const result =
      role === "mafia" || role === "don" ? "mafia" : role === "maniac" ? "maniac" : "clean";
    events.push({
      id: `${round}:commissar_result:${checkedId}`, round,
      type: "commissar_result", playerId: checkedId, result,
    });
  }

  // 3-5. Qorunan adam eyni anda baş verən qətllərdən çıxarılır
  const savedId = targetOf(active, "doctor_save");
  const victims = [
    mafiaVictim(state, active, rng), targetOf(active, "maniac_kill"), targetOf(active, "commissar_kill"),
  ];
  const died = (id: string) => victims.includes(id) && id !== savedId;

  // Oyunçu sırası ilə yazılır ki, kimin öldürdüyü sıradan bilinməsin.
  const deadIds = state.players.map((p) => p.id).filter(died);
  for (const playerId of deadIds) {
    events.push({ id: `${round}:died:${playerId}`, round, type: "died", playerId });
  }
  if (deadIds.length === 0) events.push({ id: `${round}:nobody_died`, round, type: "nobody_died" });

  // Bloklanmış həkimin seçimi də seçim sayılır, ona görə "active" yox, "chosen".
  const doctorTargetId = targetOf(chosen, "doctor_save");
  const savedSelf = doctorTargetId !== null && roleOf(doctorTargetId) === "doctor";

  return {
    ...state,
    players: state.players.map((p) => (died(p.id) ? { ...p, alive: false } : p)),
    events: [...state.events, ...events],
    lastDoctorTargetId: doctorTargetId,
    doctorSelfSaveUsed: state.doctorSelfSaveUsed || savedSelf,
    lastMistressTargetId: blockedId,
  };
}

// Bu hərəkəti yalnız bir nəfər edə bilər: mafiyanın qətlindən başqa hamısı.
function targetOf(actions: Action[], kind: Exclude<ActionKind, "mafia_kill">): string | null {
  return actions.find((a) => a.kind === kind)?.targetId ?? null;
}

function mafiaVictim(state: GameState, actions: Action[], rng: Rng): string | null {
  const votes = actions.filter((a) => a.kind === "mafia_kill");
  const tied = leaders(state, votes);
  if (tied.length === 0) return null;
  if (tied.length === 1) return tied[0];

  const donId = state.players.find((p) => p.role === "don")?.id;
  const donTargetId = votes.find((v) => v.playerId === donId)?.targetId;
  if (donTargetId && tied.includes(donTargetId)) return donTargetId;
  return tied[Math.floor(rng() * tied.length)];
}
