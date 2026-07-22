import { type NextRequest } from "next/server";

/**
 * File: src/proxy.ts
 * Area: Next proxy entrypoint (formerly middleware.ts, renamed by Next.js 16)
 * Purpose: Delegate auth/session route handling to Supabase middleware helper.
 */

import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/app/:path*", "/auth/:path*"],
};
