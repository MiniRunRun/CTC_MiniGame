# Performance audit — 2026-12-12

> **Rolled back 2026-12-12:** level of detail, shared materials with per-plant wind, adaptive pixel ratio, lighter shadows and memoized views described below are no longer in the code (flicker, plants changing on zoom). See docs/DECISIONS.md. Staggered Grow looks and the packed attributes stay.

How it was measured: `src/dev/perfProbe.ts` (dev only) in a background test tab, at 1280×800. The frames are
driven by hand (R3F `advance()` plus a 1-pixel `readPixels`, so the GPU work counts), because a hidden tab throttles
rAF. The owner's saved garden (108 plants, 47 vines, 23 props, 4 topiaries) is the full case. The N-plant cases are a
proportional slice of it, vines included, kept in memory only. "Before" means every switch in `src/scene/perfFlags.ts`
is off; "after" means they are on (the default), each run on a freshly loaded page. DPR is held at 1.5 in both, so
the adaptive DPR is not part of these numbers.

## What was wrong

1. **Plants of a kind did not share materials.** The shared-material key held the plant's whole motion, including
   its own painted wind amount and direction. Every plant therefore got its own materials and its own garden batch:
   747 batches over 329 geometries, median 5 copies each, 1 618 draw calls.
2. **Each vine built its own meshes.** A vine keeps its own saved copy of its design (same content, new objects), so
   the geometry and material caches, which are keyed by object, never matched. The garden held 338 geometries with
   only 76 different shapes.
3. **React re-rendered the plants on every garden step.** `PlantView` and `Vine` were not memoized; `Vines` re-renders
   every day; once a plant holds its final state, it is a new object every step, which gave it a new `organ` rule and
   re-rendered its whole plant. Over 10 Grow steps that was 17 220 part re-renders, about 210 ms of React work per step.
4. **The shadow pass cost about 6 ms**, about 5 ms of it from the shadows of tiny parts (centers, buds, fruit).
5. **DPR 1.5 → 1** saves about 3.4 ms on the full garden.

What was checked and is fine: geometries are shared through `sharedGeos`, and the blade, center and bud levels of
detail by screen size already exist (gardenBatch.ts). The driver fast path (growth without React) works: it failed
14 times in 10 steps. Shader programs stay at about 130. The 212 per-plant glow circles are skipped by three.js while
hidden.

## What changed (perfFlags.ts, no UI)

| Switch | Change |
|---|---|
| shareMaterials | The plant's wind travels in the batch's plant row (texel 5), not in a uniform, and the material key keeps only "wind on/off". Garden parts are deduplicated by content (the last 64 designs are kept). |
| memoViews | `memo(PlantView)`, `memo(Vine)`; the `organ` rule depends on the plant's id, luck and care, not on the plant object. |
| lightShadows | Receptacle, center, bud, fruit, husk, seed and cotyledon cast no shadow in the garden. |
| adaptiveDpr | `AdaptiveDpr` on the Garden, Construct row and editor canvases. It averages the frame time over 45 frames: above 22 ms it steps the DPR down by 0.25 (never below 1); below 13 ms it steps back up to the cap. |
| previewDetail | Reserved: the Construct row runs at about 105 FPS already, so the side flowers were not simplified. |

## Before / after (frame = CPU + GPU per frame, ms)

| Case | Frame before | Frame after | Calls before | Calls after | Tris (M) | Materials | GPU textures | JS heap (MB) |
|---|---|---|---|---|---|---|---|---|
| 1 plant | 8.5 | 9.6 | 87 | 82 | 0.62 → 0.62 | 62 → 67 | 22 → 27 | — |
| 10 | 14.4 | 13.1 | 207 | 110 | 2.23 → 2.20 | 134 → 91 | 82 → 39 | — |
| 30 | 23.7 | 19.8 | 455 | 222 | 3.44 → 3.26 | 292 → 179 | 199 → 100 | — |
| 50 | 29.0 | 24.0 | 873 | 359 | 3.94 → 3.68 | 563 → 303 | 433 → 187 | — |
| 100 | 26.9 | 19.6 | 1 298 | 474 | 4.62 → 4.26 | 889 → 438 | 674 → 237 | — |
| Full garden | 35.4 (28 FPS) | 25.7 (39 FPS) | 1 618 | 555 | 5.29 → 4.78 | 1 161 → 561 | 857 → 272 | 749 → 329 |

| Grow (10 steps) | Before | After |
|---|---|---|
| Time per step | 216 ms | 86 ms |
| Part re-renders | 17 220 | 2 900–5 100 |
| PlantView renders | 1 210 | 130–230 |

The 1-plant difference is within run-to-run noise (±1.5 ms). Gallery (about 105 FPS, 48 calls) and the editor
(about 59 FPS) were not re-measured; they only gained the adaptive DPR.

## Round 2 — near blades (same day)

The "1.55M near-blade triangles" were not near blades: of the heaviest blade batches, none were at the near level.
They were all at **mid**, where a heart leaf still had 580 of its 768 triangles, because mid detail was 0.45
against the garden's own 0.5. Mid detail went down to 0.3 (`LOD_DETAIL`, Plant.tsx), so a heart leaf now has about
230 triangles; at that distance mid and near look the same.

| Full garden (DPR 1.5) | Before | After |
|---|---|---|
| Blade batch triangles | 2.39 M | 1.84 M |
| All triangles (shadow pass included) | 4.93 M | 3.84 M |
| Frame | 19.8 ms | 20.5 ms (no change; noise is about ±1 ms) |

What actually bounds the frame on this Mac (Apple GPU), measured by hiding things:
- Triangles barely matter: drawing all 688 mid slices at the near level (+2.5M triangles) changed render time by
  less than 0.5 ms. The cut above helps weaker GPUs and the shadow pass, not this machine.
- Plant batches (201 meshes) ≈ 8 ms; everything else ≈ 8 ms; an empty frame ≈ 2 ms; CPU submit ≈ 4 ms.
- **Grass** (`Grass.tsx`, about 12 000 transparent, double-sided blades on a clearcoat physical material) ≈ 4.5 ms
  on its own, almost all of it pixel cost (about 1.1 ms at a tiny resolution). A single pass would save about 0.9 ms
  but makes the grass visibly paler (the back faces add depth); no clearcoat would save about 0.6 ms but loses its
  gloss. Neither was done: both change the look.
- The other heavy items: 194 stem meshes ≈ 2 ms, 5 ground planes ≈ 1.7 ms, 11 icosahedron props ≈ 1.1 ms.

### Grass, tried and dropped

Distance thinning was tried: past 6 m from the camera, only a share of the blades is drawn, falling with the square
of the distance (at least 40 %), and those are widened by the same factor. It saved about 0.7 ms of the grass's
3.4 ms. Widening keeps the same covered pixel area, and covered area is what the grass costs. The thinned lawn looked
visibly coarser (wider, sparser blades), so it was removed. The grass's cost is its look (dense, see-through,
double-sided, glossy). A real cut means a different look, which is the owner's call: a single pass, no clearcoat,
fewer blades, or opaque blades.

## Round 3 — owner's system-level list, checked (same day)

Grow measured at its real pace (30 days in 150 frames, full garden): **ecology simulation 2.1 ms a frame**
(p95 3.6), React 20.3 ms on average (median 5.8, **p95 114 ms**), render and growth 19.5 ms. The simulation is cheap,
and fates are already settled when Grow starts (startGrowth); the stutter comes from React spikes once per whole
day. Each whole day the neighbour maps (shade, water sharing, crowding; gardenStore `shadeMap`, `waterTakenMap`,
`crowdMap`) are recomputed; as plants grow, some plants' rounded values change, and their looks are rebuilt, all in
one frame. Spikes do not depend on vines or shapes (removing them changed nothing); 7 of 23 coincide with a seed
coming up.

| Suggestion | Verdict |
|---|---|
| Grow: precompute, then play | Fates are already precomputed; the simulation is 2 ms. The real cost is the daily look rebuilds → spread them over frames (next step). |
| Ecology at 5–10 Hz | Not worth it: 2 ms a frame, and growth would step visibly. |
| Freeze mature plants | Mostly done (driver fast path, memo views, holdFinal). |
| Brushes only touch plants under them | Already so (gardenStore `careUnder`). |
| Construct: low detail while dragging a slider | Not measured yet; plausible. |
| Gallery as still images | Not needed: the row runs at ~105 FPS; tiles already use baked thumbnails (Thumbs.tsx). |
| Pause hidden canvases | Already so: one screen is mounted at a time (PlayApp.tsx). |
| Fixed seed, cached structure | Already so (genesOf(id), sharedGeos). |
| Shared petal/leaf geometry, shader bending, batched stamens | Already so (sharedGeos, garden batches, unfold/pose/bloom in the shader). |
| Buds reuse closed petals | No: the sculpted bud forms are the owner's own brief (2026-12-12). |
| Stems by curvature | Low value here (triangles aren't the bottleneck); merging the 194 stem draw calls would be the better step. |
| Grass as a far-off ground texture | Tried as distance thinning: looked coarser (round 2). |
| Rocks sharing models | Small (11 props ≈ 1.1 ms). |
| Roots kept as data only | Already so: roots are not drawn (layout.ts). |
| Glass, iridescence | Not in the current garden (0 transmission, 0 iridescence materials). |
| Bloom / post effects | None in the garden (Effects only in the Builder and Lab). |
| One wind time | Already so (one garden clock, wind per plant in the batch row). |
| Contact shadows | Different look; small parts already cast none. |
| Noise baked to textures | Not measured; worth checking per look. |
| Weather sim, particles, per-part post, per-plant lights | Not present. |

## Round 4 — P0 fixes (same day)

- Shader attributes: copies now carry `cpAnchor` (anchor + tint) and `iCp` (four states) on every path
  (scene/copyState.ts). The highest garden program is 13 of 16 slots (was 15; growing copies could reach 18).
  instanceColor is gone from plant parts.
- Grow stutter: conditions are staggered (GardenView `useStaggered`, LOOK_QUEUE, 4 ms a frame;
  `PERF.staggerLooks`). Full garden restarted, 30 days in 150 frames, 1.5 DPR:

| | off | on |
|---|---|---|
| frame mean (ms) | 65.7 | 43.5 |
| frame median | 56.4 | 41.5 |
| frame p95 | 123.4 | 65.6 |
| render + useFrame p95 | 105.8 | 47.8 |
| frames > 50 ms | 91 / 150 | 28 / 150 |

- What is left: the first two frames of a Grow (every plant takes its fate and re-renders, ~150–270 ms).

## Not done (follow-ups)

- Stems: measured 2026-12-12, hiding all 104 stem meshes (89 calls) saves 0.4 ms of 21.1; not worth batching now.

- Normal-map baking for fine wrinkles and veins: blades are already 200 or fewer triangles a copy in the garden, and
  the near-detail blades (1.55M triangles in 26 batches) are the next target.
- Per-batch frustum culling: batches span the whole bed, so it needs per-region batches.
- On-demand rendering: the garden animates wind all the time, so it would only help a paused editor.
- The Construct row's side flowers at lower detail.
