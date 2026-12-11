// How each plant responds to the garden's environment (owner, 2026-12-10). The same sun, water and wind shape
// different plants differently. They only change how it looks; no plant dies of its environment.
//
// Revised 2026-12-10 (owner, after a design review, docs/DECISIONS.md):
//   - Sun and water are optimum-range curves, not multipliers: each plant has the light / water it likes best
//     (optimum, 0 – 100 on the garden's scale) and how wide a range it takes (range). Toward its optimum it grows
//     lusher, beyond its range it grows smaller and sparser: a fern does well in shade and poorly in full sun.
//   - The response is fixed when the flower is made (its family's values) and saved with it (spec.response). It no
//     longer changes as the form is edited; Auto works it out again from the current form, once.
//   - Sun tracking comes from the plant's family (SUN_TRACKING), not from its petals.
import type { PlantSpec } from "./spec";
import { classify, needsOf } from "./taxonomy";
import { shapesOf } from "./spec";

export interface EnvResponse {
  /** Wind: how far it bends and sways, × (0.3 stiff – 1.8 very flexible). */
  flex: number;
  /** Phototropism: how far it bends and turns its flowers to the sun, × (0.2 – 1.6). */
  turn: number;
  /** The sun it likes best, 0 – 100 on the garden's Sun scale. */
  sunOpt: number;
  /** How wide a range of sun it takes, ± around its optimum (8 narrow – 50 wide). */
  sunRange: number;
  /** The water it likes best, 0 – 100 on the garden's Water scale. */
  waterOpt: number;
  /** How wide a range of water it takes (8 – 50); wide = hardy, narrow = sensitive. */
  waterRange: number;
}

export const RESPONSE_RANGES: Record<keyof EnvResponse, [number, number]> = {
  flex: [0.3, 1.8],
  turn: [0.2, 1.6],
  sunOpt: [0, 100],
  sunRange: [8, 50],
  waterOpt: [0, 100],
  waterRange: [8, 50],
};
const KEYS = Object.keys(RESPONSE_RANGES) as (keyof EnvResponse)[];

/** Sun tracking by family: how strongly the real plants turn toward the light (heliotropic sunflowers, upright
 *  grasses, palms and trees that hardly turn). Families not listed: 0.8. */
const SUN_TRACKING: Record<string, number> = {
  asteraceae: 1.5, // sunflower, daisy: classic sun tracking
  brassicaceae: 1.1,
  cucurbitaceae: 1.1,
  solanaceae: 1,
  lamiaceae: 0.9,
  rosaceae: 0.9,
  liliaceae: 0.8,
  orchidaceae: 0.7,
  araceae: 0.7,
  ferns: 0.6,
  crassulaceae: 0.5,
  poaceae: 0.5,
  asparagaceae: 0.5,
  cactaceae: 0.3,
  lauraceae: 0.3,
  moraceae: 0.3,
  arecaceae: 0.3,
  musaceae: 0.4,
  strelitziaceae: 0.4,
  cycadaceae: 0.3,
  cyatheaceae: 0.5,
};

const clamp = (k: keyof EnvResponse, x: number) => Math.min(RESPONSE_RANGES[k][1], Math.max(RESPONSE_RANGES[k][0], x));
const round = (x: number) => Math.round(x * 100) / 100;

/** Worked out from the plant: its family (sun tracking) and the needs the classifier gives its form. */
export function derivedResponse(spec: PlantSpec): EnvResponse {
  const st = spec.parts.stem.shape;
  // wind: length over radius (a typical 0.6 m stem of 1.5 cm radius = 40); woody trees are stiffer
  let flex = 1 + 0.5 * Math.log2(st.length / Math.max(0.004, st.thickness) / 40);
  if (spec.architecture.mode === "tree") flex -= 0.4;
  const matches = classify(shapesOf(spec));
  const turn = SUN_TRACKING[matches[0].cls.id] ?? 0.8;
  // sun and water: the classifier's min · optimum · max (taxonomy.ts needsOf: a cactus wants sun 85 / water 20, a
  // fern sun 30 / water 75); the range is half the min – max span
  const needs = needsOf(spec, matches);
  return {
    flex: round(clamp("flex", flex)),
    turn: round(clamp("turn", turn)),
    sunOpt: Math.round(clamp("sunOpt", needs.sun[1])),
    sunRange: Math.round(clamp("sunRange", (needs.sun[2] - needs.sun[0]) / 2)),
    waterOpt: Math.round(clamp("waterOpt", needs.water[1])),
    waterRange: Math.round(clamp("waterRange", (needs.water[2] - needs.water[0]) / 2)),
  };
}

/** The response saved with the plant. Values an older save lacks (or saved under the old multiplier keys) are
 *  worked out from the form. */
export function responseOf(spec: PlantSpec): EnvResponse {
  const own = (spec.response ?? {}) as Partial<EnvResponse>;
  if (KEYS.every((k) => typeof own[k] === "number")) return own as EnvResponse;
  const d = derivedResponse(spec);
  for (const k of KEYS) if (typeof own[k] === "number") d[k] = own[k] as number;
  return d;
}

/** The plant with its full response saved (new flowers, family presets, old saves): from then on the response
 *  stays as it is while the form is edited. */
export function withResponse(spec: PlantSpec): PlantSpec {
  return { ...spec, response: responseOf(spec) };
}

/** How well a level suits the plant: 1 at its optimum, falling off as a bell beyond its range. */
export const suitOf = (v: number, opt: number, range: number) => Math.exp(-(((v - opt) / Math.max(4, range)) ** 2) / 2);

/** A few words for Construct, e.g. "Flexible · Sun-loving · Thirsty". */
export function responseWords(r: EnvResponse): string[] {
  const w: string[] = [];
  if (r.sunOpt >= 70) w.push("Sun-loving");
  else if (r.sunOpt <= 38) w.push("Shade-loving");
  if (r.waterOpt >= 68) w.push("Thirsty");
  else if (r.waterOpt <= 35) w.push("Drought-hardy");
  if (r.flex >= 1.3) w.push("Flexible");
  else if (r.flex <= 0.7) w.push("Sturdy");
  if (r.turn >= 1.3) w.push("Sun-tracking");
  return w.length ? w.slice(0, 3) : ["Easygoing"];
}
