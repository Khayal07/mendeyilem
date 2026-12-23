import { describe, expect, test } from "vitest";
import type { ActionKind, Role } from "../shared/types";
import { availableActions } from "./availableActions";
import { isNightComplete, resolveNight } from "./night";
import type { Action, GameState, Rng, StateEvent } from "./types";

// Hər rolun id-si öz adıdır.
const ROLES: [string, Role][] = [
  ["ali", "citizen"], ["doctor", "doctor"], ["mistress", "mistress"], ["maniac", "maniac"],
  ["don", "don"], ["mafia1", "mafia"], ["mafia2", "mafia"], ["commissar", "commissar"],
  ["nigar", "citizen"], ["samir", "citizen"],
];

function night(overrides: Partial<GameState> = {}, dead: string[] = []): GameState {
  return {
    phase: "night",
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

const act = (playerId: string, kind: ActionKind, targetId: string | null): Action =>
  ({ playerId, kind, targetId });
const kill = (playerId: string, targetId: string | null) => act(playerId, "mafia_kill", targetId);
const maniacKill = (targetId: string | null) => act("maniac", "maniac_kill", targetId);
const save = (targetId: string | null) => act("doctor", "doctor_save", targetId);
const block = (targetId: string | null) => act("mistress", "mistress_block", targetId);
const check = (targetId: string) => act("commissar", "commissar_check", targetId);
const shoot = (targetId: string | null) => act("commissar", "commissar_kill", targetId);

// Təsadüf gözlənilmir: çağırılsa, test yıxılır.
const noRng: Rng = () => {
  throw new Error("rng çağırılmamalı idi");
};

// Bu gecə ölənlər.
function killed(before: GameState, actions: Action[], rng: Rng = noRng): string[] {
  const after = resolveNight(before, actions, rng);
  return before.players
    .filter((p, i) => p.alive && !after.players[i].alive)
    .map((p) => p.id);
}

function eventsOf(state: GameState, type: StateEvent["type"]) {
  return state.events.filter((e) => e.type === type);
}

describe("isNightComplete", () => {
  const ready = (ids: string[]) => ids.map((id) => act(id, "ready", null));
  const everyone = ROLES.map(([id]) => id);

  test("bütün canlılar Hazıram basanda bitir", () => {
    expect(isNightComplete(night(), ready(everyone))).toBe(true);
  });

  test("bir nəfər basmayıbsa, bitmir", () => {
    const actions = [...ready(everyone.slice(1)), act("ali", "suspect", "don")];
    expect(isNightComplete(night(), actions)).toBe(false);
  });

  test("ölü gözlənilmir və onun basması başqasını əvəz etmir", () => {
    const state = night({}, ["ali"]);
    expect(isNightComplete(state, ready(everyone.slice(1)))).toBe(true);
    expect(isNightComplete(state, ready(everyone.slice(0, -1)))).toBe(false);
  });

  test("gecə deyilsə, false", () => {
    expect(isNightComplete(night({ phase: "voting" }), ready(everyone))).toBe(false);
  });
});

describe("birinci gecə", () => {
  test("qətl göndərilsə belə, heç kim ölmür", () => {
    const actions = [kill("don", "ali"), kill("mafia1", "ali"), maniacKill("nigar")];
    const state = night({ round: 1 });
    expect(killed(state, actions)).toEqual([]);
    expect(resolveNight(state, actions, noRng).events).toEqual([
      { id: "1:nobody_died", round: 1, type: "nobody_died" },
    ]);
  });

  test("həkimin haqqı xərclənmir", () => {
    const after = resolveNight(night({ round: 1 }), [save("doctor")], noRng);
    expect(after).toMatchObject({ doctorSelfSaveUsed: false, lastDoctorTargetId: null });
  });

  test("komissar və məşuqə işləyir", () => {
    const after = resolveNight(night({ round: 1 }), [check("don"), block("mafia1")], noRng);
    expect(eventsOf(after, "commissar_result")).toHaveLength(1);
    expect(eventsOf(after, "blocked")).toMatchObject([{ playerId: "mafia1" }]);
    expect(after.lastMistressTargetId).toBe("mafia1");
  });
});

describe("mafiyanın səsverməsi", () => {
  test("ən çox səs alan ölür", () => {
    expect(killed(night(), [kill("don", "ali"), kill("mafia1", "nigar"), kill("mafia2", "nigar")]))
      .toEqual(["nigar"]);
  });

  test("bərabərlikdə Donun seçimi keçir", () => {
    const state = night({}, ["mafia2"]);
    expect(killed(state, [kill("mafia1", "ali"), kill("don", "nigar")])).toEqual(["nigar"]);
    expect(killed(state, [kill("mafia1", "nigar"), kill("don", "ali")])).toEqual(["ali"]);
  });

  test("Don bərabər olanlardan birini seçməyibsə, təsadüf həll edir", () => {
    const actions = [kill("mafia1", "ali"), kill("mafia2", "nigar")];
    expect(killed(night(), actions, () => 0)).toEqual(["ali"]);
    expect(killed(night(), actions, () => 0.99)).toEqual(["nigar"]);
  });

  test("Heç kim ən çox səs alanda qətl yoxdur", () => {
    expect(killed(night(), [kill("don", "ali"), kill("mafia1", null), kill("mafia2", null)]))
      .toEqual([]);
  });

  test("Heç kim bərabər olanda qətl yoxdur, Don adam seçsə belə", () => {
    expect(killed(night(), [kill("don", "ali"), kill("mafia1", null)])).toEqual([]);
  });

  test("heç kim səs verməyibsə, qətl yoxdur", () => {
    const after = resolveNight(night(), [], noRng);
    expect(after.events).toEqual([{ id: "2:nobody_died", round: 2, type: "nobody_died" }]);
  });

  test("öz üzvünə verilən səs sayılmır", () => {
    expect(killed(night(), [kill("don", "mafia1"), kill("mafia2", "ali")])).toEqual(["ali"]);
  });
});

describe("məşuqə", () => {
  test("tək mafiyanı bloklayanda qətl olmur", () => {
    const state = night({}, ["don", "mafia2"]);
    expect(killed(state, [kill("mafia1", "ali"), block("mafia1")])).toEqual([]);
  });

  test("bir mafiyanı bloklayanda yalnız onun səsi sayılmır", () => {
    expect(killed(night(), [kill("mafia1", "ali"), kill("mafia2", "nigar"), block("mafia1")]))
      .toEqual(["nigar"]);
  });

  test("bloklanmış Donun səsi sayılmır", () => {
    const actions = [kill("don", "ali"), kill("mafia1", "nigar"), block("don")];
    const after = resolveNight(night(), actions, noRng);
    expect(killed(night(), actions)).toEqual(["nigar"]);
    expect(eventsOf(after, "blocked")).toEqual([
      { id: "2:blocked:don", round: 2, type: "blocked", playerId: "don" },
    ]);
  });

  test("bloklanmış Don bərabərliyi həll etmir", () => {
    const actions = [
      kill("don", "ali"), kill("mafia1", "ali"), kill("mafia2", "nigar"), block("don"),
    ];
    expect(killed(night(), actions, () => 0.99)).toEqual(["nigar"]);
  });

  test("bloklanmış komissar cavab almır, manyak öldürmür", () => {
    const after = resolveNight(night(), [check("don"), block("commissar")], noRng);
    expect(eventsOf(after, "commissar_result")).toEqual([]);
    expect(killed(night(), [maniacKill("ali"), block("maniac")])).toEqual([]);
  });

  test("Heç kim seçəndə blok yoxdur və hədəf yaddan çıxır", () => {
    const after = resolveNight(night({ lastMistressTargetId: "ali" }), [block(null)], noRng);
    expect(eventsOf(after, "blocked")).toEqual([]);
    expect(after.lastMistressTargetId).toBeNull();
  });
});

describe("komissarın yoxlaması", () => {
  test.each([
    ["mafia1", "mafia"], ["don", "mafia"], ["maniac", "maniac"], ["ali", "clean"],
  ])("komissar %s üçün %s cavabı alır", (target, result) => {
    const after = resolveNight(night(), [check(target)], noRng);
    expect(eventsOf(after, "commissar_result")).toEqual([
      { id: `2:commissar_result:${target}`, round: 2, type: "commissar_result", playerId: target, result },
    ]);
  });
});

describe("komissarın gülləsi", () => {
  test("hədəf ölür, yoxlama cavabı gəlmir, kimin vurduğu bilinmir", () => {
    const after = resolveNight(night(), [shoot("don")], noRng);
    expect(after.events).toEqual([{ id: "2:died:don", round: 2, type: "died", playerId: "don" }]);
  });

  test("günahsız da ölür, Heç kim güllə atmır", () => {
    expect(killed(night(), [shoot("ali")])).toEqual(["ali"]);
    expect(killed(night(), [shoot(null)])).toEqual([]);
  });

  test("birinci gecə atılmır", () => {
    expect(killed(night({ round: 1 }), [shoot("don")])).toEqual([]);
  });

  test("həkim ondan qoruyur, məşuqə onu bloklayır", () => {
    expect(killed(night(), [shoot("ali"), save("ali")])).toEqual([]);
    expect(killed(night(), [shoot("ali"), block("commissar")])).toEqual([]);
  });

  test("həmin gecə ölən komissarın gülləsi də işləyir", () => {
    expect(killed(night(), [kill("don", "commissar"), shoot("maniac"), maniacKill("ali")]).sort())
      .toEqual(["ali", "commissar", "maniac"]);
  });
});

describe("həkim", () => {
  test("mafiyadan və manyakdan qoruyur", () => {
    expect(killed(night(), [kill("don", "ali"), save("ali")])).toEqual([]);
    expect(killed(night(), [maniacKill("ali"), save("ali")])).toEqual([]);
    expect(killed(night(), [kill("don", "ali"), maniacKill("ali"), save("ali")])).toEqual([]);
  });

  test("yalnız seçdiyi adamı qoruyur", () => {
    expect(killed(night(), [kill("don", "ali"), maniacKill("nigar"), save("ali")])).toEqual(["nigar"]);
  });

  test("özünü xilas edir və haqqı xərclənir", () => {
    const actions = [kill("don", "doctor"), save("doctor")];
    expect(killed(night(), actions)).toEqual([]);
    expect(resolveNight(night(), actions, noRng).doctorSelfSaveUsed).toBe(true);
  });

  test("özünü seçib bloklananda ölür, haqqı yenə xərclənir", () => {
    const actions = [kill("don", "doctor"), save("doctor"), block("doctor")];
    expect(killed(night(), actions)).toEqual(["doctor"]);
    expect(resolveNight(night(), actions, noRng).doctorSelfSaveUsed).toBe(true);
  });

  test("özünü ikinci dəfə seçsə, sayılmır", () => {
    expect(killed(night({ doctorSelfSaveUsed: true }), [kill("don", "doctor"), save("doctor")]))
      .toEqual(["doctor"]);
  });

  test("başqasını seçəndə öz haqqı qalır", () => {
    const after = resolveNight(night(), [save("ali")], noRng);
    expect(after).toMatchObject({ doctorSelfSaveUsed: false, lastDoctorTargetId: "ali" });
  });

  test("bloklansa da, növbəti gecə eyni adamı seçə bilmir", () => {
    const after = resolveNight(night(), [save("ali"), block("doctor")], noRng);
    const [action] = availableActions({ ...after, round: 3 }, "doctor");
    expect(action.targetIds).not.toContain("ali");
  });

  test("bir gecə ara verəndə eyni adamı yenə seçə bilir", () => {
    const after = resolveNight(night({ lastDoctorTargetId: "ali" }), [save("nigar")], noRng);
    const [action] = availableActions({ ...after, round: 3 }, "doctor");
    expect(action.targetIds).toContain("ali");
  });
});

describe("eyni gecə", () => {
  test("mafiya və manyak bir-birini öldürür", () => {
    const state = night({}, ["don", "mafia2"]);
    expect(killed(state, [kill("mafia1", "maniac"), maniacKill("mafia1")]))
      .toEqual(["maniac", "mafia1"]);
  });

  test("mafiya və manyak eyni adamı seçsə, bir ölüm elan olunur", () => {
    const after = resolveNight(night(), [kill("don", "ali"), maniacKill("ali")], noRng);
    expect(after.events).toEqual([{ id: "2:died:ali", round: 2, type: "died", playerId: "ali" }]);
  });

  test("ölən həkimin qoruması işləyir", () => {
    expect(killed(night(), [kill("don", "doctor"), maniacKill("ali"), save("ali")])).toEqual(["doctor"]);
  });

  test("ölən komissar cavabını alır", () => {
    const after = resolveNight(night(), [kill("don", "commissar"), check("don")], noRng);
    expect(eventsOf(after, "died")).toMatchObject([{ playerId: "commissar" }]);
    expect(eventsOf(after, "commissar_result")).toMatchObject([{ result: "mafia" }]);
  });

  test("ölənlərin sırası kimin öldürdüyünü göstərmir", () => {
    const one = resolveNight(night(), [kill("don", "ali"), maniacKill("nigar")], noRng);
    const two = resolveNight(night(), [kill("don", "nigar"), maniacKill("ali")], noRng);
    expect(one.events).toEqual(two.events);
  });
});

describe("gecə vaxtı otaqdan çıxan", () => {
  test("onun seçimi sayılmır", () => {
    expect(killed(night({}, ["maniac"]), [maniacKill("ali")])).toEqual([]);
  });

  test("ona verilən səslər ləğv olunur, qalan səslər həll edir", () => {
    const actions = [kill("don", "samir"), kill("mafia1", "samir"), kill("mafia2", "nigar")];
    expect(killed(night({}, ["samir"]), actions)).toEqual(["nigar"]);
  });

  test("onu yoxlayan cavab almır", () => {
    expect(eventsOf(resolveNight(night({}, ["samir"]), [check("samir")], noRng), "commissar_result"))
      .toEqual([]);
  });
});

test("giriş vəziyyəti dəyişmir, qalan sahələr toxunulmaz qalır", () => {
  const old: StateEvent = { id: "1:nobody_died", round: 1, type: "nobody_died" };
  const state = night({ events: [old], quietRounds: 1 });
  const copy = structuredClone(state);
  const after = resolveNight(state, [kill("don", "ali"), save("nigar"), block("maniac")], noRng);

  expect(state).toEqual(copy);
  expect(after).toMatchObject({ phase: "night", round: 2, quietRounds: 1, winner: null });
  expect(after.events[0]).toEqual(old);
});
