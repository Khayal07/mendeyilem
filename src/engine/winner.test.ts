import { describe, expect, test } from "vitest";
import type { Role } from "../shared/types";
import type { GameState } from "./types";
import { checkWinner } from "./winner";

// alive: sağ qalanların rolları. Ölülər həmişə var və nəticəyə təsir etməməlidir.
function state(alive: Role[], quietRounds = 0): GameState {
  const dead: Role[] = ["mafia", "don", "maniac", "citizen", "citizen", "citizen"];
  return {
    phase: "morning",
    round: 3,
    players: [
      ...alive.map((role, i) => ({ id: `a${i}`, role, alive: true })),
      ...dead.map((role, i) => ({ id: `d${i}`, role, alive: false })),
    ],
    events: [],
    votes: [],
    lastDoctorTargetId: null,
    doctorSelfSaveUsed: false,
    lastMistressTargetId: null,
    quietRounds,
    winner: null,
  };
}

test("1. heç kim sağ deyilsə, heç-heçə", () => {
  expect(checkWinner(state([]))).toBe("draw");
});

describe("2. şəhər", () => {
  test("mafiya və manyak yoxdursa, qalib gəlir", () => {
    expect(checkWinner(state(["citizen", "doctor", "commissar"]))).toBe("town");
    expect(checkWinner(state(["citizen"]))).toBe("town");
  });
});

describe("3. mafiya", () => {
  test("sayı qalanlara çatanda və ya keçəndə qalib gəlir, Don da sayılır", () => {
    expect(checkWinner(state(["mafia", "citizen"]))).toBe("mafia");
    expect(checkWinner(state(["don", "mafia", "citizen", "doctor"]))).toBe("mafia");
    expect(checkWinner(state(["don", "mafia", "citizen"]))).toBe("mafia");
    expect(checkWinner(state(["mafia"]))).toBe("mafia");
  });

  test("bir nəfər azdırsa, oyun davam edir", () => {
    expect(checkWinner(state(["mafia", "citizen", "doctor"]))).toBeNull();
  });

  test("manyak sağdırsa, çoxluqda olsa da, oyun davam edir", () => {
    expect(checkWinner(state(["mafia", "maniac"]))).toBeNull();
    expect(checkWinner(state(["don", "mafia", "maniac", "citizen"]))).toBeNull();
  });
});

describe("4. manyak", () => {
  test("mafiya yoxdursa və ən çoxu 2 nəfər qalıbsa, qalib gəlir", () => {
    expect(checkWinner(state(["maniac", "citizen"]))).toBe("maniac");
    expect(checkWinner(state(["maniac"]))).toBe("maniac");
  });

  test("3 nəfər qalıbsa, oyun davam edir", () => {
    expect(checkWinner(state(["maniac", "citizen", "doctor"]))).toBeNull();
  });
});

describe("5. sakit raundlar", () => {
  test("3 sakit raunddan sonra heç-heçə", () => {
    expect(checkWinner(state(["mafia", "citizen", "doctor"], 2))).toBeNull();
    expect(checkWinner(state(["mafia", "citizen", "doctor"], 3))).toBe("draw");
    expect(checkWinner(state(["mafia", "maniac"], 3))).toBe("draw");
  });

  test("əvvəlki şərtlər heç-heçədən üstündür", () => {
    expect(checkWinner(state(["citizen", "doctor"], 3))).toBe("town");
    expect(checkWinner(state(["mafia", "citizen"], 3))).toBe("mafia");
    expect(checkWinner(state(["maniac", "citizen"], 3))).toBe("maniac");
  });
});
