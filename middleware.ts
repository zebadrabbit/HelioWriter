import { type NextRequest } from "next/server";

/**
 * File: middleware.ts
 * Area: Next middleware entrypoint
 * Purpose: Delegate auth/session route handling to Supabase middleware helper.
 * Creators: HelioWriter team (user + GitHub Copilot)
 * Resources:
 * - AGENTS.md
 * - CLAUDE-NOTES.md
 * - README.md
 */

import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/app/:path*", "/auth/:path*"],
};
