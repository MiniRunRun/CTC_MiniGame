// Root range and reproduction (Ecosystem design §2 biological genes, 2026-12-10). Both come from the plant's form:
// the family the classifier gives it (taxonomy.ts) and its stem. The player designs the look; these follow.
//   - Root range: how far round its foot a plant finds water and nutrients (and drinks and feeds from).
//   - Reproduction: how it spreads when it has flowered: wind-blown seed, dropped seed, offsets beside it, spores.
import type { PlantSpec } from "./spec";
import { shapesOf } from "./spec";
import { bigCrown, classify, type ClassId } from "./taxonomy";

/** Root spread by family, × (wide shallow cactus roots, fibrous grass mats, trees; small bulbs and epiphytes). */
const ROOT_FAMILY: Partial<Record<ClassId, number>> = {
  cactaceae: 1.5, poaceae: 1.3, cucurbitaceae: 1.3, lauraceae: 1.4, moraceae: 1.4, arecaceae: 1.3, rosaceae: 1.1,
  asteraceae: 1, lamiaceae: 1, solanaceae: 1, brassicaceae: 0.9, araceae: 0.8, asparagaceae: 0.8, crassulaceae: 0.7,
  ferns: 0.7, liliaceae: 0.6, orchidaceae: 0.5,
  musaceae: 1.2, strelitziaceae: 1, cycadaceae: 1.1, cyatheaceae: 0.9, // big foliage (2026-12-10)
};

export type SpreadMode = "wind" | "drop" | "offsets" | "spores";
export interface Spread {
  mode: SpreadMode;
  /** Seeds (or offsets) when it has flowered: min, max. */
  count: [number, number];
  /** How far they land, × the plant's spacing: near, far. */
  reach: [number, number];
  /** × the chance a seed comes up (sproutChance); offsets come up more often, dust seed and spores less. */
  sprout: number;
  /** Carried downwind (more with the garden's wind). */
  downwind: boolean;
  /** Only comes up on wet ground (spores). */
  wet: boolean;
}

const SPREAD: Record<SpreadMode, Spread> = {
  wind: { mode: "wind", count: [6, 10], reach: [1.5, 6], sprout: 0.8, downwind: true, wet: false },
  drop: { mode: "drop", count: [3, 6], reach: [0.6, 2.5], sprout: 1, downwind: false, wet: false },
  offsets: { mode: "offsets", count: [1, 3], reach: [0.7, 1.2], sprout: 1.6, downwind: false, wet: false },
  spores: { mode: "spores", count: [8, 12], reach: [2, 7], sprout: 0.7, downwind: true, wet: true },
};

/** How each family spreads: daisies and grasses on the wind, bulbs and succulents by offsets, ferns by spores,
 *  orchids by dust seed (far, seldom), the rest drop their seed or fruit nearby. */
const SPREAD_FAMILY: Partial<Record<ClassId, SpreadMode>> = {
  asteraceae: "wind", poaceae: "wind", orchidaceae: "wind",
  liliaceae: "offsets", asparagaceae: "offsets", araceae: "offsets", crassulaceae: "offsets", cactaceae: "offsets",
  ferns: "spores",
  // big foliage: banana and bird of paradise sucker from the base; tree ferns spread by spores; palms and cycads
  // drop their fruit / seed nearby (the default)
  musaceae: "offsets", strelitziaceae: "offsets", cyatheaceae: "spores",
};

export const SPREAD_WORDS: Record<SpreadMode, string> = {
  wind: "Wind-blown seed",
  drop: "Seed drops nearby",
  offsets: "Offsets beside it",
  spores: "Spores, on wet ground",
};

const cache = new WeakMap<PlantSpec, { roots: number; spread: Spread }>();

function work(spec: PlantSpec) {
  let c = cache.get(spec);
  if (c) return c;
  const fam = classify(shapesOf(spec))[0].cls.id as ClassId;
  const st = spec.parts.stem.shape;
  // taller and thicker plants root wider (a 0.6 m stem ≈ 0.5 m), then the family's habit
  // big crown plants (palms, bananas) may reach past the old 1.3 m cap, by their crown's width; others are unchanged
  const crown = bigCrown(spec) ? spec.parts.leaves.shape.size : 0;
  const roots = Math.min(crown ? 1.8 : 1.3, Math.max(0.15, Math.max((0.2 + 0.45 * st.length + 4 * st.thickness) * (ROOT_FAMILY[fam] ?? 1), crown * 0.9)));
  let spread = SPREAD[SPREAD_FAMILY[fam] ?? "drop"];
  if (fam === "orchidaceae") spread = { ...spread, count: [10, 14], reach: [2, 7], sprout: 0.3 }; // dust seed
  // a tall plant sends its seed further (not offsets)
  if (spread.mode !== "offsets") {
    const k = Math.min(1.4, Math.max(0.8, 0.7 + st.length * 0.5));
    spread = { ...spread, reach: [spread.reach[0], spread.reach[1] * k] };
  }
  c = { roots: Math.round(roots * 100) / 100, spread };
  cache.set(spec, c);
  return c;
}

/** How far round its foot a full-grown plant's roots reach (m). */
export const rootsOf = (spec: PlantSpec): number => work(spec).roots;
/** How the plant spreads when it has flowered. */
export const spreadOf = (spec: PlantSpec): Spread => work(spec).spread;
