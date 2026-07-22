"use server";

/**
 * File: src/app/auth/actions.ts
 * Area: Auth server actions
 * Purpose: Handle sign-in/sign-up/sign-out flows backed by Supabase auth.
 * Creators: HelioWriter team (user + GitHub Copilot)
 * Resources:
 * - AGENTS.md
 * - CLAUDE-NOTES.md
 * - README.md
 */

import { redirect } from "next/navigation";

import { createServerSupabaseClient } from "@/lib/supabase/server";

function asString(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

export async function signIn(formData: FormData) {
  const email = asString(formData.get("email"));
  const password = asString(formData.get("password"));
  const nextPath = asString(formData.get("next")) || "/app";

  if (!email || !password) {
    redirect("/auth/sign-in?error=Email%20and%20password%20are%20required");
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect(`/auth/sign-in?error=${encodeURIComponent(error.message)}`);
  }

  redirect(nextPath);
}

export async function signUp(formData: FormData) {
  const email = asString(formData.get("email"));
  const password = asString(formData.get("password"));

  if (!email || !password) {
    redirect("/auth/sign-in?error=Email%20and%20password%20are%20required");
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signUp({ email, password });

  if (error) {
    redirect(`/auth/sign-in?error=${encodeURIComponent(error.message)}`);
  }

  redirect("/auth/sign-in?message=Account%20created.%20Please%20sign%20in.");
}

export async function signOut() {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/");
}
