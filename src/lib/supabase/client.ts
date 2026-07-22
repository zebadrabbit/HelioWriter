import { createBrowserClient } from "@supabase/ssr";

/**
 * File: src/lib/supabase/client.ts
 * Area: Supabase client initialization (browser)
 * Purpose: Build the browser-side Supabase client using validated environment keys.
 * Creators: HelioWriter team (user + GitHub Copilot)
 * Resources:
 * - AGENTS.md
 * - CLAUDE-NOTES.md
 * - README.md
 */

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}

export function createBrowserSupabaseClient() {
  const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
