"use client";

type EntityOption = {
  id: string;
  label: string;
};

type CreateEdgeFormProps = {
  entities: EntityOption[];
  createEdgeAction: (formData: FormData) => void | Promise<void>;
};

export default function CreateEdgeForm({ entities, createEdgeAction }: CreateEdgeFormProps) {
  return (
    <form action={createEdgeAction} className="mt-3 grid gap-3">
      <select
        required
        name="source_id"
        defaultValue=""
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      >
        <option value="" disabled>
          From entity
        </option>
        {entities.map((entity) => (
          <option key={entity.id} value={entity.id}>
            {entity.label}
          </option>
        ))}
      </select>
      <input
        name="label"
        placeholder="Relationship (e.g. rivals, mentors, causes)"
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      />
      <select
        required
        name="target_id"
        defaultValue=""
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      >
        <option value="" disabled>
          To entity
        </option>
        {entities.map((entity) => (
          <option key={entity.id} value={entity.id}>
            {entity.label}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
      >
        Connect
      </button>
    </form>
  );
}
