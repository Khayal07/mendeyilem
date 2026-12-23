import { randomInt } from "node:crypto";
import { isNightComplete } from "../engine/night";
import { advancePhase, phaseSeconds } from "../engine/phases";
import type { Rng } from "../engine/types";
import * as db from "./db";
import { randomPause } from "./member";

const MAX_ATTEMPTS = 3;
const RNG_STEPS = 2 ** 48 - 1; // randomInt-in həddi

export const rng: Rng = () => randomInt(RNG_STEPS) / RNG_STEPS;

type Read = () => Promise<db.RoomSnapshot>;

// Mərhələnin yeganə keçidi (ARCHITECTURE.md §4). Vaxtı çatmayıbsa, heç nə etmir. commit_game false
// verəndə yenidən oxuyur: keçidi başqası edibsə, yeni mərhələnin vaxtı çatmayıb və iş bitib.
export async function advanceIfDue(read: Read, attempts = MAX_ATTEMPTS): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await randomPause();
    const { now, room, game, actions } = await read();
    if (!game || !isDue(now, game, actions)) return;
    const next = advancePhase(game.state, actions, rng);
    if (await db.commitGame(game, next, phaseSeconds(next.phase, room.settings))) return;
  }
}

// Seçim və ya çıxış artıq yazılıb, ona görə keçidin xətası sorğunu uğursuz etmir:
// növbəti /advance eyni yoxlamanı edir və oyunu davam etdirir.
export async function advanceAfterWrite(read: Read, attempts?: number): Promise<void> {
  try {
    await advanceIfDue(read, attempts);
  } catch (error) {
    console.error(error);
  }
}

// now bazanın saatıdır.
function isDue(
  now: string, { state, phaseEndsAt }: NonNullable<db.RoomSnapshot["game"]>,
  actions: db.RoomSnapshot["actions"],
): boolean {
  if (state.phase === "finished") return false;
  if (isNightComplete(state, actions)) return true;
  return phaseEndsAt !== null && Date.parse(now) >= Date.parse(phaseEndsAt);
}
