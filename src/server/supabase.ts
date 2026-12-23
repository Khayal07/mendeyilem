import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

// İlk istifadədə yaranır ki, build açar istəməsin. Açar yalnız serverdədir.
export function supabase(): SupabaseClient {
  if (client) return client;
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error("SUPABASE_URL və SUPABASE_SECRET_KEY təyin olunmayıb");
  }
  client = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
