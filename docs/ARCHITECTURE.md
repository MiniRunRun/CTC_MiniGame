# Architecture: Flower Building Tool

How the 3D flower builder works technically. **Status: milestones 1–4 done (see Build order).**
When code is written, keep this file matching the code.

## Tech stack

| Job | Library | Why |
|-----|---------|-----|
| Build tool | **Vite** + TypeScript | Fast dev server; outputs static files for GitHub Pages. |
| UI | **React** | Slider panel, drawing pad and later garden screens as components; works with React Three Fiber. |
| 3D | **three.js** via **React Three Fiber** + **drei** | Standard WebGL engine for the web; runs on GitHub Pages; drei gives camera controls and lighting. |
| State | **zustand** | One store holds the flower settings; the slider panel writes it and the 3D view reads it. |

Versions checked 2026-11-04: three 0.187, @react-three/fiber 9.8, drei 10.7, zustand 5.0, vite 8.3.

Alternatives considered: Babylon.js (fine, but R3F fits a React UI more simply); plain three.js + Tweakpane
(lighter, but custom panels and later game screens are easier in React).
**No node editor library** (React Flow, Rete, litegraph): the user decided players get a slider panel, not nodes.

## Screen layout

```
┌──────────────────────┬──────────────────────────────┐
│ Slider panel         │                              │
│ ▸ 01 Stem            │                              │
│ ▸ 02 Leaves  [draw]  │      3D preview (R3F)        │
│ ▸ 03 Petals  [draw]  │      orbit / zoom            │
│ ▸ 04 Center          │                              │
│ ▸ 05 Sepals & Buds   │                              │
│ ▸ 06 Architecture    │                              │
└──────────────────────┴──────────────────────────────┘
```
On phones, the 3D view sits on top and the panel scrolls below it.

## Data model (how the parts feed into the plant)

Not a UI: this is the internal pipeline. The user likes to picture it as a Blender-style node graph.
Each panel section edits one "spec" object; specs combine into the plant.

| Part | Inputs | Output |
|------|--------|--------|
| **Shape** (preset or drawn) | preset dropdown or drawing pad | `Outline2D` (list of 2D points) |
| **Stem** | sliders: shape, length, thickness, branching, direction | `StemSpec` |
| **Leaves** | `Outline2D`, sliders: number, size, arrangement, angle | `LeafSpec` |
| **Petals** | `Outline2D`, sliders: number, layers, curvature, spread | `PetalSpec` |
| **Flower Center** | sliders: type, size, height, density, color | `CenterSpec` |
| **Sepals & Buds** | `Outline2D` (sepal), sliders: sepal count, bud shape, bud count | `SepalBudSpec` |
| **Flower Head** | Petals + Center + Sepals | `FlowerSpec` |
| **Architecture** | Stem + Leaves + Flower Head, mode: single / branched / spike / cluster | `PlantSpec` |
| **Plant Output** | `PlantSpec` | drives the 3D preview |

The specs only hold **numbers and outlines** (small JSON). A separate pure function
`buildPlant(plantSpec) → three.js Group` makes the meshes. This keeps it fast and lets a saved flower be one
small JSON file, which the garden can reuse later.

## How each part becomes 3D

- **Spec shape:** `PlantSpec = { parts, architecture, plantAnimation, scene, effect }`; `parts[part]` (stem, leaves,
  petals, center, sepals) = `{ shape, build, color, material, animation }` (`PartSpec`). The store edits a part
  with `setPart(part, layer, patch)`. `shapesOf(spec)` gives layout/assemble just the shapes + architecture.
- **Part registry (`src/scene/parts.ts`):** `PART_MESHES` = one entry per drawn mesh: `part` (whose settings),
  `axis`, `roughness`, `doubleSide`, `halo`, `follow`, `onStem`, `inputs()` (memo deps of the source geometry),
  `source()` (smooth geometries + Form colors; `built` = skip Build, `borrowed` = don't dispose) and `place()`
  (assemble list or null, anim kind, size). Plant.tsx renders `<PartMesh>` per entry: source → `buildPart` (if not
  smooth) → `ensureAlong` → `buildPartMaterials` per geometry (vertex colors when the geometry has `color`) →
  `<Part>` instances (or a plain mesh for the stem), with its own useFrame for animation clocks.

- **Stem:** a 3D curve (`CatmullRomCurve3`) made from the shape: straight line, bent arc, or helix (spiral).
  Direction tilts it. `TubeGeometry` wraps it with the thickness, tapering toward the tip. Branches are child curves
  that start at points along the parent.
- **Leaves, petals, sepals (preset or drawn):** the outline is stored as a **half-width profile** `w(v)`
  (v = 0 base → 1 tip). The surface is a grid of rows along the length and columns across the width, so it
  bends smoothly (a plain `ShapeGeometry` has no inner vertices and can't bend). Implemented for petals in
  `src/plant/petal.ts` (`petalWidth`, `buildPetalGeometry`). Then the vertices are bent:
  - *curvature* bends it along its length,
  - *cupping* bends it across its width,
  - *spread* rotates it open from the center.
- **Build (`spec.parts[part].build`, `src/plant/build.ts`):** `buildPart(geometry, {spec, color, axis})` for
  mode pieces / fused. Steps: area-sampled surface points → slots (grid cells of part length ÷ count; count 1 =
  one slot, area-weighted) → one piece per slot (average point + normal → basis with X along the part's axis
  [x blades, y stem/bud/center/receptacle], or grid cell center; size = slot·scale·(1, thickness, width) ×
  variation; random tilt) → pieces: unit primitive templates (normalized to −0.5…0.5, cached; cube uses 8×8×8
  segments only for palette gradients) written into one geometry; fused: `ellipsoidPiece` per piece → `melt()`
  (k = blend·avg size·0.8) with corner colors blended from nearby pieces (1/d⁴, far pieces skipped). Per corner
  it writes data, not ramp colors: `color` = the part's own color there (average source vertex color per piece),
  `aAlong` (0 base → 1 tip, by the part's axis), `aPiece` = (piece's random start, local·dir·1.6 across it).
  `fine` (Color by Piece) → 8×8×8-segment cubes. Presets: `buildPreset()` in spec.ts → { build, color }.
  `<PartMesh>` runs it on every geometry and frees the smooth source (not the stem's, owned by the layout);
  rebuilt stem/center switch their materials to vertex colors.
- **Fused (`src/plant/fused.ts`):** SDF pieces (`ballPiece`, `ellipsoidPiece`, `stalkPiece`) smooth-min blended on
  a detail³ grid by `melt()`, each piece only over its bounding box; three.js `MarchingCubes` (field = −distance,
  isolation 0, cached per resolution) makes the triangles. `buildFusedFlower(petals, build, …)` = whole-flower
  fusion (center ball + ellipsoid per petal on the petal ring pushed out by `stalk` + tapered stalks), vertex colors
  petal color → color2 radially, instanced on `parts.heads` (Dream "length" is radial then).
  Growing State rig (`src/scene/fusedRig.ts`): `rigPetals()` in fused.ts binds every vertex to its two nearest
  petals and the center (`aOrgan` vec2 = petal indices, `aOrgW` vec2 = weights, soft-min of the pieces' SDFs).
  `assemble(..., fusedFlower)` writes `Assembly.fused` (per head, per petal: current ring matrix × inverse of the
  open one the shape was melted at, as 3 rows + (gone)); Plant.tsx loads it into a float DataTexture (row =
  `gl_InstanceID`, 4 texels per petal) and the shader blends the petals' moves (linear blend skinning). Petal gone →
  `fzGone` → dissolve.ts. Melted petals never fly: they open, droop / shrink, and dissolve in place.
  Speed: the colour pass after melting looks up nearby pieces through a grid (not every piece); a growing stem /
  roots are re-melted every frame at `GROWING_DETAIL` (40) and keep their materials (`live` geometry in Plant.tsx).
- **Shared helpers:** `src/plant/ramp.ts` (`pingpong`, `sampleRamp`, `wrap01`) for builders; `src/scene/glsl.ts`
  (`HASH`, `NOISE`, `PINGPONG`, `ramp5(name)`) pasted into every shader (dream, glitch, animation, Effects);
  `RampEditor` in `src/ui/controls.tsx` for every color ramp/palette in the panel.
- **Materials per part (`spec.parts[part].material`, `src/scene/partMaterial.ts`):** each part holds
  `{ type, pearl, dream, glitch }`, a separate layer from the shape, so a material change
  never rebuilds geometry. `buildPartMaterials(spec, info)` returns `{ material, halo, disposables }`; the stem's
  material also covers receptacles, the sepals' covers buds. `Plant.tsx` draws each part with `<Part>` (instances +
  optional halo instances). `spec.scene` holds background color and ground on/off.
- **Pearl (`src/scene/matcap.ts`):** `MeshMatcapMaterial` with a canvas-painted matcap (per pixel: d = normal·light;
  shadow → body → glow → highlight → white core, glow on the rim). `pearl.tint` multiplies by part colors.
- **Part color (`spec.parts[part].color`, `src/scene/partColor.ts`):** `{ by, ramp (2–5), repeat, spread }`. Geometry
  carries `aAlong` (blade.ts writes v; build.ts / fused.ts write theirs; `ensureAlong(g, axis)` in build.ts fills
  the rest — Plant.tsx calls it on every geometry) and `aPiece`. `glsl.ts PART_COLOR` = uniforms uPcRamp[5], uPcN,
  uPcBy, uPcRepeat, uPcSpread, uPcScale + `partRaw(along, piece, objN, objP, facing)` + `partColor(raw)`
  (ping-pong repeat, `rampN`). Natural / tinted Pearl: `applyPartColor()` patches three's vertex shader (after
  `project_vertex`) to set vColor, turns vertexColors on and the base color white; by = part → no patch.
  Patches stack via `shaderPatch.ts patchShader()` (chained onBeforeCompile + joined cache keys), which
  animation.ts also uses. Glitch ignores it.
- **Dream material (`src/scene/dreamMaterial.ts`):** ShaderMaterial built from three chunks
  (`beginnormal/defaultnormal/begin/project_vertex`, so InstancedMesh works). Uses `partColorUniforms()`; t =
  `partRaw` per pixel (by = part → facing) + flow noise moving with time; r/g/b = `partColor(t ± fringe)`. Edge Fade → alpha (transparent, no depth write). Halo: same geometry/matrices, vertices
  scaled around the geometry's bbox center by 1+halo, alpha = facing²×opacity, renderOrder 2. `uTime` (pattern
  motion) comes from the part's animation, see below.
- **Glitch material (`src/scene/glitchMaterial.ts`):** ShaderMaterial, same chunks. Light = fixed view-space
  direction + facing, + grain, posterized to `levels` greys. Screen-space (gl_FragCoord) pieces: bands of
  `(6+block·90)·dpr` px; vertical stripes on the top level and on random bands; accent color on level edges
  (fract(l·levels) near 0/1) in random bands and in random blocks. Random choices use step = floor(uTime·10), so
  with pattern motion they re-roll; with uTime 0 it's a still image. Tearing moved to Animation.
- **Animation per part (`spec.parts[part].animation`, `src/scene/animation.ts`):** `{ type: none|sway|pulse|glitch|pattern,
  amount, glitchBlock, speed }` per part (same keys as materials) — one motion per part. Whole-plant glitch is
  `spec.plantAnimation { glitch, glitchBlock, speed }`, passed to every part as `PlantMotion.whole`; its tearing
  uses shared bands (seed 0), while a part's own glitch is seeded per part (uAnSeed) so only that part tears.
  Receptacles use the stem's animation but follow (instead of repeating) its sway/glitch.
  **Wind** (`plantAnimation.wind / windSpeed / windDir`, optional → `WIND_DEFAULT` 0.3 / 0.5 / 40°; ANIM_WIND), after
  VegetationGeneratorThreeJS `wind.ts` but on the GPU:
  - `anGust(p)` is a wave running downwind: pressure 0.3 → 1, squared so the gusts are short.
  - Stem (kind 0) and everything following it (FOLLOW, through `anStemSway`): `anStemWind(h²)` = downwind lean
    with the gust, plus a little flutter and side motion.
  - Blades (kind 1): `anBladeWind()` is a hinge at the blade base.
    - Wind is turned into blade space with `transpose(mat3(instanceMatrix))`.
    - Flap about Z = clamp(wind·normal × pressure × 0.9 + detuned flutter × 0.35, −0.45, 0.85). Twist about X ∝ the distance along the blade.
    - The same angles turn `objectNormal` at `<beginnormal_vertex>`.
  - Time: `uWdTime = t · (0.4 + 1.6·windSpeed)` (tickMaterials).
  - Runs after the bloom / unfold deformations; shadows don't follow.
  **Following the stem:** `assemble()` also returns `anchors[list]` — each copy's attach point on the stem
  (flower parts → flower position, bud sepals → bud position, leaves → leaf position). `<Instances>` writes them as
  an `anchor` InstancedBufferAttribute on the geometry. Non-stem parts (ANIM_FOLLOW) add the stem's sway offset at
  anchor.y, then (ANIM_STEM_GLITCH) project the anchor and apply the stem's glitch test for that screen band
  (same seed 1, band, time as the stem's own tear), shifting the whole copy rigidly. Stem pulse is not followed
  (its bulge is ≤ 1 cm).
  `buildPartMaterials(m, info, anim)` builds the material, then
  `applyAnimation()` adds `onBeforeCompile` code to it — after `#include <begin_vertex>` (sway/pulse in part-local
  space; kind stem = bend by height, blade = flap along local Y by x/len, blob = wobble by distance; per-instance
  phase from instanceMatrix[3]) and after `#include <project_vertex>` (follow the stem — see below; then glitch
  tearing per screen band). Works on MeshStandard / MeshMatcap / our ShaderMaterials alike. Uniforms live in
  `material.userData.anim`; `Plant.tsx` useFrame sets uAnTime = t·speed·2, uAnPlantTime (stem speed), uAnWTime
  (whole-plant speed), uAnRes, and for ShaderMaterials uTime = t·amount·speed when type = pattern (else 0). No program change when only pattern motion is on. Shadows
  don't animate (the depth pass uses three's own material).
- **Leaf look (`src/scene/leafLook.ts`, `MaterialSpec.leaf`):** Natural material on double-sided blades. Procedural
  vein map from the blade UVs (midrib + side veins) used as color, bump and thickness; front = glossy, back = pale and
  matte (`gl_FrontFacing`); translucency added after the lights = light color × tinted albedo × exp(−thickness·(1+3·vein))
  for light coming from behind (Habel et al. 2007). When on, Surface translucency is skipped for that part.
- **Petal look (`src/scene/petalLook.ts`, `MaterialSpec.petal`, default `PETAL_LOOK_DEFAULT` 0.6):** Natural on the
  petal blades (PartInfo `petal`, petals list only; off when the Leaf look is on). It uses the same hooks as the Leaf look:
  - fan veins = lines of constant aAcross, doubling past mid-length, used for color (paler) and a slight groove;
  - thin rim / tip paler;
  - shaded base (fake AO);
  - roughness toward 0.75 (matte);
  - light from behind through the petal, in a richer petal color (more at the rim, less on veins and the base), with strength max(Translucency, 0.3·amount);
  - velvet glow at grazing angles.

  Surface translucency is skipped while it is on.
- **Photo look (`scene/PhotoPost.tsx`, `scene.photo` / `scene.backdrop`, missing = on / garden):** mounted by
  Viewport when no screen effect is on and every part is Natural / Pearl. Each frame (useFrame priority 1):
  - The scene renders into a HalfFloat target with MSAA ×4 and a DepthTexture. That depth includes all vertex motion (wind, bloom, unfold).
  - **AO pass:** SAO-style, 12 golden-spiral taps, ~3 cm world radius. View position comes from depth and the inverse projection; the normal comes from dFdx/dFdy and is turned toward the camera. Color × AO is written into a second target.
  - **Final pass, to the screen:**
    - Gather DOF: 24 taps; CoC = |1/focus − 1/z|·focus·aperture. Focus = camera → orbit target. A tap counts if its own CoC reaches this pixel or it lies behind, so there is no halo around sharp objects.
    - `toneMapping()` from the renderer (ACES).
    - Pixels with no depth show the backdrop: `garden(viewDir)` (fbm greens, a sky band, bokeh discs on a jittered grid) or the Background color (not tone mapped).
    - Aerial haze toward that same backdrop: 1 − exp(−(z − focus)·0.45). So the ground melts into it with no horizon line.
    - Vignette, grain, `linearToOutputTexel`.
  - In photo mode the ground disc grows to r = 14 with a seeded canvas soil/moss texture. The see-through soil writes depth, or the pass would treat it as background.
- **Grass (`scene/grass.ts`):** with the realistic ground when `scene.grass` (default 0.6) > 0; radius 4 m with the photo look, else 1.45 m.
  - `makeGrass(radius)`: one `InstancedBufferGeometry` (6-row strip) with per-blade `gBase` (x, ground y, z), `gShape` (yaw, height, width, curl), `gLook` (shade, dry, phase); seeded, shuffled so `setDensity` thins evenly.
  - Tufts at noise-patch clump centers, none within ~0.25 m of the stem.
  - Vertex: circular-arc curl (GrassSystemThreeJS), yaw, downwind lean from the plant's gust wave (`uWdAmt/uWdDir/uWdTime`, set by `Grass` in Viewport.tsx with the same clock as animation.ts) + flutter; normals leaned 30 % up.
  - Fragment: base → tip green, per-blade shade, dry tufts, dark tuft heart; key-light glow through the blade.
  - Receives shadows, casts none.
  - Look uniforms (`uGs*`, from `scene.grassLook` = GRASS_LOOK_DEFAULT; presets `GRASS_FORMS`): height / width / curl multipliers, tip (pointed ↔ round taper), root / tip colors, dry share (blade dry value > 1 − dry), roughness from gloss, glow, white.
  - `scene.grassOn === false` hides it.
- **White world (`scene.world = "white"`):** Viewport sets background #fff, hemisphere ground #e6e6e6, soil `userData.soilWhite` = 1 (white plaster shaded by the soil's own lightness), grass `uGsWhite` = 1, PhotoPost plain white backdrop and vignette 0.2. The plant is untouched.
- **Ground (`scene/ground.ts`):** used when every part is Natural / Pearl and no screen effect is on; stylized looks keep the flat disc + ContactShadows.
  - Mesh: `makeGroundGeometry(r)` is a polar grid (rings ×1.075 from 4 mm, 128 segments; r = 14 with the photo look, else 1.5).
  - Height: `groundHeight(x, z)` = 4-octave value-noise relief (±1 cm near the stem, growing to ~±4 cm at 4 m) plus a loose-soil mound at the stem (0.9 cm, r ≈ 7 cm, and 0.3 cm, r ≈ 16 cm).
  - The mesh `receiveShadow`s the key light.
  - `applySoil` patches MeshStandard in world xz, so it never tiles (sin-free Hoskins hash):
    - macro fbm, dry soil ↔ humus;
    - moss cushions away from the mound;
    - damp: near the stem and in hollows, darker and less rough;
    - two Voronoi crumb sizes (120 and 320 per m): rounded, own shade, dark gaps;
    - grains at 450 per m: sand, grit, flecks;
    - fwidth fades every detail level before it flickers;
    - bump from the detail height via screen derivatives.
  - The see-through soil (growing) is the same material, transparent 0.6, still writing depth.
- **Lighting (`Viewport.tsx`):** soft daylight:
  - `SoftEnvironment` = three's RoomEnvironment through PMREM as `scene.environment` (intensity 0.15, nothing downloaded);
  - cool sky / green ground hemisphere 0.45;
  - warm key 1.6, with a 2048 shadow map, bias −0.0004, normalBias 0.02 and a ±2 m shadow box;
  - warm back light 0.7 (rims, light through petals and leaves);
  - faint cool fill 0.3.

  Plant meshes cast but don't receive shadows: the depth pass ignores wind and sway, so self-shadows would slide.
- **Patterns (`src/scene/patterns.ts` + `glsl.ts patternAt`):** 47 one-value 3D patterns (7 original + 40 after TSL
  Textures), id = position in `PATTERNS` + 1; used by Surface Pattern (uSfType) and Mix masks (uMxType; along = 100,
  up = 101). Menus use `ui/PatternPicker.tsx`. Ids ≥ 6 (marble, wood, the 40 TSL ones) are formula-by-formula GLSL ports in
  `src/scene/tslTextures.ts` (per-texture params / colors, MaterialX noise with the same hashes); each returns
  vec4(rgb, value), rgb −100 = height only. Dev check: `compare.html` (`src/dev/tslCompare.ts`, not in the build).
- **Leaf photo maps (`src/scene/leafPhoto.ts`, `LeafLookSpec.photo / backPhoto / relief / displace`):** photo →
  mask (border median color) → base/tip axis (guessed by PCA, editable) → per-row edge scan → straightened 256 × 512
  maps: albedo (rgb, sRGB decoded in the shader) + thickness (a); normal (rgb) + height (a). Cached by photo + marks.
  leafLook.ts samples them at (aAcross, aAlong) under `LF_PHOTO` / `LF_BACK_PHOTO` / `LF_DISPLACE`.
- **Surface (`src/scene/surface.ts`, `MaterialSpec.translucency / iridescence / sheen / pattern`,
  `ColorSpec.image / pixels / mapping`):** `applySurface(material, {image, pattern, translucency, size})` patches
  Natural (and tinted Pearl for images). #defines SF_IMAGE (_WRAP uses `aAcross`, `aAlong`; _PROJECT = triplanar on
  object position), SF_PATTERN (fBm noise / Worley cells / spots / scales / cracks / marble / wood; uSfFade → alpha with
  material.transparent, uSfGlow → emissive, uSfFlow × uSfTime shifts the 3D domain — Plant.tsx sets
  `material.userData.surfaceTime` each frame), SF_BUMP (height → perturbed normal), holes =
  `discard`, SF_DEPTH (6-step march along the view ray, adds emissive), SF_TRANS (backlight per directional light).
  `makePixelTexture` draws the image onto an n×n canvas (NearestFilter). `aAcross` comes from blade.ts, fused.ts,
  or `ensureAcross` in build.ts. Iridescence/sheen switch Natural to MeshPhysicalMaterial.
- **Drawn looks (`src/scene/look.ts`, MaterialType halftone / dither / paint / ink / toon / pixel / ps1 / airbrush,
  `MaterialSpec.look = {size, levels, paper, ink, outline}`):** built as Natural (MeshStandardMaterial + part color
  + surface), then `applyLook()` adds code after `#include <dithering_fragment>` that rewrites gl_FragColor
  (LOOK_MODE define): CMYK dots on rotated gl_FragCoord grids / Bayer 8×8 between ink and paper / noisy shading
  bands + streaks (object-space noise, varying vLkObj) / facing outline + blade rim via aAcross (LOOK_EDGE, blades
  only) over banded wash / toon: lit ÷ base color → 2–4 bands with noisy edges, cool shadow, highlight, outline
  (LOOK_EDGE too), screen fibers / channel steps / 15-bit + dither / airbrush (mode 8: lit ÷ base → ink → color → paper
  spray, mixed by `metal` (uLkMetal) with airbrushed chrome: world-space reflection vector → painted sky / dark
  band / ground split at a noisy horizon with a bright line and a glint, grain, edge glow by (1−facing)³, then parallel contour lines: screen distance to the silhouette =
  facing / fwidth(facing), min with the blade rim, cut into bands of width `outline` and spacing `gap`, colored by
  `look.lines[i]` uniforms uLkLines[4]). Pixel (flatShading, `size`-px grid) and PS1 (214×120)
  snap gl_Position at the end of the vertex shader. `material.userData.look.uLkRes` is set each frame by Plant.tsx.
- **Spectrum direction (`ColorSpec.by = "direction"`, `dir`, `dirBy`, `ui/SpectrumBall.tsx`):** partRaw by 7 =
  `dot(objP − uPcCenter, uPcDir) / (2·uPcRadius) + 0.5` (shape) or `dot(objN, uPcDir)·0.5 + 0.5` (facing).
  `PartInfo.bounds` = geometry bounding sphere (Plant.tsx / LabView compute it) → applyPartColor / Dream uniforms.
- **Mix 融合 (`spec.parts[part].mix`, `src/scene/mix.ts`):** `buildPartMaterials(m, o, anim, mix)` also builds
  material B (`mix.material` + `mix.color`, same buildMaterial) and calls `applyMask`: vertex passes part-space
  position (/size + instance offset), aAlong, up; fragment end computes `patternAt` / along / up →
  smoothstep(1−balance ± softness/2), invert, flow (uMxTime). Blend cut = discard < ½ (opaque); mix = alpha;
  add = AdditiveBlending; multiply = MultiplyBlending + premultipliedAlpha. Plant.tsx draws `mats.mix` as a second
  Instances (renderOrder 1). Header goes before the source when a fragment shader has no `<common>` (dream, glitch).
- **Digital Garden (`src/garden/`, hash `#digital`):** `gardenStore.ts` (zustand: `seed` + `seedName`, `kinds`
  = seed snapshots made on sowing, `plants` {kind, x, z, rot, scale, sowDay, cut?}, `day` / `playing` / `speed`
  days per s, `env`, `brush`; `kindInfo(spec, env)` cached per spec + env → classId, needs, `fitOf`, `timingIn`,
  cycle; `settle` (in `tick` and `setDay`) marks `cut` = max(life, age on the previous day); dead plants are kept and
  hidden (`isAlive`: sowDay ≤ day < end), `setDay` pauses and clears cuts later than the new day, `afterJump`
  stay / play, history pruned to 300). `GardenView.tsx`
  (white world: white background, invisible circle floor with ShadowMaterial, renderer `clippingPlanes` cut y < 0
  so seeds / roots don't show; brush ring, left-drag dabs every 0.6 × radius, OrbitControls on the right button; each
  plant = `<PlantView spec>` with growth on, the kind's timing and its quantized day — cycle / 60 steps — and wind
  from env). `GardenPanel.tsx` (seeds, Advanced shape sliders, brush, environment, time + census).
  `plant/environment.ts`: `rangeFit`, `windFit`, `fitOf`, `timingIn`. `state/presets.ts`: saved presets (localStorage).
- **Lab (`src/lab/`, `src/ui/ModeTabs.tsx`):** App switches on the URL hash (`useMode`). `labStore.ts` (zustand:
  `a` = {color, material}, `mix`, recipes in localStorage, random / swap / sendTo(part) / loadFrom(part)),
  `LabPanel.tsx` (A / B editors from `ui/MaterialEditors.tsx`, `MaskControls` also used by Garden),
  `LabView.tsx` (four specimen meshes through the same buildPartMaterials + `tickMaterials`; `<Effects settings>`
  with the Lab's own `effect` / `mono` when Mono is on). `monoPrint()` sets the B&W print experiment.
  Mix masks: `applyMask(..., round)` adds MX_SURFACE (mask map "surface" or a Surface pattern) and MX_ROUND, with the
  same (across, along) mapping as surface.ts.
- **Surface map (surface.ts SF_SURFACE / SF_ROUND):** when `pattern.map = "surface"` or the type is a Surface pattern (`isSurfacePattern`, ids ≥ `SURFACE_FIRST` in patterns.ts), the vertex shader passes `vSfS` = (across, 0, along) for blades or (cos 2πa, sin 2πa, along) for round parts (`round: !doubleSide` from partMaterial.ts), and replaces vSfObj / vSfLoc by a matching sheet / tube point so 3D and TSL patterns follow the surface too. Surface patterns: `surfPattern(type, q)` in glsl.ts with q = (across × round(scale), along × scale × 2). `uSfSharp` re-thresholds the pattern (smoothstep around 0.5), `uSfBleed` shifts it along per 1/10-repeat thread + noise.
- **Mono (`effect.mode = "mono"`, `effect.mono` = MONO_DEFAULT):** Effects.tsx MonoShader after the RenderPass (blurs and ramp disabled): perceptual grey with contrast / brightness, 4-tap softness, halation from 2 × 12 rotated taps at 6 and 16 px on the over-bright parts, vignette, grain; sRGB out.
- **Screen effects (`src/scene/Effects.tsx`):** when `effect.mode = "dream"`, an EffectComposer renders the scene
  to a texture, blurs it (separable 9-tap Gaussian, 3 horizontal+vertical rounds, radius ∝ screen height ×
  `blur`), then maps perceptual brightness through `contrast`/`offset`/`repeat` onto the 5 `ramp` colors
  (sRGB uniforms), with red/blue sampled at offsets for fringes, plus grain. Output is sRGB, no tone mapping.
- **Drawn shapes (`src/plant/profile.ts`, `src/ui/DrawPad.tsx`):** each shape group has a "Drawn 手绘" option.
  Picking it opens a 240×150 pad showing the current drawn silhouette (a starter shape until the player draws).
  Base = bottom of the drawing, tip = top; its height = the part's length. `strokesToProfile(strokes, axisX)`
  takes, for each of 65 rows, the farthest stroke point from the pad's dashed center line → half-width ÷ height,
  fills empty rows by interpolation, smooths lightly, clamps to 0.8. So a full outline or one side gives the
  same result (mirrored). Profiles are stored in the spec as number arrays: `petals.drawn`, `leaves.drawn`,
  `sepals.drawnSepal`, `sepals.drawnBud`. Drawn blades use 64 rows so details survive. Drawn buds read the
  profile as radius ÷ height and are lathed.
  **Limit:** only the widest point per row counts, so notches cut into the tip and holes are filled in.
  Material is double-sided.
- **Plant taxonomy (`src/plant/taxonomy.ts`, `ui/PlantTypeCard.tsx`):** `CLASSES` = 10 classes, each with
  `features: [weight, label, score(shapes) → 0–1][]` (helper `near(x, lo, hi, soft)`), `needs` (sun / water
  `[min, opt, max]`, wind), `abilities`, `preset` (DEFAULT_SPEC with shape patches). `classify(shapes)` → sorted
  matches (Σ w·score / Σ w). `needsOf(spec)` → top two blended by `score − third score`, then `traitsOf` (leaf area
  = count·size²·shape width, stem radius, succulent, length/radius) vs the blended presets' traits → water / wind
  shifts, listed as `adjustments`. Preset buttons replace the whole spec (`usePlant.setState`).
- **Fruit (`src/plant/fruit.ts`, part `fruit`):** `buildFruitGeometry` = lathe of `fruitRadius(shape, v)` × width ×
  size along +Y, bent sideways by `curve`; `buildHuskGeometry` = 5-ribbed shell down to `husk` × 2.4 × size:
  max(fruit radius × 1.08, lantern bulge × smoothstep(husk 0.25–0.5)). layout.ts places `fruits` on pedicels along
  t 0.3–0.82 (spike 0.22–0.45), direction = stalk → down by `hang`; assemble list `fruits`; parts.ts meshes
  `fruit` + `husk` (both part `fruit`). 14 families in taxonomy.ts `CLASSES` (one preset each, no per-plant presets).
- **Tree / Crown (layout.ts):** `mode = "tree"`: `stem.branches` limbs (CatmullRom, rising, tube r = trunk·0.6 →
  ·0.27) from t 0.5–0.92, each forking at 60 % into two twigs; `limbs` collects every limb + the trunk top. Leaves
  (non-rosette/crown) go over `limbs` at golden-ratio steps, fruits over the limbs (not the trunk top). `crown` =
  rosette placement at t 0.995; fruits then sit at t 0.8–0.93. Receptacle radius = min(trunk·0.9, flower size)
  (parts.ts `receptacleRadius`). taxonomy.ts `preset({ patterns })` patches `material.pattern` per part.
- **New shapes for the classes:** leaf `succulent` = front blade `puff` 0.85 + back blade `puff` −0.45 with flipped
  winding, merged; leaf `compound` = midrib blade + 9 leaflet pairs (rotated ±55°, placed on the drooping midrib),
  aAlong rewritten to x / length. Leaf arrangement `rosette` = all leaves at t 0.01, golden-angle turns, inner ones
  smaller and more upright. Petal count 0 = no petals; 1 = spathe (cup 0.5). `symmetry: "bilateral"` = petal 0
  ×1.55 and 35° lower (lip), others smaller and raised by distance from it. Architecture `none` = no flowers/buds.
- **Placement on the stem (phyllotaxis):** alternate = 180° turns, opposite = pairs, whorled = N per node.
  Petals sit in rings; extra layers are smaller, rotated rings.
- **Flower center:** disc = flattened dome; column = cone-like cylinder; stamens = thin filaments with anthers
  around a taller pistil. Florets/stamens are placed in a sunflower spiral (golden angle 137.5°); density = how many.
  Small repeated parts are merged into one geometry per color (`mergeGeometries`), so 400 parts = a few draw calls.
- **Buds:** a lathe (`LatheGeometry`) of the bud profile (egg / pointed / round), wrapped in small sepals.
- **Rendering pipeline (code):** `layoutPlant(spec)` → stem tubes merged into one geometry + placements for
  flowers/buds/leaves. `assemble(spec, layout)` → one `Matrix4` per petal, sepal, receptacle, flower center, bud, leaf.
  `Plant.tsx` draws each part type as one `InstancedMesh`, so ~10 draw calls whatever the flower count.
  Measured (heaviest settings: 30 flowers × 24 petals × 4 layers = 2,880 petals): layout ≤ 10 ms, assemble ≤ 10 ms,
  flower center rebuild 16–30 ms at density 400.
- **Leaves:** on the lower main stem (t 0.08–0.6; up to 0.4 for spikes). alternate = 1 per node turning 180°,
  opposite = 2 per node turning 90°, whorled = 3 per node turning 60°. Upper leaves are smaller. Tips droop slightly.
- **Sepals:** a ring just below the petals, opening ~25° wider than the outer petals. Buds get a nearly upright ring.
- **Architecture:**
  - Single: one stem → one flower head.
  - Branched: N side branches (Stem → Branching) leave the upper main stem at 40°, curve upward, each ends in a
    flower; lower branches are longer. Not recursive (branches don't fork again).
  - Spike: flowers spaced along the upper stem, smaller and more closed toward the tip, buds at the top.
  - Cluster: equal stalks fan out from the stem tip up to 75° (sunflower-spiral spacing) → a dome of small flowers.
  - Buds: single/branched put them on stalks below the main flower, long enough to stick out past its petals;
    spike puts them at the very top; cluster puts them inside the dome on shorter stalks.

## Feasibility

| Requirement | Doable? | Notes |
|-------------|---------|-------|
| All parts with sliders | ✅ Yes | Standard procedural geometry. |
| Live 3D update | ✅ Yes | Rebuild only the part that changed; use instancing for repeated parts. |
| Slider panel UI | ✅ Yes | One section per part, live 3D update. |
| Free drawing of shapes | ✅ Yes, as 2D outline → bent 3D | Full 3D sculpting by players is not recommended. |
| 4 architecture types | ✅ Yes | Same flower-head builder reused in different layouts. |
| Host on GitHub Pages | ✅ Yes | Vite build + GitHub Actions deploy workflow. |
| Mobile | ⚠️ Limited | Node editor is cramped on phones; plan desktop-first. |

## Growing State (v1)

- `plant/growth.ts`: `GrowthTiming` (days) per taxonomy class (`CLASS_TIMING`) or the owner's edited one
  (`spec.growth`, `auto`). `makeGrower(timing, day, stemLength)` returns a `Grower`: stem fraction f is born on
  `bornAt(f)` (cotyledon node at emergence, then acropetal over `vegetative`), each internode grows on a Beta curve
  (Yin 2003) over `internode` days, grown height `stemAt(f)` = ∫ grown (a 48-step table, so the stem grows from the
  top). Leaves / buds / flowers / fruits each have their own birth day and Beta curve; flowers take a rank 0 → 1
  (first → last to open). Senescence: `wither` (life → life + decline), `droop`, old leaves yellow first.
- `plant/leafPose.ts` + `scene/leafPose.ts`: leaf pose (docs/LEAF_POSE_RESEARCH.md). `applyLeafPose(material, length,
  half)` patches beginnormal + begin_vertex (key "leafpose"; uniforms uLpA arch/droop/tip/side, uLpB
  fold/twist/roll/wave, uLpC waves/asym/vary/on, uLpL length/widest half). Per vertex: lpVary(seed = gl_InstanceID,
  aWither) → cross-section (roll + wave height from |z| / widest half, fold per side) → lpMidrib (12 steps of
  pitch = arch·0.9·(1−2v) − droop·1.5·v² + tip·2.4·r², yaw = side·1.3·v) + lpFrame(pitch, yaw, twist·2v) ·
  cross-section. Applied in buildPartMaterials between wither and unfold (so it runs after unfold, before wither);
  a posed MeshDepthMaterial becomes `userData.dsDepth`. `setLeafPose(materials, pose)` from Plant.tsx
  (`leafPoseOf(spec.leaves.shape.pose, classId)`); `parts.ts` leaf def `pose: true`; `leafMaxHalf` in leaf.ts.
- `scene/leafDecay.ts`: dying leaf. `applyLeafDecay(material, length, half, hasAcross)` (key "leafdecay", after
  wither so its `#define LD_DECAY` precedes wither's color block and turns it off): varyings vLdUv (along, across
  in widest halves, local across from aAcross) + vLdW (aWither, seed from gl_InstanceID). Start of main: holes =
  fbm > threshold, bites = |local across| past a noisy margin, discard, `ldRim` for the brown rim. Before lighting:
  patchy straw by fbm + margin + tip, spots, late brown. `applyLeafDecayDepth` cuts the same holes in the posed
  depth material. `setLeafDamage` ← `leaves.shape.damage` (default 0.7).
- `plant/habit.ts`: flowering habit per class (`CLASS_HABIT`) or the owner's edited one (`spec.growth.habit`,
  undefined = auto): petal order (together / outer / inner / spiral / random) + stagger, bud cup / hook / twist,
  whole-flower turn (orchid 180°), cup hold, opening reflex, petal drop. `assemble(..., { habit })` uses order /
  stagger (per-petal openness `oi`, all 1 at full bloom), cup hold (ring spread = oi^(1 + 2·cupHold)), twist (petal
  rolled about its length in the bud), turn (head matrix rotated about its axis while opening) and drop (petals that
  don't fall stay on and dry); `bloom.ts` reads cup / hook / reflex as `uBlHabit` (set by Plant.tsx,
  `setBloomHabit`). The fused flower rig follows the same petal moves.
- `layoutPlant(shapes, grower?)`: no grower = the finished plant (unchanged). With one, `grownStem()` builds the
  curve seed (−sowDepth) → soil → grown stem, bends the top by `hook`, and `main.getPointAt(f)` remaps final stem
  fractions onto it, so every leaf / branch stays at its own node. Placements get `scale × size`, `openness`,
  `petals` (wilting petal scale) and `wither`. Extra outputs: `cotyledons`, `seeds`, `rootGeometry`, `stemWither`.
- `assemble.ts` adds per-copy `wither` arrays (petal openness quantized to 1/32 for the ring cache).
- `parts.ts`: `root` (drawn once, borrowed geometry), `seed`, `cotyledon` (generic oval seed leaf) — empty when not
  growing. `scene/wither.ts` patches natural / looks / pearl materials: instanced `aWither` (set in `<Instances>`) or
  uniform `uWither` (stem, roots) → straw yellow → dry brown, before `<normal_fragment_begin>`. Dream / Glitch skip it.
- v2 realism (GROWTH_RESEARCH §10 #1–3): growing stem tip closes to a point (`taperedTube(..., tipPinch)`, pinch =
  `(1 − grown height)·4` clamped); leaves and cotyledons carry `unfold` (Placement → assemble `unfold` arrays →
  instanced `aUnfold`) and `scene/unfold.ts` folds each half up around the midrib (X), curls the blade up toward
  the tip and pales it while young (applied to registry entries with `unfold: true`, last patch so it runs first
  after `<begin_vertex>`; normals rotated at `<beginnormal_vertex>`); leaf / bud / fruit size uses
  `easeOut = 1 − (1 − x)³` (bursts from the bud), unfolding lags behind it; internodes keep the Beta curve.
- v2 step 2 (§10 #4–6): per-organ variation while growing — layout.ts `flowerAt / budAt / fruitAt / leafAt` give each
  organ a stable seed (`hash01`) → a few days' delay (`Grower.flower/bud/fruit(rank, delay)`), ±10% size, ±12° leaf
  angle, a brightness `tint` (assemble `tint` arrays → three's instance color in `<Instances>`); the finished
  plant stays exact. Flowers pop open with `springIn` (analytic underdamped spring, ~12% overshoot). With
  `layout.growing`, assemble.ts gives every petal its own opening offset and wilt day (spreads out, shrinks,
  browns, falls).
- v2 step 3 (§10 #7, #8, #10): branches leave the stem at a small angle that opens with growth (branched
  12→40°, tree 15→50°); tree limbs and twigs each keep a clock (`limbClock`: born, span) so their leaves appear as
  that limb grows; twigs start once the limb is 55% grown; a growing sapling gets an extra trunk "limb" with leaves
  that shed as the limbs take over. Nodes' first true leaves start at 55% size (heteroblasty). `grownStem` moves the
  young top of a growing stem in a slow circle (circumnutation as a sway: ~8 loops per life, fading as it finishes).
- Play (GrowthPanel): one step per animation frame (requestAnimationFrame, dt capped at 0.1 s), whole life in
  `growth.speed` seconds. PartMesh keeps materials for borrowed geometry (stem, roots) across frames (`geosKey`),
  so a growing frame only rebuilds the stem tube and instance matrices (measured 119 fps, worst frame 15 ms).
- Petal bend (Codrops "Still" comparison): assemble.ts writes per-copy `bloom` (each petal's own openness while
  growing, 1 otherwise) → instanced `aBloom`; `scene/bloom.ts` (registry `bloom: true`, petals list only, last
  patch) cups the blade across its width, bends it about the base by `k·a²` (bud ≈ 70° inward, overshoot ≈ 20°
  back, wilt ≈ 75° back), runs an opening ripple, crinkles when wilting (`aWither`); normals tilted by the cup slope
  and turned by `θ + atan(2θ)`. aBloom = 1 and aWither = 0 leave the petal exactly as designed.
- Death style `growth.death` ("wither" default, "scatter"): `makeGrower(t, day, L, death)`; scatter past `life`
  evaluates `growerAt` at a day running back from `life` toward `0.4·germinate` (from 35% of the decline) for stem,
  leaves, branches, roots, flower heads, fruits; keeps the `life`-day cotyledons, seed, old-leaf yellowing and
  faded flowers; no wither / droop / hook. Flowers get `blow` (0 → 1, earlier ranks first) → Placement `blow` →
  assemble.ts `flyPetal()` per petal (own start by hash, downwind + lift + spiral + tumble, shrinks out).
  Since the "Still" update: scatter flowers keep `petals` 1 / `wither` 0 and get `blow` from their own `fadeAt`
  (FlowerState) or the plant's death, over `blowDays` (makeGrower's 5th arg; Plant.tsx = 3 s of Play).
  `assemble(spec, layout, {amount, dir})` takes the plant's wind; flyPetal = eased lift + fan out from the flower
  center, then downwind reach far·(0.35 + 1.3·wind), side swing, tumble + rock about the wind. Assembly `gone`
  (seed + 0–1) → instanced `aGone` → `scene/dissolve.ts` (noise in rest position + rim/tip bias → discard, pale
  glowing edge), applied with bloom on petals.
  Later: no retract any more — the decline keeps the `life` plant and sets `Grower.dissolve` (→ `layout.dissolve` →
  `setDissolve(uDsAll, uDsTop = stem length)` in Plant.tsx). `buildPartMaterials(..., dissolve = growing)` applies
  dissolve.ts to every part (wave by instance height / vertex y; DS_BLADE rim bias) and makes `userData.dsDepth`,
  used as `customDepthMaterial` on the meshes so shadows dissolve too.
- `Viewport.tsx`: see-through soil when growing; `TimeLapseCamera` sets a fixed side view framed on the finished
  plant when growth is switched on (restores the default view when off), so the plant grows into the frame.

## Build order (milestones)

1. ✅ Vite + React + R3F app with a 3D scene, placeholder plant and empty panel sections; Pages deploy workflow.
2. ✅ Stem + petals + center driven by the slider panel (zustand store → `src/plant/*` builders → `Plant.tsx`).
3. ✅ Leaves, sepals, buds, the 4 architecture modes and stem branching; instanced rendering.
4. ✅ Drawing pad → width profile → 3D shape, for petals, leaves, sepals and buds.
5. Polish the slider panel UI (sections, presets, randomize button).
6. Save/load flower as JSON.
