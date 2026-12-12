// Garden detail caps (moved out of GardenView 2026-12-10, so vines use them too): plants in the garden are small on
// screen and copied many times, so their parts are built coarser than in the Builder.
import type { PlantSpec } from "../plant/spec";
import { PERF } from "../scene/perfFlags";

/** Fused parts melt on a grid of at most this (26 → 18, 2026-12-10, lag). */
const GARDEN_DETAIL = 18;
// One capped `parts` per kind (not per plant), so plants of a kind hand PlantView the same shape objects and can
// share their part geometry (scene/Plant.tsx shared geometry).
const cappedParts = new WeakMap<PlantSpec["parts"], PlantSpec["parts"]>();
// …and one per design, not per object: every vine keeps its own saved copy of its spec (equal content, new objects),
// so 47 vines built 47 sets of the same meshes and materials and none of them batched (audit 2026-12-12: 338 garden
// geometries, 76 different). Equal content now gets the same capped parts. A few dozen designs at most are kept.
const byContent = new Map<string, PlantSpec["parts"]>();
const KEEP_DESIGNS = 64;
export function gardenParts(parts: PlantSpec["parts"]): PlantSpec["parts"] {
  let out = cappedParts.get(parts);
  if (out) return out;
  if (!PERF.shareMaterials) {
    out = capParts(parts);
    cappedParts.set(parts, out);
    return out;
  }
  const key = JSON.stringify(parts);
  out = byContent.get(key);
  if (out) byContent.delete(key); // re-inserted below: most recently used last
  else out = capParts(parts);
  byContent.set(key, out);
  if (byContent.size > KEEP_DESIGNS) byContent.delete(byContent.keys().next().value!);
  cappedParts.set(parts, out);
  return out;
}
/** Garden blade mesh detail (rows and columns × this). */
const GARDEN_BLADE_DETAIL = 0.5;
/** Most triangles one Pieces part may have in the garden. */
const GARDEN_PIECE_TRIS = 2_000; // 40 000 → 2 000 (2026-12-10, lag): one part is copied hundreds of times
/** The same for a part placed many times on every plant (a leaf, petal, bud, center or fruit): 2 000 per copy made
 *  39 torus leaves on 44 plants a million triangles, drawn twice with shadows (2026-12-11, lag). At 200 a piece
 *  steps down to the coarser primitives (plant/build.ts template levels); a leaf is a few dozen pixels there. */
const GARDEN_COPY_TRIS = 200;
const COPIED = new Set(["leaves", "petals", "sepals", "center", "fruit"]);
function capParts(parts: PlantSpec["parts"]): PlantSpec["parts"] {
  let out = parts;
  for (const [k, ps] of Object.entries(parts) as [keyof PlantSpec["parts"], PlantSpec["parts"][keyof PlantSpec["parts"]]][]) {
    if (ps.build.mode === "fused" && ps.build.detail > GARDEN_DETAIL) {
      if (out === parts) out = { ...parts };
      (out as Record<string, unknown>)[k] = { ...ps, build: { ...ps.build, detail: GARDEN_DETAIL } };
    }
    // Pieces: a triangle budget per part, so a part of ~1 000 small spheres uses simpler spheres (plant/build.ts).
    if (ps.build.mode === "pieces") {
      if (out === parts) out = { ...parts };
      (out as Record<string, unknown>)[k] = { ...ps, build: { ...ps.build, budget: COPIED.has(k) ? GARDEN_COPY_TRIS : GARDEN_PIECE_TRIS } };
    }
  }
  // Blades (leaves, petals, sepals) at half the rows and columns: a quarter of the triangles. In the garden a leaf is
  // a few dozen pixels, and leaves were most of the GPU's work (owner, 2026-12-09, "cut GPU work first").
  for (const k of ["leaves", "petals", "sepals"] as const) {
    if (out === parts) out = { ...parts };
    const ps = out[k];
    (out as Record<string, unknown>)[k] = { ...ps, shape: { ...ps.shape, detail: GARDEN_BLADE_DETAIL } };
  }
  return out;
}
