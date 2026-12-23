import { describe, expect, test, vi } from "vitest";
import type { ActionKind, Role } from "../shared/types";
import {
  type Me, act, advance, away, create, db, expire, failure, fiveInGame, gameRow, getState, hook, join,
  leave, OK, phaseOf, players, remove, restart, roomRow, say, setSettings, start, startGame,
  useTestApi, view,
} from "./testApi";

useTestApi();

// Hazırkı mərhələdə hərəkət.
const choose = async (me: Me, kind: ActionKind, target: Me | null = null) =>
  act(me, { phaseId: (await gameRow(me.code)).phase_id, kind, targetId: target?.playerId ?? null });
const ready = (me: Me) => choose(me, "ready");
const actionsOf = async (code: string) => (await db.query<{ player_id: string; kind: string; target_id: string | null }>(
  "select a.* from public.actions a join public.games g on g.id = a.game_id join public.rooms r on r.game_id = g.id where r.code = $1",
  [code])).rows;

describe("start", () => {
  test("onlayn olanlar oyuna düşür, oflayn olan gözləyir", async () => {
    const all = await players(7);
    await away(all[6], 31);
    expect(await start(all[0])).toEqual(OK);
    const seen = await view(all[1]);
    expect(seen.game).toMatchObject({ phase: "role_reveal", round: 1, myRole: expect.any(String) });
    expect(seen.players.map((p) => p.status)).toEqual([...Array(6).fill("alive"), "waiting"]);
    const left = Date.parse(seen.game!.phaseEndsAt!) - Date.parse(seen.serverTime);
    expect(left).toBeGreaterThan(13_000);
    expect(left).toBeLessThanOrEqual(15_000);
    expect((await view(all[6])).game).toMatchObject({ myRole: null, actions: [] });
  });

  test("birdən və ardıcıl təkrar basılanda bir oyun yaranır", async () => {
    const [host] = await players(5);
    expect(await Promise.all([start(host), start(host), start(host)])).toEqual([OK, OK, OK]);
    const { id } = await gameRow(host.code);
    expect(await start(host)).toEqual(OK);
    const { rows } = await db.query<{ id: string }>(
      "select g.id from public.games g join public.rooms r on r.id = g.room_id where r.code = $1", [host.code]);
    expect(rows).toEqual([{ id }]);
  });

  test("araya giriş düşəndə yenidən oxuyur", async () => {
    const all = await players(5);
    let raced = false;
    hook.before = async (target) => {
      if (target !== "rpc/start_game" || raced) return;
      raced = true;
      await join(all[0].code, "Gecikən");
    };
    expect(await start(all[0])).toEqual(OK);
    expect((await gameRow(all[0].code)).state.players).toHaveLength(6);
  });

  test("az oyunçu və çox mafiya səbəbi ilə rədd olunur", async () => {
    const all = await players(5);
    const { settings } = await view(all[0]);
    await setSettings(all[0], { ...settings, mafiaCount: 2 });
    const tooMany = await start(all[0]);
    expect(tooMany).toEqual(failure(400, "BAD_SETTINGS"));
    expect(tooMany.body.error.message).toContain("üçdə birindən");
    await away(all[4], 31);
    const tooFew = await start(all[0]);
    expect(tooFew).toEqual(failure(400, "BAD_SETTINGS"));
    expect(tooFew.body.error.message).toContain("ən azı 5");
    expect((await roomRow(all[0].code)).game_id).toBeNull();
  });

  test("host olmayan və finaldan birbaşa başlatmaq olmaz", async () => {
    const { host, ali } = await fiveInGame("finished");
    expect(await start(ali)).toEqual(failure(403, "NOT_HOST"));
    expect(await start(host)).toEqual(failure(403, "NOT_ALLOWED"));
  });

  test("rollar Math.random ilə paylanmır", async () => {
    const all = await players(5);
    const random = vi.spyOn(Math, "random").mockImplementation(() => { throw new Error("Math.random"); });
    expect(await start(all[0])).toEqual(OK);
    expect(random).not.toHaveBeenCalled();
  });
});

describe("action", () => {
  test("seçim yazılır, dəyişir, Heç kim də seçimdir", async () => {
    const { host, commissar, ali, mafia } = await fiveInGame("night");
    expect(await choose(commissar, "commissar_check", ali)).toEqual(OK);
    expect(await choose(commissar, "commissar_check", mafia)).toEqual(OK);
    expect(await choose(ali, "suspect", null)).toEqual(OK);
    expect((await view(commissar)).game!.actions)
      .toMatchObject([
        { kind: "commissar_check", chosen: true, chosenId: mafia.playerId },
        { kind: "commissar_kill", chosen: false, chosenId: null },
      ]);
    expect((await view(ali)).game!.actions).toMatchObject([{ chosen: true, chosenId: null }]);
    expect((await view(host)).game!.actions).toMatchObject([{ chosen: false }]);
  });

  test("komissar yoxlamaqla vurmaq arasında dəyişir, yalnız sonuncu sayılır", async () => {
    const { host, commissar, ali, mafia, nigar } = await fiveInGame("night");
    expect(await choose(commissar, "commissar_check", mafia)).toEqual(OK);
    expect(await choose(commissar, "commissar_kill", ali)).toEqual(OK);
    expect(await actionsOf(host.code)).toMatchObject([{ kind: "commissar_kill", target_id: ali.playerId }]);
    expect((await view(commissar)).game!.actions).toMatchObject([
      { kind: "commissar_check", chosen: false }, { kind: "commissar_kill", chosen: true, chosenId: ali.playerId },
    ]);
    for (const me of [host, commissar, ali, mafia, nigar]) expect(await ready(me)).toEqual(OK);

    const { state } = await gameRow(host.code);
    expect(state.events).toEqual([{ id: `2:died:${ali.playerId}`, round: 2, type: "died", playerId: ali.playerId }]);
    // Kimin öldürdüyü heç kimə bildirilmir, komissarın özünə də.
    for (const me of [host, commissar, mafia]) {
      expect((await view(me)).game!.events).toMatchObject([{ type: "died", playerId: ali.playerId }]);
    }
  });

  test("birinci gecə komissar yalnız yoxlaya bilir", async () => {
    const { host, commissar, ali } = await fiveInGame("night");
    await db.query("update public.games set state = jsonb_set(state, '{round}', '1') where id = $1", [(await gameRow(host.code)).id]);
    expect(await choose(commissar, "commissar_kill", ali)).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await choose(commissar, "commissar_check", ali)).toEqual(OK);
  });

  test("ölü, tamaşaçı, başqa rol, icazəsiz hədəf və başqa mərhələnin hərəkəti", async () => {
    const host = await create();
    const [mafia, don, olu] = [await join(host.code, "M"), await join(host.code, "D"), await join(host.code, "O")];
    await startGame("night", [[host, "citizen"], [mafia, "mafia"], [don, "don"], [olu, "commissar", "dead"]]);
    const leyla = await join(host.code, "Leyla");
    const no = failure(403, "NOT_ALLOWED");
    for (const [me, kind, target] of [
      [olu, "commissar_check", host], [olu, "suspect", host], [olu, "ready", null],
      [leyla, "suspect", host], [leyla, "ready", null],
      [host, "mafia_kill", mafia], [host, "commissar_check", mafia], [host, "commissar_kill", mafia],
      [host, "doctor_save", mafia],
      [host, "suspect", host], [host, "suspect", olu], [host, "suspect", leyla],
      [mafia, "mafia_kill", don], [mafia, "suspect", host], [host, "vote", mafia],
    ] as [Me, ActionKind, Me | null][]) {
      expect(await choose(me, kind, target), `${kind}`).toEqual(no);
    }
    expect(await actionsOf(host.code)).toEqual([]);
    const { phase_id } = await gameRow(host.code);
    expect(await act(host, { phaseId: phase_id, kind: "ready", targetId: mafia.playerId })).toEqual(no);
  });

  test("Hazıram və səs yalnız öz mərhələsindədir", async () => {
    const { ali, nigar } = await fiveInGame("voting");
    expect(await ready(ali)).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await choose(ali, "vote", nigar)).toEqual(OK);
    expect((await view(nigar)).game!.votes).toEqual([{ voterId: ali.playerId, targetId: nigar.playerId }]);
    const other = await fiveInGame("discussion");
    expect(await choose(other.ali, "vote", other.nigar)).toEqual(failure(403, "NOT_ALLOWED"));
  });

  test("köhnə phaseId, bitmiş vaxt və oyunsuz otaq", async () => {
    const { host, ali, nigar } = await fiveInGame("voting");
    const { phase_id } = await gameRow(host.code);
    await expire(host.code);
    expect(await choose(ali, "vote", nigar)).toEqual(failure(409, "PHASE_OVER"));
    await advance(host);
    expect(await act(ali, { phaseId: phase_id, kind: "vote", targetId: nigar.playerId }))
      .toEqual(failure(409, "PHASE_OVER"));
    expect(await actionsOf(host.code)).toEqual([]);
    const alone = await create();
    expect(await act(alone, { phaseId: phase_id, kind: "ready", targetId: null }))
      .toEqual(failure(409, "PHASE_OVER"));
  });

  test("Hazıram seçimsiz də olur, seçimi bağlayır", async () => {
    const { ali, nigar } = await fiveInGame("night");
    expect(await ready(ali)).toEqual(OK);
    expect((await view(ali)).game!.ready).toBe(true);
    expect(await choose(ali, "suspect", nigar)).toEqual(failure(403, "NOT_ALLOWED"));
  });

  test("Hazıram oxu ilə yazı arasında basılıbsa, seçim yenə bağlıdır", async () => {
    const { ali, nigar } = await fiveInGame("night");
    let raced = false;
    hook.before = async (target) => {
      if (target !== "rpc/submit_action" || raced) return;
      raced = true;
      expect(await ready(ali)).toEqual(OK);
    };
    expect(await choose(ali, "suspect", nigar)).toEqual(failure(403, "NOT_ALLOWED"));
    expect((await actionsOf(ali.code)).map((a) => a.kind)).toEqual(["ready"]);
  });

  test("təkrar Hazıram OK verir: birdən, sonradan və gecə bitəndən sonra", async () => {
    const game = await fiveInGame("night");
    const { ali, host } = game;
    const { phase_id: phaseId } = await gameRow(host.code);
    const press = (me: Me) => act(me, { phaseId, kind: "ready", targetId: null });
    expect(await Promise.all([press(ali), press(ali)])).toEqual([OK, OK]);
    expect(await press(ali)).toEqual(OK);
    for (const me of [host, game.mafia, game.commissar, game.nigar]) expect(await press(me)).toEqual(OK);
    expect(await phaseOf(host.code)).toBe("morning");
    expect(await press(ali)).toEqual(OK);
    const leyla = await join(host.code, "Leyla");
    expect(await press(leyla)).toEqual(failure(409, "PHASE_OVER"));
    expect(await act(ali, { phaseId, kind: "suspect", targetId: host.playerId })).toEqual(failure(409, "PHASE_OVER"));
  });

  test("Hazıram basmayanın gecikmiş Hazıramı PHASE_OVER verir, seçimi olsa da", async () => {
    const { host, ali } = await fiveInGame("night");
    const { phase_id: phaseId } = await gameRow(host.code);
    await choose(ali, "suspect", host);
    await expire(host.code);
    expect(await act(ali, { phaseId, kind: "ready", targetId: null })).toEqual(failure(409, "PHASE_OVER"));
    await advance(host);
    expect(await act(ali, { phaseId, kind: "ready", targetId: null })).toEqual(failure(409, "PHASE_OVER"));
  });

  test("səhv forma", async () => {
    const { ali } = await fiveInGame("night");
    const good = { phaseId: (await gameRow(ali.code)).phase_id, kind: "suspect", targetId: null };
    for (const bad of [
      { ...good, phaseId: "x" }, { ...good, phaseId: undefined }, { ...good, kind: "don_check" },
      { ...good, targetId: "x" }, { ...good, targetId: undefined }, null,
    ]) expect(await act(ali, bad as Record<string, unknown>)).toEqual(failure(400, "BAD_REQUEST"));
  });
});

describe("mərhələ keçidi", () => {
  test("vaxt bitməyibsə, advance heç nə dəyişmir", async () => {
    const { host, ali } = await fiveInGame("discussion");
    const old = await gameRow(host.code);
    expect(await advance(ali)).toEqual(OK);
    expect(await gameRow(host.code)).toEqual(old);
  });

  test("10 paralel advance bir keçid edir", async () => {
    const game = await fiveInGame("discussion");
    const { version } = await gameRow(game.host.code);
    await expire(game.host.code);
    const all = [...Object.values(game), ...Object.values(game)];
    expect(await Promise.all(all.map(advance))).toEqual(all.map(() => OK));
    const now = await gameRow(game.host.code);
    expect(now.state.phase).toBe("voting");
    expect(now.version).toBe(version + 1);
    expect(now.phase_ends_at!.getTime() - Date.now()).toBeGreaterThan(25_000);
  });

  test("ölü və tamaşaçı da keçirə bilir, otaqda olmayan yox", async () => {
    const { host, ali } = await fiveInGame("discussion");
    const leyla = await join(host.code, "Leyla");
    await expire(host.code);
    expect(await advance({ ...ali, token: "yad" })).toEqual(failure(401, "UNAUTHORIZED"));
    expect(await phaseOf(host.code)).toBe("discussion");
    expect(await advance(leyla)).toEqual(OK);
    expect(await phaseOf(host.code)).toBe("voting");
  });

  test("səsvermənin müddəti ayardan gəlir", async () => {
    const all = await players(5);
    await setSettings(all[0], { ...(await view(all[0])).settings, votingSeconds: 180 });
    await startGame("discussion", all.map((me, i): [Me, Role] => [me, i === 0 ? "mafia" : "citizen"]));
    await expire(all[0].code);
    await advance(all[0]);
    const { state, phase_ends_at } = await gameRow(all[0].code);
    expect(state.phase).toBe("voting");
    expect(phase_ends_at!.getTime() - Date.now()).toBeGreaterThan(170_000);
  });

  test("lobbidə və finalda advance heç nə etmir", async () => {
    expect(await advance(await create())).toEqual(OK);
    const { host } = await fiveInGame("finished");
    await expire(host.code);
    const old = await gameRow(host.code);
    expect(await advance(host)).toEqual(OK);
    expect(await gameRow(host.code)).toEqual(old);
  });

  test("hamı eyni anda Hazıram basır: gecə bir dəfə bitir", async () => {
    const game = await fiveInGame("night");
    const { version } = await gameRow(game.host.code);
    await choose(game.mafia, "mafia_kill", game.ali);
    expect(await Promise.all(Object.values(game).map(ready))).toEqual(Array(5).fill(OK));
    const { state, version: after } = await gameRow(game.host.code);
    expect(state.phase).toBe("morning");
    expect(state.events).toEqual([{ id: `2:died:${game.ali.playerId}`, round: 2, type: "died", playerId: game.ali.playerId }]);
    expect(after).toBe(version + 1 + 5 + 1); // seçim, 5 "Hazıram", bir keçid
  });

  test("gecə axırıncı hazır olmayan çıxanda və ya çıxarılanda bitir", async () => {
    for (const kicked of [false, true]) {
      const { host, mafia, commissar, ali, nigar } = await fiveInGame("night");
      for (const me of [host, mafia, commissar, nigar]) await ready(me);
      expect(await phaseOf(host.code)).toBe("night");
      if (kicked) await away(ali, 61);
      expect(await (kicked ? remove(host, ali.playerId) : leave(ali))).toEqual(OK);
      const now = await gameRow(host.code);
      expect(now.state.phase).toBe("morning");
      expect(now.phase_ends_at!.getTime() - Date.now()).toBeGreaterThan(5_000);
      expect(now.state.events.map((e) => e.type)).toEqual(["left", "nobody_died"]);
    }
  });

  test("hazır olmayan ikisi eyni anda çıxanda da gecə bitir", async () => {
    const all = await players(7);
    await startGame("night", all.map((me, i): [Me, Role] => [me, i === 0 ? "mafia" : "citizen"]));
    for (const me of all.slice(0, 5)) await ready(me);
    expect(await Promise.all([leave(all[5]), leave(all[6])])).toEqual([OK, OK]);
    expect(await phaseOf(all[0].code)).toBe("morning");
  });

  test("biri çıxır, biri Hazıram basır, eyni anda: gecə bitir", async () => {
    const { host, mafia, commissar, ali, nigar } = await fiveInGame("night");
    for (const me of [host, mafia, commissar]) await ready(me);
    expect(await Promise.all([ready(ali), leave(nigar)])).toEqual([OK, OK]);
    expect(await phaseOf(host.code)).toBe("morning");
  });

  test("hamı hazır deyilsə, çıxış gecəni bitirmir", async () => {
    const { host, ali } = await fiveInGame("night");
    await leave(ali);
    expect(await phaseOf(host.code)).toBe("night");
  });

  test("son səs səsverməni dərhal bitirir, Heç kim də səsdir", async () => {
    const { host, mafia, commissar, ali, nigar } = await fiveInGame("voting");
    for (const me of [host, commissar, ali]) expect(await choose(me, "vote", mafia)).toEqual(OK);
    expect(await choose(nigar, "vote")).toEqual(OK);
    expect(await choose(host, "vote", nigar)).toEqual(OK); // səsi dəyişmək yeni səs deyil
    expect(await phaseOf(host.code)).toBe("voting");
    expect(await choose(mafia, "vote", host)).toEqual(OK);
    const { state } = await gameRow(host.code);
    expect(state.phase).toBe("vote_result");
    expect(state.votes).toHaveLength(5);
    expect(state.players.find((p) => p.id === mafia.playerId)?.alive).toBe(false);
  });

  test("hamı eyni anda səs verəndə bir keçid olur, heç bir səs itmir", async () => {
    const game = await fiveInGame("voting");
    const { version } = await gameRow(game.host.code);
    expect(await Promise.all(Object.values(game).map((me) => choose(me, "vote")))).toEqual(Array(5).fill(OK));
    const { state, version: after } = await gameRow(game.host.code);
    expect(state.phase).toBe("vote_result");
    expect(state.votes).toHaveLength(5);
    expect(after).toBe(version + 5 + 1);
  });

  test("səs verməyən son adam çıxanda səsvermə bitir", async () => {
    const { host, mafia, commissar, ali, nigar } = await fiveInGame("voting");
    for (const me of [host, mafia, commissar, nigar]) await choose(me, "vote");
    expect(await phaseOf(host.code)).toBe("voting");
    expect(await leave(ali)).toEqual(OK);
    expect(await phaseOf(host.code)).toBe("vote_result");
  });

  test("hədəfi çıxan səs sayılmır, səsvermə onun sahibini gözləyir", async () => {
    const { host, mafia, commissar, ali, nigar } = await fiveInGame("voting");
    await choose(host, "vote", ali);
    for (const me of [mafia, commissar, nigar]) await choose(me, "vote");
    expect(await leave(ali)).toEqual(OK);
    expect(await phaseOf(host.code)).toBe("voting");
    expect((await view(host)).game!.actions).toMatchObject([{ kind: "vote", chosen: false }]);
    expect(await choose(host, "vote")).toEqual(OK);
    expect(await phaseOf(host.code)).toBe("vote_result");
  });

  test("oxu ilə yazı arasında gələn səs nəticəyə düşür", async () => {
    const { host, ali, nigar } = await fiveInGame("voting");
    const { id, phase_id } = await gameRow(host.code);
    await expire(host.code);
    let raced = false;
    hook.before = async (target) => {
      if (target !== "rpc/commit_game" || raced) return;
      raced = true; // son saniyədə qəbul olunub, indi yazılır
      await db.query("update public.games set version = version + 1 where id = $1", [id]);
      await db.query("insert into public.actions values ($1, $2, $3, 'vote', $4)", [phase_id, id, ali.playerId, nigar.playerId]);
    };
    expect(await advance(host)).toEqual(OK);
    const { state } = await gameRow(host.code);
    expect(state.phase).toBe("vote_result");
    expect(state.votes).toEqual([{ voterId: ali.playerId, targetId: nigar.playerId }]);
    expect(state.players.find((p) => p.id === nigar.playerId)?.alive).toBe(false);
  });

  // Keçid ya xəta verir, ya da hər dəfə toqquşur.
  const breakCommit = (kind: "xəta" | "toqquşma", code: string) => {
    let attempts = 0;
    hook.before = async (target) => {
      if (target !== "rpc/commit_game") return;
      attempts += 1;
      if (kind === "xəta") throw new Error("baza cavab vermir");
      await db.query("update public.games set version = version + 1 where id = $1", [(await gameRow(code)).id]);
    };
    return () => attempts;
  };

  test.each(["xəta", "toqquşma"] as const)("keçid alınmasa (%s), seçim və çıxış itmir, sonra davam edir", async (kind) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const leaving of [false, true]) {
      const { host, mafia, commissar, ali, nigar } = await fiveInGame("night");
      for (const me of [host, mafia, commissar, nigar]) await ready(me);
      const attempts = breakCommit(kind, host.code);
      expect(await (leaving ? leave(ali) : ready(ali))).toEqual(OK);
      expect(attempts()).toBe(kind === "xəta" || leaving ? 1 : 3);
      expect(log).toHaveBeenCalledTimes(kind === "xəta" ? 1 : 0);
      log.mockClear();
      expect(await phaseOf(host.code)).toBe("night");
      if (leaving) expect(await getState(ali)).toEqual(failure(401, "UNAUTHORIZED"));
      else expect((await actionsOf(host.code)).filter((a) => a.player_id === ali.playerId)).toHaveLength(1);

      hook.before = async () => {};
      expect(await advance(nigar)).toEqual(OK); // vaxt bitməyib, amma gecə tamamdır
      expect(await phaseOf(host.code)).toBe("morning");
    }
  });

  test("keçid alınmayıbsa, təkrar Hazıram da onu edir", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const game = await fiveInGame("night");
    breakCommit("xəta", game.host.code);
    for (const me of Object.values(game)) expect(await ready(me)).toEqual(OK);
    hook.before = async () => {};
    expect(await ready(game.ali)).toEqual(OK);
    expect(await phaseOf(game.host.code)).toBe("morning");
  });

  test("advance: toqquşma OK, bazanın xətası INTERNAL", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { host } = await fiveInGame("discussion");
    await expire(host.code);
    const attempts = breakCommit("toqquşma", host.code);
    expect(await advance(host)).toEqual(OK);
    expect(attempts()).toBe(3);
    expect(log).not.toHaveBeenCalled();
    breakCommit("xəta", host.code);
    expect(await advance(host)).toEqual(failure(500, "INTERNAL"));
    expect(await phaseOf(host.code)).toBe("discussion");
  });
});

describe("restart", () => {
  test("yalnız host və yalnız finaldan, təkrarı zərərsizdir", async () => {
    const running = await fiveInGame("voting");
    expect(await restart(running.host)).toEqual(failure(403, "NOT_ALLOWED"));
    expect(await phaseOf(running.host.code)).toBe("voting");
    const { host, ali } = await fiveInGame("finished");
    expect(await restart(ali)).toEqual(failure(403, "NOT_HOST"));
    expect(await restart(host)).toEqual(OK);
    const { version } = await roomRow(host.code);
    expect((await view(ali)).game).toBeNull();
    expect(await restart(host)).toEqual(OK);
    expect((await roomRow(host.code)).version).toBe(version);
  });

  test("çıxan yeni oyuna düşmür, gözləyən düşür, chatlar qarışmır", async () => {
    const all = await players(6);
    const [host, ali] = all;
    await say(host, "lobbi 1");
    await startGame("finished", all.map((me, i): [Me, Role] => [me, i === 0 ? "mafia" : "citizen"]));
    await say(ali, "final");
    const leyla = await join(host.code, "Leyla");
    await leave(all[5]);
    await restart(host);
    const texts = async () => (await view(host)).messages.map((m) => m.text);
    expect(await texts()).toEqual(["lobbi 1"]);
    await say(leyla, "lobbi 2");

    expect(await start(host)).toEqual(OK);
    const ids = (await gameRow(host.code)).state.players.map((p) => p.id);
    expect(ids).toEqual([...all.slice(0, 5), leyla].map((me) => me.playerId));
    expect(await texts()).toEqual([]);
    const seen = await view(host);
    expect(seen.players.map((p) => p.id)).toEqual(ids);
    expect(seen.game!.events).toEqual([]);
  });
});

test("token yaramırsa, heç bir oyun yolu işləmir", async () => {
  const { host } = await fiveInGame("finished");
  for (const me of [{ ...host, token: "yad" }, { ...host, token: "" }]) {
    for (const result of [await start(me), await restart(me), await advance(me), await ready(me)]) {
      expect(result).toEqual(failure(401, "UNAUTHORIZED"));
    }
  }
});
