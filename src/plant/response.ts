// How strongly each plant responds to the garden's environment (owner, 2026-12-10). The same sun, water and wind
// shape different plants differently. The values come from the plant's own form by default (a thin, long stem bends
// more in the wind…); the player may override any of them in Construct (spec.response), and the rest keep following
// the form. They only change how it looks; no plant dies of its environment.
import type { PlantSpec } from "./spec";
import { needsOf } from "./taxonomy";

export interface EnvResponse {
  /** Wind: how far it bends and sways, × (0.3 stiff – 1.8 very flexible). */
  flex: number;
  /** Sun: how it takes more / less light, × on the sun's effect (−0.6 shade-loving: less lush in full sun – 1.6
   *  sun-loving). 1 = as every plant before. */
  sun: number;
  /** Water: how much water changes it, × (0.4 drought-hardy – 1.6 thirsty). */
  water: number;
  /** Phototropism: how far it bends and turns its flowers to the sun, × (0.2 – 1.6). */
  turn: number;
}

export const RESPONSE_RANGES: Record<keyof EnvResponse, [number, number]> = {
  flex: [0.3, 1.8],
  sun: [-0.6, 1.6],
  water: [0.4, 1.6],
  turn: [0.2, 1.6],
};

const clamp = (k: keyof EnvResponse, x: number) => Math.min(RESPONSE_RANGES[k][1], Math.max(RESPONSE_RANGES[k][0], x));
const round = (x: number) => Math.round(x * 100) / 100;

/** From the form alone. */
export function derivedResponse(spec: PlantSpec): EnvResponse {
  const st = spec.parts.stem.shape, p = spec.parts.petals.shape;
  // wind: length over radius (a typical 0.6 m stem of 1.5 cm radius = 40); woody trees are stiffer
  let flex = 1 + 0.5 * Math.log2(st.length / Math.max(0.004, st.thickness) / 40);
  if (spec.architecture.mode === "tree") flex -= 0.4;
  // sun and water: the needs the classifier gives this form (taxonomy.ts needsOf: the closest real plant families,
  // nudged by leaf area, stem thickness, fleshy leaves…): a cactus wants sun 85 / water 20, a fern sun 30 / water 75.
  // Its optimum becomes how it takes more or less: sun 60 / water 50 = as before.
  const needs = needsOf(spec);
  const sun = 1 + (needs.sun[1] - 60) / 40;
  const water = 1 + (needs.water[1] - 50) / 40;
  // phototropism: open, facing flowers track the sun; nodding or closed ones less, no flowers a little
  let turn = 0.6;
  if (p.count > 0) {
    turn = p.spread > 100 ? 0.5 : 0.8 + 0.6 * Math.min(1, Math.max(0, (p.spread - 30) / 60));
    turn += Math.min(0.2, p.size);
  }
  return {
    flex: round(clamp("flex", flex)),
    sun: round(clamp("sun", sun)),
    water: round(clamp("water", water)),
    turn: round(clamp("turn", turn)),
  };
}

/** What the garden uses: the form's values with the player's overrides on top. */
export function responseOf(spec: PlantSpec): EnvResponse {
  return { ...derivedResponse(spec), ...(spec.response ?? {}) };
}

/** A few words for Construct, e.g. "Flexible · Sun-loving · Thirsty". */
export function responseWords(r: EnvResponse): string[] {
  const w: string[] = [];
  if (r.sun >= 1.3) w.push("Sun-loving");
  else if (r.sun <= 0.6) w.push("Shade-loving");
  if (r.water >= 1.25) w.push("Thirsty");
  else if (r.water <= 0.75) w.push("Drought-hardy");
  if (r.flex >= 1.3) w.push("Flexible");
  else if (r.flex <= 0.7) w.push("Sturdy");
  if (r.turn >= 1.35) w.push("Sun-tracking");
  return w.length ? w.slice(0, 3) : ["Easygoing"];
}
