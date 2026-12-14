// The ready-made flowers are examples (owner, 2026-12-14: "players can't use the preset flowers, they only show roughly what is
// possible; they must be changed first. I can still use them"). On the website a flower whose form and styling are still exactly
// an example's can be looked at and opened, but not planted or saved as one's own. A changed one is kept beside the example.
import PRESETS from "./presets.json";
import STARTERS from "./starters.json";
import CLASSIFICATION from "./classification.json";
import type { PlantSpec } from "../plant/spec";
import { BIG_PLANTS } from "../plant/taxonomy";
import { OWNER } from "./owner";

/** The owner saved the flowers with numbers for names (Builder → My presets, which rewrites presets.json): shown by what they look like. */
const NAMES: Record<string, string> = {
  "1": "Opal Daisy", "2": "Ember Orb", "3": "Mosaics Lotus", "Mosaic Lotus": "Mosaics Lotus", "4": "Tide Ribbon", "5": "Jade Thistle", "6": "Violet Coral", "8": "Melon Bouquet", "9": "Glitch Orchid", "10": "Pixel Lily", "11": "Scarlet Comet",
};
export const flowerName = (name: string) => NAMES[name] ?? name.replace(/^(\d+)(?= copy\b)/, (n) => NAMES[n] ?? n);

/** The same for the same settings, whatever order they were written in. */
const sorted = (_: string, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const looks = new WeakMap<PlantSpec, string>();
/** A plant's form and styling as text: the same text, the same looks. */
export function looksOf(s: PlantSpec): string {
  let t = looks.get(s);
  if (!t) looks.set(s, (t = JSON.stringify([s.parts, s.architecture], sorted)));
  return t;
}
/** The first versions of four of the flowers, which the owner made anew (2026-12-14): a short sum of their looks → the new one's name in
 *  starters.json. Who still has one unchanged gets the new one in its place (playStore.ts). */
const OLD: Record<string, string> = { "1bdsyl8ga8": "2", c5n2higgy: "3", "1nelbx6fzk": "4", "1x3mwlggre": "6" };
export function newerOf(s: PlantSpec): string | undefined {
  const t = looksOf(s);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return OLD[(h >>> 0).toString(36) + t.length.toString(36)];
}
let examples: Set<string> | null = null;
const known = new WeakMap<PlantSpec, boolean>();
/** Still exactly one of the examples? Never for the owner (a local copy of the site). */
export const isExample = (spec: PlantSpec) => !OWNER && isPreset(spec);
/** The same question, for everyone. */
export function isPreset(spec: PlantSpec): boolean {
  let is = known.get(spec);
  if (is === undefined) {
    examples ??= new Set([...[PRESETS, STARTERS, CLASSIFICATION].flatMap((l) => l as unknown as { spec: PlantSpec }[]), ...BIG_PLANTS].map((f) => looksOf(f.spec)));
    known.set(spec, (is = examples.has(looksOf(spec))));
  }
  return is;
}
