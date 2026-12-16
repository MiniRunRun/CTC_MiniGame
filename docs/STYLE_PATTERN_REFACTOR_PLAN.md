# Style & Pattern refactor: analysis and plan (2026-12-15)

Owner's brief: rebuild the Material Lab's Style and Pattern systems so players can combine **Material + Pattern
Layers + Effects** into new looks, turn the existing Styles into editable **Recipes**, keep A/B + Mask, add
independent Pattern Layers (stack, order, opacity, blend, own settings). **Visual parity is the top priority**: no
simplified stand-ins, every original shader, setting, default, color math, light, transparency, animation and draw
order kept; a Style that can't be rebuilt exactly from parts keeps its own algorithm with its inner settings opened
up. Baseline images before any change; no old code removed before it is proven equal. Effects that are off cost
nothing; no extra plant mesh or render pass per Pattern Layer.

**Status:** owner's answers to §5: all as recommended (DECISIONS.md, 2026-12-15). **Phase 0 done** (see §3 below):
`tools/visual/` harness and 185 baseline pictures; a check against them repeats exactly (0 px, same shader text).
Not yet in the baseline: a whole plant (the cases use the Lab's four specimens, which run the same part-material
pipeline). **Phase 1 done** (Recipe panel in the Lab, recipe/recipe.ts; check 0 px). **Phase 2 done** (all style settings already editable; their Random ranges and choices completed; check 0 px). **Phase 3 done** (Pattern Layers: scene/patternLayers.ts, Lab Recipe → Layers; parity 0 px; layer pictures for the owner's review in tools/visual/baseline/layers-*). **Phase 4 done** (layers over the six algorithms' finished color; parity 0 px). Random already builds looks from textures (owner, see DECISIONS). **Phase 7 done** (only code this work left unused; no shader or style removed). Phases 5 (looks as Effects: done in the Lab Build panel; elsewhere the Style picker stays) and 6 (Random: done as Build) are covered by the earlier steps.

---

## 1. What exists now (read from the code)

### 1.1 How a part's material is built (`scene/partMaterial.ts` `buildMaterial`)

Layer A and layer B (Mix) both go through `buildMaterial`. B is a **second draw of the same mesh** (`pm.mix`,
`mix.ts`: drawn after A, depth ≤, polygon offset, the mask at the very end of B's fragment shader). Dream and Aura
also draw a **halo shell** (`pm.halo`, a second, enlarged mesh). These already exist and stay as they are.

### 1.2 The 16 Styles: four render mechanisms

| Mechanism | Styles | How it draws | Shared code |
|---|---|---|---|
| **A. Lit PBR** (three.js `MeshStandardMaterial` / `MeshPhysicalMaterial` + `onBeforeCompile` patches) | `natural` | Part color (`partColor.ts`), Pattern (`surface.ts` + `texture.ts`), Field (`field.ts`), Texture relief (`surfaceTexture.ts`), Wear, Leaf / Petal look, Edge, Color adjust, Light map, Metal / Glass / Iridescence / Sheen, Translucency, global Drawing | `patchShader` stack, `glsl.ts` |
| **A + final redraw** (the same Natural material, then `applyLook` rewrites the final color; pixel and ps1 also snap vertices) | `halftone` `dither` `paint` `ink` `toon` `pixel` `ps1` `airbrush` | Everything in A, then a look pass at the end of the same fragment shader (`look.ts`). Halftone, dither, pixel, ps1 and airbrush lines are in **screen pixels** (`gl_FragCoord`) | `look.ts`, `HASH`, `NOISE` |
| **B. Matcap** (`MeshMatcapMaterial` + a painted canvas ball) | `pearl` | Light is painted (shadow → body → glow → highlight → rim) into a shared matcap texture (`matcap.ts`); Pattern Field and Texture patch on it since today | `matcap.ts`, `patchShader` |
| **C. Own `ShaderMaterial`** (own vertex + fragment shader, own light model, unlit or stylized) | `dream` `frost` `heat` `aura` `glitch` `hydra` | Each is a complete shader of its own: Dream = ramp by `partRaw` + flow + ping-pong + rgb fringe (+ halo mesh); Frost = ramp + **screen** grain + edge fade + flecks / stripes stretch; Heat = facing/light heat + warped fBm → looping palette texture + rings + core; Aura = facing glow ramp + noise patches + levels + dark strokes (+ halo mesh); Glitch = posterized light + stripes / bands / accents (on the surface since today); Hydra = the Hydra chain (warp → repeat → cut → drag → blocks → posterize → palette) in surface coordinates | `glsl.ts` pieces (`ALONG`, `PART_COLOR`, `HASH`, `NOISE`, `SOFT_*`, `PATTERN` in Hydra); no shared light model |

So: **9 styles (Natural + 8 looks) already ARE "Material + Effect"** in code: the 8 looks are one patch on top of
the Natural material. **Pearl** is its own light model, but shares the patch system, so layers can go on it. **The 6
in group C are independent algorithms**: each has its own light model, color math and timing; none can be rebuilt
exactly from Natural + patterns + effects.

### 1.3 The 54 Patterns: one engine, three generator families

`texture.ts` is already the single pattern engine (`textureSetup(prefix, …)`), used by **Pattern** (`Sp`, Natural),
**Input** (`Ti`, any style) and **Mask** (`Mx`, layer B). It gives one value 0–1 (and for TSL textures a color) per
pixel, with shared Scale, Flow, Sharp, Bleed, Density, Map (solid / surface). Prefixes let several sit in one shader.

| Family | Count | Patterns | Algorithm |
|---|---|---|---|
| Basic 3D (`glsl.ts` `patternAt`) | 6 | noise, cells, spots, scales, cracks, hammered | fBm (`sfFbm`) and Worley F1/F2 (`c.x`, `c.y`), smooth F1 for hammered |
| Surface (`glsl.ts` `surfPattern`) | 6 | stripes, bands, dots, triangles, zigzag, checker | cos / grid formulas in (across, along), whole repeats round a part |
| TSL Textures (`tslTextures.ts` `BODY`) | 42 | marble … photosphere | Each its own body. Shared helpers: Perlin `txNoise` (3D, 2D, vec3), `txFractal`, Worley `txWorley` / `txVoronoi`, `txCell`, `txVnoise`, HSL helpers |

TSL bodies by what they are built on (not mergeable code, only the same building blocks):
- **Perlin noise / fBm**: marble, wood, brain, camouflage, clouds, concrete, crumpled, dalmatian, entangled, fordite,
  isolayers, isolines, karst, neon, perlin, processedWood, protozoa, rust, satin, static, tiger, drops, watermelon,
  waves, stars, gasGiant, photosphere (rotation chain).
- **Worley / Voronoi**: caustics, circleDecor, veins, paving, clay, eggs, smoke (fBm-warped Voronoi).
- **Own cell search**: cork, voronoi.
- **Sphere / angle geometry**: circles, grid, halftone, polka, zebra (directions on the unit sphere: these only read
  right on round parts).
- **Grid + fBm**: bricks.

The owner's brief says 55 patterns: the code has **54** (+ "none"). The Field (`field.ts`, 4 generators noise / wave /
cells / veins with warp, layers, coverage, steps) is a **second, separate pattern engine** used by Styling (#pattern);
it is not one of the 54.

Look-alike families found by eye earlier today (patternRanges.ts FAMILIES) are a **Random / UI grouping only**: each
pattern keeps its own body, so nothing changes visually.

### 1.4 Things that make parity testing hard (must be fixed in the test, not the code)

- **Screen-space** parts (halftone, dither, pixel, ps1, airbrush lines, Frost grain, drawn looks): depend on canvas
  size and device pixel ratio → baseline at a fixed size and DPR 1.
- **Time**: `tickMaterials(t)` drives flow, pattern motion, Glitch / Dither re-rolls, Hydra fps; `alive.ts` adds slight
  motion → fixed `t` values, alive off.
- **Random**: shaders use hashes of position (deterministic). Randomness lives only in the Random buttons → baseline
  uses fixed recipe JSON, never a Random click.
- **Matcap canvas** is painted on a 2D canvas (font / AA differences small but possible) → per-pixel tolerance.
- **Already changed today, not committed**: Glitch moved from screen to surface coordinates (owner's request) and the
  Random now recolors styles. Choose which state is the baseline (see §5, question 1).

---

## 2. Target model

```
Recipe  =  Material (shading model + its own settings)
        +  Pattern Layers [0..4]   (each: source pattern + its settings, channel, blend, opacity, order)
        +  Effects [...]           (final-color passes inside the same shader: the 8 looks, Edge, Color adjust,
                                     Light map, Wear, Drawing)
        +  Mix (layer B: another Recipe, Mask, blend)      ← unchanged
```

**Materials (shading models)**: `natural` (PBR, with Metal / Glass / Iridescence / Sheen / Translucency), `pearl`
(matcap), and the six independent ones kept whole: `dream`, `frost`, `heat`, `aura`, `glitch`, `hydra`, each with every
inner setting opened in the Lab (today several are fixed: e.g. Glitch colors, Hydra source / repeat / cells / steps /
blocks / palette / dither / stripes, Frost pattern type / span, Dream halo color, Heat palette / cycle).

**Styles become Recipes** (read-time mapping, no data migration):

| Old style | Recipe | Exact? |
|---|---|---|
| natural | Natural | same code |
| halftone, dither, paint, ink, toon, pixel, ps1, airbrush | Natural + Effect "look: X" | same code: `applyLook` is already a patch on the Natural material |
| pearl | Pearl | same code |
| dream, frost, heat, aura, glitch, hydra | that Material alone | same code (kept whole, settings opened) |

So every old style is reproduced by **the same shader code it uses today**. Nothing is rebuilt from approximations.
Old saves keep `material.type`; the Recipe view is derived from it, and writing a Recipe back writes the same fields.

**Pattern Layers** (new, no extra mesh, no extra pass):
- Each layer is one more `textureSetup` with its own prefix (`L0` … `L3`) inside the **same fragment shader**, exactly
  as Pattern (`Sp`) and Input (`Ti`) already share one shader today. Same 54 patterns, same bodies, same settings.
- Per layer: pattern + its settings, **channel** (color, relief, holes, glow, gloss / metal, see-through), **blend**
  (normal, multiply, add, screen, overlay), **opacity**, **order** (array order = applied order), on / off.
- The current Pattern (`material.pattern`, prefix `Sp`) stays exactly as it is and shows as the bottom layer in the
  Lab; new layers come after it. Its code path is untouched, so old flowers render the same.
- Cost: code for a layer is only compiled when the layer exists (`#define` per layer, layer count in the program key);
  every number is a uniform (PERFORMANCE_RULES 1); changing a layer's pattern type compiles a program, as choosing a
  pattern does today. A cap of 4 layers. Garden (`lite`) follows the same rule as Pattern today.
- Where they go: Natural / looks / Pearl through `patchShader` at the same point as the Pattern; the six own-shader
  materials get one **color hook** at the end of their fragment shader (the same kind of hook `mix.ts` uses for the
  mask), color channel only (they have no PBR inputs for relief / gloss). With no layers the hook is not inserted at
  all, so their programs are byte-identical to today.

**Effects**: the 8 looks become selectable on Natural (and Pearl only where the look code supports a matcap base;
otherwise disabled, not approximated). Edge, Color adjust, Light map, Wear, Drawing are already independent patches;
they are listed as Effects with their existing settings. Order is today's fixed patch order (changing it would change
pixels), so Effects are on / off + settings, not reorderable.

---

## 3. Visual regression first (Phase 0, before any renderer change)

**Built:** `tools/visual/render.html` + `render.ts` (the page) and `run.mjs` (the runner).
`node tools/visual/run.mjs baseline` writes `tools/visual/baseline/<case>.png` + `programs.json` (hash of every
compiled vertex + fragment program per case); `node tools/visual/run.mjs check [prefix]` redraws and fails on any
pixel (`VISUAL_TOL`, default 0) or shader-text difference, writing the picture and a red difference map to
`tools/visual/out/`. 185 cases, 256 × 256, about 1.5 min, 4.3 MB: 16 styles × (default, set, moving at t = 1.7,
with layer B), 4 blends × 2 masks, 54 patterns × (Pattern, Mask), 4 Field types + Field on Pearl.

Planned in this section (kept for reference):

A headless test (like the scratch renders used today, made permanent under `tools/visual/`):
- Fixed: canvas 512 × 512, DPR 1, the Lab tray geometry (petal, leaf, ball, bud) **and** one plant preset, the Lab
  camera and lights, background, `alive` off, `t` ∈ {0, 1.7} with Animation → Pattern on and off.
- Cases: 16 styles × (default, 2 fixed setting sets) × (B off, B on with 2 masks and each blend); 54 patterns ×
  (Pattern on Natural, Mask, Input); Pearl / Glitch colors; Field. Fixed recipe JSON per case, no Random.
- Output: PNG per case into `tools/visual/baseline/` (committed with the owner's OK), plus the shader program count and
  a frame time per case.
- Compare: per-pixel difference; **0 allowed** where the shader text is unchanged (GPU determinism on the same
  machine), a small threshold only where noted (matcap canvas). Any diff fails the phase.
- Also checks the "off costs nothing" rule: with no layers / effects the program text and count must equal the
  baseline's.

## 4. Phases (each ends with the regression run at zero diff; old code removed only after that and the owner's OK)

0. **Baseline harness** and images (no renderer change).
1. **Recipe view in the Lab**: Material / Effects / Layers panels that read and write today's fields (`type`, `look`,
   `pattern`, …). No shader change → diff must be 0.
2. **Open the inner settings** of the six independent materials and Pearl in the Lab (they already exist in the specs;
   only UI and Random ranges). No shader change → diff 0.
3. **Pattern Layers engine** on Natural / looks / Pearl (prefixes `L0`–`L3`). With no layers: program text identical →
   diff 0. With layers: new images, owner reviews.
4. **Color hook** for dream / frost / heat / aura / glitch / hydra. With no layers: not inserted → diff 0.
5. **Effects on Natural as a choice** (looks selectable as Effect instead of as a Style); old `type: "toon"` etc. still
   load and draw through the same code → diff 0.
6. Random / Wild / ranges updated for layers and effects (patternRanges.ts).
7. Clean-up only of code proven unused, after a zero-diff run and the owner's word. Expected: none of the style
   shaders is removed; only duplicated UI paths.

## 5. Decisions needed from the owner

1. **Baseline**: the pushed site (`159338c`) or the current working copy (includes today's Glitch-on-surface and the
   Random's style colors)? Recommended: current working copy, since those were the owner's own requests.
2. **55 vs 54**: the code has 54 patterns + none (+ the separate Field). Is the Field meant to be one of the Pattern
   Layer sources too? (Recommended: yes, as one more source, its code unchanged.)
3. **Layer count cap**: 4 recommended (each layer is more work per pixel on every part that uses it).
4. **Effects on the six independent materials**: the looks are written for the PBR result; on Dream / Heat / … they
   would need new code, not the original. Recommended: not offered there (no approximations).
5. **Baseline images in the repo** (`tools/visual/baseline/`, a few MB): OK to commit?
