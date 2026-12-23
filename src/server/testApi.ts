import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import * as rooms from "../app/api/rooms/route";
import * as actionRoute from "../app/api/rooms/[code]/action/route";
import * as advanceRoute from "../app/api/rooms/[code]/advance/route";
import * as joinRoute from "../app/api/rooms/[code]/join/route";
import * as leaveRoute from "../app/api/rooms/[code]/leave/route";
import * as messagesRoute from "../app/api/rooms/[code]/messages/route";
import * as removeRoute from "../app/api/rooms/[code]/remove/route";
import * as restartRoute from "../app/api/rooms/[code]/restart/route";
import * as settingsRoute from "../app/api/rooms/[code]/settings/route";
import * as startRoute from "../app/api/rooms/[code]/start/route";
import * as stateRoute from "../app/api/rooms/[code]/state/route";
import type { GameState } from "../engine/types";
import type { ActionRequest, ErrorResponse, JoinResponse } from "../shared/api";
import type { Phase, Role, RoomSettings, RoomView } from "../shared/types";
import { createTestDb, supabaseFetch } from "./testDb";

// API testləri üçün. Bütün zəncir: route → server → əsl supabase-js → pglite.
export let db: PGlite;

// Bazaya hər sorğudan əvvəl çağırılır: test araya girə və ya xəta ata bilər.
export const hook: { before: (target: string) => Promise<void> } = { before: async () => {} };

export function useTestApi(): void {
  beforeAll(async () => {
    db = await createTestDb();
    vi.stubEnv("SUPABASE_URL", "http://baza.test");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    vi.stubGlobal("fetch", supabaseFetch(db, (target) => hook.before(target)));
  }, 60_000);
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await db.close();
  });
  beforeEach(() => { hook.before = async () => {}; });
  afterEach(() => { vi.restoreAllMocks(); });
}

export type Me = JoinResponse;
export interface Options { token?: string; body?: unknown; raw?: string; query?: string }

export async function send(
  handler: (request: Request, context: { params: Promise<{ code: string }> }) => Promise<Response>,
  method: string, code: string, { token, body, raw, query = "" }: Options = {},
) {
  const response = await handler(
    new Request(`http://sayt.test/api/rooms/${code}${query}`, {
      method,
      headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    }),
    { params: Promise.resolve({ code }) },
  );
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const text = await response.text();
  // GameState və bazanın daxili sahələri heç bir cavabda olmamalıdır.
  expect(text).not.toMatch(/lastDoctorTargetId|doctorSelfSaveUsed|quietRounds|token_?hash|"(state|version)"/i);
  return { status: response.status, body: JSON.parse(text) };
}

export const create = async (name = "Host"): Promise<Me> => {
  const { status, body } = await send(rooms.POST, "POST", "", { body: { name } });
  expect(status).toBe(200);
  return body;
};
export const tryJoin = (code: string, name: unknown) => send(joinRoute.POST, "POST", code, { body: { name } });
export const join = async (code: string, name: string): Promise<Me> => {
  const { status, body } = await tryJoin(code, name);
  expect(status).toBe(200);
  // PGlite-ın saatı millisaniyəlikdir: növbəti giriş eyni ana düşsə, sıra təsadüfi olar.
  await new Promise((resolve) => setTimeout(resolve, 2));
  return body;
};
export const getState = (me: Me, query = "") =>
  send(stateRoute.GET, "GET", me.code, { token: me.token, query });
export const view = async (me: Me, query = ""): Promise<RoomView> => {
  const { status, body } = await getState(me, query);
  expect(status).toBe(200);
  return body;
};
export const setSettings = (me: Me, body: unknown) =>
  send(settingsRoute.PATCH, "PATCH", me.code, { token: me.token, body });
export const say = (me: Me, text: unknown, channel: unknown = "all") =>
  send(messagesRoute.POST, "POST", me.code, { token: me.token, body: { channel, text } });
export const leave = (me: Me) => send(leaveRoute.POST, "POST", me.code, { token: me.token });
export const remove = (me: Me, playerId: unknown) =>
  send(removeRoute.POST, "POST", me.code, { token: me.token, body: { playerId } });
export const start = (me: Me) => send(startRoute.POST, "POST", me.code, { token: me.token });
export const restart = (me: Me) => send(restartRoute.POST, "POST", me.code, { token: me.token });
export const advance = (me: Me) => send(advanceRoute.POST, "POST", me.code, { token: me.token });
export const act = (me: Me, body: ActionRequest | Record<string, unknown>) =>
  send(actionRoute.POST, "POST", me.code, { token: me.token, body });

export const OK = { status: 200, body: { ok: true } };
export const failure = (status: number, code: ErrorResponse["error"]["code"]) =>
  ({ status, body: { error: { code, message: expect.any(String) } } });

export const away = (me: Me, seconds: number) => db.query(
  "update public.players set last_seen_at = now() - make_interval(secs => $2) where id = $1",
  [me.playerId, seconds]);
export const hostOf = async (me: Me) => (await view(me)).players.find((p) => p.isHost)?.name;
export const roomRow = async (code: string) => (await db.query<{
  id: string; version: number; host_id: string | null; game_id: string | null; settings: RoomSettings;
}>("select * from public.rooms where code = $1", [code])).rows[0];
export const gameRow = async (code: string) => (await db.query<{
  id: string; version: number; phase_id: string; phase_ends_at: Date | null; state: GameState;
}>("select g.* from public.games g join public.rooms r on r.game_id = g.id where r.code = $1", [code])).rows[0];

// Verilmiş rollar və mərhələ ilə oyun. start rolları təsadüfi payladığı üçün bazaya birbaşa yazılır.
export async function startGame(phase: Phase, cast: [Me, Role, "dead"?][]) {
  const state: GameState = {
    phase, round: 2, events: [], votes: [], lastDoctorTargetId: null, doctorSelfSaveUsed: false,
    lastMistressTargetId: null, quietRounds: 0, winner: phase === "finished" ? "town" : null,
    players: cast.map(([me, role, dead]) => ({ id: me.playerId, role, alive: !dead })),
  };
  const { id, version } = await roomRow(cast[0][0].code);
  await db.query("select public.start_game($1, $2, $3, 60)", [id, version, state]);
}

export async function fiveInGame(phase: Phase) {
  const host = await create("Host");
  const names = ["Mafiya", "Komissar", "Ali", "Nigar"];
  const others: Me[] = [];
  for (const name of names) others.push(await join(host.code, name));
  await startGame(phase, [
    [host, "citizen"], [others[0], "mafia"], [others[1], "commissar"],
    [others[2], "citizen"], [others[3], "citizen"],
  ]);
  return { host, mafia: others[0], commissar: others[1], ali: others[2], nigar: others[3] };
}

// Mərhələnin vaxtı bitib.
export const expire = async (code: string) => db.query(
  "update public.games set phase_ends_at = now() - interval '1 second' where id = $1", [(await gameRow(code)).id]);
export const phaseOf = async (code: string) => (await gameRow(code)).state.phase;

export async function players(count: number): Promise<Me[]> {
  const all = [await create("Host")];
  for (let i = 2; i <= count; i++) all.push(await join(all[0].code, `Oyunçu ${i}`));
  return all;
}
