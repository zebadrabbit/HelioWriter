import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * File: src/lib/supabase/server.ts
 * Area: Supabase client initialization (server)
 * Purpose: Build request-scoped server Supabase client with cookie passthrough.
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

export async function createServerSupabaseClient() {
  const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          // Server actions and route handlers can set auth cookies directly.
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Ignore in contexts where setting cookies is not available.
        }
      },
    },
  });
}
