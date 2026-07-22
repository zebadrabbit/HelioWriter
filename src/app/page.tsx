import Link from "next/link";
import { redirect } from "next/navigation";

import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    redirect("/app");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-6 py-16">
      <p className="text-xs tracking-[0.26em] text-slate-400">HELIOWRITER</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-medium leading-tight text-slate-100 sm:text-5xl">
        Every story is a solar system.
      </h1>
      <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300">
        Map your characters, plots, and ideas as bodies orbiting your story&apos;s
        central theme. Track relevance, relationships, and notes from any
        browser, on any device.
      </p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/auth/sign-in"
          className="rounded-full border border-slate-500 px-5 py-2 text-sm text-slate-100 transition hover:border-slate-300"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
