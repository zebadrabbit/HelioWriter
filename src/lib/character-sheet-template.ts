export const CHARACTER_SHEET_TEMPLATE = `## Role

## Motivation

## Arc

## Voice
`;

export function defaultCharacterSheet(type: string): string {
  return type === "character" ? CHARACTER_SHEET_TEMPLATE : "";
}
