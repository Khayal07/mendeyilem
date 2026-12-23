import { describe, expect, test } from "vitest";
import type { Role, RoomSettings } from "../shared/types";
import { createGame, SettingsError } from "./createGame";
import type { GameState, Rng } from "./types";

const ALL_ROLES = { doctor: true, don: true, mistress: true, maniac: true };

function settings(overrides: Partial<RoomSettings> = {}): RoomSettings {
  return {
    mode: "online",
    revealRoleOnDeath: true,
    mafiaCount: "auto",
    roles: ALL_ROLES,
    discussionSeconds: 180,
    voice: false,
    ...overrides,
  };
}

function ids(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `p${i + 1}`);
}

// Toxumlu təsadüfi ədədlər (mulberry32): eyni toxum eyni ardıcıllıq verir.
function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function countRoles(state: GameState): Record<Role, number> {
  const counts: Record<Role, number> = {
    citizen: 0, mafia: 0, don: 0, commissar: 0, doctor: 0, mistress: 0, maniac: 0,
  };
  for (const player of state.players) counts[player.role]++;
  return counts;
}

function rolesFor(count: number, overrides: Partial<RoomSettings> = {}) {
  return countRoles(createGame(ids(count), settings(overrides), seeded(1)));
}

describe("avtomatik rol sayları", () => {
  // [oyunçu, vətəndaş, mafiya, don, komissar, həkim, məşuqə, manyak]
  test.each([
    [5, 2, 1, 0, 1, 1, 0, 0],
    [6, 3, 1, 0, 1, 1, 0, 0],
    [7, 3, 1, 0, 1, 1, 1, 0],
    [8, 3, 1, 0, 1, 1, 1, 1],
    [9, 3, 1, 1, 1, 1, 1, 1],
    [10, 4, 1, 1, 1, 1, 1, 1],
    [11, 5, 1, 1, 1, 1, 1, 1],
    [12, 6, 1, 1, 1, 1, 1, 1],
    [13, 7, 1, 1, 1, 1, 1, 1],
    [14, 7, 2, 1, 1, 1, 1, 1],
    [15, 8, 2, 1, 1, 1, 1, 1],
    [16, 9, 2, 1, 1, 1, 1, 1],
    [17, 10, 2, 1, 1, 1, 1, 1],
    [18, 11, 2, 1, 1, 1, 1, 1],
    [19, 11, 3, 1, 1, 1, 1, 1],
    [20, 12, 3, 1, 1, 1, 1, 1],
  ])("%i oyunçu", (count, citizen, mafia, don, commissar, doctor, mistress, maniac) => {
    expect(rolesFor(count)).toEqual({
      citizen, mafia, don, commissar, doctor, mistress, maniac,
    });
  });
});

describe("bağlı rollar", () => {
  const full = { citizen: 4, mafia: 1, don: 1, commissar: 1, doctor: 1, mistress: 1, maniac: 1 };

  test.each(["doctor", "mistress", "maniac"] as const)("%s bağlıdırsa, yeri vətəndaşındır", (role) => {
    expect(rolesFor(10, { roles: { ...ALL_ROLES, [role]: false } }))
      .toEqual({ ...full, citizen: 5, [role]: 0 });
  });

  test("Don bağlıdırsa, yeri adi mafiyanındır", () => {
    expect(rolesFor(10, { roles: { ...ALL_ROLES, don: false } }))
      .toEqual({ ...full, mafia: 2, don: 0 });
  });

  test("hamısı bağlıdırsa, mafiya, komissar və vətəndaş qalır", () => {
    const roles = { doctor: false, don: false, mistress: false, maniac: false };
    expect(rolesFor(10, { roles })).toEqual({
      citizen: 7, mafia: 2, don: 0, commissar: 1, doctor: 0, mistress: 0, maniac: 0,
    });
  });
});

describe("əl ilə mafiya sayı", () => {
  test.each([
    [5, 1, 1, 0],
    [7, 2, 1, 1],
    [10, 3, 2, 1],
    [13, 4, 3, 1],
    [20, 1, 1, 0], // tək mafiya olanda Don yoxdur
  ] as const)("%i oyunçu, %i mafiya", (count, mafiaCount, mafia, don) => {
    expect(rolesFor(count, { mafiaCount })).toMatchObject({ mafia, don });
  });
});

describe("səhv ayarın rəddi", () => {
  test.each([0, 4, 21])("%i oyunçu ilə oyun başlamır", (count) => {
    expect(() => createGame(ids(count), settings(), seeded(1))).toThrow(SettingsError);
  });

  test.each([
    [5, 2],
    [6, 2],
    [9, 3],
    [12, 4],
  ] as const)("%i oyunçuya %i mafiya çoxdur", (count, mafiaCount) => {
    expect(() => createGame(ids(count), settings({ mafiaCount }), seeded(1))).toThrow(SettingsError);
  });
});

describe("paylama", () => {
  test("eyni toxum eyni nəticəni verir", () => {
    const first = createGame(ids(12), settings(), seeded(42));
    const second = createGame(ids(12), settings(), seeded(42));
    expect(second).toEqual(first);
  });

  test("fərqli toxumlar fərqli paylama verir", () => {
    const results = [1, 2, 3, 4, 5].map((seed) =>
      createGame(ids(12), settings(), seeded(seed)).players.map((p) => p.role).join());
    expect(new Set(results).size).toBeGreaterThan(1);
  });

  test("sıranın üstünlüyü yoxdur: hamı təxminən eyni sayda mafiya olur", () => {
    const games = 10_000;
    const playerIds = ids(10);
    const mafiaTimes = new Map(playerIds.map((id) => [id, 0]));

    for (let seed = 1; seed <= games; seed++) {
      for (const { id, role } of createGame(playerIds, settings(), seeded(seed)).players) {
        if (role === "mafia" || role === "don") mafiaTimes.set(id, mafiaTimes.get(id)! + 1);
      }
    }

    // 10 nəfərdən 2-si mafiyadır: hərəyə 2000 dəfə düşməlidir. 8% təxminən 4 standart sapmadır.
    const expected = (games * 2) / 10;
    for (const [id, times] of mafiaTimes) {
      expect(Math.abs(times - expected), `${id}: ${times}`).toBeLessThan(expected * 0.08);
    }
  });
});

test("başlanğıc vəziyyəti düzgündür, oyunçuların sırası dəyişmir", () => {
  const playerIds = ids(8);
  const state = createGame(playerIds, settings(), seeded(7));

  expect(state).toEqual({
    phase: "role_reveal",
    round: 1,
    players: playerIds.map((id) => ({ id, role: expect.any(String), alive: true })),
    events: [],
    votes: [],
    lastDoctorTargetId: null,
    doctorSelfSaveUsed: false,
    lastMistressTargetId: null,
    quietRounds: 0,
    winner: null,
  });
  expect(playerIds).toEqual(ids(8));
});
