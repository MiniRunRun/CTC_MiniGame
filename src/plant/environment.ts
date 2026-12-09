// Environment 环境 (Digital Garden global settings): sun 阳光, irrigation 灌溉 and wind 风, each 0 – 100 on the same
// scales as a plant's needs (taxonomy.ts needsOf: sun / water min · optimum · max, wind tolerance). How well a plant
// fits the garden sets how long it lives: at its optimum it lives its family's full life (CLASS_TIMING), toward the
// ends of its range a little less, outside it much less, and far outside it dies young — before it can flower.
// So the same garden suits some families and starves others: a cactus thrives in strong sun with little water, a
// fern wilts there. Pure logic, no three.js.
import type { GrowthTiming } from "./spec";
import type { PlantNeeds, Range3 } from "./taxonomy";

export interface Environment {
  sun: number; // 0 – 100
  water: number; // irrigation 0 – 100
  wind: number; // 0 – 100
}

export const ENV_DEFAULT: Environment = { sun: 65, water: 50, wind: 30 };

/** 1 at the optimum, 0.8 at the min / max, falling to 0 at 30 beyond them. */
export function rangeFit(r: Range3, v: number): number {
  const [lo, opt, hi] = r;
  if (v >= lo && v <= opt) return 1 - 0.2 * ((opt - v) / Math.max(1, opt - lo));
  if (v > opt && v <= hi) return 1 - 0.2 * ((v - opt) / Math.max(1, hi - opt));
  const out = v < lo ? lo - v : v - hi;
  return 0.8 * Math.max(0, 1 - out / 30);
}

/** 1 up to the plant's wind tolerance, falling to 0 at 50 beyond it. */
export function windFit(tolerance: number, v: number): number {
  return v <= tolerance ? 1 : Math.max(0, 1 - (v - tolerance) / 50);
}

export interface Fit {
  /** Lifespan multiplier, 0.1 – 1. */
  life: number;
  sun: number;
  water: number;
  wind: number;
  /** What holds it back, short Chinese / English notes (empty when it is happy). */
  notes: string[];
}

export function fitOf(needs: PlantNeeds, env: Environment): Fit {
  const sun = rangeFit(needs.sun, env.sun);
  const water = rangeFit(needs.water, env.water);
  const wind = windFit(needs.wind, env.wind);
  const notes: string[] = [];
  if (sun < 0.8) notes.push(env.sun < needs.sun[0] ? "阳光不足 too dark" : "阳光太强 too sunny");
  if (water < 0.8) notes.push(env.water < needs.water[0] ? "缺水 too dry" : "水太多 too wet");
  if (wind < 0.8) notes.push("风太大 too windy");
  return { life: Math.max(0.1, sun * water * wind), sun, water, wind, notes };
}

/**
 * The family timing in this garden. Garden plants live longer (owner, 2026-12-09: "let them live longer"):
 *   - each flower stays open GARDEN_BLOOM× as long, and the life is lengthened by the same number of days, so the
 *     plant spends the extra time in flower;
 *   - the fit shortens the life more gently than before: 40 % of the life is kept whatever the garden, the other
 *     60 % scales with the fit (it used to be all of it, so a stressed plant could die at a tenth of its life);
 *   - the decline lasts GARDEN_DECLINE× as long, so yellowing, blowing, withering and dissolving can be seen.
 */
const GARDEN_BLOOM = 1.6;
const GARDEN_DECLINE = 1.3;
export function timingIn(t: GrowthTiming, fit: Fit): GrowthTiming {
  const bloom = t.bloom * GARDEN_BLOOM;
  const keep = 0.4 + 0.6 * fit.life;
  return { ...t, bloom, life: (t.life + bloom - t.bloom) * keep, decline: t.decline * GARDEN_DECLINE * (0.5 + 0.5 * fit.life) };
}
