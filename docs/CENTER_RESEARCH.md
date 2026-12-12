# Flower center 花心 — research (2026-12-12)

Owner: "the stamens are too uniform, I want more forms. Can the current system make more? If not, is this plan
useful?" (a plan with eight structures, six form families A–F, four dimensions, growth stages; four reference
photos: clematis crown, glass-droplet fountain with a spiral tendril, velvet brush in a cup, pendant teardrop dome).

## 1. What the center is today

`plant/center.ts`, `CenterSpec { type, size, height, density, color }`, three types:

| type | geometry |
|---|---|
| disc | half-sphere dome + beads in a golden-angle spiral |
| column | cone + beads spiralling up it |
| stamens | straight rods from a small base, a bead on each tip, one rod + bead pistil in the middle |

Every stamen is a straight 6-sided rod and every tip the same 8×6 sphere, all on one golden-angle spiral, leaning
out by one rule. That is why every center looks alike: there is no curve, no tip shape, no arrangement choice, no
randomness, no growth. **The current parameters cannot make the reference photos** — not by tuning.

## 2. What the engine already has (so the plan is cheap to build)

| need | already in the project |
|---|---|
| hundreds of small parts in one draw | `stamp()` in center.ts (one geometry per color, few ms to rebuild) |
| curved tubes | the stem / vine tube builders (rings along a path) |
| droplet, teardrop, gourd, bell, capsule tips | `LatheGeometry` profiles as in fruit.ts / bud.ts (`drawn` radius profiles) |
| glass / pearl / translucent / iridescent | part materials + Styling; **Mix by "along"** can put material B on the tips only |
| per-copy growth | heads already carry `aBloom` (assemble.ts), like petals |
| per-copy seed, per-vertex bend in the shader | the blade-form approach (scene/bladeForm.ts) |
| fused shapes (column, cup, tube) | lathe membranes; SDF melt (plant/fused.ts) for orchid-like columns |
| far away | garden LOD now decimates heavy centers (plant/decimate.ts) |

So nothing in the plan needs a new rendering technique. It needs a new **generator** for the center.

## 3. Verdict on the pasted plan

Useful, and mostly right. Notes, part by part:

- **01 structure table (receptacle / filament / anther / style / stigma / ovary / corona / nectary)** — correct
  botany and the right decomposition: every center = a receptacle body + rings of filament-like organs, each with
  a path and a tip. Ovary and nectary are small; fold them into the receptacle shape.
- **02 A–F families** — good as a reference library. Almost every entry is a combination of four things the
  generator needs anyway: *where* organs stand (arrangement), *how* each runs (path), *what* sits at the end (tip),
  *what* the middle is (body). Exceptions: **Reticulate** (branches joining up) and true **Bladder** translucency
  inside translucency — skip or fake. **Branched** is fine with a small recursive builder (2–3 levels).
- **03 reading of the four photos** — right, and a good test set (section 5).
- **04 four dimensions** — the right idea, with one fix: *Structure* and *Distribution* overlap (Brush, Pendant,
  Fountain, Crown are arrangement + path presets, not bodies). Better split: **Body** (what the middle is) and
  **Arrangement** (where filaments stand) separate, and let the presets set both.
- **05 six visible controls** — agree; that matches the owner's rule of a simple Construct. But the default plant
  should not need them at all: like the natural petal form, each **plant family gets an automatic center**
  (lily: 6 long recurved anthers on a ring + long style; rose: dense short cluster; asteraceae: phyllotaxis disc;
  passiflora-like: crown of rings; orchid: fused column; clematis: crown; mimosa-like: puff).
- **06 growth** — yes, and it is cheap: filaments folded in the bud, extending and spreading with the head's
  `aBloom`, tips swelling last. Done in the vertex shader per filament (needs a per-filament `aAlong` 0 → 1 and a
  per-filament seed in the stamped geometry). Care affecting length / spread / density fits the Care system.
- **07 search list** — good; these are the photos to calibrate against (clay check, as for the petals).

## 4. Proposed design

`CenterSpec` keeps `size, height, density, color` and gains (old `type` maps onto presets, saves keep working):

| control | values |
|---|---|
| **Body** 花托 | none · flat disc · dome · cone · column · cup (corona) · tube (hibiscus) · spadix |
| **Arrangement** 排列 | ring · concentric rings · phyllotaxis · sphere · dome · cone · helical · one-sided · clusters · pendant |
| **Filament** 花丝 | straight · curved · recurved · hooked · drooping · twisted · coiled · plumose · branched |
| **Tip** 末端 | none · bead · oval · droplet · teardrop · capsule · needle · bilobed · bell · disc · bud |
| Density · Length · Spread | as now (density, height) + spread |
| Advanced | thickness, curvature, twist, tip size, layers (inner ring of different organs, e.g. style + stigma), irregularity, branching |

Built as: body (lathe) → for each layer, positions from the arrangement → a path per filament (a few curve
functions with a per-filament seed: length, curl, lean vary) → a tube along it (6 sides × 6–10 segments) → the tip
lathe oriented along the path's end. Every vertex carries `aAlong` (0 base → 1 tip of its filament) and a filament
seed, so the shader can sway, grow and the Mix "along" can make tips glass.

Cost: 400 filaments × ~120 triangles ≈ 50 k triangles per head up close; the garden LOD already reduces heavy heads
far away.

## 5. The four photos as recipes

(Owner, 2026-12-12: these are references for what the parts must be able to do, not presets — the center is
built from its parts, by the family defaults or by the user.)

| photo | body | arrangement | filament | tip | material |
|---|---|---|---|---|---|
| 1 clematis | dark dome | concentric, 2 rings | curved up and out | needle / small oval, darker | matte, tips purple |
| 2 glass droplets | none, a stalk | fountain (tiered) | recurved | droplet, large | glass tips (Mix along), pale filaments; the spiral tendril is a separate coiled organ |
| 3 velvet brush | cup (the petals) | dense clusters | wispy, very thin | needle | velvet, tips red |
| 4 pendant pearls | small dome | pendant dome | drooping, long hair | teardrop + long thread | pearl |

## 6. Suggested order

1. Generator with Body / Arrangement / Filament / Tip, per-filament `aAlong` + seed, family defaults (no UI yet);
   check in clay against the four photos.
2. Growth with `aBloom` (folded → extending → spreading → tips swell) and per-filament sway.
3. Construct controls: the six visible ones + Advanced; Mix "along" preset for tip materials.
4. Branched / plumose / coiled extras and Care influence.
