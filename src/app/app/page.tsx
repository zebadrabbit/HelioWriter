import { redirect } from "next/navigation";

import { DashboardLayout, NodeTreeOverview, UniverseCanvas, type Body, type Link, type NotificationEvent } from "helioverse";

import { signOut } from "@/app/auth/actions";
import { createEntity, createEntityEdge, createStory, deleteEntity, deleteStory, updateEntity, updateStory } from "@/app/app/actions";
import CreateEdgeForm from "@/components/create-edge-form";
import CreateEntityForm from "@/components/create-entity-form";
import CreateEntityOverlay, { EditEntityButton } from "@/components/create-entity-overlay";
import EditStoryOverlay from "@/components/edit-story-overlay";
import UniverseSearch, { type SearchItem } from "@/components/universe-search";
import CreateWorldPrompt, { NewStoryButton } from "@/components/create-world-prompt";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type AppPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type StoryRecord = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
  updated_at: string;
};

type EntityRecord = {
  id: string;
  story_id: string;
  parent_id: string | null;
  type: string;
  label: string;
  notes: string;
  character_sheet: string;
  created_at: string;
  tags: string[];
  status: string;
  color: string;
  relevance: number;
  scale: number;
  updated_at: string;
};

type EntityEdgeRecord = {
  id: string;
  source_id: string;
  target_id: string;
  label: string | null;
};

function getFirst(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AppPage({ searchParams }: AppPageProps) {
  const params = await searchParams;
  const error = getFirst(params.error);
  const message = getFirst(params.message);
  const focusTargetKey = getFirst(params.focus) ?? null;

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/sign-in");
  }

  const { data: storiesRaw } = await supabase
    .from("stories")
    .select("id, name, theme, status, color, bloom_intensity, notes, updated_at")
    .order("updated_at", { ascending: false });

  const { data: entitiesRaw } = await supabase
    .from("entities")
    .select("id, story_id, parent_id, type, label, notes, character_sheet, created_at, tags, status, color, relevance, scale, updated_at")
    .order("updated_at", { ascending: false });

  const { data: edgesRaw } = await supabase.from("entity_edges").select("id, source_id, target_id, label");

  const stories = (storiesRaw ?? []) as StoryRecord[];
  const entities = (entitiesRaw ?? []) as EntityRecord[];
  const edges = (edgesRaw ?? []) as EntityEdgeRecord[];
  const featuredStory = stories[0] ?? null;

  const focusHref = (target: string) => `/app?focus=${encodeURIComponent(target)}`;
  // UniverseCanvas prefixes focus keys with the tier it resolved the body to
  // (root:<bodyId> for stories, node:<bodyId> for everything else) — these
  // must match that exactly or fly-to links silently do nothing.
  const storyFocusKey = (id: string) => `root:story:${id}`;
  const entityFocusKey = (id: string) => `node:entity:${id}`;

  // Stories become root bodies (stars); entities orbit their story, or their
  // parent entity when parent_id is set, matching UniverseCanvas's
  // depth-driven tiering (root -> planet -> moon -> satellite).
  const bodies: Body[] = [
    ...stories.map((story) => ({
      id: `story:${story.id}`,
      type: "theme",
      label: story.name,
      color: story.color,
      scale: 1,
      relevance: 0,
      status: story.status,
      bloomIntensity: story.bloom_intensity,
    })),
    ...entities.map((entity) => ({
      id: `entity:${entity.id}`,
      type: entity.type,
      label: entity.label,
      color: entity.color,
      scale: entity.scale,
      relevance: entity.relevance,
      parentId: entity.parent_id ? `entity:${entity.parent_id}` : `story:${entity.story_id}`,
      status: entity.status,
    })),
  ];

  const links: Link[] = edges.map((edge) => ({
    id: edge.id,
    sourceId: `entity:${edge.source_id}`,
    targetId: `entity:${edge.target_id}`,
    label: edge.label ?? undefined,
  }));

  const searchItems: SearchItem[] = [
    ...stories.map((story) => ({
      id: `story:${story.id}`,
      label: story.name,
      type: "theme",
      focusHref: focusHref(storyFocusKey(story.id)),
    })),
    ...entities.map((entity) => ({
      id: `entity:${entity.id}`,
      label: entity.label,
      type: entity.type,
      storyName: stories.find((story) => story.id === entity.story_id)?.name,
      focusHref: focusHref(entityFocusKey(entity.id)),
    })),
  ];

  const notifications: NotificationEvent[] = [
    {
      id: `boot-${stories.length}-${entities.length}`,
      text: `Atlas synced: ${stories.length} stories and ${entities.length} entities online.`,
      tone: "info",
      timestamp: new Date().toISOString(),
    },
    ...(message
      ? [{ id: `message-${message}`, text: message, tone: "success" as const, timestamp: new Date().toISOString() }]
      : []),
    ...(error
      ? [{ id: `error-${error}`, text: error, tone: "error" as const, timestamp: new Date().toISOString() }]
      : []),
  ];

  const mainPanel = (
    <>
      <UniverseCanvas bodies={bodies} links={links} focusTargetKey={focusTargetKey} viewportClassName="h-dvh" />
      <NodeTreeOverview bodies={bodies} />
      <UniverseSearch items={searchItems} />
      <CreateWorldPrompt showInitially={stories.length === 0} createStoryAction={createStory} />
      <CreateEntityOverlay
        createEntityAction={createEntity}
        updateEntityAction={updateEntity}
        updateStoryAction={updateStory}
        stories={stories}
        entities={entities}
        edges={edges}
      />
      <EditStoryOverlay stories={stories} entities={entities} edges={edges} updateStoryAction={updateStory} updateEntityAction={updateEntity} />
    </>
  );

  const leftPanel = (
    <>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.24em] text-slate-400">MISSION CONTROL</p>
          <h1 className="mt-2 text-2xl font-medium text-slate-100">HelioWriter</h1>
          <p className="mt-2 text-sm text-slate-300">Map your story. The universe stays center stage.</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-full border border-slate-600 px-3 py-1.5 text-xs text-slate-100 transition hover:border-slate-300"
          >
            Sign out
          </button>
        </form>
      </header>

      <section className="grid gap-4">
        <NewStoryButton />

        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <h2 className="flex items-center justify-between text-sm uppercase tracking-[0.2em] text-slate-300">
            Create entity
            <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] tracking-normal text-slate-500">N</span>
          </h2>
          <CreateEntityForm
            formAction={createEntity}
            stories={stories.map((story) => ({ id: story.id, name: story.name }))}
            entities={entities}
          />
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <h2 className="text-sm uppercase tracking-[0.2em] text-slate-300">Connect entities</h2>
          <CreateEdgeForm
            createEdgeAction={createEntityEdge}
            entities={entities.map((entity) => ({ id: entity.id, label: entity.label }))}
          />
        </div>
      </section>
    </>
  );

  const rightPanel = (
    <>
      <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <p className="text-xs tracking-[0.24em] text-slate-400">ATLAS</p>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <p className="text-slate-400">Stories</p>
            <p className="mt-1 text-xl font-medium text-slate-100">{stories.length}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <p className="text-slate-400">Entities</p>
            <p className="mt-1 text-xl font-medium text-slate-100">{entities.length}</p>
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <p className="text-xs tracking-[0.24em] text-slate-400">ENTITIES</p>
        {entities.length === 0 ? (
          <p className="mt-3 text-sm text-slate-300">No entities yet.</p>
        ) : (
          <ul className="mt-3 grid max-h-64 gap-1.5 overflow-y-auto pr-1">
            {entities.map((entity) => {
              const storyName = stories.find((story) => story.id === entity.story_id)?.name ?? "";
              const isFocused = focusTargetKey === entityFocusKey(entity.id);
              return (
                <li key={entity.id} className="flex items-center gap-1">
                  <a
                    href={focusHref(entityFocusKey(entity.id))}
                    className={[
                      "flex flex-1 items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs transition",
                      isFocused
                        ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100"
                        : "border-slate-800 bg-slate-950/60 text-slate-200 hover:border-cyan-200/60",
                    ].join(" ")}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: entity.color }}
                        aria-hidden
                      />
                      <span className="truncate">{entity.label}</span>
                    </span>
                    <span className="shrink-0 tracking-[0.1em] text-slate-500">
                      {entity.type}
                      {storyName ? ` · ${storyName}` : ""}
                    </span>
                  </a>
                  <EditEntityButton entityId={entity.id} className="shrink-0 px-1 text-slate-500 transition hover:text-cyan-100" />
                  <form action={deleteEntity}>
                    <input type="hidden" name="entity_id" value={entity.id} />
                    <button type="submit" className="shrink-0 px-1 text-slate-500 transition hover:text-red-300" aria-label="Delete entity">
                      ✕
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <p className="text-xs tracking-[0.24em] text-slate-400">FEATURED STORY</p>
        {featuredStory ? (
          <>
            <h3 className="mt-2 text-lg font-medium text-slate-100">{featuredStory.name}</h3>
            <p className="mt-2 text-sm text-slate-300">{featuredStory.theme}</p>
            <a
              href={focusHref(storyFocusKey(featuredStory.id))}
              className="mt-3 inline-flex rounded-full border border-cyan-300/35 px-3 py-1 text-xs tracking-[0.14em] text-cyan-100 transition hover:border-cyan-200"
            >
              Enter story
            </a>
          </>
        ) : (
          <p className="mt-3 text-sm text-slate-300">Your universe is waiting for its first story.</p>
        )}
      </section>

      <section className="mt-4 grid gap-3">
        {stories.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-sm text-slate-300">
            No stories yet. Your first theme is one form away.
          </p>
        ) : (
          stories.map((story) => {
            const relatedEntities = entities.filter((entity) => entity.story_id === story.id);
            return (
              <article key={story.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs tracking-[0.18em] text-slate-400">STORY</p>
                    <h4 className="mt-1 text-base font-medium text-slate-100">{story.name}</h4>
                    <p className="mt-1 text-sm text-slate-300">{story.theme}</p>
                    <p className="mt-2 text-xs text-slate-500">entities {relatedEntities.length}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <a
                        href={focusHref(storyFocusKey(story.id))}
                        className={[
                          "rounded-full border px-3 py-1 text-xs tracking-[0.14em] transition",
                          focusTargetKey === storyFocusKey(story.id)
                            ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100"
                            : "border-cyan-300/35 text-cyan-100 hover:border-cyan-200",
                        ].join(" ")}
                      >
                        Enter story
                      </a>
                      {relatedEntities.slice(0, 2).map((entity) => (
                        <a
                          key={entity.id}
                          href={focusHref(entityFocusKey(entity.id))}
                          className={[
                            "rounded-full border px-2.5 py-1 text-[11px] tracking-[0.12em] transition",
                            focusTargetKey === entityFocusKey(entity.id)
                              ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100"
                              : "border-slate-600 text-slate-200 hover:border-cyan-200/60",
                          ].join(" ")}
                        >
                          {entity.label}
                        </a>
                      ))}
                    </div>
                  </div>
                  <form action={deleteStory}>
                    <input type="hidden" name="story_id" value={story.id} />
                    <button
                      type="submit"
                      className="rounded-full border border-red-400/40 px-3 py-1 text-xs text-red-200 transition hover:border-red-300"
                    >
                      Delete
                    </button>
                  </form>
                </div>
              </article>
            );
          })
        )}
      </section>
    </>
  );

  return <DashboardLayout leftPanel={leftPanel} rightPanel={rightPanel} mainPanel={mainPanel} notifications={notifications} />;
}
