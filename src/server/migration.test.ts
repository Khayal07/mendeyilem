import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createTestDb } from "./testDb";

const TABLES = ["rooms", "players", "games", "actions", "messages"];
const FUNCTIONS = [
  "submit_action", "commit_game", "create_room", "join_room", "start_game", "leave_room",
  "read_room", "post_message",
];

describe.each([
  ["avtomatik icazə söndürülüb", false],
  ["avtomatik icazə açıqdır", true],
])("icazələr: %s", (_, autoExpose) => {
  let db: PGlite;
  beforeAll(async () => { db = await createTestDb(autoExpose); }, 30_000);
  afterAll(() => db.close());

  const tablePrivileges = async (role: string) => {
    const { rows } = await db.query<{ entry: string }>(`
      select t || ':' || p as entry
        from unnest($2::text[]) t,
             unnest(array['select','insert','update','delete','truncate','references','trigger']) p
       where has_table_privilege($1, 'public.' || t, p)`, [role, TABLES]);
    return rows.map((r) => r.entry).sort();
  };

  const callable = async (role: string) => {
    const { rows } = await db.query<{ proname: string }>(`
      select proname from pg_proc
       where pronamespace = 'public'::regnamespace and has_function_privilege($1, oid, 'execute')`, [role]);
    return rows.map((r) => r.proname).sort();
  };

  test.each(["anon", "authenticated"])("%s heç nəyə çata bilmir", async (role) => {
    expect(await tablePrivileges(role)).toEqual([]);
    expect(await callable(role)).toEqual([]);

    await db.exec(`set role ${role}`);
    try {
      await expect(db.query("select * from public.games")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.commit_game(gen_random_uuid(), 0, '{}', 1)"))
        .rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });

  test("service_role yalnız lazım olanı alır", async () => {
    expect(await tablePrivileges("service_role")).toEqual([
      "actions:delete", "actions:insert", "actions:select", "actions:update",
      "games:insert", "games:select", "games:update",
      "messages:insert", "messages:select",
      "players:insert", "players:select", "players:update",
      "rooms:delete", "rooms:insert", "rooms:select", "rooms:update",
    ]);
    expect(await callable("service_role")).toEqual([...FUNCTIONS].sort());
  });

  test("RLS hər cədvəldə açıqdır, funksiyalar çağıranın icazəsi ilə işləyir", async () => {
    const tables = await db.query<{ relname: string }>(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity");
    expect(tables.rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    const definer = await db.query(
      "select 1 from pg_proc where pronamespace = 'public'::regnamespace and prosecdef");
    expect(definer.rows).toEqual([]);
  });
});

describe("atomik yazılar", () => {
  let db: PGlite;
  let code: string;
  let host: string;
  let roomCount = 0;

  beforeAll(async () => { db = await createTestDb(false); }, 30_000);
  afterAll(() => db.close());

  const uuid = () => crypto.randomUUID();

  // Serverin etdiyi kimi: service_role ilə.
  async function asServer<T>(sql: string, params: unknown[]): Promise<T[]> {
    await db.exec("set role service_role");
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec("reset role");
    }
  }
  async function call<T>(name: string, ...args: unknown[]): Promise<T> {
    const params = args.map((_, i) => `$${i + 1}`).join(", ");
    const rows = await asServer<{ result: T }>(`select public.${name}(${params}) as result`, args);
    return rows[0].result;
  }

  const createRoom = (roomCode: string, playerId = uuid(), name = "Host") =>
    call<boolean>("create_room", roomCode, { mode: "online" }, playerId, name, uuid());
  const join = (name: string, playerId = uuid(), roomCode = code) =>
    call<string>("join_room", roomCode, playerId, name, uuid());

  type Room = { id: string; host_id: string | null; game_id: string | null; version: number };
  type Game = {
    id: string; state: Record<string, unknown>; phase_id: string;
    phase_ends_at: Date | null; version: number;
  };
  const room = async () =>
    (await asServer<Room>("select id, host_id, game_id, version from public.rooms where code = $1", [code]))[0];
  const game = async (id: string) =>
    (await asServer<Game>("select * from public.games where id = $1", [id]))[0];
  const activeNames = async () =>
    (await asServer<{ name: string }>(
      `select p.name from public.players p join public.rooms r on r.id = p.room_id
        where r.code = $1 and p.left_at is null order by p.joined_at, p.name`, [code])).map((r) => r.name);

  async function startGame(state: object = { phase: "night" }, seconds = 60): Promise<Game> {
    const { id, version } = await room();
    expect(await call("start_game", id, version, state, seconds)).toBe(true);
    return game((await room()).game_id!);
  }
  // Mərhələnin vaxtını keçmişə çəkir.
  const expire = (gameId: string) =>
    db.query("update public.games set phase_ends_at = now() - interval '1 second' where id = $1", [gameId]);

  beforeEach(async () => {
    code = `R${++roomCount}`;
    host = uuid();
    expect(await createRoom(code, host)).toBe(true);
  });

  describe("create_room", () => {
    test("otaq və host birlikdə yaranır", async () => {
      expect(await room()).toMatchObject({ host_id: host, game_id: null, version: 0 });
      expect(await activeNames()).toEqual(["Host"]);
    });

    test("kod tutulubsa, heç nə yazılmır", async () => {
      const other = uuid();
      expect(await createRoom(code, other)).toBe(false);
      expect((await room()).host_id).toBe(host);
      expect(await asServer("select 1 from public.players where id = $1", [other])).toEqual([]);
    });
  });

  describe("join_room", () => {
    test("oyunçu girir və otağın versiyası artır", async () => {
      expect(await join("Nigar")).toBe("OK");
      expect(await activeNames()).toEqual(["Host", "Nigar"]);
      expect((await room()).version).toBe(1);
    });

    test("olmayan otaq", async () => {
      expect(await join("Nigar", uuid(), "YOXDUR")).toBe("NOT_FOUND");
    });

    test("24 saatdan çox istifadə olunmayan otağa giriş yoxdur", async () => {
      const lastActive = (interval: string) => db.query(
        "update public.rooms set last_active_at = now() - $2::interval where code = $1", [code, interval]);
      await lastActive("24 hours 1 minute");
      expect(await join("Nigar")).toBe("NOT_FOUND");
      expect(await activeNames()).toEqual(["Host"]);
      await lastActive("23 hours 59 minutes");
      expect(await join("Nigar")).toBe("OK");
    });

    test("giriş otağın vaxtını yeniləyir", async () => {
      await db.query("update public.rooms set last_active_at = now() - interval '23 hours' where code = $1", [code]);
      await join("Nigar");
      expect(await asServer(
        "select 1 from public.rooms where code = $1 and last_active_at > now() - interval '1 minute'", [code],
      )).toHaveLength(1);
    });

    test("20-ci girir, 21-ci girmir, çıxanın yeri boşalır", async () => {
      const last = uuid();
      for (let i = 2; i <= 19; i++) expect(await join(`P${i}`)).toBe("OK");
      expect(await join("P20", last)).toBe("OK");
      expect(await join("P21")).toBe("ROOM_FULL");
      expect(await activeNames()).toHaveLength(20);

      const { id, version } = await room();
      expect(await call("leave_room", id, version, last, host, null, null)).toBe(true);
      expect(await join("P21")).toBe("OK");
    });

    test("eyni ad olmur, böyük-kiçik hərf fərqi sayılmır", async () => {
      expect(await join("Nigar")).toBe("OK");
      expect(await join("NIGAR")).toBe("NAME_TAKEN");
      expect(await activeNames()).toEqual(["Host", "Nigar"]);
    });

    test("çıxanın adı və başqa otaqdakı ad yenidən işlənir", async () => {
      const nigar = uuid();
      await join("Nigar", nigar);
      const { id, version } = await room();
      await call("leave_room", id, version, nigar, host, null, null);
      expect(await join("Nigar")).toBe("OK");

      const otherCode = `X${roomCount}`;
      await createRoom(otherCode);
      expect(await join("Nigar", uuid(), otherCode)).toBe("OK");
    });
  });

  describe("start_game", () => {
    test("oyun yaranır, otağa bağlanır, vaxt başlayır", async () => {
      const started = await startGame({ phase: "role_reveal" }, 15);
      expect(started).toMatchObject({ state: { phase: "role_reveal" }, version: 0 });
      const left = started.phase_ends_at!.getTime() - Date.now();
      expect(left).toBeGreaterThan(10_000);
      expect(left).toBeLessThan(20_000);
      expect((await room()).version).toBe(1);
    });

    test("iki dəfə basılsa, ikincisi heç nə etmir", async () => {
      const { id, version } = await room();
      expect(await call("start_game", id, version, {}, 15)).toBe(true);
      expect(await call("start_game", id, version, {}, 15)).toBe(false);
      expect(await call("start_game", id, version + 1, {}, 15)).toBe(false); // oyun artıq var
      expect(await asServer("select 1 from public.games where room_id = $1", [id])).toHaveLength(1);
    });

    test("arada kimsə giribsə, köhnə versiya ilə başlamır", async () => {
      const { id, version } = await room();
      await join("Nigar");
      expect(await call("start_game", id, version, {}, 15)).toBe(false);
      expect((await room()).game_id).toBeNull();
    });
  });

  describe("leave_room", () => {
    test("lobbidə çıxış və yeni host birlikdə yazılır", async () => {
      const nigar = uuid();
      await join("Nigar", nigar);
      const { id, version } = await room();
      expect(await call("leave_room", id, version, host, nigar, null, null)).toBe(true);
      expect(await room()).toMatchObject({ host_id: nigar, version: version + 1 });
      expect(await activeNames()).toEqual(["Nigar"]);
    });

    test("onlayn heç kim yoxdursa, host boş qalır", async () => {
      const { id, version } = await room();
      expect(await call("leave_room", id, version, host, null, null, null)).toBe(true);
      expect((await room()).host_id).toBeNull();
    });

    test("oyunda mərhələ və vaxt dəyişmir", async () => {
      const nigar = uuid();
      await join("Nigar", nigar);
      const before = await startGame({ phase: "night", n: 1 });
      const { id, version } = await room();
      const state = { phase: "night", n: 2 };
      expect(await call("leave_room", id, version, nigar, host, before.version, state)).toBe(true);
      expect(await game(before.id)).toEqual({ ...before, state, version: before.version + 1 });
    });

    test("oyun bitirsə, yeni mərhələ yazılır və vaxt boşalır", async () => {
      const nigar = uuid();
      await join("Nigar", nigar);
      const before = await startGame({ phase: "night" });
      const { id, version } = await room();
      await call("leave_room", id, version, nigar, host, before.version, { phase: "finished" });
      const after = await game(before.id);
      expect(after).toMatchObject({ state: { phase: "finished" }, phase_ends_at: null });
      expect(after.phase_id).not.toBe(before.phase_id);
    });

    test("otaq, oyun versiyası köhnədirsə və ya oyunçu yoxdursa, heç nə yazılmır", async () => {
      const nigar = uuid();
      await join("Nigar", nigar);
      const before = await startGame({ phase: "night" });
      const roomBefore = await room();
      const { id, version } = roomBefore;
      const state = { phase: "finished" };

      expect(await call("leave_room", id, version - 1, nigar, host, before.version, state)).toBe(false);
      expect(await call("leave_room", id, version, nigar, host, before.version + 1, state)).toBe(false);
      // Server lobbi sanır, amma oyun artıq başlayıb.
      expect(await call("leave_room", id, version, nigar, host, null, null)).toBe(false);
      expect(await call("leave_room", id, version, uuid(), host, before.version, state)).toBe(false);

      expect(await room()).toEqual(roomBefore);
      expect(await game(before.id)).toEqual(before);
      expect(await activeNames()).toContain("Nigar");
    });
  });

  describe("submit_action və commit_game", () => {
    const actionsOf = (phaseId: string) => asServer<{ kind: string; target_id: string | null }>(
      "select kind, target_id from public.actions where phase_id = $1 order by kind", [phaseId]);

    test("seçim yazılır və dəyişdirilə bilir", async () => {
      const { id, phase_id } = await startGame();
      const target = uuid();
      expect(await call("submit_action", id, phase_id, host, "vote", target)).toBe(true);
      expect(await call("submit_action", id, phase_id, host, "vote", null)).toBe(true);
      expect(await actionsOf(phase_id)).toEqual([{ kind: "vote", target_id: null }]);
    });

    test("başqa növ seçim əvvəlkini əvəz edir, Hazırama və başqalarına toxunmur", async () => {
      const { id, phase_id } = await startGame();
      const [first, second, nigar] = [uuid(), uuid(), uuid()];
      await join("Nigar", nigar);
      await call("submit_action", id, phase_id, nigar, "commissar_check", first);
      await call("submit_action", id, phase_id, host, "commissar_check", first);
      await call("submit_action", id, phase_id, host, "commissar_kill", second);
      expect(await actionsOf(phase_id)).toEqual([
        { kind: "commissar_check", target_id: first }, { kind: "commissar_kill", target_id: second },
      ]);
      await call("submit_action", id, phase_id, host, "ready", null);
      expect((await actionsOf(phase_id)).map((a) => a.kind)).toEqual(["commissar_check", "commissar_kill", "ready"]);
    });

    test("Hazıram basandan sonra seçim dəyişmir", async () => {
      const { id, phase_id } = await startGame();
      const target = uuid();
      await call("submit_action", id, phase_id, host, "suspect", target);
      await call("submit_action", id, phase_id, host, "ready", null);
      expect(await call("submit_action", id, phase_id, host, "suspect", uuid())).toBe(false);
      expect(await actionsOf(phase_id)).toEqual([
        { kind: "ready", target_id: null }, { kind: "suspect", target_id: target },
      ]);
    });

    test("eyni anda 10 keçid cəhdi yalnız bir keçid yaradır", async () => {
      const { id, version, phase_id } = await startGame();
      const results = await Promise.all(Array.from({ length: 10 }, (_, i) =>
        db.query<{ ok: boolean }>("select public.commit_game($1, $2, $3, 30) as ok", [id, version, { winner: i }])));
      expect(results.filter((r) => r.rows[0].ok)).toHaveLength(1);
      const after = await game(id);
      expect(after.version).toBe(version + 1);
      expect(after.phase_id).not.toBe(phase_id);
    });

    test("son saniyədə qəbul olunmuş səs nəticəyə düşür", async () => {
      const { id, version, phase_id } = await startGame({ phase: "voting" });
      const target = uuid();
      // Server oyunu oxudu, sonra səs gəldi: köhnə versiya ilə keçid yazılmır.
      expect(await call("submit_action", id, phase_id, host, "vote", target)).toBe(true);
      await expire(id);
      expect(await call("commit_game", id, version, { phase: "vote_result" }, 10)).toBe(false);
      // Yenidən oxuyanda səs oradadır.
      const reread = await game(id);
      expect(await actionsOf(reread.phase_id)).toEqual([{ kind: "vote", target_id: target }]);
      expect(await call("commit_game", id, reread.version, { phase: "vote_result" }, 10)).toBe(true);
    });

    test("köhnə mərhələnin gecikmiş hərəkəti rədd olunur", async () => {
      const { id, version, phase_id } = await startGame();
      await call("commit_game", id, version, { phase: "morning" }, 10);
      expect(await call("submit_action", id, phase_id, host, "vote", null)).toBe(false);
      expect(await actionsOf(phase_id)).toEqual([]);
    });

    test("vaxtı bitmiş mərhələnin hərəkəti rədd olunur", async () => {
      const { id, version, phase_id } = await startGame();
      await expire(id);
      expect(await call("submit_action", id, phase_id, host, "vote", null)).toBe(false);
      expect((await game(id)).version).toBe(version);
    });

    test("müddətsiz mərhələnin bitmə vaxtı boşdur və hərəkət qəbul etmir", async () => {
      const { id, version } = await startGame();
      expect(await call("commit_game", id, version, { phase: "finished" }, null)).toBe(true);
      const after = await game(id);
      expect(after.phase_ends_at).toBeNull();
      expect(await call("submit_action", id, after.phase_id, host, "vote", null)).toBe(false);
    });
  });

  describe("read_room", () => {
    type Snapshot = {
      status: string; now: string; playerId: string;
      room: Record<string, unknown>; players: Record<string, unknown>[];
      game: Record<string, unknown> | null; actions: unknown[];
      messages: { id: number; channel: string; text: string }[];
    };
    let token: string;
    let nigar: string;
    const read = (after: number | null = 0, tokenHash: string | null = token, roomCode = code) =>
      call<Snapshot>("read_room", roomCode, tokenHash, after);

    beforeEach(async () => {
      token = uuid();
      nigar = uuid();
      expect(await call("join_room", code, nigar, "Nigar", token)).toBe("OK");
      // PGlite-ın saatı millisaniyəlikdir: ikisi eyni anda girsə, sıra təsadüfi olar.
      await db.query("update public.players set joined_at = joined_at - interval '1 second' where id = $1", [host]);
    });

    test("lobbidə otaq, oyunçular və bazanın vaxtı gəlir, token hash-i gəlmir", async () => {
      const { id, version } = await room();
      const snapshot = await read();
      expect(snapshot).toMatchObject({
        status: "OK", playerId: nigar, game: null, actions: [], messages: [],
        room: { id, code, hostId: host, version, settings: { mode: "online" } },
      });
      expect(snapshot.players.map((p) => p.name)).toEqual(["Host", "Nigar"]);
      expect(Object.keys(snapshot.players[0]).sort()).toEqual(["id", "lastSeenAt", "leftAt", "name"]);
      expect(Math.abs(Date.parse(snapshot.now) - Date.now())).toBeLessThan(5_000);
      expect(JSON.stringify(snapshot)).not.toContain(token);
    });

    test("olmayan və 24 saat istifadə olunmayan otaq", async () => {
      expect(await read(0, token, "YOXDUR")).toEqual({ status: "NOT_FOUND" });
      await db.query("update public.rooms set last_active_at = now() - interval '24 hours 1 minute' where code = $1", [code]);
      expect(await read()).toEqual({ status: "NOT_FOUND" });
    });

    test("yad token, başqa otağın tokeni və çıxanın tokeni yaramır", async () => {
      const unauthorized = { status: "UNAUTHORIZED" };
      expect(await read(0, uuid())).toEqual(unauthorized);
      expect(await read(0, null)).toEqual(unauthorized);
      const otherCode = `Y${roomCount}`;
      await createRoom(otherCode);
      expect(await read(0, token, otherCode)).toEqual(unauthorized);
      const { id, version } = await room();
      await call("leave_room", id, version, nigar, host, null, null);
      expect(await read()).toEqual(unauthorized);
    });

    test("last_seen_at 10 saniyədən, last_active_at 1 dəqiqədən tez-tez yazılmır", async () => {
      const age = async (seen: string, active: string) => {
        await db.query("update public.players set last_seen_at = now() - $2::interval where id = $1", [nigar, seen]);
        await db.query("update public.rooms set last_active_at = now() - $2::interval where code = $1", [code, active]);
        await read();
        const { rows } = await db.query<{ seen: boolean; active: boolean }>(`
          select p.last_seen_at > now() - interval '2 seconds' as seen,
                 r.last_active_at > now() - interval '2 seconds' as active
            from public.players p join public.rooms r on r.id = p.room_id where p.id = $1`, [nigar]);
        return rows[0];
      };
      expect(await age("9 seconds", "59 seconds")).toEqual({ seen: false, active: false });
      expect(await age("11 seconds", "61 seconds")).toEqual({ seen: true, active: true });
      const { rows } = await db.query<{ version: number }>("select version from public.rooms where code = $1", [code]);
      expect(rows[0].version).toBe(1); // yalnız giriş artırıb
    });

    test("oyun və yalnız hazırkı mərhələnin seçimləri gəlir", async () => {
      const first = await startGame({ phase: "night" });
      await call("submit_action", first.id, first.phase_id, host, "suspect", nigar);
      await call("commit_game", first.id, first.version + 1, { phase: "voting" }, 30);
      const current = await game(first.id);
      await call("submit_action", first.id, current.phase_id, nigar, "vote", null);
      const snapshot = await read();
      expect(snapshot.game).toMatchObject({
        id: first.id, phaseId: current.phase_id, version: current.version + 1, state: { phase: "voting" },
      });
      expect(Date.parse(snapshot.game!.phaseEndsAt as string)).toBe(current.phase_ends_at!.getTime());
      expect(snapshot.actions).toEqual([{ playerId: nigar, kind: "vote", targetId: null }]);
    });

    test("hər kanalın son 100 mesajı ayrıca gəlir, köhnə oyun və lobbi qarışmır", async () => {
      const insert = async (gameId: string | null, channel: string, count: number) => db.query(`
        insert into public.messages (room_id, game_id, channel, player_id, text)
        select r.id, $2, $3, $4, $3 || n from public.rooms r, generate_series(1, $5::int) n where r.code = $1`,
        [code, gameId, channel, nigar, count]);
      await insert(null, "all", 3);
      expect((await read()).messages.map((m) => m.text)).toEqual(["all1", "all2", "all3"]);

      const { id } = await startGame();
      await insert(id, "all", 120);
      await insert(id, "mafia", 150);
      await insert(id, "dead", 2);
      await insert(null, "all", 1); // lobbinin mesajı həddi yeməməlidir
      const { messages } = await read();
      const texts = (channel: string) => messages.filter((m) => m.channel === channel).map((m) => m.text);
      expect(texts("all")).toHaveLength(100);
      expect(texts("all").at(0)).toBe("all21");
      expect(texts("mafia")).toHaveLength(100);
      expect(texts("dead")).toEqual(["dead1", "dead2"]);
      expect(messages.map((m) => m.id)).toEqual(messages.map((m) => m.id).sort((a, b) => a - b));

      const last = messages.at(-1)!.id;
      expect((await read(last)).messages).toEqual([]);
      expect((await read(last - 1)).messages.map((m) => m.id)).toEqual([last]);
      expect((await read(null)).messages).toEqual([]);
    });
  });

  describe("post_message", () => {
    const post = async (playerId: string, text: string, gameId: string | null = null) =>
      call<string>("post_message", (await room()).id, gameId, playerId, "all", text);

    test("saniyədə 1 mesaj, hədd hər oyunçu üçün ayrıcadır", async () => {
      const nigar = uuid();
      await join("Nigar", nigar);
      expect(await post(host, "bir")).toBe("OK");
      expect(await post(host, "iki")).toBe("TOO_FAST");
      expect(await post(nigar, "üç")).toBe("OK");
      await db.query("update public.messages set created_at = created_at - interval '1 second' where player_id = $1", [host]);
      expect(await post(host, "dörd")).toBe("OK");
      const rows = await asServer<{ text: string }>(
        "select text from public.messages where room_id = $1 order by id", [(await room()).id]);
      expect(rows.map((r) => r.text)).toEqual(["bir", "üç", "dörd"]);
    });

    // İki qoşulma burada sınana bilmir, ona görə kilidin özü yoxlanır: tranzaksiya
    // bitənə qədər otağın sətri "for update" ilə tutulmuş qalmalıdır.
    test("otağın sətri for update ilə tutulur ki, id sırası yazılma sırası olsun", async () => {
      const { rows } = await db.query<{ body: string }>(
        "select prosrc as body from pg_proc where proname = 'post_message'");
      const body = rows[0].body.replace(/--.*$/gm, "").replace(/\s+/g, " ");
      const lock = body.search(/from public\.rooms where id = p_room for update;/);
      expect(lock).toBeGreaterThan(-1);
      expect(lock).toBeLessThan(body.indexOf("insert into public.messages"));
    });
  });

  test("server mesaj yaza və otağı hər şeylə birlikdə silə bilir", async () => {
    const { id, phase_id } = await startGame();
    const { id: roomId } = await room();
    await call("submit_action", id, phase_id, host, "vote", null);
    await asServer(
      "insert into public.messages (room_id, game_id, channel, player_id, text) values ($1, $2, 'all', $3, 'salam')",
      [roomId, id, host]);
    await asServer("delete from public.rooms where id = $1", [roomId]);
    for (const table of ["players", "games", "messages"]) {
      expect(await asServer(`select 1 from public.${table} where room_id = $1`, [roomId])).toEqual([]);
    }
    expect(await actionsOfGame(id)).toEqual([]);
  });

  const actionsOfGame = (gameId: string) =>
    asServer("select 1 from public.actions where game_id = $1", [gameId]);
});
