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
