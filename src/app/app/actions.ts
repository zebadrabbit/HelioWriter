"use server";

import { redirect } from "next/navigation";

import { asString, coerceType, coerceUnitInterval } from "@/lib/form";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect(`/app?error=${encodeURIComponent(message)}`);
}

async function requireUser() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/sign-in");
  }

  return { supabase, user };
}

function nameFromTheme(theme: string) {
  const words = theme.split(/\s+/).slice(0, 6).join(" ");
  return words.length < theme.length ? `${words}…` : words;
}

// ponytail: substring match on existing labels, not real NLP -- short/common
// names will false-positive occasionally.
function inferMentionedIds(notes: string, candidates: Array<{ id: string; label: string }>) {
  const haystack = notes.toLowerCase();
  return candidates.filter((candidate) => candidate.label.trim().length > 2 && haystack.includes(candidate.label.toLowerCase())).map((candidate) => candidate.id);
}

async function linkMentions(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  entityId: string,
  storyId: string,
  notes: string,
) {
  if (!notes) {
    return;
  }
  const { data: siblings } = await supabase.from("entities").select("id, label").eq("story_id", storyId).neq("id", entityId);

  const mentionedIds = inferMentionedIds(notes, siblings ?? []);
  if (mentionedIds.length === 0) {
    return;
  }
  await supabase
    .from("entity_edges")
    .upsert(
      mentionedIds.map((targetId) => ({ source_id: entityId, target_id: targetId, label: "mentioned" })),
      { onConflict: "source_id,target_id,label", ignoreDuplicates: true },
    );
}

export async function createStory(formData: FormData) {
  const { supabase, user } = await requireUser();

  const theme = asString(formData.get("theme"));
  const name = asString(formData.get("name")) || nameFromTheme(theme);

  if (!theme) {
    fail("Tell us what world you want to create.");
  }

  const { error } = await supabase.from("stories").insert({
    user_id: user.id,
    name,
    theme,
  });

  if (error) {
    fail(`Could not create story: ${error.message}`);
  }

  redirect("/app?message=Story%20created.");
}

export async function updateStory(formData: FormData) {
  const { supabase } = await requireUser();

  const storyId = asString(formData.get("story_id"));
  const name = asString(formData.get("name"));
  const theme = asString(formData.get("theme"));
  const color = asString(formData.get("color")) || "#6aa3ff";
  const status = asString(formData.get("status")) || "active";
  const bloomIntensityRaw = Number(formData.get("bloom_intensity"));
  const bloomIntensity = Number.isFinite(bloomIntensityRaw) ? Math.min(3, Math.max(0.2, bloomIntensityRaw)) : 1;

  if (!storyId || !name || !theme) {
    fail("Missing story id, name, or theme.");
  }

  const { error } = await supabase
    .from("stories")
    .update({ name, theme, color, status, bloom_intensity: bloomIntensity })
    .eq("id", storyId);

  if (error) {
    fail(`Could not update story: ${error.message}`);
  }

  redirect("/app?message=Story%20updated.");
}

export async function deleteStory(formData: FormData) {
  const { supabase } = await requireUser();
  const storyId = asString(formData.get("story_id"));

  if (!storyId) {
    fail("Missing story id.");
  }

  const { error } = await supabase.from("stories").delete().eq("id", storyId);

  if (error) {
    fail(`Could not delete story: ${error.message}`);
  }

  redirect("/app?message=Story%20deleted.");
}

export async function createEntity(formData: FormData) {
  const { supabase, user } = await requireUser();

  const storyId = asString(formData.get("story_id"));
  const type = coerceType(asString(formData.get("type")));
  const label = asString(formData.get("label"));
  const notes = asString(formData.get("notes"));
  const tags = asString(formData.get("tags"))
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const color = asString(formData.get("color")) || "#6aa3ff";
  const parentId = asString(formData.get("parent_id")) || null;
  const relevance = coerceUnitInterval(asString(formData.get("relevance")), 0.5);
  const scale = coerceUnitInterval(asString(formData.get("scale")), 0.5);

  if (!storyId || !label) {
    fail("Story and entity name are required.");
  }

  const { data: created, error } = await supabase
    .from("entities")
    .insert({
      user_id: user.id,
      story_id: storyId,
      type,
      label,
      notes,
      tags,
      color,
      parent_id: parentId,
      relevance,
      scale,
    })
    .select("id")
    .single();

  if (error) {
    fail(`Could not create entity: ${error.message}`);
  }

  await linkMentions(supabase, created.id, storyId, notes);

  redirect("/app?message=Entity%20created.");
}

export async function updateEntity(formData: FormData) {
  const { supabase } = await requireUser();

  const entityId = asString(formData.get("entity_id"));
  const storyId = asString(formData.get("story_id"));
  const type = coerceType(asString(formData.get("type")));
  const label = asString(formData.get("label"));
  const notes = asString(formData.get("notes"));
  const tags = asString(formData.get("tags"))
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const color = asString(formData.get("color")) || "#6aa3ff";
  const parentId = asString(formData.get("parent_id")) || null;
  const relevance = coerceUnitInterval(asString(formData.get("relevance")), 0.5);
  const scale = coerceUnitInterval(asString(formData.get("scale")), 0.5);

  if (!entityId || !storyId || !label) {
    fail("Missing entity id, story, or name.");
  }

  const { error } = await supabase
    .from("entities")
    .update({ type, label, notes, tags, color, parent_id: parentId, relevance, scale })
    .eq("id", entityId);

  if (error) {
    fail(`Could not update entity: ${error.message}`);
  }

  await linkMentions(supabase, entityId, storyId, notes);

  redirect("/app?message=Entity%20updated.");
}

export async function deleteEntity(formData: FormData) {
  const { supabase } = await requireUser();
  const entityId = asString(formData.get("entity_id"));

  if (!entityId) {
    fail("Missing entity id.");
  }

  const { error } = await supabase.from("entities").delete().eq("id", entityId);

  if (error) {
    fail(`Could not delete entity: ${error.message}`);
  }

  redirect("/app?message=Entity%20deleted.");
}

export async function createEntityEdge(formData: FormData) {
  const { supabase } = await requireUser();

  const sourceId = asString(formData.get("source_id"));
  const targetId = asString(formData.get("target_id"));
  const label = asString(formData.get("label")) || null;

  if (!sourceId || !targetId) {
    fail("Both entities are required to connect them.");
  }

  const { error } = await supabase.from("entity_edges").insert({
    source_id: sourceId,
    target_id: targetId,
    label,
  });

  if (error) {
    fail(`Could not create relationship: ${error.message}`);
  }

  redirect("/app?message=Relationship%20created.");
}

export async function deleteEntityEdge(formData: FormData) {
  const { supabase } = await requireUser();
  const edgeId = asString(formData.get("edge_id"));

  if (!edgeId) {
    fail("Missing relationship id.");
  }

  const { error } = await supabase.from("entity_edges").delete().eq("id", edgeId);

  if (error) {
    fail(`Could not delete relationship: ${error.message}`);
  }

  redirect("/app?message=Relationship%20deleted.");
}
