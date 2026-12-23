import { expect, test } from "vitest";
import type { RoomSettings, Winner } from "../shared/types";
import { availableActions } from "./availableActions";
import { createGame } from "./createGame";
import { advancePhase, removePlayer } from "./phases";
import type { Action, GameState, Rng } from "./types";

const GAMES = 5_000;
// 20 ölümün hər birindən əvvəl ən çoxu 2 sakit raund, sonda 3 sakit raund, raundda 5 keçid.
const MAX_STEPS = 400;

// Toxumlu təsadüfi ədədlər (mulberry32).
function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSettings(playerCount: number, rng: Rng): RoomSettings {
  const manual = ([1, 2, 3, 4] as const).filter((n) => n * 3 < playerCount);
  return {
    mode: "online",
    revealRoleOnDeath: true,
    mafiaCount: rng() < 0.5 ? "auto" : manual[Math.floor(rng() * manual.length)],
    roles: { doctor: rng() < 0.8, don: rng() < 0.8, mistress: rng() < 0.8, maniac: rng() < 0.8 },
    votingSeconds: 120,
    voice: false,
  };
}

// passivity: seçim etməyən və ya "Heç kim" seçənlərin payı.
function randomActions(state: GameState, passivity: number, rng: Rng): Action[] {
  const actions: Action[] = [];
  for (const { id } of state.players) {
    const options = availableActions(state, id);
    if (options.length === 0) continue;
    const { kind, targetIds } = options[Math.floor(rng() * options.length)]; // komissarda iki variant var
    if (rng() < passivity) {
      if (rng() < 0.5) actions.push({ playerId: id, kind, targetId: null });
    } else if (targetIds.length > 0) {
      actions.push({ playerId: id, kind, targetId: targetIds[Math.floor(rng() * targetIds.length)] });
    }
  }
  return actions;
}

// Ardıcıl sakit raundları engine-in sayğacından yox, hadisələrdən sayır.
function quietRoundsFromEvents(state: GameState): number {
  let quiet = 0;
  for (let round = state.round; round > 1; round--) {
    const types = state.events.filter((e) => e.round === round).map((e) => e.type);
    if (types.some((t) => t === "died" || t === "lynched" || t === "left")) return quiet;
    if (types.includes("nobody_lynched")) quiet++; // yoxsa raund hələ bitməyib
  }
  return quiet;
}

// SPEC-in 5 şərti, checkWinner-dən asılı olmadan yazılıb.
function expectedWinner(state: GameState): Winner | null {
  const count = { town: 0, mafia: 0, maniac: 0 };
  for (const { role, alive } of state.players) {
    if (!alive) continue;
    if (role === "maniac") count.maniac++;
    else if (role === "mafia" || role === "don") count.mafia++;
    else count.town++;
  }
  const { town, mafia, maniac } = count;
  if (town + mafia + maniac === 0) return "draw";
  if (mafia + maniac === 0) return "town";
  if (maniac === 0 && mafia >= town) return "mafia";
  if (mafia === 0 && town <= 1) return "maniac";
  return quietRoundsFromEvents(state) >= 3 ? "draw" : null;
}

function playGame(seed: number): GameState {
  const rng = seeded(seed);
  const fail = (reason: string, state: GameState): never => {
    throw new Error(`toxum ${seed}, raund ${state.round}, ${state.phase}: ${reason}`);
  };

  const playerCount = 5 + Math.floor(rng() * 16);
  const playerIds = Array.from({ length: playerCount }, (_, i) => `p${i + 1}`);
  const passivity = rng();
  const leaveChance = rng() < 0.5 ? 0 : 0.1;
  let state = createGame(playerIds, randomSettings(playerCount, rng), rng);
  const roles = state.players.map((p) => p.role).join();

  const step = (after: GameState) => {
    const before = state;
    state = after;
    if (after.players.some((p, i) => p.alive && !before.players[i].alive)) fail("ölü dirildi", after);
    if (after.players.map((p) => p.role).join() !== roles) fail("rollar dəyişdi", after);

    const expected = expectedWinner(after);
    if (after.phase === "finished") {
      if (after.winner === null || after.winner !== expected) {
        fail(`qalib ${after.winner}, gözlənilən ${expected}`, after);
      }
    } else {
      if (after.winner !== null) fail("oyun bitməyib, amma qalib var", after);
      const announcing = after.phase === "morning" || after.phase === "vote_result";
      if (!announcing && expected !== null) fail(`oyun ${expected} ilə bitməli idi`, after);
    }
  };

  const isFinished = () => state.phase === "finished";
  for (let steps = 0; !isFinished(); steps++) {
    if (steps > MAX_STEPS) fail("oyun bitmir", state);
    const actions = randomActions(state, passivity, rng);
    if (rng() < leaveChance) {
      step(removePlayer(state, playerIds[Math.floor(rng() * playerCount)]));
    }
    if (!isFinished()) step(advancePhase(state, actions, rng));
  }

  const eventIds = state.events.map((e) => e.id);
  if (new Set(eventIds).size !== eventIds.length) fail("hadisə id-si təkrarlanır", state);
  return state;
}

test(`${GAMES} təsadüfi oyunun hər biri bitir və qalib düzgündür`, () => {
  const winners: Record<Winner, number> = { town: 0, mafia: 0, maniac: 0, draw: 0 };
  let withLeavers = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const { winner, events } = playGame(seed);
    winners[winner!]++;
    if (events.some((e) => e.type === "left")) withLeavers++;
  }

  // Dörd nəticənin hamısı və çıxışlar baş verməlidir, yoxsa simulyasiya onları sınamır.
  for (const [winner, times] of Object.entries(winners)) {
    expect(times, `${winner}: ${times}`).toBeGreaterThan(GAMES / 100);
  }
  expect(withLeavers).toBeGreaterThan(GAMES / 10);
}, 30_000);
