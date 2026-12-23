import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import * as rooms from "../app/api/rooms/route";
import * as joinRoute from "../app/api/rooms/[code]/join/route";
import * as leaveRoute from "../app/api/rooms/[code]/leave/route";
import * as messagesRoute from "../app/api/rooms/[code]/messages/route";
import * as removeRoute from "../app/api/rooms/[code]/remove/route";
import * as settingsRoute from "../app/api/rooms/[code]/settings/route";
import * as stateRoute from "../app/api/rooms/[code]/state/route";
import type { GameState } from "../engine/types";
import type { ErrorResponse, JoinResponse } from "../shared/api";
import type { Channel, Phase, Role, RoomSettings, RoomView } from "../shared/types";
import { createTestDb, supabaseFetch } from "./testDb";

// Bütün zəncir: route → server → əsl supabase-js → pglite.
let db: PGlite;
let before: (target: string) => Promise<void>;
const KEY = "sb_secret_test";

beforeAll(async () => {
  db = await createTestDb();
  vi.stubEnv("SUPABASE_URL", "http://baza.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", KEY);
  vi.stubGlobal("fetch", supabaseFetch(db, (target) => before(target)));
}, 60_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await db.close();
});
beforeEach(() => { before = async () => {}; });
afterEach(() => { vi.restoreAllMocks(); });

type Me = JoinResponse;
interface Options { token?: string; body?: unknown; raw?: string; query?: string }

async function send(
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
  return { status: response.status, body: await response.json() };
}

const create = async (name = "Host"): Promise<Me> => {
  const { status, body } = await send(rooms.POST, "POST", "", { body: { name } });
  expect(status).toBe(200);
  return body;
};
const tryJoin = (code: string, name: unknown) => send(joinRoute.POST, "POST", code, { body: { name } });
const join = async (code: string, name: string): Promise<Me> => {
  const { status, body } = await tryJoin(code, name);
  expect(status).toBe(200);
  // PGlite-ın saatı millisaniyəlikdir: növbəti giriş eyni ana düşsə, sıra təsadüfi olar.
  await new Promise((resolve) => setTimeout(resolve, 2));
  return body;
};
const getState = (me: Me, query = "") =>
  send(stateRoute.GET, "GET", me.code, { token: me.token, query });
const view = async (me: Me, query = ""): Promise<RoomView> => {
  const { status, body } = await getState(me, query);
  expect(status).toBe(200);
  return body;
};
const setSettings = (me: Me, body: unknown) =>
  send(settingsRoute.PATCH, "PATCH", me.code, { token: me.token, body });
const say = (me: Me, text: unknown, channel: unknown = "all") =>
  send(messagesRoute.POST, "POST", me.code, { token: me.token, body: { channel, text } });
const leave = (me: Me) => send(leaveRoute.POST, "POST", me.code, { token: me.token });
const remove = (me: Me, playerId: unknown) =>
  send(removeRoute.POST, "POST", me.code, { token: me.token, body: { playerId } });

const OK = { status: 200, body: { ok: true } };
const failure = (status: number, code: ErrorResponse["error"]["code"]) =>
  ({ status, body: { error: { code, message: expect.any(String) } } });

const away = (me: Me, seconds: number) => db.query(
  "update public.players set last_seen_at = now() - make_interval(secs => $2) where id = $1",
  [me.playerId, seconds]);
const hostOf = async (me: Me) => (await view(me)).players.find((p) => p.isHost)?.name;
const roomRow = async (code: string) => (await db.query<{
  id: string; version: number; host_id: string | null; game_id: string | null; settings: RoomSettings;
}>("select * from public.rooms where code = $1", [code])).rows[0];
const gameRow = async (code: string) => (await db.query<{
  id: string; version: number; phase_id: string; phase_ends_at: Date | null; state: GameState;
}>("select g.* from public.games g join public.rooms r on r.game_id = g.id where r.code = $1", [code])).rows[0];

// Verilmiş rollarla oyun. start API-si növbəti PR-dadır, ona görə bazaya birbaşa yazılır.
async function startGame(phase: Phase, cast: [Me, Role, "dead"?][]) {
  const state: GameState = {
    phase, round: 2, events: [], votes: [], lastDoctorTargetId: null, doctorSelfSaveUsed: false,
    lastMistressTargetId: null, quietRounds: 0, winner: phase === "finished" ? "town" : null,
    players: cast.map(([me, role, dead]) => ({ id: me.playerId, role, alive: !dead })),
  };
  const { id, version } = await roomRow(cast[0][0].code);
  await db.query("select public.start_game($1, $2, $3, 60)", [id, version, state]);
}

async function fiveInGame(phase: Phase) {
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

describe("yaratmaq və girmək", () => {
  test("otaq yaranır, yaradan hostdur, ayarlar standartdır", async () => {
    const host = await create("  Xəyal ");
    expect(host.code).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
    expect(await view(host)).toMatchObject({
      code: host.code, meId: host.playerId, game: null, messages: [], canWriteTo: ["all"],
      settings: {
        mode: "online", revealRoleOnDeath: true, mafiaCount: "auto",
        roles: { doctor: true, don: true, mistress: true, maniac: true },
        discussionSeconds: 180, voice: false,
      },
      players: [{ name: "Xəyal", isHost: true, online: true, status: "waiting" }],
    });
  });

  test("bazada açıq token yoxdur", async () => {
    const host = await create();
    expect(host.token.length).toBeGreaterThanOrEqual(43);
    const { rows } = await db.query<{ row: string }>(
      "select p::text as row from public.players p where id = $1", [host.playerId]);
    expect(rows[0].row).not.toContain(host.token);
  });

  test("kod kiçik hərflə də işləyir, cavabda böyük hərflədir", async () => {
    const { code } = await create();
    const nigar = await join(code.toLowerCase(), "Nigar");
    expect(nigar.code).toBe(code);
    expect((await view({ ...nigar, code: code.toLowerCase() })).players).toHaveLength(2);
  });

  test("tutulmuş kod yenisi ilə əvəz olunur, sonsuz cəhd yoxdur", async () => {
    const real = globalThis.fetch;
    let taken = 2;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
      taken-- > 0 ? Response.json(false) : real(input, init));
    await create();
    taken = 1000;
    expect(await send(rooms.POST, "POST", "", { body: { name: "Host" } })).toEqual(failure(500, "INTERNAL"));
    expect(taken).toBeGreaterThan(980);
  });

  test("eyni ad, böyük-kiçik hərf və boşluq fərqi ilə də olmaz", async () => {
    const { code } = await create("Əli");
    expect(await tryJoin(code, " əli ")).toEqual(failure(409, "NAME_TAKEN"));
  });

  test("ad 1-20 simvoldur", async () => {
    const { code } = await create();
    expect((await tryJoin(code, "a".repeat(20))).status).toBe(200);
    for (const name of ["a".repeat(21), "", "   ", 5, null, "a\0b", "\ud800"]) {
      expect(await tryJoin(code, name)).toEqual(failure(400, "BAD_REQUEST"));
    }
  });

  test("21-ci adam girə bilmir", async () => {
    const { code } = await create();
    for (let i = 2; i <= 20; i++) await join(code, `Oyunçu ${i}`);
    expect(await tryJoin(code, "Artıq")).toEqual(failure(409, "ROOM_FULL"));
  });

  test("olmayan, səhv yazılmış və köhnə otaq", async () => {
    const host = await create();
    for (const code of ["ZZZZZ", "O0O0O", "abc", "\0"]) {
      expect(await tryJoin(code, "Nigar")).toEqual(failure(404, "NOT_FOUND"));
      expect(await getState({ ...host, code })).toEqual(failure(404, "NOT_FOUND"));
    }
    await db.query("update public.rooms set last_active_at = now() - interval '25 hours' where code = $1", [host.code]);
    expect(await tryJoin(host.code, "Nigar")).toEqual(failure(404, "NOT_FOUND"));
    expect(await getState(host)).toEqual(failure(404, "NOT_FOUND"));
  });

  test("oyun gedərkən girən tamaşaçıdır: oxuyur, yazmır", async () => {
    const { host } = await fiveInGame("discussion");
    const leyla = await join(host.code, "Leyla");
    const seen = await view(leyla);
    expect(seen.game).toMatchObject({ phase: "discussion", myRole: null, actions: [] });
    expect(seen.canWriteTo).toEqual([]);
    expect(seen.players.filter((p) => p.role)).toEqual([]);
    expect(await say(leyla, "salam")).toEqual(failure(403, "NOT_ALLOWED"));
  });
});

test("token yoxdursa, səhvdirsə, başqa otağın və ya çıxanındırsa, hər yol UNAUTHORIZED verir", async () => {
  const host = await create();
  const other = await create();
  const gone = await join(host.code, "Çıxan");
  expect(await leave(gone)).toEqual(OK);
  for (const token of [undefined, "", "yad-token", other.token, gone.token]) {
    const me = { ...host, token: token as string };
    const { settings } = await view(host);
    for (const result of [
      await getState(me), await setSettings(me, settings), await say(me, "salam"),
      await leave(me), await remove(me, host.playerId),
    ]) expect(result).toEqual(failure(401, "UNAUTHORIZED"));
  }
  expect((await view(host)).players).toHaveLength(1);
});

describe("GET /state", () => {
  test("hərə öz görünüşünü alır", async () => {
    const { mafia, ali } = await fiveInGame("night");
    expect((await view(mafia)).game).toMatchObject({ myRole: "mafia" });
    const seen = await view(ali);
    expect(seen.meId).toBe(ali.playerId);
    expect(seen.players.filter((p) => p.role).map((p) => p.name)).toEqual(["Ali"]);
    expect(JSON.stringify(seen)).not.toContain("mafia\"");
  });

  test("mafiyanın 150 mesajı başqasının son 100 mesajını azaltmır", async () => {
    const { host, mafia, ali } = await fiveInGame("night");
    const insert = (channel: Channel, count: number) => db.query(`
      insert into public.messages (room_id, game_id, channel, player_id, text)
      select r.id, r.game_id, $2, $3, $2 || n from public.rooms r, generate_series(1, $4::int) n
       where r.code = $1`, [host.code, channel, mafia.playerId, count]);
    await insert("all", 120);
    await insert("mafia", 150);
    const texts = (await view(ali)).messages.map((m) => m.text);
    expect(texts).toHaveLength(100);
    expect(texts[0]).toBe("all21");
    expect(texts.at(-1)).toBe("all120");
    const seenByMafia = (await view(mafia)).messages.map((m) => m.text);
    expect(seenByMafia).toHaveLength(100);
    expect(seenByMafia[0]).toBe("mafia51");
  });

  test("after yalnız yeni mesajları verir, səhv after rədd olunur", async () => {
    const host = await create();
    const nigar = await join(host.code, "Nigar");
    await say(host, "bir");
    await say(nigar, "iki");
    const all = (await view(host)).messages;
    expect(all.map((m) => [m.name, m.text])).toEqual([["Host", "bir"], ["Nigar", "iki"]]);
    expect((await view(host, `?after=${all[0].id}`)).messages.map((m) => m.text)).toEqual(["iki"]);
    expect((await view(host, `?after=${all[1].id}`)).messages).toEqual([]);
    for (const after of ["abc", "-1", "1.5", "1e400"]) {
      expect(await getState(host, `?after=${after}`)).toEqual(failure(400, "BAD_REQUEST"));
    }
  });

  test("lobbi və oyun chatı ayrıdır", async () => {
    const host = await create();
    const nigar = await join(host.code, "Nigar");
    await say(host, "lobbi");
    await startGame("discussion", [[host, "citizen"], [nigar, "mafia"]]);
    expect((await view(host)).messages).toEqual([]);
    await say(nigar, "oyun");
    expect((await view(host)).messages.map((m) => m.text)).toEqual(["oyun"]);
  });
});

describe("host", () => {
  test("59 saniyə görünməyən host qalır, 61 saniyədə ən əvvəl girən onlayn oyunçu əvəz edir", async () => {
    const host = await create();
    const [ali, nigar, leyla] = [
      await join(host.code, "Ali"), await join(host.code, "Nigar"), await join(host.code, "Leyla")];
    await away(ali, 31);
    await away(host, 59);
    expect(await hostOf(leyla)).toBe("Host");
    await away(host, 61);
    expect(await hostOf(leyla)).toBe("Nigar");
    expect(await hostOf(host)).toBe("Nigar"); // qayıdan host geri almır
    expect(await hostOf(nigar)).toBe("Nigar");
  });

  test("eyni anda gələn sorğulardan yalnız biri yazır", async () => {
    const host = await create();
    const others = await Promise.all(["A", "B", "C", "D"].map((name) => join(host.code, name)));
    await away(host, 61);
    const { version } = await roomRow(host.code);
    await Promise.all([...others, ...others].map((me) => view(me)));
    expect((await roomRow(host.code)).version).toBe(version + 1);
  });

  test("yarışı uduzan sorğu xəta vermir", async () => {
    const host = await create();
    const ali = await join(host.code, "Ali");
    await away(host, 61);
    before = async (target) => {
      if (target === "rooms") await db.query("update public.rooms set version = version + 1 where code = $1", [host.code]);
    };
    expect(await hostOf(ali)).toBe("Host");
    before = async () => {};
    expect(await hostOf(ali)).toBe("Ali");
  });

  test("çıxan hostun yerinə onlayn oyunçu keçir, yoxdursa ilk qayıdan", async () => {
    const host = await create();
    const [ali, nigar] = [await join(host.code, "Ali"), await join(host.code, "Nigar")];
    await away(ali, 31);
    await leave(host);
    expect((await roomRow(host.code)).host_id).toBe(nigar.playerId);
    await leave(nigar);
    expect((await roomRow(host.code)).host_id).toBeNull();
    expect(await hostOf(ali)).toBe("Ali");
  });

  test("hamı çıxandan sonra girən host olur", async () => {
    const host = await create();
    await leave(host);
    expect(await hostOf(await join(host.code, "Nigar"))).toBe("Nigar");
  });
});

describe("ayarlar", () => {
  const settings: RoomSettings = {
    mode: "in_person", revealRoleOnDeath: false, mafiaCount: 2,
    roles: { doctor: false, don: true, mistress: false, maniac: true },
    discussionSeconds: 300, voice: false,
  };

  test("host dəyişir, hamı görür, artıq sahə yazılmır", async () => {
    const host = await create();
    const nigar = await join(host.code, "Nigar");
    const { version } = await roomRow(host.code);
    expect(await setSettings(host, { ...settings, artiq: 1 })).toEqual(OK);
    expect((await view(nigar)).settings).toEqual(settings);
    const row = await roomRow(host.code);
    expect(row.settings).toEqual(settings);
    expect(row.version).toBe(version + 1);
  });

  test("host olmayan və lobbidən kənar", async () => {
    const { host, ali } = await fiveInGame("finished");
    expect(await setSettings(ali, settings)).toEqual(failure(403, "NOT_HOST"));
    expect(await setSettings(host, settings)).toEqual(failure(403, "NOT_ALLOWED"));
  });

  test("səhv ayar", async () => {
    const host = await create();
    const { discussionSeconds, ...missing } = settings;
    for (const bad of [
      { ...settings, voice: true }, { ...settings, mafiaCount: 5 }, { ...settings, mafiaCount: 0 },
      { ...settings, discussionSeconds: discussionSeconds + 1 }, { ...settings, mode: "x" },
      { ...settings, roles: { doctor: true } }, missing, null, [],
    ]) expect(await setSettings(host, bad)).toEqual(failure(400, "BAD_SETTINGS"));
    expect((await view(host)).settings.mode).toBe("online");
  });

  test("daim toqquşanda 3 cəhddən sonra dayanır", async () => {
    const host = await create();
    let attempts = 0;
    before = async (target) => {
      if (target !== "rooms") return;
      attempts += 1;
      await db.query("update public.rooms set version = version + 1 where code = $1", [host.code]);
    };
    expect(await setSettings(host, settings)).toEqual(failure(500, "INTERNAL"));
    expect(attempts).toBe(3);
  });

  test("toqquşmada yenidən oxuyur: araya start düşübsə, yazmır", async () => {
    const host = await create();
    const nigar = await join(host.code, "Nigar");
    let raced = false;
    before = async (target) => {
      if (target !== "rooms" || raced) return;
      raced = true;
      await startGame("role_reveal", [[host, "citizen"], [nigar, "mafia"]]);
    };
    expect(await setSettings(host, settings)).toEqual(failure(403, "NOT_ALLOWED"));
    expect((await roomRow(host.code)).settings.mode).toBe("online");
  });
});

describe("chat", () => {
  test("kanal icazəsi mərhələyə və rola görədir", async () => {
    const { mafia, ali } = await fiveInGame("night");
    expect(await say(mafia, "kimi?", "mafia")).toEqual(OK);
    expect(await say(mafia, "salam", "all")).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await say(ali, "salam", "mafia")).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await say(ali, "salam", "dead")).toEqual(failure(403, "NOT_ALLOWED"));
    expect((await view(mafia)).messages.map((m) => m.text)).toEqual(["kimi?"]);
    expect((await view(ali)).messages).toEqual([]);
  });

  test("mətn 1-500 simvoldur, kanal məlumdur", async () => {
    const host = await create();
    expect(await say(host, "a".repeat(500))).toEqual(OK);
    for (const text of ["a".repeat(501), " ", 7, "a\0"]) {
      expect(await say(host, text)).toEqual(failure(400, "BAD_REQUEST"));
    }
    expect(await say(host, "salam", "x")).toEqual(failure(400, "BAD_REQUEST"));
  });

  test("saniyədə 1 mesaj", async () => {
    const host = await create();
    expect(await say(host, "bir")).toEqual(OK);
    expect(await say(host, "iki")).toEqual(failure(429, "TOO_FAST"));
    await db.query("update public.messages set created_at = created_at - interval '1 second' where player_id = $1", [host.playerId]);
    expect(await say(host, "üç")).toEqual(OK);
  });
});

describe("çıxarmaq", () => {
  test("lobbidə və finalda host istənilən adamı çıxarır, adı boşalır", async () => {
    const host = await create();
    const nigar = await join(host.code, "Nigar");
    expect(await remove(host, nigar.playerId)).toEqual(OK);
    expect(await getState(nigar)).toEqual(failure(401, "UNAUTHORIZED"));
    await join(host.code, "Nigar");

    const game = await fiveInGame("finished");
    expect(await remove(game.host, game.ali.playerId)).toEqual(OK);
    expect((await gameRow(game.host.code)).state.winner).toBe("town");
  });

  test("oyunda yalnız 60 saniyə görünməyəni", async () => {
    const { host, ali } = await fiveInGame("discussion");
    await away(ali, 58);
    expect(await remove(host, ali.playerId)).toEqual(failure(403, "NOT_ALLOWED"));
    await away(ali, 61);
    expect(await remove(host, ali.playerId)).toEqual(OK);
    expect((await view(host)).players.find((p) => p.name === "Ali")).toMatchObject({ status: "dead", online: false });
  });

  test("host olmayan, özü, başqa otağın oyunçusu və səhv id", async () => {
    const host = await create();
    const nigar = await join(host.code, "Nigar");
    const other = await create();
    expect(await remove(nigar, host.playerId)).toEqual(failure(403, "NOT_HOST"));
    expect(await remove(host, host.playerId)).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await remove(host, other.playerId)).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await remove(host, "x")).toEqual(failure(400, "BAD_REQUEST"));
  });
});

describe("oyundan çıxmaq", () => {
  test("canlı çıxanda ölü sayılır, mərhələ və vaxt dəyişmir", async () => {
    const { host, ali } = await fiveInGame("discussion");
    const old = await gameRow(host.code);
    expect(await leave(ali)).toEqual(OK);
    const now = await gameRow(host.code);
    expect(now.state.players.find((p) => p.id === ali.playerId)?.alive).toBe(false);
    expect([now.phase_id, now.phase_ends_at]).toEqual([old.phase_id, old.phase_ends_at]);
    expect((await view(host)).game?.events).toMatchObject([{ type: "left", playerId: ali.playerId }]);
  });

  test("qalib bilinirsə, oyun dərhal bitir", async () => {
    const { host, mafia } = await fiveInGame("discussion");
    const old = await gameRow(host.code);
    await leave(mafia);
    expect((await view(host)).game).toMatchObject({ phase: "finished", winner: "town", phaseEndsAt: null });
    expect((await gameRow(host.code)).phase_id).not.toBe(old.phase_id);
  });

  test("tamaşaçı çıxanda oyun dəyişmir", async () => {
    const { host } = await fiveInGame("night");
    const leyla = await join(host.code, "Leyla");
    const { state } = await gameRow(host.code);
    expect(await leave(leyla)).toEqual(OK);
    expect((await gameRow(host.code)).state).toEqual(state);
  });

  // Hər cəhddən əvvəl başqası oyuna yazır.
  const collide = (code: string, times: number) => {
    let attempts = 0;
    before = async (target) => {
      if (target !== "rpc/leave_room") return;
      attempts += 1;
      if (attempts <= times) {
        await db.query("update public.games set version = version + 1, state = jsonb_set(state, '{quietRounds}', to_jsonb($2::int)) where id = $1",
          [(await gameRow(code)).id, attempts]);
      }
    };
    return () => attempts;
  };

  test("toqquşmada təzə vəziyyəti oxuyub təkrar edir", async () => {
    const { host, ali } = await fiveInGame("finished");
    const attempts = collide(host.code, 2);
    expect(await leave(ali)).toEqual(OK);
    expect(attempts()).toBe(3);
    expect((await gameRow(host.code)).state.quietRounds).toBe(2); // arada yazılan itmir
  });

  test("25 cəhddən sonra dayanır, heç nə yazmır", async () => {
    const { host, ali } = await fiveInGame("discussion");
    const attempts = collide(host.code, 100);
    expect(await leave(ali)).toEqual(failure(500, "INTERNAL"));
    expect(attempts()).toBe(25);
    before = async () => {};
    expect((await view(ali)).players.find((p) => p.name === "Ali")?.status).toBe("alive");
  });

  test("çıxarmaq da toqquşmada 3-dən çox cəhd edir", async () => {
    const { host, ali } = await fiveInGame("finished");
    const attempts = collide(host.code, 12);
    expect(await remove(host, ali.playerId)).toEqual(OK);
    expect(attempts()).toBe(13);
  });

  test("cəhdlər arasında 10-60 ms gözləyir", async () => {
    const { host, ali } = await fiveInGame("finished");
    collide(host.code, 8);
    const timer = vi.spyOn(globalThis, "setTimeout");
    await leave(ali);
    const waits = timer.mock.calls.map(([, ms]) => ms!).filter((ms) => ms >= 10 && ms <= 60);
    expect(waits).toHaveLength(8);
    expect(new Set(waits).size).toBeGreaterThan(1);
  });

  test("oyunun sonunda 12 nəfər eyni anda çıxır", async () => {
    const host = await create();
    const all = [host];
    for (let i = 2; i <= 12; i++) all.push(await join(host.code, `Oyunçu ${i}`));
    await startGame("finished", all.map((me, i): [Me, Role] => [me, i === 0 ? "mafia" : "citizen"]));
    expect(await Promise.all(all.map(leave))).toEqual(all.map(() => OK));
    expect((await roomRow(host.code)).host_id).toBeNull();
  });

  test("iki nəfər eyni anda çıxır", async () => {
    const { host, ali, nigar } = await fiveInGame("discussion");
    expect(await Promise.all([leave(ali), leave(nigar)])).toEqual([OK, OK]);
    expect((await gameRow(host.code)).state.players.filter((p) => !p.alive)).toHaveLength(2);
  });
});

describe("xətalar", () => {
  test("səhv JSON", async () => {
    const host = await create();
    expect(await send(rooms.POST, "POST", "", { raw: "{" })).toEqual(failure(400, "BAD_REQUEST"));
    expect(await send(rooms.POST, "POST", "")).toEqual(failure(400, "BAD_REQUEST"));
    expect(await send(settingsRoute.PATCH, "PATCH", host.code, { token: host.token, raw: "{" }))
      .toEqual(failure(400, "BAD_REQUEST"));
  });

  test("bazanın xətası cavaba düşmür, loga yazılır", async () => {
    const host = await create();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    before = async () => { throw new Error('relation "public.rooms" does not exist'); };
    const result = await getState(host);
    expect(result).toEqual(failure(500, "INTERNAL"));
    expect(JSON.stringify(result.body)).not.toMatch(/public|relation|rooms|sb_secret/);
    expect(String(log.mock.calls[0])).toContain("relation");
  });
});
