import { createClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

export const hasSupabaseConfig = url.length > 0 && anonKey.length > 0;

export const supabase = hasSupabaseConfig
  ? createClient(url, anonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: false,
        detectSessionInUrl: true,
      },
    })
  : null;
