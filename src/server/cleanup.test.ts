import { existsSync, readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import * as cleanupRoute from "../app/api/cron/cleanup/route";
import { act, create, db, fiveInGame, gameRow, hook, OK, say, useTestApi } from "./testApi";

useTestApi();

const SECRET = "sinaq-ucun-uzun-acar";
beforeEach(async () => {
  vi.stubEnv("CRON_SECRET", SECRET);
  await db.query("delete from public.rooms");
});

async function cleanup(authorization?: string) {
  const response = await cleanupRoute.GET(
    new Request("http://sayt.test/api/cron/cleanup", {
      headers: authorization === undefined ? {} : { Authorization: authorization },
    }),
    { params: Promise.resolve({}) },
  );
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  return { status: response.status, body: await response.json() };
}
const run = () => cleanup(`Bearer ${SECRET}`);
const age = (code: string, interval: string) => db.query(
  "update public.rooms set last_active_at = now() - $2::interval where code = $1", [code, interval]);
const codes = async () =>
  (await db.query<{ code: string }>("select code from public.rooms")).rows.map((r) => r.code).sort();

const TABLES = ["players", "games", "actions", "messages"];
const counts = async () => Promise.all(TABLES.map(async (table) =>
  (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n));

// Hər cədvəldə sətri olan otaq.
async function fullRoom(): Promise<string> {
  const { host, ali } = await fiveInGame("voting");
  const { phase_id: phaseId } = await gameRow(host.code);
  expect(await act(ali, { phaseId, kind: "vote", targetId: null })).toEqual(OK);
  expect(await say(ali, "salam")).toEqual(OK);
  return host.code;
}

test("köhnə otaq bütün sətirləri ilə silinir, aktiv otaq öz sətirləri ilə qalır", async () => {
  const active = await fullRoom();
  const before = await counts();
  expect(before).toEqual([5, 1, 1, 1]);
  await age(await fullRoom(), "25 hours");
  expect(await run()).toEqual({ status: 200, body: { deleted: 1 } });
  expect(await codes()).toEqual([active]);
  expect(await counts()).toEqual(before);
});

test("hədd 24 saatdır, cavab silinənlərin sayıdır, təkrar çağırış zərərsizdir", async () => {
  const rooms = [];
  for (const interval of ["0 hours", "23 hours 59 minutes", "24 hours 1 minute", "30 days", "2 days"]) {
    const { code } = await create();
    await age(code, interval);
    rooms.push(code);
  }
  expect(await run()).toEqual({ status: 200, body: { deleted: 3 } });
  expect(await codes()).toEqual(rooms.slice(0, 2).sort());
  expect(await run()).toEqual({ status: 200, body: { deleted: 0 } });
});

test("səhv, boş və olmayan açar rədd olunur, bazaya sorğu getmir", async () => {
  const { code } = await create();
  await age(code, "25 hours");
  const asked = vi.fn(async () => {});
  hook.before = asked;
  const denied = { status: 401, body: { error: { code: "UNAUTHORIZED", message: expect.any(String) } } };
  for (const header of [
    undefined, "", "Bearer", "Bearer ", "Bearer sehv", SECRET, `Basic ${SECRET}`, `Bearer ${SECRET}x`,
    `Bearer ${SECRET.slice(0, -1)}`,
  ]) expect(await cleanup(header), String(header)).toEqual(denied);

  for (const secret of [undefined, ""]) {
    vi.stubEnv("CRON_SECRET", secret);
    for (const header of [undefined, "Bearer ", "Bearer undefined", `Bearer ${SECRET}`]) {
      expect(await cleanup(header), `${secret} ${header}`).toEqual(denied);
    }
  }
  expect(asked).not.toHaveBeenCalled();
  expect(await codes()).toEqual([code]);
});

test("bazanın xətası cavaba düşmür", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  hook.before = async () => { throw new Error('relation "public.rooms"'); };
  const result = await run();
  expect(result.status).toBe(500);
  expect(JSON.stringify(result.body)).not.toMatch(/relation|public/);
});

test("vercel.json mövcud yolu gündə bir dəfə, Bakı vaxtı ilə 06:00-da çağırır", () => {
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8"));
  expect(crons).toEqual([{ path: "/api/cron/cleanup", schedule: "0 2 * * *" }]); // UTC
  expect(existsSync(`src/app${crons[0].path}/route.ts`)).toBe(true);
});
