import { describe, expect, test } from "vitest";
import type { Action, GameState, StateEvent } from "./types";
import { isVotingComplete, resolveVoting } from "./voting";

const IDS = ["ali", "nigar", "samir", "leyla", "elcin"];

function voting(overrides: Partial<GameState> = {}, dead: string[] = []): GameState {
  return {
    phase: "voting",
    round: 2,
    players: IDS.map((id) => ({ id, role: "citizen", alive: !dead.includes(id) })),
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

// { səs verən: hədəf }
const votes = (choices: Record<string, string | null>): Action[] =>
  Object.entries(choices).map(([playerId, targetId]) => ({ playerId, kind: "vote", targetId }));

function lynched(state: GameState, choices: Record<string, string | null>): string[] {
  const after = resolveVoting(state, votes(choices));
  return state.players.filter((p, i) => p.alive && !after.players[i].alive).map((p) => p.id);
}

describe("isVotingComplete", () => {
  const everyone = { ali: "nigar", nigar: null, samir: "ali", leyla: null, elcin: "ali" };

  test("bütün canlılar səs verəndə tamamdır, Heç kim də səsdir", () => {
    expect(isVotingComplete(voting(), votes(everyone))).toBe(true);
    const { elcin: _, ...missing } = everyone;
    expect(isVotingComplete(voting(), votes(missing))).toBe(false);
    expect(isVotingComplete(voting({}, ["elcin"]), votes(missing))).toBe(true);
  });

  test("çıxana verilən səsin sahibi gözlənilir", () => {
    expect(isVotingComplete(voting({}, ["nigar"]), votes(everyone))).toBe(false);
    expect(isVotingComplete(voting({}, ["nigar"]), votes({ ...everyone, ali: null }))).toBe(true);
  });

  test("başqa mərhələdə false", () => {
    expect(isVotingComplete(voting({ phase: "discussion" }), votes(everyone))).toBe(false);
  });
});

const NOBODY = { id: "2:nobody_lynched", round: 2, type: "nobody_lynched" };

describe("asılma", () => {
  test("ən çox səs alan asılır və elan olunur", () => {
    const choices = { ali: "nigar", samir: "nigar", nigar: "ali" };
    expect(lynched(voting(), choices)).toEqual(["nigar"]);
    expect(resolveVoting(voting(), votes(choices)).events).toEqual([
      { id: "2:lynched:nigar", round: 2, type: "lynched", playerId: "nigar" },
    ]);
  });

  test.each<[string, Record<string, string | null>]>([
    ["bərabərlikdə", { ali: "nigar", nigar: "ali" }],
    ["Heç kim ən çox səs alanda", { ali: "nigar", nigar: null, samir: null }],
    ["Heç kim bərabər olanda", { ali: "nigar", nigar: null }],
    ["heç kim səs verməyəndə", {}],
  ])("%s heç kim asılmır", (_, choices) => {
    expect(lynched(voting(), choices)).toEqual([]);
    expect(resolveVoting(voting(), votes(choices)).events).toEqual([NOBODY]);
  });

  test("özünə və ölüyə verilən səs sayılmır", () => {
    const state = voting({}, ["elcin"]);
    expect(lynched(state, { ali: "ali", nigar: "elcin", samir: "leyla" })).toEqual(["leyla"]);
  });

  test("çıxanın səsi sayılmır", () => {
    expect(lynched(voting({}, ["elcin"]), { elcin: "ali", ali: "nigar" })).toEqual(["nigar"]);
  });

  test("çıxana verilən səslər edilməmiş sayılır, qalan səslər həll edir", () => {
    const choices = { ali: "elcin", nigar: "elcin", samir: "leyla" };
    expect(lynched(voting({}, ["elcin"]), choices)).toEqual(["leyla"]);
  });
});

test("yalnız sayılan səslər yadda qalır, köhnələri əvəz edir", () => {
  const state = voting({ votes: [{ voterId: "leyla", targetId: "ali" }] }, ["elcin"]);
  const after = resolveVoting(state, votes({ ali: "nigar", nigar: null, samir: "elcin", elcin: "ali" }));
  expect(after.votes).toEqual([
    { voterId: "ali", targetId: "nigar" },
    { voterId: "nigar", targetId: null },
  ]);
});

describe("sakit raund sayğacı", () => {
  const event = (type: "died" | "lynched" | "left", round: number): StateEvent =>
    ({ id: `${round}:${type}:x`, round, type, playerId: "x" });

  test("heç kim ölməyibsə, 1 artır", () => {
    expect(resolveVoting(voting({ quietRounds: 1 }), []).quietRounds).toBe(2);
  });

  test("birinci raund sayılmır", () => {
    expect(resolveVoting(voting({ round: 1 }), []).quietRounds).toBe(0);
  });

  test("asılma sıfırlayır", () => {
    expect(resolveVoting(voting({ quietRounds: 2 }), votes({ ali: "nigar" })).quietRounds).toBe(0);
  });

  test.each(["died", "left"] as const)("bu raundda %s varsa, 0 olur", (type) => {
    const state = voting({ quietRounds: 2, events: [event(type, 2)] });
    expect(resolveVoting(state, []).quietRounds).toBe(0);
  });

  test("əvvəlki raundun ölümü bu raunda təsir etmir", () => {
    const events = [event("died", 1), event("lynched", 1), event("left", 1)];
    expect(resolveVoting(voting({ events }), []).quietRounds).toBe(1);
  });
});

test("giriş vəziyyəti dəyişmir, mərhələ, raund və qalib olduğu kimi qalır", () => {
  const state = voting({ events: [{ id: "2:nobody_died", round: 2, type: "nobody_died" }] });
  const copy = structuredClone(state);
  const after = resolveVoting(state, votes({ ali: "nigar" }));
  expect(state).toEqual(copy);
  expect(after).toMatchObject({ phase: "voting", round: 2, winner: null });
  expect(after.events).toHaveLength(2);
});
