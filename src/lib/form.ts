export const ENTITY_TYPE_VALUES = ["character", "plot", "note"] as const;

export function asString(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

export function coerceType(value: string) {
  return ENTITY_TYPE_VALUES.includes(value as (typeof ENTITY_TYPE_VALUES)[number])
    ? value
    : "character";
}

export function coerceUnitInterval(value: string, fallback: number) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : fallback;
}
