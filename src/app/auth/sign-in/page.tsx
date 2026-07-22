import Link from "next/link";

/**
 * File: src/app/auth/sign-in/page.tsx
 * Area: Auth UI route
 * Purpose: Render sign-in/sign-up form surface and route feedback messaging.
 * Creators: HelioWriter team (user + GitHub Copilot)
 * Resources:
 * - AGENTS.md
 * - CLAUDE-NOTES.md
 * - README.md
 */

import { signIn, signUp } from "@/app/auth/actions";

export const dynamic = "force-dynamic";

type SignInPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function getFirst(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const error = getFirst(params.error);
  const message = getFirst(params.message);
  const nextPath = getFirst(params.next) ?? "/app";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-16">
      <Link href="/" className="text-xs tracking-[0.24em] text-slate-400">
        HELIOWRITER
      </Link>
      <h1 className="mt-4 text-3xl font-medium text-slate-100">Sign in</h1>
      <p className="mt-2 text-sm text-slate-300">
        Sign in to write.
      </p>

      {error ? (
        <p className="mt-6 rounded-md border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-6 rounded-md border border-emerald-300/30 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100">
          {message}
        </p>
      ) : null}

      <form action={signIn} className="mt-6 space-y-4 rounded-xl border border-slate-800 bg-slate-950/80 p-5">
        <input type="hidden" name="next" value={nextPath} />
        <label className="block text-xs uppercase tracking-[0.18em] text-slate-400">
          Email
          <input
            required
            type="email"
            name="email"
            className="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
          />
        </label>
        <label className="block text-xs uppercase tracking-[0.18em] text-slate-400">
          Password
          <input
            required
            type="password"
            name="password"
            minLength={8}
            className="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
          />
        </label>
        <button
          type="submit"
          className="w-full rounded-full border border-slate-500 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
        >
          Sign in
        </button>
      </form>

      <form action={signUp} className="mt-3 rounded-xl border border-slate-800 bg-slate-950/50 p-5">
        <p className="text-xs text-slate-400">No account yet? Use the same email/password and create one.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs uppercase tracking-[0.18em] text-slate-400">
            Email
            <input
              required
              type="email"
              name="email"
              className="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
            />
          </label>
          <label className="text-xs uppercase tracking-[0.18em] text-slate-400">
            Password
            <input
              required
              type="password"
              minLength={8}
              name="password"
              className="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
            />
          </label>
        </div>
        <button
          type="submit"
          className="mt-4 rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
        >
          Create account
        </button>
      </form>
    </main>
  );
}
