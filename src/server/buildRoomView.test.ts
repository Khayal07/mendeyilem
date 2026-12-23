import { describe, expect, test } from "vitest";
import type { Channel, Phase, Role, RoomSettings } from "../shared/types";
import type { Action, GameState, StateEvent } from "../engine/types";
import { buildRoomView, type RoomData } from "./buildRoomView";

const NOW = "2026-01-01T12:00:00.000Z";
const secondsAgo = (seconds: number) => new Date(Date.parse(NOW) - seconds * 1000).toISOString();

const PHASES: Phase[] =
  ["role_reveal", "night", "morning", "discussion", "voting", "vote_result", "finished"];
const VIEWER_ROLES: Role[] =
  ["citizen", "mafia", "don", "commissar", "doctor", "mistress", "maniac"];

// Hər rolun id-si öz adıdır. Əlavə: canlı mafiya (murad), canlı vətəndaş (ali),
// ölü vətəndaş (nigar), ölü mafiya (elcin), oyundan çıxmış (samir), tamaşaçı (leyla).
const ROLES: [string, Role][] = [
  ...VIEWER_ROLES.map((role): [string, Role] => [role, role]),
  ["murad", "mafia"], ["ali", "citizen"], ["nigar", "citizen"], ["elcin", "mafia"], ["samir", "doctor"],
];
const DEAD = ["nigar", "elcin", "samir"];
const SPECTATOR = "leyla";

const isMafia = (role: Role) => role === "mafia" || role === "don";
const act = (playerId: string, kind: Action["kind"], targetId: string | null): Action =>
  ({ playerId, kind, targetId });

const NIGHT_ACTIONS: Action[] = [
  act("citizen", "suspect", "don"), act("citizen", "ready", null),
  act("ali", "suspect", "maniac"),
  act("mafia", "mafia_kill", "ali"), act("murad", "mafia_kill", null),
  act("don", "mafia_kill", "citizen"), act("don", "ready", null),
  act("commissar", "commissar_check", "don"), act("doctor", "doctor_save", "citizen"),
  act("mistress", "mistress_block", "maniac"), act("maniac", "maniac_kill", "doctor"),
  act("maniac", "ready", null),
];
const VOTES: Action[] = [
  act("citizen", "vote", "don"), act("don", "vote", "citizen"), act("ali", "vote", null),
  act("maniac", "vote", "samir"), // samir çıxıb, bu səs sayılmır
];

interface Setup { phase: Phase; dead?: string[]; reveal?: boolean }

function gameData({ phase, dead = [], reveal = true }: Setup): RoomData {
  const settings: RoomSettings = {
    mode: "online",
    revealRoleOnDeath: reveal,
    mafiaCount: "auto",
    roles: { doctor: true, don: true, mistress: true, maniac: true },
    discussionSeconds: 180,
    voice: false,
  };
  const blocked = (playerId: string): StateEvent =>
    ({ id: `2:blocked:${playerId}`, round: 2, type: "blocked", playerId });
  const state: GameState = {
    phase,
    round: 3,
    players: ROLES.map(([id, role]) => ({ id, role, alive: ![...DEAD, ...dead].includes(id) })),
    events: [
      { id: "1:nobody_died", round: 1, type: "nobody_died" },
      { id: "1:lynched:elcin", round: 1, type: "lynched", playerId: "elcin" },
      ...ROLES.map(([id]) => blocked(id)),
      { id: "2:commissar_result:don", round: 2, type: "commissar_result", playerId: "don", result: "mafia" },
      { id: "2:died:nigar", round: 2, type: "died", playerId: "nigar" },
      { id: "2:left:samir", round: 2, type: "left", playerId: "samir" },
      { id: "2:nobody_lynched", round: 2, type: "nobody_lynched" },
    ],
    votes: [{ voterId: "ali", targetId: "maniac" }, { voterId: "don", targetId: null }],
    lastDoctorTargetId: "ali",
    doctorSelfSaveUsed: true,
    lastMistressTargetId: "ali",
    quietRounds: 1,
    winner: phase === "finished" ? "town" : null,
  };
  const message = (id: number, gameId: string | null, channel: Channel, playerId: string) =>
    ({ id, gameId, channel, playerId, text: `${gameId}-${channel}-${id}`, createdAt: NOW });
  return {
    now: NOW,
    room: { code: "ABCDE", hostId: "ali", settings },
    players: [...ROLES.map(([id]) => id), SPECTATOR].map((id) => ({
      id,
      name: `Ad ${id}`,
      lastSeenAt: secondsAgo(id === "ali" ? 31 : 29),
      leftAt: id === "samir" ? secondsAgo(5) : null,
    })),
    game: { id: "g2", phaseId: "faza", phaseEndsAt: phase === "finished" ? null : NOW, state },
    actions: phase === "night" ? NIGHT_ACTIONS : phase === "voting" ? VOTES : [],
    messages: [
      message(1, null, "all", "ali"),
      message(2, "g1", "all", "ali"), message(3, "g1", "mafia", "mafia"), message(4, "g1", "dead", "nigar"),
      message(5, "g2", "all", "samir"),
      message(6, "g2", "mafia", "don"), message(7, "g2", "dead", "nigar"),
      message(8, "g2", "all", "citizen"),
    ],
  };
}

function lobbyData(): RoomData {
  return { ...gameData({ phase: "night" }), game: null, actions: [] };
}

const gameView = (viewerId: string, data: RoomData) => buildRoomView(viewerId, data).game!;
const rolesSeen = (viewerId: string, data: RoomData) => Object.fromEntries(
  buildRoomView(viewerId, data).players.filter((p) => p.role).map((p) => [p.id, p.role]));
const messageIds = (viewerId: string, data: RoomData) =>
  buildRoomView(viewerId, data).messages.map((m) => m.id);

// Baxanın bilməməli olduğu hər şeyi dəyişir, bildiklərinə toxunmur (ARCHITECTURE §5.4).
function changeSecrets(viewerId: string, original: RoomData): RoomData {
  const data = structuredClone(original);
  const state = data.game!.state;
  const { phase } = state;
  const me = state.players.find((p) => p.id === viewerId);
  const role = me?.alive ? me.role : null; // ölünün və tamaşaçının xüsusi hüququ yoxdur
  const liveMafia = role !== null && isMafia(role);

  const knowsRole = (p: GameState["players"][number]) =>
    p.id === viewerId || phase === "finished"
    || (!p.alive && data.room.settings.revealRoleOnDeath)
    || (liveMafia && isMafia(p.role));
  const unknown = state.players.filter((p) => !knowsRole(p));
  const roles = unknown.map((p) => p.role);
  unknown.forEach((p, i) => { p.role = roles[(i + 1) % roles.length]; });

  if (role !== "doctor") {
    state.lastDoctorTargetId = "maniac";
    state.doctorSelfSaveUsed = false;
  }
  if (role !== "mistress") state.lastMistressTargetId = "maniac";
  state.quietRounds = 2;
  if (phase !== "vote_result") state.votes = [];
  state.events = state.events.filter((e) =>
    !(e.type === "blocked" && e.playerId !== viewerId)
    && !(e.type === "commissar_result" && me?.role !== "commissar"));

  if (phase !== "voting") {
    data.actions = data.actions.filter((a) =>
      a.playerId === viewerId || (liveMafia && a.kind === "mafia_kill"));
    data.actions.push(act("ali", "ready", null));
  }

  data.messages = data.messages.filter((m) =>
    m.gameId === "g2"
    && (m.channel !== "mafia" || liveMafia)
    && (m.channel !== "dead" || (me !== undefined && !me.alive)));
  return data;
}

describe("sirr dəyişəndə cavab dəyişmir", () => {
  const viewers: [string, Setup["dead"]][] = [
    ...VIEWER_ROLES.map((id): [string, string[]] => [id, []]),
    ...VIEWER_ROLES.map((id): [string, string[]] => [id, [id]]),
    [SPECTATOR, []],
  ];
  const label = (id: string, dead: string[] = []) =>
    id === SPECTATOR ? "tamaşaçı" : `${id} (${dead.length ? "ölü" : "canlı"})`;

  describe.each([true, false])("ölənin rolu açılır: %s", (reveal) => {
    describe.each(PHASES)("%s", (phase) => {
      test.each(viewers.map(([id, dead]) => ({ id, dead, name: label(id, dead) })))("$name", ({ id, dead }) => {
        const data = gameData({ phase, dead, reveal });
        const changed = changeSecrets(id, data);
        expect(changed).not.toEqual(data);
        expect(buildRoomView(id, changed)).toEqual(buildRoomView(id, data));
      });
    });
  });
});

describe("rollar", () => {
  const night = (setup: Partial<Setup> = {}) => gameData({ phase: "night", reveal: false, ...setup });

  test("canlı şəhərli yalnız öz rolunu görür", () => {
    expect(rolesSeen("commissar", night())).toEqual({ commissar: "commissar" });
    expect(gameView("commissar", night()).myRole).toBe("commissar");
  });

  test("canlı mafiya bütün mafiyanı görür, kimin Don olduğunu da", () => {
    const mafia = { mafia: "mafia", don: "don", murad: "mafia", elcin: "mafia" };
    expect(rolesSeen("mafia", night())).toEqual(mafia);
    expect(rolesSeen("don", night())).toEqual(mafia);
  });

  test("ölü mafiya yalnız öz rolunu görür", () => {
    expect(rolesSeen("mafia", night({ dead: ["mafia"] }))).toEqual({ mafia: "mafia" });
  });

  test("tamaşaçının rolu yoxdur və heç nə görmür", () => {
    expect(rolesSeen(SPECTATOR, night())).toEqual({});
    expect(gameView(SPECTATOR, night())).toMatchObject({ myRole: null, actions: [], ready: false });
  });

  test("ayar açıqdırsa, ölənin və çıxanın rolu hamıya açılır", () => {
    const dead = { nigar: "citizen", elcin: "mafia", samir: "doctor" };
    expect(rolesSeen(SPECTATOR, night({ reveal: true }))).toEqual(dead);
    expect(rolesSeen("ali", night({ reveal: true }))).toEqual({ ...dead, ali: "citizen" });
  });

  test.each(["ali", "nigar", SPECTATOR])("finalda %s bütün rolları görür", (id) => {
    expect(rolesSeen(id, gameData({ phase: "finished", reveal: false }))).toEqual(Object.fromEntries(ROLES));
  });
});

describe("hadisələr", () => {
  const PUBLIC = ["1:nobody_died", "1:lynched:elcin", "2:died:nigar", "2:left:samir", "2:nobody_lynched"];
  const eventIds = (id: string, data: RoomData) => gameView(id, data).events.map((e) => e.id).sort();

  test("tamaşaçı yalnız açıq hadisələri görür", () => {
    expect(eventIds(SPECTATOR, gameData({ phase: "morning" }))).toEqual([...PUBLIC].sort());
  });

  test("bloklanan öz mesajını görür, içində ad yoxdur", () => {
    const { events } = gameView("ali", gameData({ phase: "morning" }));
    expect(events.filter((e) => e.type === "blocked")).toEqual([
      { id: "2:blocked:ali", round: 2, type: "blocked" },
    ]);
  });

  test.each<[string, string[]]>([["canlı", []], ["ölü", ["commissar"]]])(
    "%s komissar öz cavabını görür", (_, dead) => {
      const { events } = gameView("commissar", gameData({ phase: "morning", dead }));
      expect(events).toContainEqual({
        id: "2:commissar_result:don", round: 2, type: "commissar_result", playerId: "don", result: "mafia",
      });
    });

  test("ölüm hadisəsində rol ayara görə açılır", () => {
    const died = (reveal: boolean) =>
      gameView("ali", gameData({ phase: "morning", reveal })).events.find((e) => e.type === "died");
    expect(died(true)).toEqual({ id: "2:died:nigar", round: 2, type: "died", playerId: "nigar", role: "citizen" });
    expect(died(false)).toEqual({ id: "2:died:nigar", round: 2, type: "died", playerId: "nigar", role: null });
  });
});

describe("seçimlər", () => {
  test("oyunçu öz seçimini, Heç kimi və Hazıramı görür", () => {
    const night = gameData({ phase: "night" });
    expect(gameView("citizen", night)).toMatchObject({
      actions: [{ kind: "suspect", chosen: true, chosenId: "don" }], ready: true,
    });
    expect(gameView("murad", night)).toMatchObject({
      actions: [{ kind: "mafia_kill", chosen: true, chosenId: null }], ready: false,
    });
  });

  test("seçim edilməyibsə və ya hədəf çıxıbsa, chosen false olur", () => {
    const data = gameData({ phase: "night" });
    data.actions = [act("citizen", "suspect", "samir")];
    for (const id of ["citizen", "ali"]) {
      expect(gameView(id, data).actions).toMatchObject([{ kind: "suspect", chosen: false, chosenId: null }]);
    }
  });

  test("canlı mafiya gecə bir-birinin səsini görür, başqa heç kim görmür", () => {
    const votes = [
      { voterId: "mafia", targetId: "ali" }, { voterId: "murad", targetId: null },
      { voterId: "don", targetId: "citizen" },
    ];
    const night = gameData({ phase: "night" });
    expect(gameView("mafia", night).mafiaVotes).toEqual(votes);
    expect(gameView("don", night).mafiaVotes).toEqual(votes);
    for (const id of ["ali", "maniac", "elcin", SPECTATOR]) expect(gameView(id, night).mafiaVotes).toEqual([]);
  });

  test("gündüz səsləri hamıya görünür, çıxana verilən səs görünmür", () => {
    const votes = [
      { voterId: "citizen", targetId: "don" }, { voterId: "don", targetId: "citizen" },
      { voterId: "ali", targetId: null },
    ];
    for (const id of ["ali", "nigar", SPECTATOR]) {
      expect(gameView(id, gameData({ phase: "voting" })).votes).toEqual(votes);
    }
  });

  test("nəticədə son səslər görünür, başqa mərhələdə səs yoxdur", () => {
    const result = gameData({ phase: "vote_result" });
    expect(gameView(SPECTATOR, result).votes).toEqual(result.game!.state.votes);
    for (const phase of PHASES.filter((p) => p !== "voting" && p !== "vote_result")) {
      expect(gameView("ali", gameData({ phase })).votes).toEqual([]);
    }
  });
});

describe("chat", () => {
  test("oyunda yalnız bu oyunun icazəli mesajları görünür", () => {
    const night = gameData({ phase: "night" });
    expect(messageIds("ali", night)).toEqual([5, 8]);
    expect(messageIds(SPECTATOR, night)).toEqual([5, 8]);
    expect(messageIds("mafia", night)).toEqual([5, 6, 8]);
    expect(messageIds("nigar", night)).toEqual([5, 7, 8]);
    expect(messageIds("elcin", night)).toEqual([5, 7, 8]); // ölü mafiya
  });

  test("hədd son 100 mesajdır və yalnız oxuna bilən kanallara aiddir", () => {
    const data = gameData({ phase: "night" });
    const many = (from: number, channel: Channel) => Array.from({ length: 100 }, (_, i) =>
      ({ id: from + i, gameId: "g2", channel, playerId: "don", text: "x", createdAt: NOW }));
    data.messages = [...many(1, "all"), ...many(101, "mafia")];
    expect(messageIds("ali", data)).toEqual(many(1, "all").map((m) => m.id));
    expect(messageIds("don", data)).toEqual(many(101, "mafia").map((m) => m.id));
  });

  test("lobbidə yalnız lobbi mesajları görünür", () => {
    expect(messageIds("ali", lobbyData())).toEqual([1]);
  });

  test("mesajda yazanın adı var, çıxmış olsa da", () => {
    expect(buildRoomView("ali", gameData({ phase: "night" })).messages[0]).toEqual({
      id: 5, channel: "all", playerId: "samir", name: "Ad samir", text: "g2-all-5", createdAt: NOW,
    });
  });

  // SPEC §4 cədvəli: [mərhələlər, canlı, canlı mafiya, ölü, tamaşaçı]
  test.each<[Phase[], Channel[], Channel[], Channel[], Channel[]]>([
    [["finished"], ["all"], ["all"], ["all"], ["all"]],
    [["discussion", "voting"], ["all"], ["all"], ["dead"], []],
    [["night"], [], ["mafia"], ["dead"], []],
    [["role_reveal", "morning", "vote_result"], [], [], ["dead"], []],
  ])("%j: kim hara yazır", (phases, alive, mafia, dead, spectator) => {
    for (const phase of phases) {
      const data = gameData({ phase });
      const canWrite = (id: string) => buildRoomView(id, data).canWriteTo;
      expect(canWrite("ali")).toEqual(alive);
      expect(canWrite("maniac")).toEqual(alive);
      expect(canWrite("mafia")).toEqual(mafia);
      expect(canWrite("don")).toEqual(mafia);
      expect(canWrite("nigar")).toEqual(dead);
      expect(canWrite("elcin")).toEqual(dead);
      expect(canWrite(SPECTATOR)).toEqual(spectator);
    }
  });

  test("lobbidə hamı ümumi chata yazır", () => {
    expect(buildRoomView("ali", lobbyData()).canWriteTo).toEqual(["all"]);
  });
});

describe("oyunçular", () => {
  const byId = (data: RoomData) =>
    Object.fromEntries(buildRoomView("ali", data).players.map((p) => [p.id, p]));

  test("canlı, ölü, çıxmış və gözləyən", () => {
    const players = byId(gameData({ phase: "night" }));
    expect(players.citizen).toMatchObject({ status: "alive", online: true, isHost: false, name: "Ad citizen" });
    expect(players.nigar).toMatchObject({ status: "dead", online: true });
    expect(players.samir).toMatchObject({ status: "dead", online: false }); // oyundan çıxıb, siyahıda qalır
    expect(players[SPECTATOR]).toMatchObject({ status: "waiting", role: null });
  });

  test("30 saniyə görünməyən oflayndır, host bilinir", () => {
    const data = gameData({ phase: "night" });
    expect(byId(data).ali).toMatchObject({ online: false, isHost: true });
    data.players.find((p) => p.id === "ali")!.lastSeenAt = secondsAgo(30);
    expect(byId(data).ali.online).toBe(false);
  });

  test("lobbidə hamı gözləyir, çıxan görünmür", () => {
    const { players, game } = buildRoomView("ali", lobbyData());
    expect(game).toBeNull();
    expect(players.map((p) => p.id)).not.toContain("samir");
    expect(players.every((p) => p.status === "waiting" && p.role === null)).toBe(true);
  });
});

test("qalan sahələr", () => {
  const data = gameData({ phase: "finished" });
  const view = buildRoomView("ali", data);
  expect(view).toMatchObject({
    code: "ABCDE", serverTime: NOW, meId: "ali", settings: data.room.settings,
    voice: { room: null, canSpeak: false },
  });
  expect(view.game).toMatchObject({
    id: "g2", phaseId: "faza", phase: "finished", round: 3, phaseEndsAt: null, winner: "town",
  });
});

test("cavabda yalnız müqavilədəki sahələr var", () => {
  const view = buildRoomView("mafia", gameData({ phase: "night" }));
  expect(Object.keys(view).sort()).toEqual([
    "canWriteTo", "code", "game", "meId", "messages", "players", "serverTime", "settings", "voice",
  ]);
  expect(Object.keys(view.game!).sort()).toEqual([
    "actions", "events", "id", "mafiaVotes", "myRole", "phase", "phaseEndsAt", "phaseId", "ready",
    "round", "votes", "winner",
  ]);
  expect(Object.keys(view.players[0]).sort()).toEqual(["id", "isHost", "name", "online", "role", "status"]);
});

test("giriş dəyişmir", () => {
  const data = gameData({ phase: "night" });
  buildRoomView("mafia", data);
  expect(data).toEqual(gameData({ phase: "night" }));
});
