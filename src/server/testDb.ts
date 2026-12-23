import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Yalnız testlər üçün: bütün miqrasiyalar tətbiq olunmuş boş baza.
const MIGRATIONS = readdirSync("supabase/migrations")
  .sort()
  .map((file) => readFileSync(`supabase/migrations/${file}`, "utf8"));

// autoExpose: Supabase-in yeni obyektlərə avtomatik icazə ayarı.
export async function createTestDb(autoExpose = false): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
  `);
  if (autoExpose) {
    await db.exec(`
      alter default privileges in schema public
        grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public
        grant execute on functions to anon, authenticated, service_role;
    `);
  }
  for (const sql of MIGRATIONS) await db.exec(sql);
  return db;
}

// Supabase-in HTTP ünvanı yerinə: supabase-js-in sorğusunu serverin rolu ilə bazada icra edir.
// before testə imkan verir ki, yazıdan bir an əvvəl araya girsin.
export function supabaseFetch(db: PGlite, before: (target: string) => Promise<void>): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    const target = url.pathname.replace("/rest/v1/", "");
    const body: Record<string, unknown> = JSON.parse(String(init?.body ?? "{}"));
    const names = Object.keys(body);
    try {
      await before(target);
      const run = (sql: string, values: unknown[]) => db.transaction(async (tx) => {
        await tx.exec("set local role service_role");
        return (await tx.query<Record<string, unknown>>(sql, values)).rows;
      });
      if (target.startsWith("rpc/")) {
        const args = names.map((name, i) => `${name} => $${i + 1}`).join(", ");
        const rows = await run(`select public.${target.slice(4)}(${args}) as result`, Object.values(body));
        return Response.json(rows[0].result);
      }
      if (init?.method === "DELETE") {
        const [name, value] = [...url.searchParams][0];
        if (!value.startsWith("lt.")) throw new Error(`Gözlənilməyən şərt: ${name}=${value}`);
        const rows = await run(`delete from public.${target} where ${name} < $1 returning 1`, [value.slice(3)]);
        const isCounted = new Headers(init.headers).get("Prefer")?.includes("count=exact");
        return new Response(null, { status: 204, headers: isCounted ? { "Content-Range": `*/${rows.length}` } : {} });
      }
      const filters = [...url.searchParams].filter(([, value]) => value.startsWith("eq."));
      const sets = names.map((name, i) => `${name} = $${i + 1}`).join(", ");
      const where = filters.map(([name], i) => `${name} = $${names.length + i + 1}`).join(" and ");
      const columns = url.searchParams.get("select");
      const sql = {
        GET: `select ${columns} from public.${target} where ${where}`,
        PATCH: `update public.${target} set ${sets} where ${where} returning ${columns}`,
      }[init?.method ?? ""];
      if (!sql) throw new Error(`Gözlənilməyən sorğu: ${init?.method} ${target}`);
      return Response.json(
        await run(sql, [...Object.values(body), ...filters.map(([, value]) => value.slice(3))]));
    } catch (error) {
      return Response.json({ code: "XX000", message: (error as Error).message }, { status: 400 });
    }
  };
}
