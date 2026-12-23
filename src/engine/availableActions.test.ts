import { describe, expect, test } from "vitest";
import type { Role } from "../shared/types";
import { availableActions } from "./availableActions";
import type { GameState } from "./types";

// Hər rolun id-si öz adıdır, əlavə bir vətəndaş (ali) və bir ölü (olu) var.
const ROLES: [string, Role][] = [
  ["don", "don"], ["mafia", "mafia"], ["commissar", "commissar"], ["doctor", "doctor"],
  ["mistress", "mistress"], ["maniac", "maniac"], ["citizen", "citizen"], ["ali", "citizen"],
  ["olu", "citizen"],
];

function night(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: "night",
    round: 2,
    players: ROLES.map(([id, role]) => ({ id, role, alive: id !== "olu" })),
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

const ALIVE = ROLES.map(([id]) => id).filter((id) => id !== "olu");
const except = (...ids: string[]) => ALIVE.filter((id) => !ids.includes(id));

// { hərəkət: hədəflər }
function options(state: GameState, playerId: string) {
  return Object.fromEntries(availableActions(state, playerId).map((a) => [a.kind, a.targetIds]));
}

describe("birinci gecə", () => {
  test.each(["citizen", "mafia", "don", "doctor", "maniac"])("%s yalnız şübhəsini yazır", (id) => {
    expect(options(night({ round: 1 }), id)).toEqual({ suspect: except(id) });
  });

  test("komissar və məşuqə adi hərəkətini edir", () => {
    const state = night({ round: 1 });
    expect(options(state, "commissar")).toEqual({ commissar_check: except("commissar") });
    expect(options(state, "mistress")).toEqual({ mistress_block: except("mistress") });
  });
});

describe("sonrakı gecələr", () => {
  test("vətəndaş yenə şübhəsini yazır", () => {
    expect(options(night(), "citizen")).toEqual({ suspect: except("citizen") });
  });

  test.each(["mafia", "don"])("%s qurban seçir, amma öz üzvünü seçə bilmir", (id) => {
    expect(options(night(), id)).toEqual({ mafia_kill: except("don", "mafia") });
  });

  test("komissar ya yoxlayır, ya vurur", () => {
    expect(options(night(), "commissar"))
      .toEqual({ commissar_check: except("commissar"), commissar_kill: except("commissar") });
  });

  test.each([
    ["mistress", "mistress_block"],
    ["maniac", "maniac_kill"],
  ])("%s özündən başqa hamını seçə bilər", (id, kind) => {
    expect(options(night(), id)).toEqual({ [kind]: except(id) });
  });

  test("həkim özünü də seçə bilər", () => {
    expect(options(night(), "doctor")).toEqual({ doctor_save: ALIVE });
  });

  test("həkim özünü ikinci dəfə seçə bilmir", () => {
    expect(options(night({ doctorSelfSaveUsed: true }), "doctor"))
      .toEqual({ doctor_save: except("doctor") });
  });

  test("həkim və məşuqə keçən gecəki hədəfi seçə bilmir", () => {
    const state = night({ lastDoctorTargetId: "ali", lastMistressTargetId: "don" });
    expect(options(state, "doctor")).toEqual({ doctor_save: except("ali") });
    expect(options(state, "mistress")).toEqual({ mistress_block: except("mistress", "don") });
  });
});

test("seçim hələ edilməmiş kimi qayıdır", () => {
  expect(availableActions(night(), "citizen")).toEqual([
    { kind: "suspect", targetIds: except("citizen"), chosen: false, chosenId: null },
  ]);
});

test("ölü və oyunda olmayan heç nə seçə bilmir", () => {
  expect(availableActions(night(), "olu")).toEqual([]);
  expect(availableActions(night(), "yoxdur")).toEqual([]);
});

describe("səsvermə", () => {
  const voting = night({ phase: "voting", lastDoctorTargetId: "ali", lastMistressTargetId: "ali" });

  test.each(ALIVE)("%s özündən başqa canlılara səs verə bilər", (id) => {
    expect(options(voting, id)).toEqual({ vote: except(id) });
  });

  test("ölü səs vermir", () => {
    expect(availableActions(voting, "olu")).toEqual([]);
  });
});

test.each(["role_reveal", "morning", "discussion", "vote_result", "finished"] as const)(
  "%s mərhələsində seçim yoxdur", (phase) => {
    expect(availableActions(night({ phase }), "mafia")).toEqual([]);
  });
