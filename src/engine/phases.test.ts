import { describe, expect, test } from "vitest";
import type { Phase, Role, RoomSettings } from "../shared/types";
import { advancePhase, isPhaseComplete, phaseSeconds, removePlayer } from "./phases";
import type { Action, GameState, Rng } from "./types";

// Hər rolun id-si öz adıdır.
const ROLES: [string, Role][] = [
  ["ali", "citizen"], ["nigar", "citizen"], ["samir", "citizen"],
  ["doctor", "doctor"], ["commissar", "commissar"], ["mafia", "mafia"],
];

function game(phase: Phase, overrides: Partial<GameState> = {}, dead: string[] = []): GameState {
  return {
    phase,
    round: 2,
    players: ROLES.map(([id, role]) => ({ id, role, alive: !dead.includes(id) })),
    events: [],
    votes: [],
    lastDoctorTargetId: null,
    doctorSelfSaveUsed: false,
    lastMistressTargetId: null,
    quietRounds: 0,
    winner: null,
    ...overrides,
  };
}

const noRng: Rng = () => {
  throw new Error("rng çağırılmamalı idi");
};
const next = (state: GameState, actions: Action[] = []) => advancePhase(state, actions, noRng);
const kill = (targetId: string): Action => ({ playerId: "mafia", kind: "mafia_kill", targetId });
const vote = (playerId: string, targetId: string): Action => ({ playerId, kind: "vote", targetId });

const isAlive = (state: GameState, id: string) => state.players.find((p) => p.id === id)!.alive;

// Mafiya öldüyü üçün şəhər qalibdir.
const townWon = (phase: Phase) => game(phase, {}, ["mafia"]);

describe("advancePhase", () => {
  test("rollar göstəriləndən sonra birinci gecə başlayır", () => {
    expect(next(game("role_reveal", { round: 1 }))).toEqual(game("night", { round: 1 }));
  });

  test("gecə hesablanır və səhər açılır", () => {
    const after = next(game("night"), [kill("ali")]);
    expect(after).toMatchObject({ phase: "morning", round: 2, winner: null });
    expect(isAlive(after, "ali")).toBe(false);
  });

  test("gecə qalib bilinsə də, əvvəl səhər elanı görünür", () => {
    const dead = ["samir", "doctor", "commissar"];
    const morning = next(game("night", {}, dead), [kill("ali")]);
    expect(morning).toMatchObject({ phase: "morning", winner: null });
    expect(next(morning)).toMatchObject({ phase: "finished", winner: "mafia" });
  });

  test("səhərdən sonra qalib yoxdursa, müzakirə başlayır", () => {
    expect(next(game("morning"))).toEqual(game("discussion"));
  });

  test("müzakirədən sonra səsvermə başlayır", () => {
    expect(next(game("discussion"))).toEqual(game("voting"));
  });

  test("səsvermə hesablanır və nəticə açılır", () => {
    const after = next(game("voting"), [vote("ali", "nigar")]);
    expect(after).toMatchObject({
      phase: "vote_result", round: 2, winner: null, votes: [{ voterId: "ali", targetId: "nigar" }],
    });
    expect(isAlive(after, "nigar")).toBe(false);
  });

  test("səsvermə qalibi müəyyən etsə də, əvvəl nəticə görünür", () => {
    const result = next(game("voting"), [vote("ali", "mafia")]);
    expect(result).toMatchObject({ phase: "vote_result", winner: null });
    expect(next(result)).toMatchObject({ phase: "finished", winner: "town" });
  });

  test("nəticədən sonra qalib yoxdursa, növbəti raundun gecəsi başlayır, səslər boşalır", () => {
    const state = game("vote_result", { votes: [{ voterId: "ali", targetId: null }], quietRounds: 1 });
    expect(next(state)).toEqual(game("night", { round: 3, votes: [], quietRounds: 1 }));
  });

  test("bitmiş oyun dəyişmir", () => {
    const state = game("finished", { winner: "town" });
    expect(next(state)).toEqual(state);
  });

  test("birinci raunddan sonra 3 sakit raund heç-heçə verir", () => {
    let state = game("role_reveal", { round: 1 });
    const seen: string[] = [];
    for (let i = 0; i < 30 && state.phase !== "finished"; i++) {
      state = next(state);
      seen.push(`${state.round}:${state.phase}`);
    }
    expect(state.winner).toBe("draw");
    expect(seen).toEqual([
      ...[1, 2, 3, 4].flatMap((round) =>
        ["night", "morning", "discussion", "voting", "vote_result"].map((p) => `${round}:${p}`)),
      "4:finished",
    ]);
  });
});

describe("isPhaseComplete", () => {
  const everyone = ROLES.map(([id]) => id);
  const ready = (ids: string[]): Action[] => ids.map((playerId) => ({ playerId, kind: "ready", targetId: null }));
  const abstain = (ids: string[]): Action[] => ids.map((playerId) => ({ playerId, kind: "vote", targetId: null }));

  test("gecə hamı hazır olanda, səsvermə hamı səs verəndə tamamlanır", () => {
    expect(isPhaseComplete(game("night"), ready(everyone))).toBe(true);
    expect(isPhaseComplete(game("night"), ready(everyone.slice(1)))).toBe(false);
    expect(isPhaseComplete(game("voting"), abstain(everyone))).toBe(true);
    expect(isPhaseComplete(game("voting"), abstain(everyone.slice(1)))).toBe(false);
  });

  test("qalan mərhələlər yalnız vaxtla bitir", () => {
    for (const phase of ["role_reveal", "morning", "discussion", "vote_result", "finished"] as const) {
      expect(isPhaseComplete(game(phase), [...ready(everyone), ...abstain(everyone)])).toBe(false);
    }
  });
});

describe("removePlayer", () => {
  test.each(["role_reveal", "night", "morning", "discussion", "voting", "vote_result"] as const)(
    "%s: çıxan ölü sayılır, qalib yoxdursa, mərhələ dəyişmir", (phase) => {
      const after = removePlayer(game(phase, { quietRounds: 2 }), "ali");
      expect(after).toEqual({
        ...game(phase, {}, ["ali"]),
        events: [{ id: "2:left:ali", round: 2, type: "left", playerId: "ali" }],
        quietRounds: 0,
      });
    });

  test.each(["role_reveal", "night", "discussion", "voting"] as const)(
    "%s: qalib bilinirsə, oyun dərhal bitir", (phase) => {
      expect(removePlayer(game(phase), "mafia")).toMatchObject({ phase: "finished", winner: "town" });
    });

  test.each(["morning", "vote_result"] as const)(
    "%s: qalib mərhələnin sonunda bilinir", (phase) => {
      const after = removePlayer(game(phase), "mafia");
      expect(after).toMatchObject({ phase, winner: null });
      expect(next(after)).toMatchObject({ phase: "finished", winner: "town" });
    });

  test("bitmiş oyunda heç nə dəyişmir", () => {
    const state = game("finished", { winner: "town" }, ["mafia"]);
    expect(removePlayer(state, "ali")).toEqual(state);
  });

  test("ölü və ya oyunda olmayan çıxanda heç nə dəyişmir", () => {
    const state = game("discussion", { quietRounds: 2 }, ["ali"]);
    expect(removePlayer(state, "ali")).toEqual(state);
    expect(removePlayer(state, "tamasaci")).toEqual(state);
  });

  test("üçüncü sakit raundun nəticəsində çıxış heç-heçəni ləğv edir", () => {
    const state = game("vote_result", { quietRounds: 3 });
    expect(next(state)).toMatchObject({ phase: "finished", winner: "draw" });
    expect(next(removePlayer(state, "ali"))).toMatchObject({ phase: "night", winner: null });
  });

  test("raundun əvvəlində çıxış olubsa, raund sakit sayılmır", () => {
    let state = removePlayer(game("night", { quietRounds: 2 }), "ali");
    for (let i = 0; i < 4; i++) state = next(state);
    expect(state).toMatchObject({ phase: "vote_result", quietRounds: 0 });
  });

  test("giriş vəziyyəti dəyişmir", () => {
    const state = game("night");
    removePlayer(state, "ali");
    expect(state).toEqual(game("night"));
  });
});

test("qalib bilinməyən yerdə yoxlanılmır: müzakirə və gecə öz-özünə bitmir", () => {
  expect(next(townWon("discussion")).phase).toBe("voting");
  expect(next(townWon("role_reveal")).phase).toBe("night");
});

describe("phaseSeconds", () => {
  const settings = (votingSeconds: 60 | 120 | 180): RoomSettings => ({
    mode: "online",
    revealRoleOnDeath: true,
    mafiaCount: "auto",
    roles: { doctor: true, don: true, mistress: true, maniac: true },
    votingSeconds,
    voice: false,
  });

  test.each([
    ["role_reveal", 15], ["night", 45], ["morning", 10],
    ["discussion", 30], ["vote_result", 10], ["finished", null],
  ] as const)("%s: %s", (phase, seconds) => {
    expect(phaseSeconds(phase, settings(180))).toBe(seconds);
  });

  test.each([60, 120, 180] as const)("səsvermə hostun ayarı ilə %i saniyədir", (seconds) => {
    expect(phaseSeconds("voting", settings(seconds))).toBe(seconds);
  });
});
