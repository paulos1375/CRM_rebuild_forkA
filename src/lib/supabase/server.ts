import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-only client. It uses the secret key, which bypasses row-level
// security, so it must never be imported from client code.
export function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Supabase environment variables are not set.");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}
