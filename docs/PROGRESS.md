# Progress Log

Newest entry first. Every agent session adds an entry here (see `AGENTS.md` §5).

Template:

```


## 2026-12-16 — Pixel budget for 3D canvases

- Owner: full-screen in Safari and Chrome lags; the smaller Claude pane does not. At 2× a full-screen Retina canvas draws 4–6× the pixels.
- New `scene/dpr.ts` `useDpr(max)`: the canvas sharpness drops until the window's area in device pixels stays under 2.2 M (about the pane at 2×); follows window resizes; phones and small windows keep their old max. Used by Construct, Viewport, PaintView, LabView, PlantStage (2 large / 1.5) and GardenView (1.5). A full-screen MacBook window gets about 1.2×.
**Checked:** tsc, no unused code, production build. Not measured in a browser (owner: "不要test").

## 2026-12-16 — Construct: Advanced panels start folded

- Owner: "advance只有点击part之后才会出现,最开始是不出现的; style 除了color和材质球以外的的slider都归为advanced", then corrected: "不是不要remove advance,就是一开始保持收起状态,然后styling我的意思是新加一个advance panel把剩下的加进去".
- `play/Construct.tsx`: `Sec` takes `folded` (starts shut, opened by its title, same fold motion). Left Advanced is kept (Whole: the plant's proportions, a part: its form) and starts folded. Styling: the body keeps Variation, the six balls and Color; a new folded "Advanced" panel under it holds Pattern, Surface, Texture, Rendering and, with a part picked, the part's full settings (the old in-body Advanced button is gone). `play/SimpleStyle.tsx` `show: "color" | "advanced"`. Owner: "bubble呢" — the frame drew bubbles only for the left column's folding sections: `PanelFrame.tsx` WIDE now takes every `.ed-panel .ed-fold`, and `.ed-panel > .ed-sec::before` (the slit patch) is off on both sides, so the Styling Advanced panel is a bubble of the frame like the left ones.
**Checked:** tsc, no unused code; headless player → Edit: both Advanced folded at first (screenshot), opened they show the part's form and Pattern / Surface / Texture. Owner copy rebuilt. Not committed.

## YYYY-MM-DD — short title
**Done:** ...
**Not finished / known issues:** ...
**Next:** ...
```

---

## 2026-12-16 — Clicking a Styling ball no longer stalls (desktop)

- Owner: "clicking a Styling material ball stalls" (live Construct).
- Measured (own headless Chrome, 6 tile clicks a run, CPU profile): 3 of 4 runs had a freeze of 0.8 – 3 s after a click; the profile showed the time in `getProgramParameter` under three's first use of a program (the page waiting for the graphics card to finish a shader), inside SmoothChange's own render. SmoothChange only waited for materials it had not seen; a program made again in place (or first needed by another pass) was drawn before it was ready.
- `play/SceneReady.tsx` SmoothChange: a visible material whose program was never drawn with (`cachedUniforms` unset) also counts as new, so it goes through makeShaders + drawInSteps first, and the picture before stays meanwhile.
**Checked:** tsc, no unused code; 2 runs × 6 clicks after: worst frame 17 – 33 ms, no long task. Release preview rebuilt. Not committed.

## 2026-12-16 — Construct editing: measured; less memory

- Owner: "editing the flower is slow (the live site's Construct), reduce memory".
- Measured (own headless Chrome, `src/dev/perfProbe.ts`, GPU included, 20 Height edits): each edit 10 – 18 ms, frame about 10 ms; the shadow pass is half of the frame. Two first runs had one edit of 1.5 – 1.7 s (no new shader program, not in the CPU profile); not seen again in four runs. Slowness on the owner's machine not reproduced.
- Changes: Construct's sun shadow map 1024² instead of 2048² (`SceneLights` `shadowSize`; 16 → 4 MB, no speed change measured). Brush strokes: strokes-only films 256² (6 → 1.5 MB), a 12-step first coat, stop 2 s after painting, never shown wet; Random / New strokes pick one of 8 stroke sets with the default brushes, so films are shared, not made anew each click; the film key is worked out once a material, not every draw.

## 2026-12-16 — Natural's default has brush strokes (strokes only, no paint colour, random)

- Owner, after comparing Natural and Paint: "normal的defult就要带brush的质感", then "保持纹路去掉颜色,随机".
- `plant/spec.ts`: `PaintFilmSpec.color` (0 – 1, missing 1; 0 = strokes only) and `seed`; `BRUSH_DEFAULT` (color 0, relief 2, seed 1) and `brushLayer()`; the default material (`material()`) has `layers: [brushLayer()]` (B's Pearl default none). Flowers saved with their own layers keep them.
- Strokes only (`scene/paintFilm.ts`, `paint/paintSurface.ts` uPaintColor): the relief and gloss of the strokes, and a light / dark shading of the part's own color (STROKE_SHADE 0.6, tone, no hue); the film key has no colors, so every part with the same brushes shares one film (the default flower: one film a screen). Wear stays on under a strokes-only layer.
- Random: "Brush strokes chance 笔触层概率" (`paintLayerChance`, now default 1): Natural / drawn looks get strokes on top with a new seed each time (added as one more layer, the top one if 4 already). Editor: "+ Add brush layer 加一层笔触", "🎲 New strokes 换笔触", "Paint color 颜料颜色" slider (0 = strokes only).
**Checked:** tsc, no unused code; Random: every Natural / look build has one strokes layer, none elsewhere. Headless #lab: plain vs brush (strokes show, no new colours) and seed 777 gives other strokes; 🎲 × 12 no errors. Visual check: 164 of 203 pictures change (every case with a Natural part), as meant; **baseline not rewritten** until the owner accepts the look. The headless Builder page hangs (also before this change), so the comparison was made in the Lab. Not checked: garden speed with every plant brushed, phones.

## 2026-12-16 — The owner's third set of Random ranges

- Owner pasted their ranges JSON again. Saved whole as `src/play/patternRanges.json` (62 entries). Against the set before only Glitch (stripes 0.3–1 → 0–1) and Hydra changed (genScale 1–7.63, warp 0–0.5, rows 1, levels 2–8, contrast 3.963, and the rest of its sliders now set). It has no `bwChance` / `paintLayerChance` yet, so those stay at their defaults (0.2 / 0.15).
**Checked:** every key is read by the code; 62 entries load, 29 textures pickable, none switched off picked, Size in range. Owner copy rebuilt.

## 2026-12-16 — Paint 颜料 as a stackable layer

- Owner: "把颜料做成可以叠的纹路层".
- `plant/spec.ts`: `PatternLayer.type` may be "paint", with its brushes in `paint` (PaintFilmSpec); Opacity scales its Amount. `scene/patternLayers.ts`: `layersOn` leaves paint layers out, `paintLayerOf` finds one. `scene/partMaterial.ts`: Natural and the drawn looks lay the film of the part's paint layer (one a part; always over the texture layers; not under the Paint look, which has its own); Wear stays off with it.
- `lab/RecipeEditor.tsx`: "+ Add paint layer 加一层颜料" under Pattern layers (Natural / drawn looks, one per part), the layer shows Opacity and the Paint controls (`PaintFilmControls`, now exported).
- Random: Build setting `paintLayerChance` "Paint layer chance 颜料层概率" (default 0.15): Natural or a drawn look then gets a paint layer as its top layer, brushes from the Paint ranges, painting in the look's colors.
**Checked:** tsc, no unused code. 1000 builds each: chance 1 → every Natural / look build has one paint layer, none on Pearl / algorithms / the Paint look; 0.15 → 40 of 245; 0 → none; brushes in range, palette set. Headless #lab: stripes + paint layer, paint over the stripes, at 40 % the stripes show through; 🎲 × 12 no errors.

## 2026-12-16 — Random: a black-and-white chance

- Owner: "lab添加一个randomnize的参数是黑白pattern,纯黑白然后contrast拉满".
- Build setting `bwChance` "Black & white chance 黑白图案概率" (default 0.2), in All random settings → Build. When it hits, the whole look (A and B) is rolled together as pure black and white: colors #000 / #fff (either way round), texture layers black or white with their TSL colors black / white and Sharp 1, Saturation 0, Contrast 2 (the most), no iridescence; Natural, Pearl or a drawn look (never an algorithm texture, they bring their own colors). In the Lab's 🎲 All / Textures, Random all parts, and Styling Wild (`randomLook`).
**Checked:** 400 looks each: chance 1 → 400 black and white, 0.2 → 78, 0 → none; none with a stray color, saturation or contrast. Headless #lab at chance 1: black-and-white patterns (shots), 🎲 × 12 no errors. Owner copy rebuilt. Not committed.

## 2026-12-16 — Styling Medium also gives the looks made before

- Owner (showing the four Frosted tubes): "can these earlier styles show up in Medium".
- `pattern/wildLayer.ts` `madeLook`: one of the Lab's 24 starters (Frosted tubes, Pearl Spots, Hazy Clouds, Thermal, Chrome, Glass…) or the owner's saved recipes, whole, with its name. `play/Variation.tsx`: Medium uses one half the time (`MADE_SHARE` 0.5), otherwise the clear pattern as before. Keep Color puts the part's own colors on it, as with Wild. The tiles show the look's name.
**Checked:** 300 draws: all 24 starters come up; Frosted Blue Flecks lands on the petals with its flecks. Headless Construct, Styling → Medium: the six tiles mix patterns and made looks (Wavy Glass, Pearl Spots), the plant took Cartoon Spots, no errors. Owner copy rebuilt. Not committed.

## 2026-12-16 — Lab: texture layer Blend hidden; Random layers always Normal

- Owner: "lab把所有的叠加效果隐藏" (pointing at the layer's Blend 混合 row), then "只用 Normal".
- `lab/RecipeEditor.tsx`: the Blend picker and the blend name in each layer's title are gone. `lab/patternRanges.ts`: `pickLayerBlend` removed, `randomTextureLayer` always gives "normal"; the "Texture layer blends" checks in All random settings and `__layerBlends` in patternRanges.json removed. Layer B's own "Blend 融合方式" (how A and B mix) is unchanged. Saved flowers keep the blends they have.
**Checked:** tsc, no unused code; 1000 random looks: 1775 layers, all Normal; every ranges key still read. Owner copy rebuilt. Not committed.

## 2026-12-16 — Paint 颜料: the justpainting wet paint as a Lab texture (in progress)

- Owner: the "painting" meant is the justpainting.wtf film (source-code analysis), made a Lab texture, replacing the old posterized Paint look.
- Material type `paint` now draws `scene/paintFilm.ts`: the #paint page's simulation (512² atlas, 4 × 4 squares), shared per screen and per brush settings (at most 6), stepped from the material's onBeforeRender once a frame, a 2 s quick coat on first draw, brushes for `time` s, then it dries and stops; freed ~1 s after its last material; a film nobody showed restarts clean. `MaterialSpec.paint` (`PaintFilmSpec`, default: the part's own colors as paint, 4 s). Old mode-3 shader removed from look.ts. Editors: Paint controls (brushes, color, wet paint, shows as). Random: Paint's settings and choices in the style ranges; recolor puts the random colors in its palette; the old `style:paint` levels range dropped from patternRanges.json.
- Fixed in passing: a texture's own setting named like a general one (Protozoa "amount") showed the general range in the Lab rows.
**Checked:** tsc; headless #lab: Paint in part colors and a palette, wet and dry pictures; 🎲 × 12 no errors; all pages open with 0 errors. Visual check: other looks pixel-identical (shader text changed only).
**Not finished:** `style-paint-withB` picture still differs run to run (two films, timing); owner copy not rebuilt yet (add src/scene/paintFilm.ts, src/scene/look.ts, src/ui/styleNames.ts and the other touched files to the list); garden with many painted plants not measured; no DECISIONS entry yet. Not committed.

## 2026-12-16 — The owner's second set of Random ranges saved as the defaults

- Owner pasted an updated set. `src/play/patternRanges.json` replaced with it, again without `__general` `size` / `amount` / `m_*` (no longer read).
- New or changed: Build numbers (texture layers 1 – 2; layers on an algorithm 0 – 4; algorithm, look and surface-map chances each 0 – 1); mask size 1 – 40; own ranges for spots, veins, neon, caustics, crumpled, karst; Dream fringe / flow; Ink outline; Retro 3D (ps1); Clouds switched off.
- Every key checked against the code: all are read (now also the Build numbers and `__layerBlends`).
**Checked:** `tsc -b`, build. Test: 64 entries load; 29 textures can be picked; Size always inside its range; switched-off textures never picked (0 of 689). 2000 builds: algorithm base 53 %, with 0 – 4 layers each about evenly; Natural / Pearl bases have 1 or 2 layers; 252 got a drawn look. Headless #lab 🎲 All × 12, 0 errors. Owner copy rebuilt. Not committed.

## 2026-12-15 — The owner's Random ranges are the site's defaults

- Owner pasted their whole Lab ranges ("这是我定的min和max"). Saved to `src/play/patternRanges.json`, the committed defaults every browser starts from (a browser's own Lab edits still win over it).
- Left out: `__general` `size`, `amount` and `m_*`, the old shared "Every pattern" settings removed in the entry below; the code no longer reads them. Every other key was checked against the code (textures, their settings, style settings, general and mask numbers, blends): all are read.
- `lab/patternRanges.ts`: the JSON import is cast through `unknown` (JSON gives `number[]`, not `[lo, hi]`).
- 13 textures Random may pick have no own Size, so they use the default 3 – 14: scales, circles, clouds, crumpled, karst, neon, processedWood, paving, rust, tiger, zebra, gasGiant, hammered.
**Checked:** `tsc -b`, build. Test: the file loads (59 entries); 30 textures can be picked; Size always inside the owner's range; textures switched off were never picked (0 of 682 layers). Headless #lab 🎲 All × 12, 0 errors. Owner copy rebuilt. Not committed.

## 2026-12-15 — No shared "Every pattern" ranges; all unused code removed

- Owner: "去掉Every pattern 所有纹路的全局设置 / 清理所有代码".
- **Shared ranges removed** (`lab/patternRanges.ts`, `lab/LabPanel.tsx`): gone are `commonSpan`, `MERGED` / `mergedOf` / `mergedSpan` / `valueAt` (and their tables), the "Every pattern 所有纹路" block, and the "shared 共用" labels. Each texture's rows now say "set 已设", "default 默认" or "not set: stays at its default"; "Not set 不设（用默认）" clears a row. `rollParams` = own range else default; `commonSpanOf` = own else the built-in default range.
- **Unused code removed, project-wide** (found by `tsc --noUnusedLocals --noUnusedParameters` plus a scan for exports no file uses, repeated until both were empty):
  - Unused exports: `drinkField` (envField), `lifeSpan` and `lapsePace` (gardenStore), `defaultMat` (shapeMaterials), `budDefaults` (budForm), `inBloom` (bloomStyle), `setSeedlingOnly` and the dead saved-setting read (reveal), and `TickTimeline` / `TimelineMark` (Construct), together with its ~30 lines of `.ed-timeline` / `.ed-bar` / `.ed-ruler` / `.ed-tick` / `.ed-mark` / `.ed-needle` / `.ed-info` CSS in play.css and haze.css.
  - The 19 unused names (GardenView `inBloom` / `quietParts` / `POOR_BLOOM`; VineView `sampleField` / `VineOptions` / `PlantLook` / `PROP_MAT`; bloomStyle `mixHex`; Botanical `useRef` / `sproutChance` / `MAX_PRUNES` / `water`; Construct `STAGES` / `stageOf` / `life` / `lifeOf` / `cycleDays`; SimpleStyle `ReactNode`; Walk `FAST`; Plant `StemTube`; Panel `material`), plus `pctFmt` (LabPanel).
  - Kept: `src/dev/attachCheck.ts` (run by every `npm run build`) and `src/dev/perfProbe.ts` (the speed-test tool, loaded by hand).
**Checked:** `tsc -b`; unused names 0; unused exports 0. `npm run build` (attachment check: 90 plants, 0 loose). `tools/visual` check: 203 cases, 0 differ. Ranges test, 500 rolls: own ranges used, unset → defaults, old shared values ignored, 0 wrong. Headless: player, #builder, #lab, #digital, #motion, #pattern, #paint all open with 0 errors; #lab 🎲 All × 12, 0 errors, "Every pattern" no longer shown. Owner copy rebuilt. Not committed.

## 2026-12-15 — Style & Pattern refactor, Phase 7: clean-up of code proven unused

- Owner: "清理确认不用的旧代码。"
- Found by `tsc --noUnusedLocals --noUnusedParameters`, compared with the last commit (159338c), plus a search for exports no file imports. Only what this work left unused was removed: in `lab/labStore.ts` the old Random's style list `STYLES`, blend list `BLENDS`, `rnd`, and the `PATTERNS` / `PatternType` imports; in `lab/patternRanges.ts` `pickStyle` (the Random no longer picks a Style; Build does). 19 unused names that were already unused at the last commit (Garden, Botanical, Construct, Walk, Plant, Panel, SimpleStyle, bloomStyle, VineView) belong to other features and were left alone. No shader, style, editor or saved-data path was removed: the six algorithms, the looks, Pattern, Field and the Style picker (still used by the Builder) all stay.
- `tools/visual`: the reference pictures were written again in one full run (the parity ones came out byte-identical); `layers-on-B` had been made in a short run and was 1 px off by 1 in every full run.
**Checked:** `tsc -b`, builds; no newly unused code left. `tools/visual` check twice: 203 cases, 0 differ. Random test (limits) as before; headless #lab 🎲 All × 12, no errors. Not committed.

## 2026-12-15 — Style & Pattern refactor, Phase 4: texture layers over the six algorithms

- Owner: "做第 4 步".
- `scene/patternLayers.ts`: `over: "output"` — on Dream, Frost, Heat, Aura, Glitch, Hydra the layers go over the algorithm's finished color, just before each `<colorspace_fragment>` (their fragment shaders have no `<common>`: the layer code is put at the top with it). The algorithm itself runs unchanged underneath; halos (Dream, Aura) are their own material and get no layers. No layer on → no patch.
- `partMaterial.ts`: `overLayers` on the six. `recipe.ts` `takesLayers` (every material); the Lab's Build panel shows Pattern layers on all eight materials.
- Random (Build): an algorithm base now gets 0 – 2 textures over it ("Texture layers on an algorithm", new range under Build).
- `tools/visual`: 6 `layers-over-*` cases (spots + surface stripes over each algorithm).
**Checked:** `tsc -b`, builds. Visual check: the 64 style cases and all 185 parity cases 0 differ (pixels and shader text); `layers-on-B` 1 px off by 1 again in the full run (new case only, GPU). The six with layers: no shader errors, each algorithm still recognisable under the textures (contact sheet). Node, 600 random looks: about 2 in 3 algorithm bases carry 1 – 2 textures. Headless #lab: 🎲 All × 12, no errors. Not checked: phones, garden speed. Not committed.

## 2026-12-15 — Random: the look comes from the textures (no Style + Pattern draw)

- Owner: "我不想要风格和pattern是分开的,我想要texture randomnize 形成这个style" — restated and confirmed ("对，照你说的做"), with the six own-algorithm styles treated as textures.
- `patternRanges.ts` Build: `buildMaterial(m, ramp, extra)` replaces "pick a Style, then maybe a Pattern". A base Natural / Pearl gets 1 – 4 random texture layers (`randomTextureLayer`: a texture from the Pattern groups, size / opacity (its Amount) / sharpness / own settings in their ranges, a color from the palette, a blend, sometimes the along-surface map); or (by "Algorithm texture chance") the base is one of Dream, Frost, Heat, Aura, Glitch, Hydra, whole and exact, numbers rolled in their ranges and recolored; a Natural base sometimes gets a drawn look ("Drawn look chance"). The old Pattern and Field are left off in random looks (layers replace them). On Pearl (white base) layers only get Normal / Multiply, the others would not show. Layer B is another build over the mask, so an algorithm texture can also come as the masked layer.
- `labStore.ts`: Lab 🎲 All / Textures, "Random all parts" and `randomLook` (Styling's Wild) all use it. The Lab button "Styles 风格" is now "Textures 纹路".
- Lab "All random settings": "Styles" became "Build 构成" (texture layer count 1 – 4, algorithm texture chance, drawn look chance, along-surface chance, texture layer blends) + "Bases", "Algorithm textures", "Drawn looks" (each with its check and numbers, as before).
**Checked:** `tsc -b`, builds. Node, 600 random looks: Natural / Pearl bases always have 1 – 3 layers (each count about as likely), algorithm bases none, no old Pattern / Field; all 5 blends; ~25 % along the surface; B often an algorithm. Limits held (4 layers, no algorithms, always a look, only Multiply, no Pearl, no Toon → 300 looks all so). Pearl: 800 looks → only Normal / Multiply. Headless #lab: 🎲 All × 12, no errors, layers visible on Pearl after the blend fix. `tools/visual` check: the 185 parity cases 0 differ (renderer not changed); `layers-on-B` 1 px off by 1 again in a full run (GPU, new case only). Not checked: phones, garden speed with many layered plants. Not committed.

## 2026-12-15 — Every texture lists all its lowest / highest

- Owner: "把所有的最高最低给我我重新设置" (after asking why many textures had none: their settings had all gone into the shared groups).
- "All random settings → Pattern groups": each texture (and variant) now lists every setting — Size, Amount, Sharpness, then all its own sliders, including the ones in a shared group and the "no visible effect" ones (marked). A row shows the range in use and where it comes from ("shared 共用: <group>" or "own 单独设"); moving a slider sets it for that texture only; "Use shared 用共用" clears it.
- `patternRanges.ts`: `commonSpanOf(type, key)` (a texture's own Size / Amount / Sharpness, else the shared one; `rollCommon` uses it), `ownSpan`; `rollParams`: a texture's own range wins over its shared group and over NO_EFFECT, then the group, then the default. Ranges already set elsewhere are unchanged.
**Checked:** `tsc -b`, builds. Node, 500 rolls: Zebra thinness own 0.3–0.4 inside a shared Coverage of 90–100 %, Rust noise own, Marble size own 20–22, Spots amount own 0.1–0.2 → all inside; Clouds density and Noise size still follow the shared ranges; 0 out of range. Headless #lab: Marble shows 6 rows, Spots 3, marked shared; no errors. Not committed.

## 2026-12-15 — Pattern layers easier to find (owner: "我不会用在哪用")

- The Lab had two things called "Recipes / Recipe 配方" (saved experiments; the new panel) and two called "Layers 图层" (the A / B list; the new fold), and the pattern layers sat inside a closed fold. Now: the panel is "Build 构成 (Material + Pattern layers + Effects)", the Pattern layers list shows right under Material with a one-line hint and "+ Add pattern layer 加一层图案", and the fold with the old Pattern / Field lines is "Pattern & Field 图案 · 图案场".
**Checked:** `tsc -b`, builds; headless #lab screenshots before / after "+ Add pattern layer": spots on all four specimens, no errors. Not committed.

## 2026-12-15 — Style & Pattern refactor, Phase 3: Pattern Layers

- Owner: "开始第 3 步".
- Spec: `MaterialSpec.layers?: PatternLayer[]` (max 4; `PatternLayer` = on, type, scale, color, opacity, blend normal / multiply / screen / add / overlay, sharp, bleed, flow, map, TSL params / colors; `LAYER_DEFAULT`, `MAX_LAYERS`, `LAYER_BLENDS`).
- `scene/patternLayers.ts` (new): each layer is the shared texture engine (`textureSetup`, prefixes L0 – L3) in the part's own shader; the layers share one set of varyings (solid "La", plus surface "Lb" only when a layer uses the surface map) so 4 layers fit phones' varying limit. Inserted just before `<alphamap_fragment>`: after the Pattern, Field, Input; before Saturation / Contrast, lighting and looks. A TSL texture is a full color image (as in Pattern). No layer on → no patch: the program is the one from before. Natural, the 8 looks, Pearl (MeshMatcap), and layer B (the same build). Wear stays off when a layer is on (as with a Pattern). Flow clocks: `userData.layerTimes`, ticked by `tickMaterials` and the garden batch (`batchPatch.ts`).
- Lab Recipe → Layers: "Pattern layers" list (top first): add (up to 4), eye, up / down, remove; texture, blend, opacity, color, scale (or the TSL texture's own sliders and colors), sharp, bleed, flow, map.
- `tools/visual`: shader compile errors now fail a case; 12 new `layers-*` cases (one layer, four layers, with Pattern + Field, on Toon, on Pearl, on B, flowing, each blend alone, an off layer).
- Owner asked mid-step why many textures have no lowest / highest of their own: 11 basic / surface patterns have no own settings, 25 TSL textures have all theirs in the shared (merged) groups, 8 keep own rows. Offered: list each texture's shared settings under it, with an optional per-texture range. Waiting for the owner.
**Checked:** `tsc -b`, builds. Visual check, the 185 parity cases: 0 differ (pixels and shader text). `layers-off` (a layer with its eye off) = Natural default, same picture and same program. Layer cases: no shader errors; repeat 0 px on two runs (one earlier full run had 1 px off by 1 on `layers-on-B`, not seen again). Headless #lab: + Layer twice → two spot layers on all four specimens, no errors. Contact sheet looked at: blends, surface stripes along each blade, Pearl, B. Found while checking: a TSL texture (e.g. Marble) covers the whole part, and Screen / Add / Overlay of light colors hardly show on untinted Pearl (its base is white) — noted in the editor. Not checked: phones (varying / uniform limits with Pattern + Field + 4 layers), the garden with many layered plants (speed). Random / Wild do not make layers yet (Phase 6). Not committed.

## 2026-12-15 — Style & Pattern refactor, Phase 2: every style setting in the Lab and its Random

- Owner: "开始第 2 步".
- Editors: compared every field of PearlSpec, DreamSpec, GlitchSpec, FrostSpec, HeatSpec, AuraSpec, the Hydra GlitchFxSpec and LookSpec with the Lab editors: all are already editable (Hydra's through GlitchFxEditor; Trails / drift are screen-effect only and not used by the Hydra material). No editor change needed.
- Random ranges (`lab/patternRanges.ts` STYLE_LIST, "All random settings → Styles"): added the numbers that had no range: Hydra repeat X / Y, thin bands + step, cells across / down, blocks + block size, offset, dither, stripes + width + from level, grain, jumps / sec (and widened its flow 0–2, columns 1–12, rows 1–24, contrast 0.3–4 to the editor's limits); Frost layer from / to / end fade; Heat palette cycling. New: choices (`StyleChoice`): Hydra source and invert, Frost second layer, Heat palette, Pearl tint. A choice keeps the default until its "Random picks" box is ticked (`params["key?"]`), then picks among the ticked options (`params["key=value"]` = left out). More whole-number keys are rounded. Colors were already rolled by `recolorStyle`.
**Checked:** `tsc -b`, builds. Node: with nothing set `rollStyle` returns the same material for all 16 styles; all 109 style settings written at their highest reach their field; Hydra source limited to Bands + Cells and cells across 10–20 → 400 rolls: only osc / voronoi, all whole numbers in range, invert untouched. `tools/visual` check: 185 cases, 0 differ. Headless #lab: Hydra range opens, Source → Cells shows on the tray, no errors. Not committed.

## 2026-12-15 — Style & Pattern refactor, Phase 1: Recipe panel in the Lab

- Owner: "开始第 1 步".
- `src/recipe/recipe.ts` (new): a stored `type` read as Material (natural, pearl, dream, frost, heat, aura, glitch, hydra) + look Effect (the 8 looks, Natural only); `typeFor` / `chooseMaterial` / `chooseLook` write back only `type`. Effects (looks, Edge, Color, Light map, Wear) on Natural only; Pattern on Natural; Field on Natural and Pearl, as the renderer does today.
- `src/lab/RecipeEditor.tsx` (new), on top of Lab layer A and layer B: Material choice; Effects (look + its settings, Edge fade / Outline / Grain / Glitch, Saturation / Contrast / Light map, Wear: the Lab had no place for these before); Layers (Pattern listed, edited below as before; Field on / type / scale / shape / distort / coverage / softness / color / relief). On the six own-shader materials a note says Effects are not offered (no approximations). `MaterialEditor` takes `recipe` to hide its own Style picker and look controls in the Lab (everywhere else unchanged).
- Texture relief is not in the Lab's Layers yet: the Lab tray does not pass a texture to the material (LabView), so it would not show; adding it changes the tray picture, left for a step with a new baseline.
**Checked:** `tsc -b`, builds. Node: all 16 styles map to Material + Effect and back to the same `type`; choosing patches only `type`; no look on non-Natural materials. `node tools/visual/run.mjs check`: 185 cases, 0 differ (pixels and shader text). Headless #lab: Effects → Toon and Layers → Field Cells draw on the tray, layer A reads "Toon", no errors. Not committed.

## 2026-12-15 — Style & Pattern refactor, Phase 0: visual baseline

- Owner: "照做" to the plan's five questions (DECISIONS.md: baseline = working copy, Field as a layer source, 4 layers max, no looks on the six own-shader styles, baseline pictures committed).
- `tools/visual/` (new): `render.html` / `render.ts` draws the Lab's four specimens through `buildPartMaterials` with fixed canvas (256², DPR 1), camera, Lab lights + room light, ACES tone mapping, background and time; `run.mjs` (Vite dev + headless system Chrome) writes `baseline/<case>.png` and `programs.json` (a hash of each compiled GLSL program), or checks against them (pixels and shader text; red difference maps into `out/`, git-ignored). 185 cases: 16 styles × default / set / moving / with B, 4 blends × 2 masks, 54 patterns as Pattern and as Mask, 4 Field types, Field on Pearl.
- No renderer code changed.
**Checked:** baseline written (185 cases, 4.3 MB, ~1.5 min); `check` right after: 0 of 185 differ (pixels and shader text), no page errors; contact sheet of the 32 "set" / "with B" cases looked at, all 16 styles draw. Not covered yet: a whole plant (instancing, batching) — the specimens share the material pipeline. Not committed.

## 2026-12-15 — Style & Pattern refactor: analysis and plan (no code)

- Owner's brief: rebuild the Lab's Style and Pattern systems into Material + Pattern Layers + Effects, Styles as editable Recipes, A/B + Mask kept, strict visual parity, baseline images first, no extra mesh / pass per layer. "Analysis and plan first, don't change code."
- Read every style's build path (`partMaterial.ts` buildMaterial, look.ts, matcap.ts, dream / frost / heat / aura / glitch / hydra materials) and the pattern engines (`texture.ts`, `glsl.ts` patternAt / surfPattern, `tslTextures.ts` BODY, `field.ts`). Written up in `docs/STYLE_PATTERN_REFACTOR_PLAN.md`: 4 render mechanisms (Natural PBR; the 8 looks = Natural + a final patch; Pearl matcap; 6 own shaders kept whole), 54 patterns in one engine (6 basic, 6 surface, 42 TSL), Recipes as a read-time view of today's fields, Pattern Layers as extra `textureSetup` prefixes in the same shader, a visual regression harness as Phase 0, 7 phases each at zero pixel diff, 5 questions for the owner.
**Checked:** pattern counts from the real modules (54: TSL 42, basic 6, surface 6). No code changed for this. Not committed.

## 2026-12-15 — Glitch on the surface; styles' own colors in the Random

- Owner (screenshots of Glitch and Hydra in the Lab): "this effect should stick to the surface, not be a mask, and its colors should be randomized; can picture 2 be reached with the existing textures' settings?"
- `scene/glitchMaterial.ts`: stripes, bands, accent blocks and grain were in screen pixels (gl_FragCoord), so they stood still while the plant moved, like a mask. Now in the part's surface coordinates (aAcross × aAlong × 150, as hydraMaterial.ts does): they wrap round and move with the part. Stripe width and band size keep their meaning in those units (no device-pixel factor).
- `patternRanges.ts` `recolorStyle`: Glitch (dark / mid / light + two accents), Hydra palette, Pearl's four, the drawn looks' paper / ink (+ Airbrush lines), Frost edge / layer colors, Aura palette / glow, Heat palette and core take the look's random palette (dark → light) and two fresh accents. Used by `randomLayer`, `randomLook` and the Lab's Colors button. Before, they kept their defaults: Glitch was always grey + green, Hydra always mint + violet.
- Picture 2 (Hydra): its swirls come close with a pattern texture (Fordite / Crumpled with high Sharpness and a 3-color ramp); its shifted rectangular blocks no pattern has. Hydra already draws on the surface; it stays a style, now with random colors. Not tried as a render.
**Checked:** `tsc -b`, builds. Node: 400 randomLooks gave 15 / 21 / 27 different Glitch / Hydra / Pearl colors. Headless #lab: Glitch with Colors: new colors, stripes follow the ball to its poles and bands run along the part, no errors. Not committed.

## 2026-12-15 — Lab starts with layer B off

- Owner (screenshot of the Lab ball): "why does your default always have these cracks?" They were layer B: the Lab's start (labStore `start()`, since acc52f0) turned the default Mix on: Pearl through a Cells mask, 6, half each, so pale lines showed on every new experiment and after Reset. Owner: "turn it off".
- `start()` now keeps B off (A alone, clean); Reset goes there too. The "Pearl Cells 默认" starter keeps B on, so that look is still one click away. Other starters set B themselves.
**Checked:** `tsc -b`, builds; headless #lab: plain pink petal / ball, B listed as off, no errors. Not committed.

## 2026-12-15 — Lab ranges: styles and mask too

- Owner: "the lowest / highest settings should also take the styles' and the mask's".
- `patternRanges.ts`: STYLE_LIST = the Random's 16 styles, each with its own numbers (Natural translucency / glow; Pearl highlight / softness / edge / light; Dream; Glitch; Hydra; Frost; Heat; Aura; the drawn looks' size / levels / outline, Airbrush gap / edge light / chrome). Per style (`style:<type>`): In Random, and a range per number (not set = the style's default, as before). `pickStyle`, `rollStyle`, `withStyleValues` (sub-specs like Aura start from their default; levels / rows rounded).
- Mask (layer B): Layer B chance (was 0.6), Mask size (was 2–14, now its own, not the patterns' Size), sharpness, smear, drift, invert chance (was 0.5), Along / Up chance (was ~2 in 46), Layer B share and edge softness (moved here from Look), and which blends Random may use (`__blends`). `randomMask` / `randomLook` / `randomizeParts` use them.
- Lab list: Look → Styles (each a row: check, Show lowest / highest / Roll, its numbers; moving one shows it on layer A) → Mask (moving one shows it on layer B, turned on) → Every pattern → textures.
**Checked:** `tsc -b`, builds. Node: only Aura + Toon checked, Aura strength 1.8–2 / levels 2, Toon levels 3–4, layer B always on, mask size 30–31, no invert, no Along / Up, only Multiply: 300 randomLooks, 0 outside, A and B only Aura / Toon. Headless #lab: groups in order, Aura opened shows 11 rows and draws Aura on the tray, 4 blend checks, no errors. Not committed.

## 2026-12-15 — Lab ranges: judged by eye; look-alike textures joined, dead settings out

- Owner: "judge by eye, take out what looks the same" (both patterns and settings), then "if they look the same, merge the settings that change them, so one texture reaches different effects".
- All 54 patterns drawn side by side, and every TSL setting at its lowest and highest (headless Chrome, the project's GLSL; scratch script).
- Look-alike textures joined (`patternRanges.ts` FAMILIES): Noise + Perlin + Static, Scales + Voronoi + Hammered, Cells + Paving, Dots + Polka + Halftone, Stripes + Zebra + Circles, Tiger + Processed Wood. Random (`pickPattern`) picks a texture, then one of its checked variants, so a family is no more likely than another texture; the texture gets the variants' settings (Balance / Contrast, Facet, direction …). 44 textures in Random. Lab list: a family is one row with its variants inside, each with a check, Show lowest / highest / Roll and its own settings.
- Settings with no visible change from lowest to highest, or the same change as another of its pattern, are left at their default, not rolled, not listed (`NO_EFFECT`): Veins Reticulation / Organelles, Rust Noise / Noise Scale, Smoke Details, Circle Decor Grains, Bricks Joint Span, Wood Fiber Density, Cork Straight, Protozoa Amount (= its Scale).
**Checked:** `tsc -b`, builds. Node: 44 textures usable; 4000 picks: Noise family 89 (Noise 30 / Perlin 25 / Static 34) vs Spots 98; Perlin unchecked → 0 of 2000. Headless #lab: Noise row shows Perlin / Static variants, no errors. Not looked at: the settings that only change color (grey pictures show the value). Not committed.

## 2026-12-15 — Lab ranges merged by how the shader works

- Owner: "merge when different textures use the same principle" (the merge below went by name and meaning).
- `patternRanges.ts` MERGED regrouped by the GLSL in `tslTextures.ts` BODY, member = "pattern.setting" (the same name can work differently: Zebra Thinness moves a threshold, Marble Thinness narrows veins). 127 TSL settings → 14 merged: Inner zoom (every Scale, e^scale), Coverage (threshold offset; Zebra Thinness, Waves Level flipped), Contrast (noise multiplied), Edge softness (smoothstep width), Band count, Detail layers (octaves; Brain Smooth flipped), Fine grain, Grain size, Warp (domain warp; Cork Straight flipped), Stretch, Line / dot size (Grid / Marble Thinness flipped), Color variation, Grain angle, Speed. 19 unlike any other keep their own range in their pattern (e.g. Wood Fiber density, Bricks Shift, Zebra Phi / Theta, Waves Height).
**Checked:** `tsc -b`, builds. Node: every member exists in TSL; 19 left own; Coverage 90–100 % → Zebra Thinness 0.05, Clouds Density 0.93. Headless #lab: 43 rows (7 look, 3 common, 14 merged, 19 own), no errors. Not committed.

## 2026-12-15 — Lab ranges: alike settings merged

- Owner: "merge every setting in there that is alike into one".
- `patternRanges.ts`: Size, Amount, Sharpness are one range for all patterns (`commonSpan`, in `__general`). The 59 own settings of the TSL patterns are merged into 13 (`MERGED`): Inner scale, Density / count, Thickness (Thinness flipped), Blur / soft edge, Noise / grain, Noise size, Wobble / turbulence (Straight flipped), Strength / contrast, Variation, Length, Direction, Balance / level, Speed. Their spans differ per pattern, so a merged range is a share (0 – 100 %) of each pattern's own span (`valueAt`); not set = each pattern keeps its default. None is left per pattern; a pattern row keeps its In Random check and Show lowest / highest / Roll.
- Lab list: Look (7 general) → Every pattern (Size, Amount, Sharpness + 13 merged, each "Not set" to clear) → patterns by group. A merged slider shows its value on the pattern opened last (or the first that has it).
- Ranges set per pattern before this (only in the owner's browser, same day) are no longer read for Size / Amount / Sharpness or merged settings.
**Checked:** `tsc -b`, builds. Node: all 59 settings fall in a group; Thickness 90–100 % gives Marble thinness ≤ 1 (of 0–10), Zebra ≤ 0.1, Protozoa fat ≥ 0.9; Size 5–6 holds, 0 of 800 outside. Headless #lab: 23 rows, no errors. Not committed.

## 2026-12-15 — Lab: lowest / highest of every random setting, with its effect

- Owner: "in the Lab I want to set the highest and lowest of every pattern", then "I set them by hand: list every usable setting at the bottom of the Lab, let me set max and min, and show the effect".
- `lab/patternRanges.ts` (new): per pattern In Random on/off and a [low, high] for Size, Amount, Sharpness and each of its own settings (tslTextures); General (`__general`): Gloss, Metal, Iridescence, Sheen, Color repeat, Layer B share and edge softness. Missing = the Random's old ranges / the setting's default. Stored in localStorage `lab-pattern-ranges`; under `vite` also written to `src/play/patternRanges.json` (vite.config.ts `/__ranges`), which is the site's default once committed.
- `labStore`: `randomMask` / `randomTexture` / `randomLook` / the toolbar Random roll inside the ranges (pattern pick only among checked ones). So Styling's Wild (randomLook) does too.
- `LabPanel` last section "All random settings": General rows, then the 54 patterns by group, each a checkbox (In Random) and closed rows with Lowest / Highest sliders. Opening a pattern or moving a slider shows that value on the Lab tray (layer A, Natural); Show lowest / Show highest / Roll; Reset; Copy all.
**Checked:** `tsc -b`, builds. Node: 300 randomLooks with only Marble + Tiger checked and Marble's ranges set: only those two picked, nothing outside the ranges. Headless Chrome on #lab: 54 patterns listed, Marble opened and Show highest put Marble on the tray, no errors. Phone layout not looked at. Not committed.

## 2026-12-15 — Wild is the Lab's Random again

- Owner: "put the Styling randomizer from before the change, like the Lab's, back as Wild; this version is still wrong" and "don't take the presets directly, follow the Lab's randomizer". The preset looks and the made-up layer of the entry below are gone.
- `pattern/wildLayer.ts` rewritten: `wildLook(part)` = `labStore.randomLook` (what Construct's Styling Randomizer used before 8938739): any of the 16 styles, fresh palettes, often a pattern, and 6 in 10 a layer B with its own style and colors over a random mask and blend. Whole plant: one look on every part; Mix parts: one each. Keep Color: the part's own colors (`rampFrom`) in place of the palettes. `Style.look` replaces `Style.layer`; `putStyle` lays it instead of the pattern and keeps the part's Texture; Mild / Medium go back to one layer. The Wild tiles show the look with its layer B.
**Checked:** `tsc -b`, builds. Node, the real code: three whole-plant Wilds (Dither + Aura B, Toon, Hydra + Airbrush B), Mix parts (Toon / Dither / Glitch, each its own B), Keep Color (own colors), Medium after (Natural pattern, B off). Headless Chrome: four Styling Wilds, each a different look. Not committed.

## 2026-12-15 — Pearl's own controls; two-layer looks back in Wild

- Owner asked whether Jade Thistle's styling can be made with today's Styling. It can't: Pearl (a matcap: it ignores Metal and Glass) with four set colors, and a second layer B (Airbrush, masked by scales). Owner: "add Pearl's four colors and Pearl with Metal / Glass"; then "look at the Styling before it was made simple; add it to ours; the two-layer textures can come up in Wild".
- Surface with Pearl on shows Pearl's own controls (`SimpleStyle.tsx` PearlControls): Body, Shadow, Glow, Highlight colors; Highlight size, Softness, Edge, Light from; Pearl colors or × part colors; the surfaces to leave it. The light sliders are hidden there: they did nothing on Pearl (no Metal or Glass on a matcap), moving one only turned Pearl off.
- Pearl now draws the Pattern and the Texture (`partMaterial.ts` pearl branch; `patternStyle.ts` fieldOf / isOlder / CLEAR keep Pearl; `surfaceTexture.ts` roughness only under STANDARD).
- `pattern/wildLayer.ts` (new): Variation → Wild gives a second layer about half the time: half of those a preset's (starters + presets) whole two-layer styling part by part in turned colors (own colors with Keep Color), half the Wild pattern as A with a new B: a random look (Natural metal / iridescent, Pearl, Airbrush, Toon, Halftone, Dither, Paint, Retro 3D, Frost), colors, mask (20 patterns), size and blend. Not with Keep Pattern or Keep Surface. `Style.layer`, `putStyle` lays it; Mild / Medium take it off again (putField). The six Wild tiles show it too.
**Checked:** `tsc -b`, both builds. Headless Chrome: Jade Thistle shows the Pearl controls, Cells and Scaly draw on its Pearl; Styling's Wild clicked 8 ×, one brought a Pearl preset look. Node, the real code: 400 Wild plans = 53 % none, 22 % preset look, 25 % new layer; both kinds land on petals, leaves and stem, and Medium takes B off. The layer pictures were not looked at one by one. Second layers draw the part again (PERFORMANCE_RULES 9), only where Wild put one. Not committed.

## 2026-12-15 — Garden holds 500 plants

- Owner: "plants up to 500". `MAX_PLANTS` 200 → 500, `MAX_WITH_SEEDS` 300 → 750 (1.5 ×), remains drawn `MAX_PIECES` 3 200 → 8 000. `PERFORMANCE_RULES.md` rule 6 updated.
**Checked:** `tsc -b`, both builds (owner's copy and local `dist`); the built copy has 500 and 750. Speed with 500 grown plants not measured. Not committed.

## 2026-12-15 — Texture for plant surfaces; fallen remains stay until Clean

- Owner: "every plant surface is smooth; are there more choices?" → picked: a row of ready textures, and a light texture by default; plus the Paint page in their copy.
- `scene/surfaceTexture.ts` (new): a relief on top of a Natural part's colors and Pattern: Smooth · Fine · Wrinkled · Dimpled · Pebbled · Scaly · Cracked, with Depth and Size. Drawn in the part's rest position, so it follows bends; each copy its own stretch. Type, depth and size are uniforms (one program for all). Fine detail fades out by its own size, so far parts don't sparkle. In the garden (lite) the slope comes from neighbouring pixels, as the Pattern does.
- `plant/spec.ts`: `MaterialSpec.texture?` (`TextureType`, `TextureSpec`). Missing = the part's light default (`textureOf`): petals / sepals / stem Fine, leaves Wrinkled, center Pebbled, fruit Dimpled. So the presets and the owner's flowers now have a little texture too; Smooth turns it off per part.
- `play/SimpleStyle.tsx`: Construct → Styling → **Texture** module after Surface (for Whole or one part).
- Paint (`#paint`, the other session's work: `src/paint/`, `App.tsx`, `ModeTabs.tsx`, `Panel.tsx`) is built into the owner's copy too. Not committed.
- Owner: "fallen leaves should go only with Clean, never disappear for no reason; a small part may rot". `isLitter`: every plant that ends (withered, pulled, or at the end of its life) leaves remains until Clean; only `rotsAway` (15 % of plants, by id) rot over ROT_DAYS. `Litter.tsx` draws remains of every ended plant (before: plants with a good fate left none) and keeps up to 3 200 pieces (was 1 600: past it the oldest vanished).
**Checked:** `tsc -b`, builds. Texture in my own headless Chrome (scratchpad script), Construct close-ups of two presets: every texture shows on petals and fruit, the default is a light grain, Smooth is as before. Before the fix the relief was too shallow to see (depth ×3.75). Shader count: on the main view moving Depth / Size / pattern Scale makes no new programs; the small picture canvas (168 px, Thumbs) makes 11 per change, which it didn't before for a Pattern change — not found why; it compiles without stopping the page. Remains: logic only (rot share 14.6 % of 5 000 ids); not watched in a garden. Phone layout of the Texture module not looked at.

## 2026-12-15 — Painted Plant page (#paint)

- Owner: copy the plant debug screen and lay a paint material (like justpainting.wtf's wet / dry paint) over the plant's surface, so it looks built up from paint; only the plant's debug panel, nothing else.
- New `src/paint/`: `#paint` tab "Paint 颜料". Left: a Paint section, then the Builder's Plant Type, part sections and Architecture (exported `Section` / `PartSection` from `ui/Panel.tsx`; same plant store as #builder). Right: the plant alone on a plain background (no ground, grass, effects).
- `paintSim.ts`: two half-float textures (WET: colour × µm, µm; DRY: colour over a 0.5 grey ground, µm), ping-ponged; brushes (CPU) walk curved strokes in a tiles × tiles atlas and draw this frame's deposit with bristle streaks; one step lands it, lets film over 90 µm run toward the tip or base (Bingham thin film), and dries µm/s into the dry stack, with stochastic rounding so tiny changes count.
- `paintSurface.ts`: one more `patchShader` (last) on MeshStandard / Physical: per copy (gl_InstanceID) one atlas square; tone mode shades the part's own colour (0.5 = unchanged), palette mode lays the paint's colour; wet = glossy, dry = matte; relief from the film's slope. Leaves, petals and buds have no UVs: `ensurePaintUv` adds (aAcross, aAlong), else a flat projection.
- Controls: Painting / Quick coat / Clear, brushes, speed, width, length, thickness, curve, bristles, colour mode + palette, light / warm variation, drying, runs + direction, paint shown, relief, wet / dry roughness, 16 or 64 different copies.
**Checked:** types; own dev server on 5177, own tab with storage writes blocked: no console errors, all 10 plant materials take the patch, the simulation fills (read back), strokes visible on stem, leaves and petals in both colour modes. `npm run build` passes.
**Not finished / known issues:** only Natural materials (Pearl, Dream, looks are left as they are). Stroke direction is in each part's own UV, not world-aware (runs go to tip / base, not "down"). Copies share 16 / 64 paintings. No hand brush yet (raycasts hit the unbent geometry, so it needs care). Flower-center pieces use a flat projection, so their strokes stretch on the sides. Not in the player site or the garden.
**Next:** owner's look round; then maybe a hand brush, world-down runs, and the paint as a Lab Layers style (the owner's rule for looks) if it should reach the player.

## 2026-12-15 — What is built follows the view's axis

- Owner: "when the player uses Top / Front / Side, what they build follows that axis" (picked B: still on the ground, but straight along the axis).
- `garden/viewAxis.ts` (new): `viewAxis.id` (set by `AxisTile.tsx` ViewSwitch while Top / Front / Side is on; free view: null) and `alongAxis`. `GardenView.tsx`: from Front a wall, a row of pillars / frames / arches, a path or a channel runs straight left – right (x), from Side straight front – back (z), from Top along whichever of the two the drag is nearer to; a drawn tube keeps its depth (Front: z, Side: x).
- Also in the owner's copy (`.claude/pushed/`) and local `dist`.
**Checked:** `tsc -b`, both builds; in my own tab on 127.0.0.1: Front, Path, a diagonal drag; from Top the path is one straight left – right band. Walls, rows, channels, tubes and Side / Top not tried one by one. Not committed.

## 2026-12-15 — Trim tool (Brush or Box, to one height)

- Owner: "add a trim tool; it trims by box or by brush; the box trims them to one height".
- Care → Trim (`Botanical.tsx` TrimPanel, `GardenDial.tsx`): Brush or Box, and a Height (0.1 – 3 m, starts at 0.6). Brush: plants under it (growing or still to come up) get that height as their most; Box: drag a rectangle on the ground (the Plant tool's Row outline, without dots), every plant in it the same.
- `gardenStore.ts`: `GardenPlant.trim` (m, saved with the plant, stays through later Grows), `trimAt`, `trimBox`, `TRIM_TOP`; brush `trimHow`, `trimTop`. `GardenView.tsx`: the stem is shortened to reach the height; what still stands above it (a rosette's leaves, a flower head) is pressed down (y scale, at least 0.15), so a trimmed patch has one top. Lower plants are left as they are; trimming again higher lets them up.
- Also in the owner's copy (`.claude/pushed/`) and local `dist`.
**Checked:** `tsc -b`, both builds; in my own tab on 127.0.0.1: Trim in Care; Box at 0.3 m trimmed 10 plants (saved `trim: 0.3`); Brush at 2.5 m size trimmed the rest (35): from the front the bed went low and level, one plant outside the brush still tall. Box drags were unreliable in a background tab (pointer moves), not the tool. Phone not looked at. Not committed.

## 2026-12-15 — More small plants, few big ones

- Owner (screenshot of a full garden): "too many, too busy; more variation in height: too many big ones, too few small ones".
- `gardenStore.ts`: `gardenSize` evens out less (small designs at most 2 ×, was 3 ×; power 0.4, was 0.6). New `drawnSize(p, kind)`: a plant's own `scale` (0.8 – 1.25) read as 0 – 1 and squared, × 0.45 – 1.5: about half the plants 0.45 – 0.7 ×, a quarter 0.7 – 1 ×, a quarter 1 – 1.5 ×. Used by `GardenView.tsx` and `Litter.tsx`. Drawing only (spacing, shade, roots, crowding unchanged); saved gardens change too, nothing in the save changes.
- Also in the owner's copy (`.claude/pushed/`, presets unlocked) and local `dist`.
**Checked:** `tsc -b`, both builds; in my own tab on 127.0.0.1: cleared the test garden, sowed Ember Orb in 12 dabs, Grow, Skip: a few large plants among many small ones. Phone not looked at. Not committed.

## 2026-12-15 — The view zooms out without limit

- Owner: "the view must be able to zoom out without limit".
- `scene/Unbounded.tsx` (new): keeps the camera's far plane past what it looks at however far it is (far = 4 × the distance, at least 1000; near = 1/1000 of it, at least 0.1). Garden (`GardenView.tsx`) and Construct (`Construct.tsx`): OrbitControls `maxDistance={Infinity}`, with `<Unbounded />`. `SmallView.tsx` no longer lowers the limit on a phone.
- Also built into the owner's copy of the pushed version with presets unlocked (`.claude/pushed/`, 159338c + `owner.ts` + these files; not committed) and into local `dist` (`VITE_OWNER=1`).
**Checked:** `tsc -b` and both builds; in my own tab on 127.0.0.1 (`.claude/pushed/`), wheel out in the garden: the whole bed shrinks to a small dot in the middle, far past the old limit (11 m), nothing cut off. Construct and the phone not looked at. Not committed.

## 2026-12-15 — Presets work in the local build

- Owner: "presets still can't be used" (in the built copy on localhost:8000, where their own flowers are).
- Presets were locked everywhere but the dev server (`OWNER` = `import.meta.env.DEV`). `src/play/owner.ts`: a local build is the owner's too when built with `VITE_OWNER=1 npm run build`; the deploy workflow builds without it, so the website stays as it was. `?player` still shows it as players see it.
- Local `dist` is built that way now. Note: a plain `npm run build` (e.g. to check a commit) locks the presets in the local copy again: rebuild with `VITE_OWNER=1` after.
**Checked:** in my own tab on 127.0.0.1, the garden's plant strip lists every preset without the preset lock ("Shift-click to mix", no `data-example`). Not committed.

## 2026-12-15 — Select in Clear: pick anything, then delete it

- Owner: "Select doesn't work; Clear gets a Select, so the player can pick anything and delete it".
- Why it "didn't work": Select picked only growing plants, so after a Grow the withered ones lying about (most of a garden) could not be picked; objects and vines never could.
- Now (`gardenStore.ts` `selectAt`, `removePicked`, `pickedProps`, `pickedVines`): the brush picks plants growing, withered or still seeds, objects (within the brush plus half their size) and vines (any point of their stroke). Delete takes it all out; a vine on a deleted object that was not picked stays where it is (as removeProp).
- Haze bar: Select moved from Build to Clear, first in the row; greyed when there is nothing to pick. Its panel: a line on how to use it; once something is picked, "Picked", what (e.g. "6 plants, 3 withered plants, 1 object"), Delete and ✕. One growing plant still shows its details. Picked objects glow green like the edited one; picked vines show their stroke as a green line (`VineView.tsx` `PickedVines`).
**Checked:** `npm run build`; in my own tab on 127.0.0.1 (apart from the owner's storage): Build no longer has Select, Clear has it first; placed an object; Select + Shift-clicks picked "6 plants, 3 withered plants, 1 object"; Delete removed them (Clear's Objects went grey, no console errors). Vines not tried (no vine in that garden); phone not looked at. Not committed.

## 2026-12-15 — Why a plant withered, and what to do

- Owner: "if a plant dies, tell the player why, so they know what to do".
- `gardenStore.ts`: a plant that withers keeps why (`why`): at Grow (fate "die" / "dud") the one or two worst conditions where it stands (`stressOf`), or "untended" when nothing is wrong there but it got too little Sun, Water and Feed, or "luck" when it was cared for and lost anyway; when its stress kills it on the way, the worst conditions then.
- `GrowRun.tsx` `Withered`: after a Grow, under the Grow buttons, "N plants withered." and one line per reason with what to do (too little sun → paint Sun or Prune what shades them; too dry → Water or a Channel; too wet; poor soil → Feed; too crowded → Thin or sow fewer; too windy; not cared for; bad luck). OK closes it. Style in `play.css`.
**Checked:** `npm run build`; the real garden code run in Node (a scratch script, not kept): 60 seeds each in dry, dark, wet and good-but-untended ground gave "Thirsty", "Too dark", "Too wet", and mostly "untended" (some "Too dark" from shading, "Hungry"). Then in my own tab on 127.0.0.1 (its own storage, apart from the owner's): edited a preset, Save went to its page in Construct, sowed 12 seeds untended, Grow, Skip: "8 plants withered. 8 too dry: Water them, or dig a Channel to them." under the Grow bar; OK closed it. Phone not looked at. **Committed and pushed.**

## 2026-12-15 — After Save, to the flower, not the Gallery

- Owner: "after Save it should jump to the other flower, not to the plant gallery". `playStore.ts` `saveEditing`: Save now goes to Construct on the saved flower's own page. Saving a changed preset makes a new flower beside it, so the row opens on that new one; saving one's own flower opens on it. It is still in hand for the garden. `GAME_DESIGN.md` updated.
**Checked:** `npm run build` (types). Not tried by clicking Save: that writes the saved flowers, and my test tab shares storage with the owner's phone viewer, so I left it. **Committed and pushed** (with the docs; the preview switches in `scheme.ts` / `main.tsx` stay out).

## 2026-12-15 — Picked options slide over, sticky (B)

- Owner picked B on `.claude/goo.html`, at its numbers (650 ms, stickiness 7). `stickySlide.ts` (new), called from `PlayApp.tsx` next to `useRelief`: when, in one group, an option loses `on` while a sibling gains it, three white blobs (back, a small middle one, front) run from the old option to the new on one fixed layer over the page, melted by an SVG filter and shown only by their soft top-left shade (multiplied). The new option's pressed picture waits (`.pl-sliding` in `haze.css`) until they arrive. Groups: the editor's grids and choices, Start from, chips, shapes, brush options, grow spans, view buttons, nav pills, looks, class rows. Not Keep (several can be picked). Off with reduced motion.
**Checked:** `npm run build`; own tab at 390 × 844, editor Parts Whole → Fruit across two lines: the neck drawn at 280 ms, after it the blobs are gone and Fruit has its pressed picture again. Big screen and the garden's groups not looked at. **Undone** the same day at the owner's word after trying it: `stickySlide.ts` deleted, its line in `PlayApp.tsx` and its rule in `haze.css` removed; `.claude/goo.html` keeps the preview.

## 2026-12-15 — Picked: a sticky slide (preview)

- Owner: after a click, can the picked state slide over with the sticky (gooey) joins? `.claude/goo.html` (not committed): the pressed floor is a layer under the words, made sticky by an SVG filter (blur, then raise and cut the alpha, then a soft inner shadow so it reads pressed in). A: the old floor lets go, a drop runs over, the new one swells. B: a front and a back of the same floor, the front leaving first, the back following, a small one between keeping the neck. Sliders for time and stickiness. Rows of three and a two-line grid of seven.
**Checked:** the page in my own tab, frames held at 40 % and 65 %: necks between old and new in both, across lines too. Not in the game yet; the game's pressed look is the relief picture (relief.ts), which the preview stands in for with a flat floor.

## 2026-12-15 — A warm middle layer; the photo's glow, worked out

- Owner: "don't change the colours, add a layer of 4C3524 in the middle". `scheme.ts` `?scheme=brown`: an SVG filter that lays #4C3524 only over the middle tones (none at the grey .5 and the slate .75 of the usual ramp, full at .62); every other colour stays exactly as it is. `.claude/covers.html` now shows Now and + 4C3524.
- Owner: work out the glow in a CRT photo of "-grotesk" (not a plain outer glow; the letters' light slightly joins). Read as: the light of nearby letters adds up and is clipped at full white, so narrow gaps fill (blur the letters a little → raise and cut the alpha, the "gooey" threshold), plus a wide faint halo, the letters themselves a little soft, scan lines. `.claude/glow.html` (not committed): Now vs New on dark and on our light screens, with sliders (core spread, bridging gain, cut, halo size and strength, softness, scan lines).
- Then (owner): the glow white after all, but one with the grey glow outside it, not a white rim on a blue glow. The light screens' filter now adds the bridged core and the halo into one amount of light and colours it by that amount: white near the letters, the aura's blue-grey where it thins out. "Core strength" control added.
- Then (owner): four layers from the inside out: the grey letters, a tight glow in their own grey, the bridged white, a wide glow in the same grey. Controls for each.
- The owner's tuned glow was tried on all of the game's text (`?glow=bloom`), then undone at the owner's word ("撤销"); only `.claude/glow.html` keeps it.
**Checked:** `npm run build`; both pages drawn. The glow is a preview page only, not in the game. Not committed.

## 2026-12-15 — The two colour schemes on every screen (preview)

- Owner: "in the preview every screen in the same colours". The cover-only shader changes are undone; instead `scheme.ts` lays a gradient map over the whole page with `?scheme=violet | mist`: an SVG filter on `<body>` (lightness → the place on the usual haze ramp → the owner's swatch there). Called from `main.tsx`; without the query nothing happens.
- So haze, word, frame, bubbles, text, plants and garden all take the scheme. Colours that were not grey (red warnings, natural plant colours) are mapped by lightness too.
- `.claude/covers.html`: Now / Violet / Mist as three phone frames you can click through.
**Checked:** `npm run build`; own tab at 390 × 844: Violet cover, Construct and editor; Mist cover and Construct; no console errors. Garden and Gallery not looked at. Speed of the filter on a real phone not measured. Not committed.

## 2026-12-15 — Trying two colour schemes on the cover

- Owner: "change the cover's colour scheme to these two and show me" (two gradients: pink-white → violet blue → olive black; pale grey-blue mist → grey-green → green-black).
- `scheme.ts` (new): `?scheme=violet` or `?scheme=mist` swaps the haze's colour ramp. Used by `hazePaint.ts` (the backdrop), `glowWord.ts` (the word) and `Title2.tsx` (grain and the cover's background). Without the query nothing changes; the haze worker (loading haze) always keeps the usual ramp.
- `.claude/covers.html` (not committed): the three covers side by side at phone size.
- Then the owner's exact swatches: violet EFEFEF, F4DFF7, CB97FF, 5A63FF, 37362B, 201E0C at the usual ramp's places (0, .12, .28, .5, .75, 1); mist F0F6F9, 727E7F, 58534A, 4C3524, 141B14 at 0, .28, .5, .75, 1.
**Checked:** `npm run build`; the three covers drawn in the owner's tab. Only the cover's colours, not the interface's or other screens'. Not committed.

## 2026-12-15 — The loading bar: 1 px, no fill

- Owner: loading bar width to 3 pt, then "the thinnest". `.pl-load-bar` height 10 px → 1 px in `play.css`; length (210 px) and the upright line's width (3 px) unchanged.
- Then "no colour for what is loaded, 1 px": `LoadBar.tsx` no longer draws the haze in the bar (one canvas and worker less while loading); only the white line and its upright mark, which moves along it.
- `.claude/loadbar.html` (not committed): the thicknesses side by side, without the fill.
**Checked:** `npm run build`; own tab: the bar is 1 px high, white with its soft light, no canvas in it, mark 3 × 1 px in #78808e, no console errors; the owner approved it from the comparison page. **Committed and pushed** (only `LoadBar.tsx` and `play.css`; the preview switches in `scheme.ts` / `main.tsx` are not committed).

## 2026-12-14 — No line under the cover

- Owner: remove "Move, and it grows" from the cover. Gone from `Title2.tsx` with what only it used (the moved state, Trail's onMove) and its style in `haze.css`.
**Checked:** `npm run build`; the cover shows only the word, no console errors.
**Committed** with the rounds below (phone layout, centered plant, arrows, ink). **Not pushed.**

## 2026-12-14 — Drawer joined, options as faint buttons, "?" in the menu on phones

- Owner: the plant drawer joined left and right; every option a faint button like Randomizer's Medium; "?" into the menu.
- **Saved Plants drawer** (phone): the whole width, so the frame joins it on both sides; its plants keep 60 px clear of the menu.
- **Options** (`haze.css`): every unpicked choice in the editor and the garden's tool options has a soft pill of light round it; picked ones are still pressed in. Phone and big screen.
- **"?"** (`Help.tsx` HelpItem): on a small screen the last bubble of the garden's, Construct's and the editor's menu; the notch on the frame is gone there. Big screens keep the notch.
**Checked:** `npm run build`; own tab at 390 × 844 (drawer open, menu items Home Back Garden Gallery ?, no notch) and 1440 × 900 (no "?" in the menu, notch shown, pills on options).
**Not finished / known issues:** Hide still stands where it made room for "?". Not on a real phone.

## 2026-12-14 — One ink, one left edge, nothing under the menu

- Owner: arrows in the grey of the plant's numbers; every left-aligned word lined up, phone and desktop; the open menu must not lie over anything (it covered Saved Plants on a phone); Top / Front / Side right under the plants; all dark blue-grey #78808e "to try".
- **Ink** (`haze.css`): `--ink` and `--ink-off` #78808e (were #454e60 and it at 0.81); the printed words' #7d869e, the views' #56678f and the disabled Grow follow. Unpicked and picked words are now one ink; picked is still pressed in.
- **Arrows**: rgba(69, 78, 96, 0.34), the numbers' grey.
- **Left edge** (`haze.css`): in the editor's columns titles, notes, the "Editing" line and "Start from" no longer stand 4 px in; the Start from row moves out by its buttons' padding, so its words are on the same edge. Measured: all on one line, 390 × 844 and 1440 × 900.
- **Menu on a phone**: while it is open, Saved Plants, the plant strip, Construct's ways out and the Gallery's top fade out (0.4 s).
- **Top / Front / Side** (phone garden): 2 px under the plant strip, so the frame joins them; Walk moved up with it and stays its own bubble.
**Not finished / known issues:** the menu's bubbles did not draw in the background test tab (their clock waits for a visible page), so only the fading was seen. Not on a real phone.

## 2026-12-14 — Phone: levels at the top, softer light, the editor joined to the frame

- Owner, from phone screenshots: what stands at the top (Saved Plants, "Start from") had no clear level; the arrows' ink and light like the other words; all light on a phone a little smaller ("blurred"); everything close to the frame joined to it; a minimum length for necks (4 px was too thin).
- **Saved Plants** (phone): a 150 px tab hanging from the frame in the middle, as on a big screen, no longer a line along the top.
- **Row labels** (Keep, Start from; phone): on their own line in the titles' ink, not one more choice.
- **Light** (`haze.css`, small): `--glow-f`, `--glow` and the words' text-shadow about half as wide.
- **Arrows**: the unpicked words' ink; their white rim and light on a wrapper (`.pl-arr-lit`, `Arrow.tsx`), since a mask cut a filter away.
- **Phone editor** (`PanelFrame.tsx`): the frame draws the shown column's pieces, titles and necks again, clipped to the scrolling sheet and redrawn on scroll; the first hangs from Plant Form / Styling by a neck; pieces near the sides grow into the frame. Replaces the CSS pieces of the entry below. Necks there are at least 16 px long.
**Checked:** `npm run build`; own tab at 390 × 844: Construct row arrows, editor Plant Form (also scrolled) and Styling; editor at 1440 × 900 unchanged; no console errors.
**Not finished / known issues:** beside the Saved Plants tab a small hole stays next to the menu (the drawer is full width since). Not on a real phone.

## 2026-12-14 — Phone layout: own bubbles, the bar's neck, the editor's levels

- Owner, from phone screenshots: Top / Front / Side with half the room between the lines; Walk its own bubble; "?" and Hide two small bubbles; the bar's bubbles joined to the wall like the others; a 1 pt outline on the two arrows; the phone editor's levels unclear, bring in the web version's joins.
- **View list** (`haze.css`): 22 px a line on an upright phone (was 30).
- **Own bubbles**: Walk, "?" and Hide stand at least 46 px from the next panel, more than the frame closes (SLOT 38, `PanelFrame.tsx`): in the garden, Construct's row (upright and lying) and the editor.
- **Bar neck** (`GardenBar.tsx` neck): its feet on the wall are always 44 px, like the menu's (gum); before, a phone's narrow bubbles made them as narrow as the neck, so it met the wall with hard corners.
- **Arrows**: a 34-unit outline in both SVGs, about 1.3 px on the row's arrows, a little less in the buttons; the row's arrows 18 × 27 px.
- **Phone editor** (`haze.css`, small): the frame has only the Plant Form / Styling names; the sections below are the editor's own CSS pieces, as on a big screen: white body, its title a tab standing on it, a neck to the next, on the haze.
**Checked:** `npm run build`; the built page in an own tab at 390 × 844: garden with Care open (neck path: 44 px feet), gaps measured (Walk 48 px, Hide 46 px), Construct row, editor Plant Form and Styling; the editor at 1440 × 900 unchanged.
**Not finished / known issues:** the garden's 3D view stayed white in the test tab, so the bumps were judged by measurement more than by eye. Not on a real phone.

## 2026-12-14 — The big plant in the middle; the owner's arrows

- Owner: in Construct's row every plant stands in the very middle, whatever its size; all arrows become the two SVGs the owner drew.
- **Centered** (`PlantPage.tsx` place): the outline of its whole turn is centered on the page's middle, both ways, and as large as fits evenly above and below (before, it stood on the foot line, so small ones sat low). Upright on a phone that leaves it a little smaller than before.
- **Arrows** (`Arrow.tsx`, `arrow-left.svg`, `arrow-right.svg`, `.pl-arr` in `play.css`): a mask in the words' own ink, in place of every ◀ ▶: the row's two big arrows, Garden / Plants, the Gallery's Garden, the garden's Construct / Gallery. "▶ Grow" is a play sign and stays.
**Checked:** `npm run build`; the built page in an own tab at 375 × 812 and 1440 × 900: three plants of different sizes centered, arrows drawn, no console errors.
**Not finished / known issues:** not on a real phone; the garden's arrows were not looked at on screen.
**Next:** the owner looks at it in the phone viewer (`.claude/phone.html`, not committed).

## 2026-12-14 — Save goes to the Gallery, randomize first, no Topiary

- Owner: after constructing and saving a plant go back to the Gallery; step one in Construct should tell players to randomize; remove Topiary.
- **Save Your Preset** (`playStore.ts` saveEditing) opens the Gallery's Plants page, scrolled to the plant just saved (`justSaved`, `PlantGallery.tsx`). The plant is still in hand when the player goes to the Garden.
- **Editor guide** (`Construct.tsx`): the Randomizer is step 1, then parts, shape, variation, save.
- **Topiary removed** everywhere: tool, panel, dial, shapes (`topiary.ts`, `TopiaryShapes.tsx` deleted), cutting of plants (`clipLayout`), its crowding exception, and its part of the attachment check. Gardens saved with shapes still open: the shapes are gone and their plants stand uncut.
**Checked:** `npm run build`; in an own Chrome, 1440 × 900 and 390 × 844, with a saved garden that had a shape: new flower, randomize, guide steps, save, Gallery, Garden, Build. No errors.
**Not finished / known issues:** not tried on a real phone. `motion.json` (the owner's button tuning) stays uncommitted, as agreed.
**Week 9's copy** on the class site has this version and the two entries below (`CTC_Graphics---Interface`, commit f4296a6).
**Next:** try it on a real phone and in Safari.

## 2026-12-14 — Browser tab icon: a glow circle

- Owner: make the favicon a glow circle. There was none before (the browser's default showed).
- `public/favicon.svg` (and `favicon.png`, 64 px, for browsers without SVG icons), linked in `index.html`: the garden's own green glow (`GLOW_GREEN` in `garden/brushGlow.ts`), spread wider so it still reads at 16 px.
**Checked:** 16 to 128 px on white, light grey and dark; a Vite build in a scratch folder links both files relatively.

## 2026-12-14 — Phone layouts, Hide panels, the cover word starts at once

- Owner: the mobile version's UI has errors; an option there to hide the panels; on the cover the word comes much too slowly, desktop and phone.
- **Cover** (`Title2.tsx`, `glowWord.ts`, `titleFont.ts`, `title.json`): the word no longer waits for the flowers (they are made while it is written) and its font is fetched with the page. First stroke about 4.0 → 0.45 s after opening, readable at about 2.5 s, whole at about 3.7 s, desktop and phone size (own warm Chrome, local server: the internet adds its loading time). The three equal copies of the starter flowers are bundled once: main script 1460 → 992 KB.
- **Small screens** (`small.ts`, end of `haze.css`): up to 900 px wide or 500 px high. Editor: flower above, one sheet below with Plant Form / Styling (lying down: beside it). Garden: CARE / PLANT / BUILD / CLEAR over the whole width, dial and panel above it; upright the camera stands farther back so the bed fits (`SmallView.tsx`). Row: numbers across the page, all foot buttons inside. Gallery: filter on its own line.
- **Hide / Panels** (`SmallFold.tsx`): puts the panels away on small screens; ☰, Grow and the garden's bar stay.
- One finger paints in the garden, two fingers turn and zoom.
**Checked** in an own Chrome with touch at 390 × 844 (row, editor, sowing, growing, Hide, Save, Gallery), 844 × 390 and 820 × 1180 (editor, garden), 1440 × 900 (garden): no errors.
**Not finished / known issues:** not tried on a real phone or in Safari. One earlier phone run stopped answering while growing 16 heavy flowers; the cause was not found, and two later runs with fewer seeds went through.

## 2026-12-15 — Less work for the graphics card: editor, sowing, growing

- Owner: check whether the slow places are those of the pasted list, then least memory and fastest, then push. Looks and detail stay.
- **Editor** (`scene/DepthFirst.tsx`): depth first, color after; the glass picture half size; parts built of pieces no finer than a pixel at the closest view (`SightContext`). A picture, with → without depth first: Violet Coral 181 → 74 ms, Mosaics Lotus 79 → 32, Melon Bouquet 124 → 81, Ember Orb 96 → 68. At most 131 pixels of the whole screen differ (edges). Jade Thistle and Glitch Orchid get nothing from it.
- **Sowing, growing** (same flower, 285 seeds, old and new build): longest stop at sowing 1.30 → 0.05 s, while growing 1.47 → 0.20 s. Shaders made ahead were not the ones drawn (shadow type, clipping plane): 100 → 72 programs. Garden textures go to the card before drawing, and only when changed.
- **Simulation** (`gardenStore.ts`, `envField.ts`): about a third faster with 160 plants (1090 → 744 ms for 120 steps); plants, stress and ground are identical (checksum over 120 steps, two flowers).
- **Memory:** Replay keeps 30 states a second; the garden canvas no longer keeps its picture (Save still works). Peaks while growing hardly changed (heap in Replay 705 → 642 MB, one run).
- **Warnings** gone: toNonIndexed, iridescenceThicknessRange, PCFSoftShadowMap. THREE.Clock comes from inside @react-three/fiber and stays until it is updated.
**Not finished / known issues:** numbers are noisy (the card had other work). A garden full of heavy flowers (7.6 million triangles seen) is still slow, and its longest stop was 1.3 s in one run. Construct's row is as before. Not checked: phone, Safari.
**Next:** lighter garden parts for heavy flowers, without a visible difference; week 9's copy on the class site was updated to this version the same day (`CTC_Graphics---Interface`, commit 2971051).

## 2026-12-14 — Repository renamed to phytopia, week 9 on the class site

- `MiniRunRun/CTC_MiniGame` → `MiniRunRun/phytopia`; local `origin`, README, AGENTS.md changed with it. New site address https://minirunrun.github.io/phytopia/ works, the old one is 404.
- The site with the fewer freezes (below) is also at https://minirunrun.github.io/CTC_Graphics---Interface/Week_09/ (a built copy; repository `CTC_Graphics---Interface`, commit c7d517c).
- The freeze work is pushed here too, so the main site shows the same version.

## 2026-12-14 — Fewer freezes: first visit, Construct's row, editor, Gallery

- Owner: repair the freezes on the first visit, in Construct and Edit; then a list of performance work for the whole site. Looks, detail and the screen's resolution stay.
- **Shaders** (`play/prepare.ts`, used by `SceneReady.tsx`, `PlantStage.tsx`, `Thumbs.tsx`): all programs of a scene are made side by side, also the second set glass needs; the first drawing goes a few materials a picture; the page itself never waits for the graphics card. `SmoothChange` does the same for a new style in the editor: the picture before stays until the new one is ready.
- **Row:** the next plant (in the direction of the last step) is made ready unseen, one at most. Outlines are kept (`thumbStore.ts`).
- **Presets' pictures and outlines are made beforehand:** `src/play/baked.json`, made by `npm run bake` (`scripts/bake.mjs`). Run it again after changing a preset or how plants are drawn.
- **Editor, garden:** shown without waiting for small pictures; these follow. Their little canvas stays instead of being made anew.
- **Gallery → Plants:** the sheet comes once all outlines are known; living plants only round the window, small pictures until then.
- **Cover:** 2 plants first, the other 6 one by one. **Soil** (`envField.ts`): weights kept; same numbers, 422 → 65 ms for 80 000 dabs. Owner's pages are loaded only when opened (main script 2.9 → 1.5 MB). A notice where the browser has no WebGL.
- **Measured** (build, own headless Chrome, 1440 × 900 at 2, shaders already in the system's cache, old and new in turn): editor opens 4.0 → 2.2 s, longest stop 0.26 → 0.06 s; next flower there after about 0.40 → 0.16 s; Gallery → Plants 3.6 → 0.8 s; row opens 2.3 → 2.3 s; saving 3.1 – 3.3 → 2.6 – 3.1 s. Row memory stays the same over four rounds (about 2.1 – 2.2 GB in the graphics process, as before).
- Styles nobody made before (Wild × 5, one run each, not the same styles): the page waited for the card 14.2 → 0.1 s in all.
**Not finished / known issues:** a new shader still has to be finished by the graphics card at its first drawing: the picture then stands still (up to 3.2 s seen), though the page doesn't wait. A whole first visit without any shader cache was not measured again. The cover's 3.6 s stop in the test is Chrome's first look at the computer's fonts, once after the browser starts (the same with an empty page). Not checked: phone, weak graphics card, the no-WebGL notice.
**Next:** fewer kinds of shaders; growing's other simulation work.

## 2026-12-14 — Fonts online

- Michaux Light and Focal Medium are published with the site (the owner holds the license); their path now works under the site's sub-path.

## 2026-12-14 — One page per plant, the frame holds everything, new flowers (pushed)

- **Construct's row** is one large plant at a time (`play/Row.tsx`, `PlantPage.tsx`), its name across the middle of the frame (`frameWord.ts`), its own numbers on top. Gallery → Plants opens the same page, with a way back. The three-flower row and the old plant page are gone.
- **Garden:** Walk (`Walk.tsx`), scholar's rock (`garden/scholar.ts`, 12 at most), pebble color, wind arrows white, plants wither by how they are cared for, it grows on after minutes away, one growth speed for all gardens (`garden/speed.ts`, in the Gallery), one Gallery picture per garden.
- **Frame:** what is on a page sticks to it: Gallery cards and plants, popups (`Pop.tsx`), no cut or right angle where they meet. Words stand 0.5rem from the edge; the white line keeps its 14 px.
- **Cover:** withered parts turn gray white and pale bluish gray there only (`WITHER_UI` in `scene/wither.ts`).
- **Flowers:** the owner's new Ember Orb, Mosaics Lotus, Tide Ribbon and Violet Coral are in `starters.json`, `presets.json` and `classification.json`. Returning players with the unchanged old ones get the new ones (`examples.ts` newerOf). The cover keeps its own plant (`titlePlant.json`).
- The menu's Haze / Flat / Gloss / labs panel shows only on the owner's computer (`owner.ts`).
- **First visit measured** (build, fresh Chrome, 1440 × 900 at 2, real mouse). Found and repaired:
  - Coming back to the garden always waited 9 s: the warm-up counted pictures, which stand still while a screen loads. 10.8 → 2.6 s.
  - The plant page kept a full-size glass picture for every plant seen: 1 GB more each round, 6.9 GB after four. Cameras are used again now, and that picture has half the size.
  - Mosaic Lotus held the page 1.6 s: finding the nearest piece for every link (`plant/build.ts` nearestOf; same piece in 30 000 random trials).
**Not finished / known issues:** on a computer that never made these shaders (no system cache either) the first visit is slow: cover 3.8 s, row 7 s, editor 14 s, and up to 10 s standing still while going through the flowers; the second time about 2 – 3 s. Next: make the shaders ahead, or fewer kinds. Not checked: phone, a weak graphics card, slow network. `motion.json` stays on the owner's computer, so spacing differs a little online.

## 2026-12-14 — Leading of the running text, the loading bar as a slider

- Owner: small text 1.5 pt more leading (guide bubbles, hints, tips, every paragraph, slider names: `play.css`), Top / Front / Side 1.5 pt closer (`haze.css`). In CSS 1.5 pt is 2 px. Labels on buttons keep theirs. It is added on top of the #motion panel's Leading.
- Owner: Tips out of the ☰ menus; a "?" of its own on the white frame instead, like Construct's (`play/Help.tsx`): in the garden on the right under the menu (the tool's panel keeps below it, hidden while growing), in the editor on the inner side of the Styling column.
- Owner: the gaps between the pieces of Plant Form and Styling a little wider (`--slit`, 13 → 18 px before the screen's zoom).
- Owner: the loading bar looks like the sliders: their white bar, with the upright line gliding from left to right, nothing filled (replaces the filled line below).
- Not checked: phone.

## 2026-12-14 — A loading bar instead of the word "Loading"

- Owner: a progress bar in the look we have; only the line, no bubble round it, in the colors and glow of the other pieces. `play/LoadBar.tsx`: white line with `--glow`, filled in `--ink`. On every screen, and on Gallery → Plants instead of "Loading 3 / 15".
- It follows what is really waited for (`hold.ts` progress): the scene's steps (built, shaders, drawn; `SceneReady.tsx`) and the small pictures still to make (`Thumbs.tsx`). Between steps it creeps on a little. It is moved by transform, so it can go on while the page is busy.
- A screen that is there within about half a second shows no bar. When the screen comes in, the bar fills up and fades.
- Checked in a fresh Chrome on Construct, editor, garden, Gallery and Plants: never goes back, no errors; build passes. Not changed: "Getting ready" before Grow. Not checked: phone, the first load of the site.

## 2026-12-14 — Performance rules written down

- Owner: keep to all the memory and speed measures in later work. They are collected in `docs/PERFORMANCE_RULES.md`, checked against today's code, with what was taken back. No code changed.
- `AGENTS.md` points to it (with the owner's OK).

## 2026-12-14 — A lighter flower row in Construct

Only the row; saved flowers, the editor and the garden are not changed.

- **Glass** (`play/Construct.tsx` useGlassPicture, GLASS_PICTURE): for glass, three draws all solid things a second time into a picture that the glass bends. Plants without glass are now left out of it (they stand beside, not behind), and that picture has half the screen's width and height. The glass material itself is the same.
- **Triangles** (`plant/build.ts` and `plant/spec.ts` sight, `Construct.tsx` inSight): pieces are built as fine as the screen shows them there, and small petals of plants with several flowers have half the rows. 26 → 8 million with flower 8 in the middle.
- Measured against the committed version, in turn, twice each, same results (headless Chrome, 1440 × 900 at 1.5, development build): a picture took 8 – 35 ms, now 4 – 14 ms; the slowest view (flower 8) 34.5 → 14 ms. While sliding through four flowers 30 → 19 ms on average.
- Look: the glass change alone, compared pixel by pixel in six views, differs in at most 425 of 11.7 million values (by more than 2 of 255). Triangles compared by eye in three views: no difference seen.
- Still there: short stops of up to 0.19 s when a new flower comes into the row (before: up to 1.8 s in the first slide). Something standing beside a glass plant is no longer seen through its glass. Not checked: phone.
- `npm run build` passes.

## 2026-12-14 — Growing runs smoothly in a full garden

- **Turns** (`gardenStore.ts` calm, `GardenView.tsx` useTurn): while Grow or Replay plays, each plant looks at its conditions (light, water, crowding, stress …) only in its turn, about 5 plants a picture, 40 pictures at most between two looks; shade, root water and crowding are worked out once per garden day. At the end every plant gets one more turn.
- A longer care history or a moved sowing day no longer draws a plant anew (`GrownView`, `pNow`).
- **Shadow shaders** are made side by side too (`compileShadows`): the first picture of the warm-up could hold the page for 5 s.
- Measured (fresh Chrome, no shader cache, development build, 150 plants of 3 kinds): a picture while growing 34–39 ms on average (was about 200–360), slowest 0.17–0.22 s (was 1–5 s); ready in 0.7–0.9 s; the whole run 19 s (was 24–43). Replay 39 ms, with one 0.6 s stop at its start as all plants go back to seeds. Replay ends on the same garden, Reset gives the seeds back, Gallery opens without errors.
- Not touched: the Construct row is still heavy for the graphics card. Phone left out on the owner's word.

## 2026-12-14 — Screens load first, then show themselves; Grow gets ready first

Owner: load every screen completely, then show it with its motion; Grow too, with its loading time kept in check.

- **Screens** (`play/hold.ts`, `play/SceneReady.tsx`, `PlayApp.tsx`): the old screen fades out, the new one is built unseen ("Loading"), then fades in and its entrance starts. It waits for plants, shaders (`compileAsync`), small pictures and type; 9 s at most (a blocked page can overrun it).
- **Small pictures** (`Thumbs.tsx`, `thumbStore.ts`): kept in the browser (IndexedDB `phytopia-thumbs`, per site version); four plants get their shaders made side by side.
- **Grow** (`GrowRun.tsx`, warm-up in `GardenView.tsx`): "Getting ready" first, 2.5 s at most between pictures; shadow shaders and the plain look are now made there too. A slow picture moves the growth on by 0.25 s at most.
- **Garden steps** (`gardenStore.ts` advance): all quarter-day steps of a picture make one change instead of one each.
- Measured in a fresh Chrome without any shader cache: title shown after 1.4 s, row 4.7 s, editor 11.6 s (first visit only: the time limit ended the wait, the last small pictures came in afterwards), garden about 7 s; afterwards no stop over 0.2 s in title, row and editor, one of 0.3–0.4 s in the garden. Grow with 150 plants: ready in about 0.8 s, no shader made during the part checked; a picture took 217 ms on average while growing (307 before the single change, with the profiler on, development build).
- Still slow: growing itself in a full garden (plants drawn anew by React, shade / water / crowding maps), and the row is heavy for the graphics card. Not checked: phone, Gallery, production build timings.

## 2026-12-13 — The parametric pattern is in the player's Styling
- Owner: "do it like this" after the trial page. Styling is now **Variation** (How different, Mix parts / Whole plant / the part, Keep Pattern · Color · Surface, Undo, six results to pick from), **Pattern** (Noise, Wave, Cells, Veins; Scale, Distortion, Detail, the rest under More; "Shows as" Color, Bumps, Shine, Metal, Glow, Holes), **Color** (with the pattern's colors), **Surface** (Roughness, Metal, Clarity; the rest, Edge, Start from and Effects under More). Files: `Variation.tsx`, `patternStyle.ts`, `SimpleStyle.tsx`.
- Taken off the panel: Looks (26), the eight old patterns, the old Randomizer. Their code stays (Lab, a part's Advanced, saved flowers). A part with an older look says so and keeps it until a pattern is picked.
- Owner: "not too dense, too noisy; set a maximum": `calm()` in `scene/field.ts` limits scale × layers × distortion × detail together, for sliders, random results and drawing; Scale ends at 16, Layers at 5. Near the limit a slider may change little.
- Garden: the pattern comes out with the rest of the Styling (`bloomStyle.ts`); bumps there use a cheaper sum (`lite`).
- Checked at 1440×900: new pattern, a picked variation, Mix parts, Undo (exactly the same styling back), Saturation; no console errors. Garden of 146 plants, all styled: noise costs nothing extra; cells with bumps about as fast as plain (render 117 / 113 ms, noisy, other work on the machine).
- Not checked: phone, Save from the editor with a pattern. Drawing still sits in this panel though it is for all plants.

## 2026-12-13 — Trial page #pattern: four generators instead of presets
- Owner: the Looks feel premade; can they be sliders that make really different things? Agreed: a trial page first.
- **`src/scene/field.ts`**: Noise, Wave, Cells, Veins, each with a Shape slider between its extremes, then scale, distortion, coverage, stretch, layers, softness, detail, irregular, direction, color steps, seed. One pattern can drive color, bumps, gloss, metal, glow and holes at once. `material.field` is optional; missing = off, so saved flowers stay the same.
- **`#pattern`** (`src/pattern/`, owner only): an old Look and the new pattern on the same flower, 12 variations on petals (click one to go on from it), a Variation slider with four locks, undo, Copy. Nothing is saved. The global Drawing is left out there (the owner's is on 2 color steps, which hid the soft colors).
- Checked at 1440×900: all four generators, bumps, gloss, metal, holes, glow; no console errors. One close-up flower per frame: old Look (Pearl Cells) 5.4 ms, new 4.8 (noise) – 9.1 ms (cells with bumps).
- Not finished: not in the player's editor; speed with a full garden not measured; phone not checked.
- **Next:** if the owner likes it: the Styling panel, then Variation + locks for players, Drawing as a global setting.

## 2026-12-13 — Editor sections fold without glitches, and softly
- Owner: folding Randomizer / Parts / Structure / Advanced glitched and cropped; the later, the blurrier, no crisp cut. Causes: the animation was let go before React drew the folded state (open again for a frame); the white frame was a frame behind the words; it stayed full width and vanished in one step at 1 px.
- Now (`Sec` in `Construct.tsx`, `PanelFrame.tsx`): folded state first, then let go; the frame is redrawn on every step; the white draws in to its title's width as the height goes (owner's picture: a thin full-width strip half-way), and is as narrow as the title before it gets thin (`data-full` = the open height while it folds). The content is gone by half-way, so no word stands outside the white. In Haze the content blurs, fades and thins out towards its lower end (`--soft`) instead of being clipped. Flat and Gloss keep their drop shape. A mouse click leaves no focus line; with the keyboard it is a soft one.
- Checked at 1440: heights only go down while folding, stopped frames look clean. Opening runs the same steps the other way; seen half-way.

## 2026-12-13 — The editor's menu is the garden's
- Owner: the same animation as in the garden. Back · Garden · Gallery · Tips are the same row of bubbles now, coming out of each other and sticking to the Classification strip, which gives way for them (`PullMenu.tsx`, `bubbles` in Haze). With Classification pulled up the row ends free. Flat and Gloss keep the old pieces.
- Second round (owner: "copy the garden's, yours still has flaws"): it was drawn inside the zoomed editor, so every size was off. In Haze `EditorNav` now sits outside `.ed-ui` as the same `.pl-menu`, unzoomed; size, type, spacing and place measure the same as in the garden.
- Checked at 1440 and 1000 wide, Classification open and pulled up.

## 2026-12-13 — No black words in the editor
- Owner: the slider labels were black, the rest grey. Labels, flower name and the other `#000` words use `--ink` now (Flat keeps its black, that is its `--ink`).

## 2026-12-13 — The menu: one bubble out of the other, at one pace
- Owner: the whole movement very slow in, fast, very slow out. First built as one finished row sliding out; the owner wants the entries to come one by one. Now each swells out of the one before it, the next starts before that one is done, and one quartic ease over 1.8 s sets the pace of all of them, so nothing stops and starts on the way (`PullMenu.tsx`). Closing plays it backwards, quicker. The white round the button grows first, then the first bubble leaves it (a sliver showed at its corner, owner's picture). A neck is drawn only once two pieces come apart; drawn earlier it left spikes. Checked frame by frame in the garden. The strip of flowers makes room meanwhile. The editor's menu does the same.

## 2026-12-13 — The editor in a white frame, its curves kept
- Owner: the editor should look like the garden's screen; try the frame again, but keep the curves there are now, the left column's above all. `PanelFrame.tsx` draws the editor too: a white band round the screen, the view tile standing on the left column, Classification with the name hanging from it, the menu in the corner, Save in a rise at the foot. The columns keep their form: titles standing on their blocks, a thin neck between two, the slots open. Folding a section, pulling Classification up and the menu are followed.
- The card with the family and "Sun-loving" is out of the editor (owner). How a plant takes sun, water and wind still works the same; it just isn't written there.
- Flat and Gloss keep separate panels.
- Checked at 1440×900 and 1000×750: open, one section folded, Classification pulled up, menu out.

## 2026-12-13 — A step-by-step guide in the garden; Gallery in the editor's menu
- Owner: the garden needs step-by-step instructions too, on the first visit and not on the second. Seven bubbles (`GUIDE` in `Botanical.tsx`, drawn by `Guide.tsx`): pick a flower, drag it on the ground, the brush dial, Care and Build, Grow, the view, the menu. It replaces the garden's one long tip in Haze. While the garden grows it keeps out of the way; pressing Grow counts as doing that step.
- A guide counts as seen from the moment it starts, so leaving halfway doesn't bring it back. This holds for Construct's and the editor's too. Tips in the menu shows it again. Players who were in the garden before today see it once.
- The editor's menu has Gallery beside Back, Garden and Tips, with the same question about saving first.
- Four entries didn't fit beside the Classification strip: it gets a little shorter while the menu is open.
- Checked at 1440 wide: all seven steps, the second visit, Tips, Grow halfway; the editor's menu also at 1100.

## 2026-12-13 — The bar's bubbles shaped like the menu's
- Owner: Brush · Area · Row take the bubble shape of Construct · Gallery · Save · Tips. Same height (36 px, was 56), same round ends, same soft neck between two of them, same 9 px apart (`GardenBar.tsx` `bridge`, `motion.ts` `barSizes`). Care's and Build's too. All of one bar keep one width.

## 2026-12-13 — CARE · PLANT · BUILD · CLEAR lower
- Owner: the same margin as the flowers along the top, half of what it was. The bar stands 13 px (`--m`) from the bottom edge instead of 26, at every size. Its bubbles and the white frame come down with it.

## 2026-12-13 — Garden menu: a row of bubbles from the button to the flowers
- Owner, with a picture of the hanging bubbles over a broken frame: pull out sideways, and join the flower panel on the left. Construct · Gallery · Save · Tips are a row of bubbles now, stuck to the white round the menu button, to each other and to the strip of flowers (`PullMenu.tsx`).
- The chain always reaches: with too little room the strip gets shorter while the menu is open (Grow moves along if it must), with more room the bubbles get longer (40 px at most), then the strip. Closed, everything is as before. Under about 650 px of width the bubbles hang down, as before.
- The picture's broken frame didn't come back in a freshly loaded page, and there was no console error; probably a page with old and new code mixed after an edit.
- Checked at 560, 820, 1440 and 1900 px wide, open and closed.

## 2026-12-13 — Hollows: white floor, blue shade (settled)
- The owner's picture of Grow was first read as "use this grey" and every hollow was made grey for one commit (2375475). Shown three versions side by side, the owner picked the one before it: white floor, shade 146, 163, 200, a faint line all the way round (`BLUE` in `relief.ts`). The picked picture in the Gallery has it too; Gallery → Plants keeps the grey one.
- Checked at 1440×900: garden, editor, Gallery.

## 2026-12-13 — Garden menu: bubbles stuck to each other, downward
- Owner: the menu should come out sticking together, downward, every entry a bubble. Construct / Gallery / Save / Tips are bubbles now (the garden bar's corners and soft light), each with a neck to the one above, the first to the white frame. They come out one after the other from behind the frame, which gets a little wider round the menu button meanwhile. Always downward in the garden; the editor's menu is as it was. This replaces the menu as one block of lines from earlier today.

## 2026-12-13 — Hollows in the brush circles' white and blue; brush circles 1.5 × as large
- Owner, with pictures of Grow and the brush circles: every pressed-in part takes this floor and this shade, except on Gallery → Plants. Read as: the circles' (white floor, shade 146, 163, 200); before, the floor was a little grey and the shade greyer (`BLUE` / `GREY` in `relief.ts`). The picked picture too.
- The brush circles are drawn 1.5 × as large, the white tile keeps its size. The largest one had no room for that, so circles start larger and grow less from least to most; the mouse's way stays about the same.
- The garden menu's words stand at the leading of the text beside them (13 px now, follows Leading on #motion), as one block of lines (`PullMenu.tsx`).
- Checked at 1440×900: garden, menu, editor, dragging the size dot, the Plants page's colors kept; no console errors. Not checked: phone.

## 2026-12-13 — Garden menu: no underline, "Save", half the spacing
- Owner: the menu's words have the same hover as everything else (the light on the word), no underline. "Save image" is "Save" now, also in the empty Gallery's text. In the garden the space between the words is half of what it was, downward and sideways (`NEAR`, `LOW` in `PullMenu.tsx`, padding in `play.css`); the editor's menu keeps its own.
- Owner: "not all of them picked; the hollows are too deep, everywhere a little paler". Mild / Medium / Wild and Mix parts / Whole plant are words like the other choices; only the one used last is pressed in. All hollows are shallower and lighter (`RELIEF_DEFAULT`: depth 0.27 → 0.2, light 0.85 → 0.6; still on #motion), the picked picture too.

## 2026-12-13 — Buttons with an outer glow are pressed in now (Haze)
- Owner, with a picture of "Edit 1 / New flower" beside the picked "Construct": everything with that outer glow gets the second one's look. Every button that stands on its own (Edit, New flower, ← Garden, Open garden, Mild / Medium / Wild, Mix parts, Whole plant, Save Your Preset, the flower's name, the editor's menu and what it pulls out) is a hollow from `relief.ts` with a printed word. List: `ALWAYS` in `relief.ts`, the same in `haze.css`.
- The floor is white, so they read on the haze too. The word is a little darker than a picked one (they start something); under the mouse it turns ink, held down the floor gets darker. Panels, groups of buttons and sliders keep their glow.
- Checked at 1440×900: Construct, editor with its menu open, garden with tips, Gallery; no console errors. Not checked: phone, the question before leaving the editor.

## 2026-12-13 — The garden goes on by itself while the player is away; a picked picture looks as before
- **Away** (`garden/away.ts`, `enterGarden` / `leaveGarden` in `gardenSave.ts`): leaving the garden (another page, another tab, closing) starts the clock; coming back makes up for the real hours at once. A seedling takes 21 – 39 h to full flower. What stood in flower withers after 6 – 72 h, later ones after 40 – 96 h; remains are gone after 20 h. One comes up for each that goes, a few more while there are fewer than 60. About 40 % of the new ones differ a little from their parent (petals, size, hue), at most 7 kinds in a garden. Under 3 minutes nothing changes; after 45 days nothing more.
- **Gallery**: a picture is tied to its garden. Opening another one keeps the garden as it is now with its picture, with the time it was left, so every saved garden goes on growing on its own. The picture itself stays as it was taken. The last Grow can't be replayed once the garden has changed while away.
- **Picked picture** (Haze): the soft white pressed-in card from before `relief.ts` is back, without the hard blue and white rim; "Open garden" also shows while a picture is picked.
- Checked: 50 plants after 6 h, 1, 3, 10, 45 days (50 → 62, 64, 65, 67 alive, 2 ms at most), a 5-plant garden after 45 days (70), two pictures opened in turn, no errors. Real hours were simulated, not waited for. Not checked: phone; vines, topiaries, grass don't change while away.

## 2026-12-13 — Gallery → Plants: sticky threads between the shapes
- Owner: more strands between the links, many and finer. In every gap up to 210 px wide, threads run from edge to edge: thick at their feet, 2 – 3 px in the middle (some thicker), a little bent, short gaps first (`threads` in `outline.ts`). The same on every visit. They are part of the same path, now filled with the nonzero rule.

## 2026-12-13 — Gallery → Plants: plants stay put on scroll, bright middle, moving background
- The plants' view lies on the scrolled sheet now, so they no longer drift out of their shape while scrolling. It is 1.4 × the window's height and moves along now and then, in the same moment as its new picture (`begin` in `PlantGallery.tsx`).
- The shape: bright innermost layer under each plant, grey (#e6e8ec) outside. A soft shade round every plant, so white ones can be seen on it.
- Numbers have the size, weight and color of every other word. The moving haze is behind this page too; the sheet passes under the buttons at the top.

## 2026-12-13 — Petals open slowly, like real flowers; tips in the middle
- Owner: the opening was too fast and careless. In Grow it lasted one day of ~200 (a twentieth of a second) with a spring. Now about 3 – 4 s per flower; the bud swells first, outer petals go before inner ones, and in each petal the edges flatten, then the foot leans out, then the tip unbends. No overshoot. GROWTH_RESEARCH §12 (new). Grow runs 11 – 18 s (was 5 – 10).
- Plants that had already flowered in saved gardens stay in full flower (`gardenSave.ts`).
- The flower Builder's own growth preview still uses real days, so opening is short there.
- The tip in the garden stands in the middle of the screen.

## 2026-12-13 — XYZ dots turn the view; no part highlight on hover in the editor
- XYZ tile (editor and garden, `AxisTile.tsx`): click a dot and the view eases there. The dot looked from, or the one under the mouse, becomes a circle with its letter glowing inside (slow fade). Click it again: the opposite side. In the garden X, Y, Z are the same as Side, Front, Top (a second click lets go, like the buttons). Dragging the tile still turns the view.
- Editor: hovering a part no longer fades the others (owner: too slow). `scene/PartFocus.tsx` removed; the mouse's moves are no longer ray-cast against the plant. Clicking a part still selects it.

## 2026-12-13 — Hover light comes and goes very slowly; the bubble slides in every row
- Owner: a very slow ease in and out for the hover bubble, and the bubble that slides to the next button again. Haze: the bubble, the white word and the light spot take 1.2 s, soft at both ends (`--hover`; new slider "Hover light" in #motion → Speed, `hoverTime`). The slide itself keeps its speed from #motion.
- The sliding bubble now also works in Construct's row (Edit, New flower, Duplicate, Delete), Keep, Start from, Area / Row options, tool panels, Top / Front / Side. Entered again while it fades, it slides on from where it stands.

## 2026-12-13 — Tool bubbles with the bar's corners
- Owner: Brush / Area / Row should have the same round corners as CARE · PLANT · BUILD · CLEAR. `barSizes` corner 13 → 17 px, which is what the bar's corners look like; the hollow of the picked one follows. The links between bubbles (`bridge` in `GardenBar.tsx`) start a little farther in, so they stay joined.

## 2026-12-13 — Gallery → Plants calmer; more room round pressed words
- **Plants page** (owner): no growth animation any more. It waits ("Loading 5 / 14") until every plant can be drawn, then all fades in together, also on a second visit. The code of the growth is gone (`orderOf`, `thick`, `from`).
- The shape is light grey inside (`#e6e8ec`, the owner's sample), its middle a little brighter, its raised / pressed edge much wider and softer, no white line round it.
- **Pressed words** (owner: too little padding round "Top"): every button that can be pressed in was measured. Now about 12 px beside the word and 7 px above and below: view (Top / Front / Side), Area / Row options, tool panels, object types and materials (3 in a row), Grow, Keep, Parts, Structure, Start from, the garden bar's bubbles ("Objects"). Before: 4 – 9 px and 3 – 5 px. Haze only; the bubbles' smallest width is in `barSizes`.
- **Known:** on a phone (390 px) the garden bar with a section open is wider than the screen; it was before this too. The first visit to Plants took about 35 s for 14 plants in a background test tab; not timed in a visible one.

## 2026-12-13 — Gallery → Plants: 40 px of white round every plant
- Owner: the white should reach farther, at least 40 px from a plant to the edge. `MARGIN` 17 → 48 (`outline.ts`; more than 40 because plants sway and the outline is rounded); plants lie as much farther apart (`GAP` follows it). Plants keep their size, so the page is longer.
- Measured on the drawn picture while they turned, 14 plants: smallest distance 40.6 px at 1440×900, 45 px at 390×844.

## 2026-12-13 — Gallery → Plants: raised and pressed in, mixed
- Owner: a pressed edge inside the white, a mix of raised and pressed like their RELIEF tool, on all parts, only on **Gallery → Plants**. First tried on every page; taken back there before any commit.
- **White shape**: a soft ridge / groove along its inside edge, turning over as it runs (`src/play/mixRelief.ts`, drawn once the shape stands still; hidden while a plant grows).
- **Plants**: the same light and shade inside their edges, live while they turn (one screen pass in `PlantStage.tsx`, `makeRelief`). Materials and triangles unchanged. Haze look only.
- **Words and buttons on that page**: under the mouse the white letters and the button's edge, also of the pressed one, show the relief (`hoverGlow.ts`).
- Frame rate with and without the pass: the same in a background test tab (about 10 both ways with other tabs running). Not checked on a phone or while scrolling.

## 2026-12-13 — Nothing but the garden while it grows, full-bleed pictures, white that grows out
- **Growing / Replay**: every panel and the white frame fade out completely (they were at 30 %). Left: the small progress line with Skip, at the top. All come back when it is done.
- **Gallery → Gardens**: a picture fills its card to the edge, and the card has the picture's shape (rows of equal height). Pictures cut off by the screen's edge, saved before the camera opened wider for them, no longer show the cut.
- **Gallery → Plants**: the white shape and the plant are no longer scaled up. The white starts as a spot at the plant's foot, spreads along the stem and out into the leaves, gets thicker, then joins its neighbours (`orderOf` in `PlantGallery.tsx`, `thick` in `outline.ts`); the plant comes up just behind it (2.4 s).
- Checked at 1440×900 with test data; no console errors. Not checked on a phone.

## 2026-12-13 — Flower frames bigger, their edge narrow and firm
- Owner: flower and strip keep their size, the frame gets bigger, less blur, less soft. Frames 86 → 92 px in the same 96 px strip, flower still 60 px. `RELIEF_DEFAULT`: Wall 0.5, Softness 0.4; on large hollows the slope is about 8 px wide (was 15).

## 2026-12-13 — Hollows a little crisper, roomier flower frames, paler printed words
- `RELIEF_DEFAULT`: Wall 0.7 → 0.55, Softness 1 → 0.75 (the printed word follows). Large hollows no longer get a wall wider than a button's.
- Garden's flower strip (Haze): frames 66 → 86 px, strip 82 → 96 px; the flower stands on the floor, clear of the walls; round corners, so no creases. Printed word `#949bb0`.

## 2026-12-13 — Styling Randomizer: new colors with the material kept
- Bug (owner): Keep → Material, then randomize: the new color was not visible. Only the part's Color layer changed; the colors inside the pattern, layer B and styles such as Glitch, Aura, Heat stayed on top.
- `plant/recolor.ts`: with Material kept, every one of those colors comes from the new palette; style, texture, shine, mask and Color Distribution stay. Light stays light and dark stays dark, but near-black and near-white are pulled in, so zebra and dots take color too. Heat has fixed palettes: it gets another one.
- The other way round, Keep → Color: the new material arrives in the part's own colors. Both kept: nothing happens.
- Checked: 240 random parts, material unchanged in all, palette changed in all; before / after pictures of the styles and textures; no console errors.

## 2026-12-13 — Real pressed-in relief, printed words, wind over plants, living Plants page, own cursor
- **Picked = a real hollow** (`relief.ts`), after the owner's RELIEF tool: shape → height → normals → three soft lamps. No painted shadows. It fills the whole button (no rim left round it). **Its word is printed into the paper**, light grey, as soft as the hollow (the same Softness), not floating; CARE · PLANT · BUILD · CLEAR get the word only. Picked buttons no longer lean, and the sliding pill doesn't lie under them (hollow and word came apart there).
- **#motion → Pressed in**: Depth, Wall, Softness, Light, Light from, Sheen, Word depth (`RELIEF_DEFAULT` in `motion.ts`; Save writes them to `motion.json`).
- **Wind arrows** are drawn over the plants, like the type: ink stroke, white rim, blue-grey glow (`FieldOverlay.tsx`).
- **Gallery → Plants**: a white shape follows the plants' outlines and runs together where two come close (`outline.ts`). The plants are alive and turn and sway slowly, the one under the mouse a bit faster; no bloom (`PlantStage.tsx`, one WebGL view, one camera each). An outline is what a plant covers through a whole turn. Only on this page, details smaller than about a pixel are merged (`lighten`), shaders are compiled in the background. 14 plants: all there after 13 s, then about 32 fps in a background tab (was 2 – 11).
- **Cursor** (Haze): a white rounded arrow with the outer glow, ink over what can be clicked.
- Checked at 1440×900: Plants page, garden with the Wind brush, #motion, hover on a picked tab; no console errors. Not checked: phone, editor and Construct with the new hollows. The cursor itself can't be seen in test pictures, only its drawing. A clear glass plant is almost invisible on the white shape.

## 2026-12-13 — Gallery: everyone's plants, and back to a saved garden; CLEAR in the bar; softer hollow
- **Gallery → Plants** (`PlantGallery.tsx`): all plants that were made, whole, on one sheet without a grid. Each is laid where its own outline leaves room (`Sheet`, measured from its picture), with a small number at its foot. Under the mouse it closes to a bud and blooms again (`PlantBloom` in `Thumbs.tsx`, real growth with a driver, from the same camera as its picture) and its name follows the mouse. Click = Construct. **"Everyone" is only this browser for now**: the site has no server. `useMade` is the one place to add other people's.
- **Gallery → Gardens**: every picture saved from now on keeps its garden with it. "Open garden" on the picture goes back to it. The garden that stands then is kept in the Gallery first (a tile with its date), unless it is there already. Pictures saved before have no garden, so no button.
- **CLEAR in the bar**, next to CARE · PLANT · BUILD: Brush (rub out plants and vines), Plants, Grass, Ground (paths, mounds, pebbles, sun, water, feed, wind), Objects, All. Each asks "Sure?" and waits 3 s. What is empty is faded. "Clear all" left the menu.
- **Picked is pressed in again, also the tool bubbles**, as soft as in the owner's RELIEF tool: several wide, faint shadows on the wall, almost no tint on the floor, no hard line; the depth goes with the button's size (`--d` in `haze.css`).
- **Hover glow stays on its word** when a click moves or widens the button (`hoverGlow.ts` follows every frame).
- Checked at 1440×900: Plants page with 15 plants, hover on two, Clear Grass / Plants, Grow → Save image, garden A → B → A without loss or doubles; Plants page at 390×844 (first five plants); no console errors. Not checked: Clear Ground / Objects / All and Clear's brush by hand, #motion page.

## 2026-12-13 — Glow under the mouse; dark picked bubble; whole-garden pictures; one type weight
- **Hover (Haze)**: the part of a button's word near the mouse turns white and melts into the blue-grey haze, like the title; the rest stays ink (`hoverGlow.ts`: the word laid over itself, shown through a round soft mask at the mouse). The light spot, the leaning and the sliding pill are unchanged. Also in #motion.
- **Picked tool bubble** is dark again (no hollow), with a soft glow round it; still a rounded rectangle.
- **Brush dial**: pulling one circle moves only that circle (`ROOM` in `GardenDial.tsx`).
- **Type is medium (500) everywhere in Haze**; the white word on a dark bubble lost its light, which made it look bold.
- **Saved pictures show the whole garden** (`garden/picture.tsx`): what the window cut off was cut in the picture. It now draws the same view on a bigger sheet until nothing touches its edges, and steps back if the camera is very close; longer side 4096 px at most. Takes about 1 – 2 s. Pictures saved before stay as they are.
- Checked at 1440×900: garden, hover on PLANT, Brush, Area, dial, two pictures (normal view and very close), no console errors. Not checked: phone, #motion, hover in the editor.

## 2026-12-13 — CARE · PLANT · BUILD no longer pressed in
- The owner took the hollow off these three again; the open one is only darker type, as before. The tool bubbles and everything else that is picked stay pressed in.

## 2026-12-13 — Picked = pressed in; bubbles as rounded rectangles; larger brush dial; slower cover
- **Everything picked looks pressed into the white**, like Grow (Haze): tool bubbles, the open one of CARE · PLANT · BUILD (a hollow round the word), chips, editor grids, plants in the strip, gallery. One set of shadows in `haze.css` ("Pressed in": `--in`, `--in-deep` while held, `--in-off`). The dark fills are gone; Clear's "are you sure" stays red.
- **Tool bubbles are rounded rectangles**, not circles (`GardenBar.tsx`; sizes in `barSizes`, `motion.ts`); the necks and how they come out are the same.
- **Brush dial**: the outer circle moves through almost the whole tile (it had 24 px), the inner ones scale with it, and the dot follows the mouse more closely (`circles`, `EASY` in `GardenDial.tsx`). The brush now goes from 0.1 to 3 m (was 0.15 / 0.2 – 2), paths to 5 m wide, mounds to 3.5 m.
- **Cover entrance**: each letter starts at its own moment, not in reading order and never the same step (offset 0.025 → 0.11), with a very slow start and end; 9 s in all (was 3.6). Sliders in #motion → Cover.
- Checked at 1440×900 in Haze: cover, garden (Plant, Build, dial dragged), editor; no console errors. Not checked: phone, Construct's and the Gallery's picked state by eye, the #motion page.

## 2026-12-13 — Garden stems of a kind drawn together
- New `src/scene/stemBatch.ts` (and `plantRow.ts`, shared with gardenBatch.ts): plants of a kind whose stems have the same tubes hand them to the garden batcher; each plant's rings, wither, dissolve and color bounds travel in two small textures. Stems built as Pieces / Fused still draw themselves.
- Draw calls: the owner's garden (150 plants, one kind) 342 → 46; 45 plants of 15 kinds 624 → 583 (few stems alike).
- **Speed: only about 5 % in a garden of one kind, nothing in a mixed one.** The graphics chip is the limit, not the number of draws; the 5 ms measured before was the stems' own vertices.
- Fixed on the way: see-through stems in the far half of the bed were drawn before the ground's shadows and looked pale, and changed as the camera turned. Now all stems come after the ground (`STEM_ORDER`).
- Same picture before and after (pixels compared, clock stopped, plants in the near half): own garden 0.05 %, 15 kinds grown 0.05 %, young 0.02 %, wilting 0.01 %, vines 0.02 %. A real Grow with plants dying: no errors.
- **What is really slow (20 plants of one flower, at 60 % of life, ms over the 14 ms of the empty garden):** flower 5 +48, 8 +63, 3 +34, Brassicaceae 14 +42; the others +4 – 11. Flower 5 has 365 petals a plant, 576 triangles each, in two layers. With a quarter of the triangles per petal (tried, not kept: the owner's rule is not to reduce petal detail) 20 plants take 33 ms instead of 56 and look the same.
- The table in the entry below was measured with plants 60 days old, partly before full bloom: full gardens of the heavy flowers are slower than it says.

## 2026-12-13 — Only grown plants count toward the limit (200)
- "Plants 74 / 200" counts plants that grew up (`fate` "bloom"). Seeds waiting for Grow are shown beside it ("· 12 seeds"); seedlings that stayed small and withered plants take no place. `plantRoom` in gardenStore.ts; the owner's garden was 150 / 150 "full" with 76 of them stuck as seedlings.
- Grown plants and waiting seeds together stop at 300 ("Press Grow to go on"), so one Grow can't overfill the garden.
- Measured (1440×900 at 1.5×, own background tab, four frames per read-back, all 15 of the owner's flowers, no shape or look changed):

| Garden | ms a frame | about |
|---|---|---|
| empty with grass | 6 – 7 | |
| 150 seedlings | 16 | 60 fps |
| 150 grown | 30 – 38 | 26 – 33 fps |
| 200 grown | 40 | 25 fps |
| 300 grown | 53 | 19 fps |

- Where the time goes (150 grown): petals and leaves about half, half of that in the vertex shader; grass 4 ms; stems 5 ms (each stem is its own draw call, seedlings too); shadows about 0; half the resolution saves 12 ms. Earlier numbers (73 / 91 ms) had about 45 ms of the read-back itself in them.
- Tried in the test page and not kept: no `discard` in the plant shaders (−5 ms, but the shaders must be compiled again when something withers: a stutter); cheaper normals (0 – 1.5 ms).
- Checked: the count in all five cases, sowing stops at 200 grown and goes on with 200 seedlings. Not checked: foreground speed on the owner's screen.

## 2026-12-13 — Grow pressed in, bubbles without a rim
- Haze: Grow (and the Gallery's Export) is pressed into the white frame: shade inside its top left edge, light at the lower right; deeper while held, shallow with paler type when nothing is left to grow.
- Haze: the garden bar's bubbles have no thin line round them any more, only the soft glow; the picked dark one has no light rim (the white circle under it is smaller).
- Checked at 1440×900, also enlarged 2.5×. Not checked: phone.

## 2026-12-13 — Written cover, type sliders, big plants in the frame, 300 plants
- **Cover**: all letters come at about the same time (a little offset), each written along its strokes; nothing is bent any more. The strokes are in `letterStrokes.ts` (Michaux, and any sans for where that font is missing). The fog comes with the pen. Enter time 3.6 s, offset 0.025, in #motion → Cover.
- **#motion → Buttons**: new sliders on top: Size, Leading, Kerning for all type; button padding at the sides and above / below (the garden's round bubbles follow). Saved to `motion.json`; until then the defaults in `motion.ts` keep the look as it was.
- **Big plants** are measured as drawn (`fit.ts`): in Construct a too big one is drawn smaller so all of it is inside the frame; in the editor the camera backs off until it fits the free middle.
- **Fixed**: the editor's Classification tab was cut off from its drawer by a shadow and had lost its round corners.
- The editor's menu always pulls out sideways. Grow looks like the other bubbles (white, 16 px; paler when nothing is left to grow).
- **Plant limit 150 → 300.** Measured with grown mixed plants on a fully grassed bed (heaviest case, with a read-back): 73 ms a frame at 150, 91 ms at 300, about 65 MB more memory.
- Checked at 1440×900 in Haze. Not checked: phone, Save of the new sliders, the fallback font's strokes in motion.

## 2026-12-13 — The editor's sections keep their original form
- Owner (with a picture of the left column): "I want to keep this form". The flower editor no longer uses `PanelFrame`: tabs stand on their bodies, the curved necks join them, Advanced runs to the bottom, as before the frame. The frame (`PanelFrame`) is for the garden and Construct only; its `loose` mode is gone.
- **Fixed** in Gloss too: Save Your Preset, Construct's ◀ ▶ and the "?" button are back in the picture (`haze.css`, position with !important).
- Checked at 1440×900: Construct and editor in Haze and Gloss, Structure folded, garden in Haze. Not checked: phone.

## 2026-12-13 — The editor keeps its bubbles
- Owner: "don't take my bubbles away, it needn't be fully closed". In the flower editor every section has its own bubble again (tab and body), joined to the next by a short neck; no band round the screen (`<PanelFrame loose />`). Advanced ends where its sliders end. The garden and Construct keep the closed frame.
- Checked at 1440×900 in Haze: drawer open and closed, Structure folded, menu pulled out; no console errors. Not checked: phone.

## 2026-12-13 — Construct and the editor in one frame too
- The garden's frame (now `PanelFrame.tsx`) also holds Construct (title, Garden, arrows, the row of buttons, species picker) and the flower editor (tiles, Classification, name, both columns, menu, Save). It follows panels that slide or fold.
- **Fixed**: in Haze and Gloss the editor's Save Your Preset and Construct's ◀ ▶ were out of the picture (Gloss's hover light set them to position: relative). Fixed in Haze; Gloss still has it.
- Checked at 1440×900: Construct, species picker, editor with the drawer open and closed, a folded section, menu, the question before leaving. Not checked: phone.

## 2026-12-13 — Type sizes in the garden, Grow's resting color
- "Brush" is as big as Top / Front / Side. The bar's bubbles have 16 px words (were 13) and are 72 px wide. Grow with nothing left to grow is the background's blue instead of grey; ready to grow it is dark as before.

## 2026-12-13 — One cover, its word comes letter by letter; bubbles without seams
- **Cover**: only the second version is left; the first (`Title.tsx`, plants climbing big letters) and the 1 / 2 switch are deleted (still in git). What both used is now in `Title2.tsx`.
- **Entrance "Letters"** replaces "from the center" and is the default (4.5 s): each letter gathers as fog, then glows, then its white comes, one after the other. New slider Stagger in #motion → Cover.
- **Bar bubbles**: the joints on the left side cut a hole where they met a bubble (seams); fixed. Bubbles are 64 px with 8 px (0.5rem) to each other and to the bar.
- **Dial**: no cross behind the seed dots.
- The look switch and lab links no longer float over Construct. They are in the garden's and the editor's menu (dev only); `?look=flat` etc. still works.
- Checked at 1440×900: entrance, Construct, garden with the bubbles. No console errors.

## 2026-12-13 — Dial: Spread pulls the seeds together
- The middle circle's dot is paler. The small dots in the inner circle draw together or apart with Spread, and the seeds really do so now: a dab covers 20 % (Spread 0) to 100 % of the brush. Before, Spread only staggered the sprouting; it still does that too. Area and Row: only the stagger.
- No line of words under the dial; the number shows beside the circles while one is being changed.
- "Brush" stands on white again (no pale blue).
- Checked at 1440×900 with simulated drags; sowing at low Spread not tried by hand.

## 2026-12-13 — Care brushes leave their color; chained bubbles; Grow under the plants
- **Sun, Water, Feed**: the ground shows how often a spot was brushed, pale after one stroke, full orange / blue / green after several (Feed was brown). Put down, the colors stay, faint and slowly coming and going. They don't dry out or get used up, are saved with the garden, and Clear removes them. New grids `sunMark`, `waterMark`, `nutrMark` (`envField.ts`, `FieldOverlay.tsx`); what plants feel is unchanged. Plants' shadows under the Sun brush are paler.
- **Bar bubbles**: only the middle one is joined to the bar, the others come out of it to both sides, each joined to the next.
- **Grow** is bigger and hangs from the plants' strip; where it was stands "Brush" on a pale blue part of the frame.
- Checked at 1440×900: strokes, colors with the brush in hand and put down, bubbles, menu. Not checked: the new Grow tab while a run is on (the test garden was fully grown), saving and loading the marks, phone.

## 2026-12-13 — Garden panels joined into one frame; menu entries come out one by one
- **Frame** (`GardenFrame.tsx`, Haze garden): one white shape with one outer glow along the screen's edges; every panel is a thicker part of it (view, plants, menu, Grow, dial, bar, panel, tip), corners rounded inside and out. Worked out from where the panels stand, only when one changes. Painting is blocked under the frame.
- The bar's bubbles are drawn together with their necks and grow out of the frame's edge.
- **Menu entries**: slide out at the length of the one before, stretch to their own, then the word, then the next one.
- Checked at 1440×900 and 1000×700. Not checked: while Grow is running, phone.

## 2026-12-13 — Cover: fog, cat eye, pressed word, entrance; white UI; pulled-out menu
- **Cover word** (`glowWord.ts`, numbers in `title.json`, sliders in #motion → Cover): fog range, piece size, 1–6 layers, lines, gradient near → far, own colors, glow inside the fog; "cat eye" (bulge, blur and distortion growing from the word's middle); material Light or **Pressed 压凹腐蚀** (a live version of the owner's RELIEF tool: depth, corrosion, light direction); entrance (none / from the center / left to right / patches / out of the mist, with time, delay, softness, distortion, Replay). New defaults: entrance from the center in 3 s, a light cat eye.
- Unsaved values in #motion → Cover stay in this browser (`ctc-title-draft`) until Save or Revert; a dot marks what differs from the saved ones.
- **Haze is white**: panels, buttons, bubbles, dial and sliders are white and stand out by an outer glow; no pale grey-blue fill, no gradient. The joints (necks) are white too: no inner shadow on the open piece, thinner light between the necks.
- **Menu** (`PullMenu.tsx`): three bars in the garden and the editor; entries are pulled out sideways, joined by necks, or downward when the row has no room beside the strip. The editor's always-visible Back / Garden / Tips pill moved into it.
- Checked at 1440×900 in Haze: materials, cat eye, layers, center entrance, editor and garden menus, bar. Not checked: the other entrances by eye, Flat and Gloss, phone, Save in #motion.

## 2026-12-13 — New garden layout, pull-out dial, white cover word, Cover panel in #motion
- **Garden (Haze)** after the owner's sketch: view tile, the player's plants and Menu along the top; Grow over the brush dial bottom left; CARE · PLANT · BUILD in the middle (`GardenBar.tsx`); every other setting and text bottom right. Gone: the free-form console, its tool panel (`Console`, `Spread`, `ToolShell`, `consoleShape`). Clean moved into Care; Topiary and Select into Build; Save image, Clear all, Construct, Gallery and tips into Menu.
- The bar's tools come out as the old console's round bubbles on liquid necks; the open piece gets as wide as they need.
- **Dial** (`GardenDial.tsx`): up to three circles, pull a dot outward for more. Outer = size, middle = Spread / Strength / Density …, inner = Seeds, with the old brush picture in it.
- No Vines tool in Haze: a Brush stroke that starts on an object already grows a vine. (Vine settings and Edit vines are only in Flat / Gloss now.)
- **Website**: the look switch and the links to the labs show only on the dev server (`LookSwitch.tsx` `OWNER`); the website is always Haze.
- **Cover (title 2)**: the word is as white as its glow. The stem now grows right behind the mouse (before: only after half a window of line, then 3 s). Plants differ a lot: leaves, flower, stem, petals, center, number of leaves. If all plants are in use the oldest leaves quickly.
- **#motion → Cover**: all of the cover's numbers with the real title beside them; Save writes `src/play/title.json` (dev endpoint `/__title`).
- Haze panels go from white inside to their silver at the edges; sliders have Gloss's shape again.
- Checked at 1440 × 900 in a background tab: title, editor, garden (all groups, dial), #motion → Cover; production build. Not checked: phone, Save in #motion (not pressed), a real mouse on the cover.

## 2026-12-13 — Haze drifts on every screen, title word twice as big
- The haze behind Construct, the editor, the garden and the Gallery drifts slowly like on the title (`haze.tsx` `useHaze`; one shared clock, 15 pictures a second, about 3 ms each on the CPU). It stands still with "reduce motion".
- The word on title 2 is twice as wide (64 % of the window; 92 % on a tall one), and its field is finer so it stays sharp.
- Tried and taken back: buttons with the gradient of the owner's Figma frame (NewlyFormed 697:6153), first in its own blue, then in Haze's colors. Buttons are as before.
- Checked at 1440 × 900 in a background tab on all five screens. Not checked: phone layout, frame rate with the drift in a full garden.

## 2026-12-13 — Fonts decided: Michaux Light and Focal
- The word on the title is **Michaux Light** (the owner first picked Petit Frère Wide, then this); the small type there is body text. The font button on the title and the other trial fonts in `public/fonts/` are gone.
- Body text is **Focal** (Medium) instead of ABC Arizona Text. Also a trial font, kept out of git. Both need a web license before publishing.

## 2026-12-13 — Gallery, pictures without background, Arizona Text
- **Save image** now puts the picture into a new **Gallery** screen instead of downloading it (`garden/picture.tsx`): a PNG with a transparent background, without sky, bed and shadows, cut to its edges; what is under the ground stays hidden. The button shows whenever plants stand in the garden, not only right after a Grow.
- **Gallery** (`play/Gallery.tsx`, "Gallery →" in the garden): filter All / Starred / by flower, click pictures to pick them, Clear, Delete (asks once more), Export: one as a PNG, several as a ZIP (`play/zip.ts`). Nothing picked = all shown. Pictures are kept in this browser only (IndexedDB, `galleryStore.ts`).
- Replay / Reset / Save image had the browser's own button border; now like the other buttons.
- **Type:** body text is ABC Arizona Text (Medium). Title: Petit Frère Wide is the default; it had been missed in the first pass over the font folder (accent in its file names). The button on the title still goes through 15 fonts. Both are trial fonts and stay out of git.
- Checked at 1440 × 900 in a background tab, with a separate test database: saving, star, pick, export of one and of three (files made, not opened by the browser's download), transparency, Delete. The ZIP opens with `unzip`. Not checked: phone layout.

## 2026-12-13 — Sliders without lag, random textures, plants on one string, title fonts
- **Slider lag fixed.** Cause: every step freed the old material before the new one was drawn, so the graphics card compiled the same programs again, and Saturation, Light map, Glow, Edge and Drawing wrote their numbers into the program itself. Now freed one second later, numbers are uniforms, the editor has all slider effects in the program from the start, and small pictures wait while something is dragged. One step in the test tab: 1.6 – 5.5 s → 12 – 30 ms. Still 0.1 – 0.25 s once, the first time Edge fade, Grain, Tone steps or Wobble is touched.
- **Editor:** both Randomizers are first in their panel, in large buttons. Styling: Mix parts (another texture on every part), Whole plant (one texture), and the picked part. Textures are made up on the spot like in the Texture Lab (`labStore.ts` `randomLook`), never a preset. Looks are shown as material balls. Adjust and Try removed.
- **Garden (Haze):** Your plants come out of the orb as one row of joined bubbles; the rest scrolls (wheel, trackpad, swipe), "+" stays under the orb. The tool panel has a free-form body (`play/ToolShell.tsx`), × puts the tool down. Grass moved to Build. Axis dots in the background's blues.
- **Haze** got the title's effect on all type and surfaces: slate ink, white rim, blue-grey aura.
- **Title fonts** (`play/titleFont.ts`): the owner's Plain Form folder has ten families and no word on which one, so a button beside 1 / 2 goes through 13 of them. They are trial fonts: `public/fonts/` is ignored by git, and without the files the title falls back to the old grotesk.
- Tried and taken back the same day: the UI in black ink with horizontal scan lines, after a picture the owner sent. The owner asked for the look before it, so Haze stays with the title's effect.
- Checked at 1440 × 900 in a background tab. Not seen: animation speed, phone layout, Title 1 with the new fonts.

## 2026-12-13 — Haze: hover as in Gloss, bubbles joined to the console, Draw first in Objects
- The soft light that follows the pointer is back on Haze's buttons, with the same size, strength and timing as Gloss, also on the garden console's names and bubbles. The darker blue on hover is gone. Leaning and the sliding pill were already shared. At rest the buttons stay flat, and the hover shadow of Gloss is left out (the owner wants no shadows in Haze).
- **Tool bubbles stick to the console** (`play/Spread.tsx`), like Construct's blocks: each is born as a drop at the edge, pulls a neck out and stays joined by it; the label comes in last; closing plays it backwards. Places were computed from the console's outline, so every neck is the same length. Bubbles have the color of the piece they come from.
- **Objects:** Draw (a tube along the stroke, also up into the air) is first in the list; it was hidden under Frame.
- Fixed: the picked bubble's name was dark on dark; the owner's links (Builder, Lab …) showed through an open tool panel in Haze.
- Checked at 1440 × 900 in a background tab: all four groups, the light on a bubble and on "← Construct", drawing a tube. The tab runs at about one picture a second there, so the animation's speed and feel were not seen. Phone layout not checked.

## 2026-12-13 — Second title, garden console, guide bubbles, Haze on Gloss, no bounce
- **Title 2** (`play/Title2.tsx`, `play/glowWord.ts`; the first one is kept, small 1 / 2 switch on the title, `?title=1|2`): one small glowing word in the middle (light inside and outside the letters, an aura that bends away into the haze, only in the haze's own colors). Plants grow only where the mouse passes, only the owner's flower "6": slow blossoming, then they dry and dissolve in place from the root to the flower, never scaled down (`vineLayout.ts` `open` / `gone`, `dissolve.ts` along the stem). Fine film grain; plays at 15 pictures a second.
- **Stutter:** the title drew all seven plants all the time at full resolution. Now only the growing ones, at 1.5× at most: 33 ms → 8 ms a frame in the test tab.
- **Haze** now wears Gloss's layout and bubbles; `haze.css` only changes the appearance: flat, solid ice blues with sharp edges, no glow, shadow, gradient or blurred type. **Glass** look removed. Flat and Gloss as they were.
- **Garden in Haze:** tool console in a free shape (`play/Console.tsx`): Build, Plant, Care, Clean; a click sends the group's tools out as round bubbles along the console's edge, a click on a tool opens its panel. No Species / Scene / Light, no date bar, no Shapes switch. "← Construct" is top right.
- **Views** (all looks): Top, Front, Side. The view is never locked: turning it, or clicking the picked one again, frees it.
- **Guide bubbles** (`play/Guide.tsx`) at the start of Construct and of the editor, five short steps each; Tips shows them again.
- **No bounce:** nothing overshoots, swells or squashes; those sliders are gone from `#motion`.
- **Glows are soft:** halo shells fade toward rim, tip and foot (`glsl.ts` `softGlow`). Upright flower names in Construct removed.
- **Known:** in Haze the Species, Scene and Light panels can't be reached. The soft halo was not looked at up close, the phone layout and `#motion` not opened. Background test tabs show pauses of about 1 s with the processor and graphics card idle, taken for tab throttling; not confirmed on the owner's screen. `AGENTS.md` still names the old looks (needs the owner's OK).

## 2026-12-13 — Phytopia: new title, Haze look, pictures for Looks, free colors, garden tools in four groups
- **Name:** the game is **Phytopia** (title screen, browser tab; was Cyber Garden).
- **Title** (`play/Title.tsx`): PHYTOPIA in big type; three of the player's own plants, random on every visit, grow up the letters, winding in front of and behind the strokes (ordinary vines, `plant/vineLayout.ts`, on a skeleton laid into each measured glyph). Day counter, names of the plants growing. Two lines on a tall window; fully grown at once with reduced motion.
- **Haze** (`play/haze.tsx`, `play/haze.css`), the new default look, after the owner's exhibition posters: silver haze as the scene's background, one size of tight, medium type straight on it, patches of light instead of cards. The type works by focus (the owner's second reference): choices not picked are blurred, the picked or hovered one is sharp with a soft bleed, on every screen; in Construct the flowers' names with their families stand as big upright lines, the middle one in focus. The other motion (tilt, sliding hover, springs) is unchanged. Flat / Glass / Gloss stay in the switch. The garden's blue sky is silver haze in this look.
- **Looks** are rendered pictures: every recipe worn by the same flower, seen close (`Thumbs.tsx useLookPictures`), also in the garden's Species panel.
- **Colors:** the 8 palettes, Shuffle colors and the 6 grass swatches are gone; every part (and the grass) has a swatch that opens the color picker and a code to type or paste (`ColorField`).
- **+ New flower** shows a row of plant pictures, no names.
- **Garden tools** in four groups, one open at a time: Plant (Seeds, Grass, Vines), Build (Path, Ground, Objects), Care (Sun, Water, Feed, Wind, Thin), Arrange (Select, Topiary, Clean, Clear all). Shapes split into Ground (Mound, Pebble) and Objects. Vines is always listed, greyed out until there is an object to climb. The unreachable Fill prototype panel was removed.
- **Known:** `AGENTS.md` still names three looks (needs the owner's OK to edit).

## 2026-12-13 — Decided: editing a flower leaves the planted ones as they are
- Owner's answer to the question left open in the entry below. The game already works this way, so only the docs changed: `DECISIONS.md`, `GAME_DESIGN.md`, `UI_ARCHITECTURE.md` (problem 14).
- **Not finished:** the UI doesn't tell the player yet; to be part of the redraw.
- **Next:** the owner sends drawings, a Figma link or a description of the new UI.

## 2026-12-13 — Fireflies out; the player site's architecture written down
- The fireflies (45 wandering warm lights) are gone from the garden (`garden/Motes.tsx`); the fine, faint dust stays.
- **`docs/UI_ARCHITECTURE.md`** (new, in Chinese, for the owner to redraw the UI): the core loop, screen map, player tasks, every control on every screen, the garden's tools, the Grow bar's states, states that are easy to miss, and the present problems with a proposed grouping (Plant · Build · Care · Arrange). Taken from the code and checked in the running game. `GARDEN_UX.md` (the proposal of 2026-12-08) points to it.
- **Found, not changed:** editing a flower in Construct doesn't change the ones already planted, though DECISIONS 2026-12-10 says it does. The owner's lab links lie over the garden's tool panel.

## 2026-12-13 — New grass replaces old grass, in any color
- Grass can be painted over with another color (owner: blue before, red after): where the brush passes, the old grass takes the new color, density and height; the rest keeps its own. Before, all grass shared one color, so picking a swatch recolored everything.
- Where two colors meet, single blades of both mingle; the colors don't mix. **Color all** (new button in the Grass panel) gives all the grass the picked color at once, as picking a swatch used to.
- Each ground cell keeps its color (`field.grassC`), also in the saved garden and through Reset / Replay. Grass in older saves keeps the color it had.
- Checked in the garden: blue patches with a red stroke across, an older save, the data written by the save, Color all; no console errors.

## 2026-12-13 — Clean sweeps up remains; the tool list fits low screens
- **Clean** is back in the player's tools (owner: "Yes, add Clean"), after Thin: drag over withered plants to sweep them away. It takes only remains, never growing plants; a plant's remains go together when the brush touches any piece of them. Its own brush mode `clean` (`sweep` in `gardenStore.ts`, `remainsUnder` in `Litter.tsx`); the owner's Erase in `GardenPanel.tsx` is unchanged.
- **Tool list:** on a 1280 × 800 window it was too tall: Plant lay hidden under the view buttons, and with Clean added Clear all would have been hidden too. Its rows now get lower so it always fits between its neighbours.
- Checked in the garden: one drag took 3 of 16 withered plants, all 9 growing ones stayed; no console errors.

## 2026-12-13 — Withered plants leave their remains on the ground
- What withers during Grow (poor conditions) no longer stands there dry: it dries, dissolves, and its own leaves, seed leaves and stalk drop to the ground round its foot and stay there, also after later Grows and in the saved garden. It is no plant any more: it takes no place in the 150, and new plants can be sown over it. Reset brings it back as before that Grow.
- **Shapes (`src/garden/remains.ts`, new):** each kind's own leaf / petal outline, dried: margins rolled in, tip curled, face crinkled (3 curls of each); stalks shrivelled, kinked where they broke, torn at the ends. Veins, blotches, browned margins, small holes and a soft shade on the ground come from the material (`Litter.tsx`, rewritten; the old flat boxes are gone and had never been visible in the player's garden, as time stands still there).
- Seedlings pulled with Thin lie on the ground the same way and fade at the next Grow, as the Thin panel already said.
- Checked in the garden with the real Grow button (25 plants, dry and dark on one side: 8 withered, 17 count as plants), falling half way, on a mound, saved and restored, sown over, erased; no console errors. 150 withered plants: 17 draw calls, 740 000 triangles with shadows.
- **Limits:** at most 1 600 pieces are drawn (the newest first). Single remains are removed with Clean (entry above).

## 2026-12-13 — Nothing hangs in the air on any plant, and the build checks it
- **Rules in one place (`src/plant/joints.ts`, new):** petal layers and sepals sit on joint discs round the flower's axis; a stem built as Pieces / Fused has a thin smooth core inside; pieces of one organ that don't meet are linked by thin rods, down to the organ's base; a piece that landed beside its part is put back on it; fused parts are never thinner than the melting grid.
- **Safety net:** at the end of every layout, also of forms added later, an organ that touches no stem gets a stalk of its own (about 0.1 ms per plant and growth step, up to 0.4 ms for trees).
- **Causes found on the way:** a spiral or bowed stem carried its top flower part of the way down, with a bare end above it (flower 5); tree leaves followed an approximation of the trunk; topiary cut a stem but kept its organs; a flat flower center built as Pieces was cut into up to 260 000 pieces (now at most 60 across).
- **Check (`npm run check:attached`, part of `npm run build`, so a failure also stops publishing; adds about a minute):** all families, presets, starters and 45 random flowers, in Construct and in the garden, on several days, in motion, cut to shape, and as vines. More: `node scripts/attach-check.mjs 150 7` (how many random flowers, seed); `VERBOSE=1` names each plant. 300 random flowers from two other seeds pass. Turning off the links or the joint discs on purpose made it fail.
- **Looks different on purpose:** flower 5's petal layers are on one axis, and flower 6's separate stem pieces now have a stem between them.
- Looked at in the garden: flowers 5, 6, 3, 9 and 16 random ones grown; 40 plants growing take 7.5 ms a frame (median); no console errors.
- The rule is now in `AGENTS.md` §5 (rule 10), at the owner's OK.
- **Limit:** the check covers parts listed in `PART_MESHES` and the settings it tries; a new drawn part must be added to that list to be checked.

## 2026-12-13 — Garden flowers no longer hang in the air: petals stuck mid-flight, stems squeezed flat
- **Petals:** in Scatter death a flower's petals let go at its fade day, but the garden stops growth on its last picture, so they hung in the air for good (12 of 39 flowering plants in a test bed). In the garden (timing `hold`) petals now stay on the flower (growth.ts makeGrower). Builder and Construct play Scatter as before.
- **Stem:** with Animation → Pattern the surface rises and falls by 0.6 % of the part's length. On a 1.95 m stem that is 1.2 cm, more than a branch's radius (0.8 cm), so branches were squeezed into flat twisted bands, their ends thinned to nothing and flowers looked cut off. The push is now at most a fifth of the stem's thinnest tube (naturalMotion.ts `thin`); the moving light stays.
- Checked: flower 5 alone at two moments and a grown bed of all 10 flowers (144 plants), no console errors, types and production build clean.
- **Not changed, part of the design:** flower 5's petal layers are set 14 cm apart (Stack, Layer gap), and flower 6's stem is 3 separate pieces (Pieces), so its leaves and berries have no stem between them.

## 2026-12-13 — Garden plants larger and closer together
- Plants stand larger in the garden than in Construct (gardenSize): 0.3 – 0.6 m flowers 2.4 – 3 ×, palms and other big foliage at most 1.25 ×. Gardens already planted get larger too.
- The Plant brush starts with 6 seeds in 0.5 m (was 3 in 0.6 m); plants' own spacing is about a fifth smaller, so Area and Rows are closer too.
- Crowding relaxed, or the denser bed stayed seedlings: a neighbour crowds only within 0.9 × the spacing (was 1.5). In a test stroke per family most plants now flower at twice the density; trees and palms, which hardly flowered before, do too. Plants of one kind keep 0.6 × their spacing (was 0.35) so they don't stand in each other.
- Checked grown: a mixed flower bed (150 plants, 22 ms a frame) and a palm / fern / banana bed. The 150-plant cap is unchanged, so a dense bed covers less ground before the garden is full.

## 2026-12-12 — Petals and leaves checked in all 21 families
- Photographed the default flower of every family in Construct (petal and leaf, near and middle distance, whole plant), fixed what looked hard or broken, and photographed them again. Before / after: docs/images/family-blades-before-after.png.
- Fronds (Ferns, Arecaceae, Cycadaceae, Cyatheaceae): dark scratches and hatching along the leaflets are gone. Each leaflet was drawn with the vein plan and relief depth of a whole leaf; now it has one soft midrib.
- Toothed leaves (Rosaceae, Brassicaceae): no more steps and zigzag veins. Cup, ruffle and veins were measured against the toothed width, which jumps at every tooth; they now follow the outline without teeth (leafOutline). Their ruffle is 45% weaker, so teeth are not bent into spikes.
- Veins follow the family: net, along the blade (lily, orchid, grass), across (banana, strelitzia), leaflet, almost none (succulents).
- Petal threads: the fork no longer jumps in the middle of a thread (dotted lines on Cactaceae). Petals dry only at the very tip (a wide tan edge before).
- Not changed: triangle counts, DPR, special materials. No petals by design: Poaceae, Ferns, Moraceae, Cycadaceae, Cyatheaceae; no leaves: Cactaceae.

## 2026-12-12 — Soft petal and leaf texture: no more stair steps, dashed lines and scratches

- Pictures, before and after, near / middle / far: `docs/images/petal-leaf-before-after.png`. Dev page to repeat them: `tissue.html` (`src/dev/tissueCheck.ts`).
- Causes found in the shaders: (1) relief taken from `dFdx(height)`, one slope per 2 × 2 pixels = stair steps; (2) height jumps at whole numbers (`floor`) and at the midline, where the two halves' ruffles did not meet = dashed lines; (3) veins as narrow hard bands with slopes of about 30° (petal) to 45° (parallel leaf veins) = light / dark scratches; (4) evenly spaced sine ribs = moiré; (5) bulges between leaf veins and Wear's fine grain did not fade with distance.
- Fix: shared `RELIEF` helper (glsl.ts): each layer works out its own slope along smooth blade coordinates; every detail fades out before it is as small as a pixel (`aaKeep`, from `fwidth`); a vein never gets thinner than a pixel, only fainter.
- New texture: large folds stay in the mesh; middle relief uses the mesh's own slope, blended; fine fibres are noise bent by slower noise, forking toward the tip; petal veins bend and fork twice; leaf side veins bend, differ in strength and taper out; banana ribs are uneven and low. Blemishes no longer dent the surface.
- Checked: flicker when the camera moves a third of a pixel fell by 60 – 80 % near and about 50 – 70 % at middle distance (petals, leaf, banana leaf; least on leaves without Leaf look, about 25 %); far it is mostly the outline and about the same. Glass flower 1 steady over 120 frames, Construct and garden load without errors, types and production build fine. No extra triangles, same pixel density.
- Cost (one blade filling a 720 × 480 view): near 0.57 → 0.69 ms, middle 0.23 → 0.28 ms, far the same or less.
- Known: the per-copy random shape depends on rounding in the sine hash (`bfHash`), so outlines moved by a few percent of the part; shape settings are unchanged. A whole-number hash would end that but give every existing petal a new random shape; not done.

## 2026-12-12 — Garden and player UI back to before today's changes (P0 – P2 undone)

- The owner asked to go back to how it was, except the Construct work. Garden, tool rail, Grow bar, plant info and the Construct save prompt are as of 30cdaae, before level of detail, the performance audit and P0 – P2.
- Kept: petals, leaves, stems (phase A), flower centers, buds, and the packed shader attributes the centers need.
- Back with it, as before: self-sowing (mature plants add seedlings, so the plant count grows by itself), Grow always visible but greyed, Reset instead of Edit Garden, the pure white bed, the save question on every leave.
- Checked: types clean, garden loads with no console errors; a garden with all 10 flowers showed no flicker in 150 still and 120 turning frames.
- Known, older than today: a thin Fused stem (flower 9) breaks into crumbs in the garden because Fused parts are melted on a coarse grid there (`gardenParts.ts` GARDEN_DETAIL). Garden Glass is drawn as plain see-through (since 2026-12-10).

## 2026-12-12 — Fixed the flashing in Construct (Glass flowers turning black or see-through)

- The flashing the owner kept seeing was in Construct, not from the garden changes: flower 1 (Glass) lost its stem, leaves and center for single frames, about one frame in five.
- Cause: the petal shader sometimes made an invalid pixel (NaN) where a petal is seen edge-on: a zero-long relief normal was normalized. Glass reads a blurred copy of the picture, and the blur spread that one pixel over all Glass parts.
- Fix: the relief normals keep the old normal when the new one is zero long (petal, leaf, blade form, surface, wear, natural motion); the petal's velvet glow never raises a negative number to a power; every Natural material replaces an invalid final pixel with its plain color (`partMaterial.ts` keepFinite).
- Checked in a background tab: 240 frames, 0 bad frames, 0 invalid pixels in the glass copy. Looks unchanged otherwise.

## 2026-12-12 — Removed the contact shading under garden plants

- The soft dark spots at plant feet (added in P2) read as grey blotches under seedlings and dead sprouts. The owner asked to remove them; plants keep their real sun shadows.
- Checked in a background tab after Grow with the owner's garden: no blotches, no console errors.

## 2026-12-12 — Rolled back the garden's level of detail and performance changes (flicker, plants changing on zoom)

- The owner saw the garden flicker, and plants change shape or gain parts when zooming. Measured on the committed code: plants of a kind shared one material while level of detail split them over several batches. three.js does not upload uniforms again between two draws of the same material, so the second batch read the first one's plant texture: 3 – 5 batches and up to 49 of 666 copies per frame, different ones at each distance.
- Undone (source only): 85281cb, afd3582, 5a45b6c (level of detail, `plant/decimate.ts`), d3cfb35 (shared materials with per-plant wind, adaptive pixel ratio, lighter shadows, memoized views), e9db5fc.
- Kept: all Construct work (petals, centers, stems, buds), P0 – P2 (selection, plant states, care tiers, tool groups, buttons after Grow, save prompt, no self-sowing, staggered Grow looks) and the packed shader attributes (`scene/copyState.ts`), which the new flower centers need.
- An uncommitted try at better level of detail (shader warm-up, piece-preserving thinning) was dropped too.
- Checked with the owner's garden in a background tab after Grow (84 plants, 9 zoom steps, 8 orbit steps): always 626 copies in 24 plant draws, none reading another plant's data, no new shader programs, 1.25 M triangles, whole frame 7.9 ms at 1280 × 800.
- The contact shading under plants (P2) was too big under seedlings and dead sprouts; removed the same day (entry above).

## 2026-12-12 — Stem redesign, phase A: nodes, internodes, a living taper

- New `src/plant/stemAxis.ts`. The main stem is a chain of nodes now. Leaves sit on nodes spaced like a real shoot (short internodes at the base, ±12 % each), branches and buds come out of nodes, and a few bare nodes go on to the top.
- The stem turns a little at each node (7° straight, 8° curved, 4° spiral, half of it pulled back each node, like gravitropism), on top of the designed lean, bow and spiral. Each kink is softened over a third of the internode.
- Radius: a fuller taper than the old straight line (power 0.7), a collar at the soil, swelling at each node (more where a branch comes out) and just under the flower. Carried by an optional `radius` on `StemTube`, used by `taperedTube`, the garden's ring shader (`stemRings.ts`) and topiary clipping.
- Each plant is its own: `Genes.seed` → `PlantLook.seed`. Construct uses seed 7. A growing stem keeps each node's turn as it lengthens.
- No new controls; care and bloom are unchanged. Checked by rendering the old stem next to four seeds of the new one (straight and curved), and with a sow + Grow in a background tab: no console errors.
- Next: phase B (eight stem forms, pedicels bending under the flower, branch flare), C (petioles), D (fibre normals, displacement, LOD).

## 2026-12-12 — P2: save prompt only after edits, grouped tool rail, more contrast on the white bed

- **Construct save prompt** (`play/playStore.ts` `editingDirty`, `play/Construct.tsx`): leaving the editor asks to save
  only if the name or the flower changed. Checked: opening each of the 12 flowers and entering Stem is not dirty;
  changing stem length or the name is.
- **Tool rail** (`play/Botanical.tsx` `RAIL`, `MoreMenu`; `play/play.css`): three labelled groups, two buttons wide —
  Plant (Seeds, Grass, Path, Shape), Tend (Sun, Water, Feed, Wind), Arrange (Select, Thin, Topiary). Clear all moved
  into a More menu (still asks "Sure?"). The rail sits in the gap between the view tiles and Your plants (at
  1280×800: 298–607 px, no overlap). Checked: Seeds / Grass open the Plant panel on their own tab, toggling off and
  switching tools work, no console errors.
- **White bed contrast** (`garden/GardenView.tsx`, soft light only; Cinema unchanged; no new post effects): bed top
  #ffffff → #eef1f5 (cool grey white); environment ×0.85; hemisphere ground colour #e6e6e6 → #d3d8e0 so petal
  undersides and backs shade; drawn shadow opacity ×0.75; new `ContactShading`: one instanced mesh of soft dark spots
  at the feet of shown plants (size from plant height, 0.16 opacity, one draw call, positions from the PICK registry).
  Before/after screenshots of the same Front view were sent to the owner for approval.

## 2026-12-12 — P1: Select by click, plant states instead of days, buds that stay shut, three buttons after Grow

- **Select:** a click picks the one plant whose foot-to-top line passes nearest the pointer on screen (28 px), so
  zoom doesn't matter; hover lights it first; a drag (more than 6 px) paints a selection as before; Shift-click adds
  or removes one (GardenView `PICK`, `plantAtScreen`; store `hover`). Checked in a dense bed: a click picked exactly
  the plant aimed at, Shift-click made 2, a drag a new 4.
- **Plant info:** no Day / Life / Roots numbers. It shows the family, the stage (Sprout, Leafing out, In bud,
  Blooming, Leaves only, buds shut, Stayed a seedling, Never came up, Withered), Light / Water / Soil / Space in
  words (`gardenStore conditionsOf`), and one line on why (e.g. "The seed never came up: too wet.").
- **Care tiers:** a new fate `leafy` between seedling and bloom (care 0.24–0.32): stem and leaves, first buds
  swollen but never opening. Seedling now below 0.24 (was 0.3). One Grow of the test garden: 28 bloom, 3 leafy,
  36 seedling, 22 die, 19 dud.
- **After Grow:** Replay · Edit Garden · Save Image; Grow is hidden when there is nothing to grow. Edit Garden is the
  old Reset (the garden as before that Grow).
- **Stems:** not merged. Measured first: hiding all 104 stem meshes (89 draw calls) changes the full-garden frame
  by 0.4 ms (21.1 → 20.7), so merging them can't gain more than that.
- **Not done:** the P2 items; the default flower contrast on the white bed (P2 #8).

## 2026-12-12 — P0 fixes: shader attribute overflow, plants returning after Grow, daily Grow stutter

- **"Too many attributes (aPiece)":** parts drawn as copies outside the batches (growing plants, Construct) used up
  to 18 of WebGL's 16 vertex slots. Shader declarations count even when the geometry lacks them, and the old slot
  check only counted the geometry. Now every copy carries two packed attributes (scene/copyState.ts): `cpAnchor`
  (anchor + care tint, in place of three's instanceColor) and `iCp` (wither, unfold, bloom, gone), in the batches and
  in `<Instances>` alike. The highest program in the garden is now 13 slots (was 15); no failed programs in Construct,
  the garden or a whole Grow. `patchShader` gained a "run last" option so this patch sees every declaration.
- **63 → 152 plants after Grow:** `startGrowth` started every plant without a fate, including ones that had died
  long before (old saves' earlier seasons, self-sown seedlings). They were neither drawn nor counted, came back all at
  once, and the 150 cap never saw them. Grow now starts only plants standing now or still to come up
  (`gardenStore toStart`). Self-sowing is removed (owner: a Grow adds no plants). Checked: 5 injected dead plants
  stay dead; 110 → 109 after a Grow (one seed didn't come up).
- **Grow stutter:** the conditions a plant reads (sun, water, crowding, nutrients, steady watering, stress) go
  through `useStaggered` (GardenView): a plant whose conditions changed waits in LOOK_QUEUE, and plants take turns
  within 4 ms a frame instead of all rebuilding in one frame each whole day. Same garden, all 108 plants restarted,
  30 days in 150 frames, staggering off → on: frame p95 123 → 66 ms, average 66 → 44 ms, frames over 50 ms 91 → 28.
  Apart from the first two frames of a Grow (every plant takes its fate: ~150–270 ms), the worst frame is ~29 ms in
  the store.
- **Not done:** the first-frame cost when Grow starts; the P1/P2 items in the owner's list.

## 2026-12-12 — Perf round 3: owner's system-level list checked against measurements

- Grow at real pace: simulation 2.1 ms a frame; the stutter is React spikes (p95 114 ms) once per whole day, when
  the neighbour maps change and some plants' looks are rebuilt in one frame. Most other suggestions turned out
  already in place or not to apply; the verdict table is in docs/PERF_AUDIT.md round 3. No code changed.

## 2026-12-12 — Grass distance thinning tried and dropped

- Fewer, wider grass blades far from the camera saved ~0.7 ms of the grass's ~3.4 ms but looked coarser, so it was
  removed. The grass's cost is its covered pixel area; cutting it means changing its look (docs/PERF_AUDIT.md).

## 2026-12-12 — Perf round 2: mid blade detail 0.45 → 0.3; grass found to be the real cost

- The heavy blade batches were all at the mid level, which still had ~75 % of the near triangles. Mid detail is now
  0.3 (Plant.tsx `LOD_DETAIL`): blade triangles 2.39 M → 1.84 M, all triangles 4.93 M → 3.84 M; looks the same.
- Frame time did not change on this Mac (triangles are not its bottleneck). The grass costs ~4.5 ms in pixels; the
  cheaper options (a single pass, no clearcoat) changed its look, so neither was done. See docs/PERF_AUDIT.md round 2.
- Batch meshes keep `userData.batch` (their batch) for the dev probe.

## 2026-12-12 — Performance audit: shared materials, fewer re-renders, lighter shadows, adaptive DPR

- The audit is in docs/PERF_AUDIT.md (method, findings, before/after table); the dev probe is src/dev/perfProbe.ts.
- Full garden: 35.4 → 25.7 ms a frame (28 → 39 FPS); draw calls 1 618 → 555; materials 1 161 → 561; GPU textures
  857 → 272; JS heap 749 → 329 MB. 100 plants: 26.9 → 19.6 ms. Grow: 216 → 86 ms per step.
- Plant wind is now per plant in the garden batch row (batchPatch.ts, gardenBatch.ts ROW 6), so plants of a kind share
  materials. Garden parts are deduplicated by content, so vines share them too (gardenParts.ts).
- `memo` on PlantView and Vine; the garden `organ` rule is stable per plant (GardenView.tsx).
- Small parts cast no garden shadow; AdaptiveDpr on the Garden, Construct and editor canvases.
- Switches in src/scene/perfFlags.ts (no UI). Not done: normal-map baking, per-region culling, Construct side LOD.

## 2026-12-12 — Bud forms: 12 sculpted buds, Auto from the flower, buds that open their own way

- Owner's brief (Bud Form · structure · opening · UI · performance). New `plant/budForm.ts` (forms, folding,
  opening, Auto) and `plant/bud.ts` (geometry); `plant/sepal.ts` keeps only sepals and the drawing pad's outline.
- **Forms**: Orb, Spindle, Taper, Spiral, Pleated, Balloon, Scaled, Droplet, Capped, Sheath, Crown, Draw. Each one is
  its own parametric surface: an outline, then folds cut along the petal seams (valvate grooves and midribs,
  imbricate ledges, contorted spiral ledges, plicate pleats), plus ribs, swelling between the seams, fine surface
  and a slight lean. Scaled = phyllotactic overlapping scales; Crown = three rows of pointed bracts, the outer
  ones flaring; Capped = a ribbed cup and a separate cap with a groove under its rim; Sheath = one rolled sheet
  whose free edge winds up to the tip.
- **Parts**: every bud is pedicel + receptacle + folded petals + sepals. The sepals lie on the bud's own surface
  (so they neither float nor pass through it) and lean out by Sepal Spread. Buds carry their own sepals now: the
  fixed upright ring of separate sepals under each bud is gone.
- **Auto** (the default): a single spathe makes Sheath, wavy petals make Pleated, 4+ layers make Orb, otherwise the
  family's bud (rose Taper, lily Spindle, tomato Pleated, daisy Scaled, cactus Crown, sage Droplet, …). The
  petals then shape it: long petals make it slimmer, more layers fuller, wavy ones more folded, curvature more
  twisted. The old "oval" (everyone's default) now reads as Auto, so the default plants no longer share one oval.
  Saved round and pointed become Orb and Taper.
- **Each bud differs**: size, lean, turn, nod and proportions come from its own seed, scaled by Variation (assemble.ts).
- **Opening**: the bud sets how its flower opens. It adds twist (untwist), pleats across the petals that smooth out
  (unpleat, new in bloom.ts), a rolled tube that unrolls (unroll, new in bloom.ts), and a stronger flick back
  (reflex / split / peel). Unless the habit was edited, it also sets the order and pace (peel outer first;
  split, lift and uncap all together). Buds stay plain green with the petal colour only at the tip; the petals'
  Styling and Care look appear as they open. Unopened buds that never open are still a possible end state.
- **UI** (`ui/BudControls.tsx`): Bud Form (Auto shows what it picked), Size, Count, Wrap, Variation; Advanced holds
  Elongation, Inflation, Twist, Fold, Ribbing, Sepal Length, Sepal Spread, Droop and Surface Detail, each starting
  at Auto's value, plus Reset to auto.
- **Performance**: the bud mesh follows the garden's detail level (`sepals.detail`), and large buds are decimated by
  the garden's existing level of detail.
- Checked in clay at `form.html?buds`: one row of forms, one row of Auto per family. The forms are clearly different
  in white, with no errors in the garden or the builder.
- **Gap**: a flower still opens from its own closed petals, folded the way its bud says. The sculpted bud mesh is
  for the plant's unopened buds and doesn't morph into the flower.

## 2026-12-12 — Garden: blades step down earlier, plus a third far level

- Owner said the garden is laggy. Blade (petal/leaf/sepal) LOD now starts earlier and has a third, far level:
  `LOD_STEPS` [0.15, 0.032] → [0.22, 0.06, 0.025] (gardenBatch.ts), `LOD_DETAIL` [0.5, 0.25] → [0.45, 0.22, 0.12],
  `LOD_KEEP` [0.35, 0.08] → [0.35, 0.08, 0.03] (Plant.tsx). The blade natural-form fade (bladeForm.ts bfLod) now
  runs 0.12 → 0.06 so it is flat when the low mesh swaps in.
- Measured on the same garden view (1280×800): blade triangles 3.39 M → 2.48 M, all triangles 7.62 M → 6.91 M,
  draw calls 1373 → 1228, geometries 933 → 858, JS heap ~420 → ~380 MB. No shader errors; near plants unchanged.

## 2026-12-12 — Garden memory and load: shared matcaps, lighter center tips, attribute fix

- Owner: "it is laggy, reduce memory". Measured in the garden (renderer info + scene walk): 1051 textures, 253 of
  them identical 256² Pearl matcaps (one per material, ~66 MB GPU + their canvases), 1568 draw calls, 8.9 M
  triangles a frame, JS heap ~400 MB.
- scene/matcap.ts `shareMatcapTexture`: one texture per look, reference-counted (released with the material).
  Matcaps 253 → 2; textures 1051 → ~700.
- plant/center.ts: tip meshes get a detail level from the filament count (4×4 … 10×10 lathe; more, smaller tips →
  coarser): a daisy disc's tips 43 680 → 11 648 triangles; nectary grains at the lowest level.
- Found while measuring: some plants' center **tips never drew** — with a busy Styling (PS1, Toon + Rust, Wear) their
  program passed WebGL's 16 vertex attributes ("Too many attributes"). `aTip` is now declared only for the tips'
  material (CG_TIP), and tip batches skip the per-copy tint. Failing programs 4 → 0, programs 110 → 96, draw calls
  ~1300.
- Still the biggest cost: blades (petals, leaves, sepals) ≈ 3.5 M triangles in ~700 batches.

## 2026-12-12 — Flower centers: the rest of the research list

- Filaments: **feathered** (fine hairs both sides) and **branched** (crooked between forks); any filament can fork
  (`branching` 0–3, `forks` 2–5: bifurcated, trifurcated, dendritic, coral, stellate, antler) and tips can be
  joined into a **web** (reticulate).
- Tips: **gourd**, **bladder**, **beaded** (beads strung along the filament), **umbrella**.
- Bodies: **pod** (lotus: flat top with set-in seeds), **funnel**. Arrangements: **fan**, **eccentric**, **tiered**.
- Layers: **corona** (ring, crown, threads, cup), **ovary** (round, swollen, lobed), **nectary** (bumps, pits, ring,
  grains); 1–5 **styles**, twisting round each other (`styleTwist`).
- Growth: tips **swell last** (each tip rides on its filament's end, from 12 % to full size once the filament is
  nearly out; tips carry `aTip` = their anchor). **Care**: the garden's vigor is packed over the flower head's
  openness (aBloom = open + 2·step); a poorly kept plant brings out fewer, shorter filaments, a well kept one more and
  longer (on top of each flower's own share). Care-based Styling already decides which flowers wear the special look.
- **Tip look** (same, glass, pearl, gloss, velvet, matte): the tips' own surface over the part's Styling.
- Construct: More gets Branching / Forks / Web; new **Layers 结构层** fold (Corona, Ovary, Nectary, Tip look); Pistil
  gets Styles and Style twist. Studio rows `?centers&row=branch` and `&row=layers`.
- Fix found while checking: plants whose Styling already uses many vertex attributes hit WebGL's 16-slot limit once
  tips got `aTip` ("Too many attributes"); the filament seed now rides in `aRoot.w` (no `aFil`), so the count is as
  before. Checked in clay, Builder and garden: no errors.

## 2026-12-12 — Not every flower brings out its whole center

- Owner: not every flower ends up showing its stamens; randomize how many come out and how far they grow.
  centerGrow.ts: each flower's own seed (heads now carry a copy seed in aGone, like petals) sets keep (how many
  filaments ever come out: ~15% of flowers almost none, the rest 50–100%) and reach (how far they grow, 50–100%,
  each filament a little different). Previews without a copy seed show the center as designed.
- form.html `?centers&row=flowers`: eight flower seeds side by side. Checked in clay and the Builder, no errors.

## 2026-12-12 — Flower centers grow, sway and droop

- New `src/scene/centerGrow.ts` (vertex shader): in the bud the filaments are short and gathered upright over the
  middle; as the flower opens each lengthens and spreads to its designed place, each at its own time (aFil); open,
  every filament sways on its own, more toward its tip; wilting, they droop from the tip. The body stays put. The
  shadow follows (a depth material with the same patch). At full bloom in still air the center is as designed.
- center.ts: every vertex has `aRoot` (where its filament stands; the body's own vertices are their own root).
  assemble.ts: the heads list now carries the flower's openness as `aBloom` (was 1), so the center reads it — in
  the garden batches too (packed in iCp like the petals').
- form.html `?centers&row=grow`: bloom 0 → 1 and wilting side by side (`&play` runs it). Checked in clay; Builder
  and garden render with no errors.

## 2026-12-12 — Construct: flower center form controls

- Center panel → new **Form 花心形态** fold (`src/ui/CenterFormControls.tsx`): Auto (the family's own) or the user's
  own center from its parts — Body, Arrangement, Filament, Tip, then Count / Length / Spread; More holds Curl,
  Thickness, Tip size, Tip faces (along / across), Twist, Irregular, Layers, Trail; then Pistil (+ length, lobes).
  The first change copies the auto form into `center.shape.form`; Auto clears it. With an edited form the old
  Density slider hides (Count replaces it) and Type is marked as used only by Auto.
- Checked in the Builder (clay): choices and sliders rebuild the center live, Auto goes back, no console errors.

## 2026-12-12 — Flower centers: reference presets removed, parts first

- Owner: don't copy the references; what matters is building the center from its parts, which the user will
  construct. Removed `CENTER_PRESETS` (crown, dropletFountain, brush, pendant, puff, corona, coils, tube).
  centerForm.ts now exports the option lists per part (`CENTER_BODIES`, `CENTER_ARRANGEMENTS`, `FILAMENT_PATHS`,
  `CENTER_TIPS`) and `makeCenterForm`, for the Construct controls.
- form.html `?centers`: one row per part (body, arrangement, filament, tip), each cell changing only that part of a
  plain base form; `?centers&row=tip` shows one row. Checked in clay, no errors.

## 2026-12-12 — Flower center generator (step 1 of docs/CENTER_RESEARCH.md)

- New `src/plant/centerForm.ts`: `CenterForm` = body (none, disc, dome, cone, column, cup, tube, spadix) ·
  arrangement (ring, concentric, phyllotaxis, sphere, dome, helical, unilateral, clusters, pendant, fountain) ·
  filament (straight, curved, recurved, hooked, drooping, twisted, coiled, wispy) · tip (none, bead, oval, droplet,
  teardrop, capsule, needle, bilobed, bell, disc, bud) + length, spread, thickness, tip size, tip across, curl,
  twist, irregularity, layers, trail (hanging threads) and the pistil (bead, lobed, plumose, split).
- Automatic per family (`centerFormOf`, no UI): lily 6 arching anthers across the tips + 3-lobed style; rose rings of
  short stamens; tomato anther cone; squash fused column; sage 4 hooked stamens to one side + forked style; grasses
  dangling anthers + feathery stigmas; cactus rings + star stigma; orchid fused column; disc type = phyllotaxis
  florets; column type = spadix / cone. `CenterSpec.form` (optional) overrides it (for the Construct later).
- Presets for the owner's photos: crown (clematis), dropletFountain, brush, pendant; plus puff, corona, coils, tube.
- `src/plant/center.ts` rewritten: each filament its own tube along its path (own seed: length, lean, angle), tips
  from lathe profiles placed on the path's end, one geometry per color; every vertex has aAlong (filament base 0 →
  tip 1) and aFil (filament seed) for Mix "along" and the growth step next. parts.ts passes the plant's family.
- form.html: each family's center on its flower; `?centers` shows the presets. Checked in clay; game and garden
  render with no errors. Not yet: growth with aBloom, per-filament sway, Construct controls.

## 2026-12-12 — Research: more flower-center forms

- docs/CENTER_RESEARCH.md: today's center (3 types, straight rods + identical beads on one spiral) cannot make the
  owner's four reference photos by tuning. The engine already has what a richer center needs (stamping, tubes,
  lathe tips, Mix along, per-copy aBloom, LOD). Verdict on the pasted plan: useful; split Body from Arrangement;
  family defaults instead of needing the controls; growth via aBloom. Proposed design, recipes for the four photos,
  build order. Nothing implemented yet.

## 2026-12-12 — Garden level of detail for centers, buds, fruits and the other copied parts

- New `src/plant/decimate.ts`: vertex clustering (grid over the bounding box, one vertex per cell, degenerate
  triangles dropped; every attribute and material group kept, so the same shaders work) and `decimateTo`, which
  finds the grid for a share of the triangles.
- Plant.tsx: every batched copied part whose shared mesh has > 600 triangles gets mid (35 %) and low (8 %) copies,
  built once per shared mesh; the batcher switches them by screen size like the blades (gardenBatch.ts LOD_STEPS).
  Light pieces are reused as they are (not freed with the level).
- Measured, garden overview: these parts 2.3 M → 0.65 M triangles; whole batched garden ≈ 6.2 M → 2.9 M with the
  blade levels. Mid distance looks the same at 35 % and 10 %; close up the full mesh is back. No errors.
- Not covered: the dream halo shells don't follow the petal form (or bloom/pose — as before this work).

## 2026-12-12 — Garden level of detail for petals, leaves and sepals

- gardenBatch.ts: each batched blade part carries two coarser shared meshes (Plant.tsx, `LOD_DETAIL` 0.5 and 0.25 of
  the rows/columns). A few times a second the batcher measures each plant's blade size on screen (part size × scale
  × lens / distance, ortho too) and moves the plant between full / mid / low batches (`LOD_STEPS` 0.15 and 0.032 of
  half the view height, 1.2× gap so nothing flickers). Mid keeps enough rows for the margin waves.
- bladeForm.ts: the form fades out with the same screen size (0.075 → 0.034), so it is flat before the low mesh
  comes in, and far copies skip the form maths entirely.
- Measured in the garden overview: batched blade triangles 2.68 M → 1.87 M (no full-detail petals left at that
  distance); zoomed in, plants step back up. No errors. Frame rate not measurable in the background test tab.
- Not changed: the other batched parts (centers, buds …, ≈ 3.2 M triangles in the overview) have no levels yet.

## 2026-12-12 — Natural blade form: margin roll, stronger bends and folds, every blade different

- New margin roll 翻卷 (`roll`, per family: rose 0.75 rims rolled back, lily 0.55, grasses/lily leaves roll up −0.3):
  the sides curl under or up, steepest at the rim, each side and stretch different; petals roll as they open.
- Exaggerated: ruffle 0.07 → 0.095 of the length, pleats 0.9 → 1.25 (depth varies fold to fold), arch 0.06 → 0.09,
  twist 0.7 → 0.95, recurve 1.7 → 2.0; the whole blade bows sideways in its plane toward the tip.
- Per-blade randomness much stronger (owner: "not every leaf and petal the same"): every value scattered on its own
  hash — ruffle size and count, cascade, undulation, pleat depth / count ±1 / offset, recurve, twist (some turn the
  other way), asymmetry, arch up or down, roll. vary is at least 0.7 for petals and leaves; leaves also get a little
  twist, roll and undulation of their own; sepals roll too.
- Checked in form.html (lily, rose, daisy, squash) and the game (?clay, flower 11); no errors.

## 2026-12-12 — Natural blade form: relief emphasized with a normal map

- The fragment shader evaluates the blade's own height field (ruffle, pleats, vein puffs, arch) again per pixel and
  adds it to the bump once more, so the relief shades as if 2.2× as deep (`relief` 1.2 in plant/bladeForm.ts) while
  outlines and shadows stay the same; fine wrinkles get 1.7×. Crests read sharper than the vertex normals allow.
- Per-copy form passed to the fragment as varyings (vBfA/B/C), so the shading matches each blade's mesh waves.
- form.html: `?relief=0` to compare. Checked lily and squash leaves in clay and flower 9 in the game; no errors.

## 2026-12-12 — Natural blade form: petals, sepals and leaves deform like real ones

- New `src/plant/bladeForm.ts` (per-family form values, automatic, no UI) and `src/scene/bladeForm.ts` (vertex +
  fragment shader patch). Research basis: margin buckling from edge growth (Marder 2003; Sharon, Roman & Swinney
  2007 — waves cascade in scales, amplitude decays from the rim over ~one wavelength), lily petals opening by edge
  growth (Liang & Mahadevan 2011).
- Mesh: margin ruffle cascade (2 scales, uneven spacing, separate seed per side, fades at base and tip), low
  undulation, pleats / centre channel, arch, gradual recurve from a third of the length, twist, asymmetry
  (one side ±16 % wider, bowed midline), pinnate interveinal puffs. Normals follow analytically (central
  differences + the same twist/curl rotations).
- Shading: finest ruffle scale, faint irregular fan striations (petals), tertiary pillows / parallel ribs / banana
  corrugation (leaves), crinkle noise; all faded by fwidth so far away they vanish (LOD).
- Per-blade seed: integer part of `aGone` (assemble.ts `copySeed`), so the garden batch keeps it.
- Growth stage: petal ruffle and recurve come in with `aBloom` (buds smooth); leaf form grows with `aUnfold`.
- Petal mesh 48×24, sepal 22×10 for the waves. Leaf pose's single-sine wave is off where the new form takes over.
- `?clay` on the game URL renders every plant part in plain grey clay; dev page `form.html` (src/dev/formCheck.ts)
  shows one flower + leaves per family under a raking light (`?off`, `?open=0.3`, `?play`, `?only=liliaceae`).
- Checked in clay: lily (recurved, wavy rims), rose (cupped layers), daisy (grooved rays), kale (blistered),
  banana (parallel corrugation), half-open lily bud (smooth); garden renders with no shader errors.

## 2026-12-12 — Shape materials step 3: Glaze and Terrazzo details
- Glaze, from pottery: the glaze runs down while firing, so it is deeper and darker just above a wavy drip line, and
  the foot below it is bare, rough unglazed clay (no clearcoat there); a crackle network in two sizes (sCraze, cell
  borders F2 − F1), faint when new, darkened by dirt as it weathers (step 2 uses the same lines).
- Terrazzo: polished (roughness 0.3) with angular chips (sChip: L1 cells, each tilted and sized on its own) in three
  sizes: sparse big chips mostly in the garden's flower colours, middle chips about a third flower colours and the
  rest white marble / grey / charcoal / warm stone, and fine sand speckle.
- shapeMaterials detail() now also passes the world normal (vShapeN) and has a hook before lighting.
- Checked in own tab: pink glazed box shows the clay foot and the pooled band, crackle visible on a glazed sphere;
  terrazzo chips read clearly in the planted flowers' orange / pink / blue; no console errors.

## 2026-12-12 — Shape materials step 2: weathering by sun, water and time
- Shapes remember the garden day they were set (GardenProp.born) and weather over WEATHER_DAYS (40) days, in 5
  visible steps (weatherOf), so Grow ages them with the plants and scrubbing back makes them fresh again.
- Where they weather follows the place: shared WEATHER uniforms in shapeMaterials.ts hold the sun direction and a
  64×64 soil-wetness texture (painted water + what shapes keep), filled by Props (VineView) when the field, sun or
  shapes change. In the shader: damp = wet ground + the side away from the sun + the foot.
  Plaster: water streaks, darker foot, a little algae · Stone: moss on damp tops / shade, lichen spots on sunny faces ·
  Bronze: browns, patchy verdigris (matte, non-metal) where damp · Glaze: fine crazing, dirty foot · Frosted: grime at
  foot and on tops, drips · Coral: moss in its pores, spreading when wet · Terrazzo: dulls, dirty foot.
- Thresholds tuned to stay patchy (first try covered wet shapes completely). Materials stay shared: the age step is
  part of the cache key (fresh shapes use the unweathered program).
- Checked in own tab: fresh / aged-dry / aged-wet rows of all 7 materials read as intended; no console errors.
  Glaze crazing and terrazzo dulling are subtle at garden distance.

## 2026-12-12 — Shape materials step 1: real garden materials + Echo
- Owner: the shape materials were boring; match the flowers' variety without clutter and without an "AI-made" look.
  Research: the generic AI-render look is one uniform gloss and too-perfect detail; real garden materials each have
  one real reference and take their character from the place (patina, moss, wabi-sabi).
- garden/shapeMaterials.ts rewritten: Plaster (limewash, brush clouding), Stone (granite speckle, as before), Bronze
  (satin warm metal, uneven), Glaze (glossy ceramic, darker where it pools at edges; celadon by default), Frosted
  (sandblasted glass, tinted body), Coral (pumice pores), Terrazzo (cell-noise chips; a third take the garden's own
  flower colours). Old saves map matte→plaster, chrome→bronze, glass→frosted, iridescent→glaze, porous→coral.
- Echo: a shape can take its colour from a flower in the garden (gardenPalette: each kind's most saturated petal /
  centre colour, most planted first); each material mutes it its own way. Shape panel: "Echo a flower" swatches for
  new shapes (propEcho) and the picked shape (tint / echo saved on the prop).
- Effects: frosted shades at 30 %, bronze and glaze bounce +7 sun onto their sunny side, coral keeps soil moist.
- Checked in own tab: all 7 materials and echoes render distinct, Terrazzo chips show the planted flowers' colours,
  Echo row lists None + the planted flowers; no console errors. Next (step 2): weathering by sun, water and time.

## 2026-12-12 — One material system for all shapes
- Owner spec "02. Material": Matte, Chrome, Glass, Stone, Iridescent, Porous, shared by every shape.
  garden/shapeMaterials.ts: matte (rough dielectric), chrome (metalness 1, roughness 0.05, reflects the scene
  environment), glass (physical transmission, IOR 1.5, faint cool attenuation; casts no shadow), stone (flat shaded,
  speckle / mottling / flecks from 3D noise in the shader; rocks keep their facet colours), iridescent (physical
  thin-film iridescence + a stylised hue shift with viewing angle so it reads on white), porous (warm, pits from
  noise). One shared material per look; picked shapes add the green glow.
- GardenProp.mat (saved with the props); default rock = stone, others = matte. Shape panel: Material row for new
  shapes (store propMat) and for the picked shape, with a line on what it does.
- Effects (shapeEffects): glass shades at 20 %, stone (any shape) warm side + moist foot, chrome +10 sun bounced onto
  its sunny side, porous +14 water round its foot.
- Checked in own tab: 6 spheres + rocks / arches in each look all read distinct; glass shade −5 vs matte −25,
  chrome +8 sun, porous +11 water; no errors.

## 2026-12-12 — Walls bend along the drag
- Owner: "walls can also bend along the dragged curve". Hold and drag with Wall now draws one wall along the line
  (green preview on the ground); released, `addWall` stores the points as the prop's path (its frame, size 1).
  props.ts `curvedWall`: a smooth centripetal Catmull-Rom every 5 cm, two faces, top and ends, flat shaded, its foot
  following the ground under each point (cached per path, size, place and ground version `ground.v`). A click still
  places one straight wall. Walls left the row builder (Grid, Arch, Pillar keep it).
- shapeEffects: a curved wall shades and shelters as a run of short straight pieces along it.
- Checked in own tab: a real drag made a path wall; S- and C-shaped walls render smooth and lit on both faces; shade
  −42 sun beside them; no errors.

## 2026-12-12 — Hold and drag builds rows of shapes
- Owner: "if you don't let go, keep building, e.g. pillars and walls". props.ts ROW_BUILD: Wall (every 1.2 m × size,
  end to end along the drag), Frame → Grid (a trellis fence, 1 m), Arch (every 0.6 m, spanning the drag: a tunnel),
  Pillar (every 0.9 m: a colonnade). GardenView Bed keeps the row's next start while the button is held; a click with
  no drag still places one piece at a random turn. addProp takes an optional turn. Panel hint says so.
- Checked in own tab with real drags (Top view): 4 walls end to end, 7 pillars, 6 arches facing across; a click gave
  one wall; no errors.

## 2026-12-12 — Mound glitch fixed; stone and plaster materials
- Owner (screenshot: hatched stripes on a mound under a rock): the mound was drawn twice at the same depth (its unlit
  shading + the transparent shadow-catching floor), which z-fought and showed shadow acne on slopes.
- terrain.ts `heightMask` splits the one ground surface by height: the floor's ShadowMaterial draws flat ground only;
  the mound is a lit MeshStandardMaterial (matte, roughness 0.95, small white emissive so it is as white as the bed,
  fading into pure white at its foot) that casts and receives shadows, with a masked depth material so its flat part
  never shadows the floor. Garden key light normalBias 0.02 → 0.035.
- Materials (research: matte stone / plaster, no metalness): rocks get per-facet stone whites (vertex colours, a warm or
  cool cast per rock, lower faces darker), flat shaded, roughness 0.82; Wall / Pillar / Arch a smooth white plaster.
- Checked in own tab at 45° and Low with rocks on and beside a mound: no stripes, no ring at the foot, no errors.

## 2026-12-12 — Mounds closed at the bed's edge
- Owner (screenshot of a mound at the edge, open underneath): "a hill should be closed at the sides". terrain.ts
  `buildSkirt` makes a wall on each of the bed's four edges from y = 0 up to the ground there, the slab's side colour
  (#dfe5ed), drawn with the mound surface. Checked in own tab (ridge along an edge, Low and 45°): closed, no errors.

## 2026-12-12 — Shape tool phase 3: Mound
- envField `height` layer (m, saved, copied on Reset), `paintMound` (cosine dome, raise toward it / lower toward 0),
  MOUND_MAX 1.2. New garden/ground.ts (imports nothing) holds a synced copy and `groundAt` for props.ts — importing
  envField from props pulled the store into the vine worker ("VINE_DEFAULT before initialization").
- garden/terrain.ts: one 128 × 128 ground geometry from the height layer, used by the shadow / pointer floor (so the
  brush and placing follow the mound), the Sun / Water / Path overlays and the grass underlay; `moundMaterial` draws
  raised ground as shaded white relief (flat ground discarded).
- Plants stand at the ground height; shapes keep their height above the ground (addProp subtracts it; baseY / propMatrix
  add it; drawn tubes keep their drawn heights); vines on shapes follow; grass blades, pebbles, litter and topiary
  outlines sit on it.
- shapeEffects: slope facing the sun ±30 sun, top drier / foot wetter by height above the surroundings, lee of higher
  ground calmer, top windier. Grass now also reads the shape effects (phase 2 leftover).
- Shape panel: Mound with Raise / Lower, Height, Size, Flatten all.
- Checked in own tab: 0.8 m mound top −20 water / wind 65, south slope +25 sun, north −25, lee wind 13; plants, rock,
  arch, grass and pebbles ride on it; relief visible at 45° and Low; no errors after the ground.ts split.

## 2026-12-12 — Shape tool phase 2: shapes change sun, water and wind
- New garden/shapeEffects.ts fills envField `shapeFx` (sun, water, shelter grids, not saved) from the shapes, the
  pebble layer and the sun / wind directions; gardenStore keeps it in step with a subscription made before any view.
- envField: `sunAt` / `waterAt` add it in; `windAt` multiplies by the shelter. Used by stressOf, careQuality, seed
  sprouting, the plants' and vines' look, and the Sun / Water / Wind overlays. Shape panel shows what each element does.
- Effects: shade away from the sun (only where the shape lies sunward, so a rock's sunny side stays lit), rock warm
  side +12 and moist foot +10, pebbles +10 water, lee shelter up to 75 % over 4 × height.
- Checked in own tab: wall shade −33 sun, wind 60 → 19 behind it; rock sunny side +10 sun / +7 water; a flower in
  the wall's shade gets "Too dark" while the same one in the open is fine; overlays show it; no console errors.
- Not done: painted grass doesn't read the shape effects yet (it still reads the painted sun / water, but the wind
  shelter does reach it).

## 2026-12-12 — Shape tool phase 1: Rock, Pebble, Wall, Pillar, Arch, Frame
- Owner asked for phase 1 of the Shape rework, keeping the old version to go back to: tagged `before-shape-phase1`
  (23e312f) and pushed the tag (`git checkout before-shape-phase1` or reset to it to return).
- props.ts: new types rock (seeded lumpy icosahedron, flat sunk base, faceted), pillar, grid (trellis bars), tower
  (obelisk); arch now has posts. Panel picks Rock / Pebble / Wall / Pillar / Arch / Frame (Grid / Tower / Draw); Rock
  has One / Group of 3. Old solids still draw in saved gardens but are no longer offered.
- Pebble: new envField layer `pebble` (saved, copied on Reset), brush with Density and Size, Clear pebbles;
  garden/Pebbles.tsx scatters faceted white-grey stones; onPath blocks sowing on thick pebbles.
- Fill removed from the toolbar. Shape ids made unique (a group set in one millisecond collided).
- Checked in own tab: all six picks, a group of 3, every built type, a pebble bed; sowing on pebbles refused; no errors.

## 2026-12-12 — Plain plants keep their Construct colors
- Owner: "plain plants should take the colors from Construct, not all yellow". bloomStyle styledParts no longer
  flattens each part to its first gradient color nor drops saturation to 55 %: plain (little care) now sets aside
  only the special looks (material type, patterns, glow, sheen, the second material), keeping the player's colors.
- Checked in own tab: flower 5 plain petals keep #e98bb0 → #5468e0 at full saturation; a bed of 1, 4, 5, 6, 10, 11
  at middling care shows purple / pink-white / orange flowers as designed; no console errors.

## 2026-12-12 — Sown plants show their own sprout, not soil-and-seed marks
- Owner: no seed marks; each flower's own little sprout first, as before. Seeds.tsx removed. A plant Grow hasn't
  started is shown at its sprout age (gardenStore sproutAge: germination + 14 % of the leafy stage; grows in when
  just sown). startGrowth starts every plant at that age, so Grow carries straight on from the sprout; a dud sprout
  withers away during the run (its life ends at the sprout, then its decline).
- Checked in own tab: six kinds sown → six different little sprouts; at Grow their ages are the sprout age (no
  jump back); no console errors.

## 2026-12-12 — Topiary shapes shrubs only
- Owner: "topiary should only shape shrubs". A shrub = a plant that branches into a bush by its Construct form
  (architecture "branched" or "tree"; topiary.ts isShrub). Others under a shape (single stems, clusters, spikes,
  rosettes, palms) are left alone: not cut, not filled, and crowding still counts for them. The panel says how many
  shrubs are in the picked shape and how many other plants it leaves as they are.
- Of the player's flowers, 3, 4, 5, 6, 000, 10, 11 count as shrubs; 1, 2, 9 and the big-foliage plants don't.
  (Earlier tests used "9" and "2", which now aren't shaped.) No console errors.

## 2026-12-12 — No crowding inside a topiary shape
- Owner: "relax crowding". Plants standing in a shape are meant to be close: stressOf and the plant's look ignore
  crowding, neighbours' shade and shared water for them (the ground's own sun, water and soil still count).
- Checked in own tab: flower "2" sown every 20 cm into a drawn outline, well kept → 98 of 98 bloom (before: most
  stayed seedlings) and the shape reads as a solid block from above. The 150-plant cap filled before the whole
  letter was sown, so big letters need fewer, larger plants or a higher cap.

## 2026-12-12 — Topiary replaces Prune
- Owner: turn Prune into a topiary tool. New garden/topiary.ts (shapes + their maths), garden/TopiaryShapes.tsx (shown
  while the tool is in hand), plant/layout.ts clipLayout, PlantView `clip`.
- Tool "Topiary" (where Prune was): Sphere, Cube, Cone, Arch, or Draw (drag a closed outline on the ground, raised
  straight up: letters, figures). Click the ground to place a shape (Size, Height), drag a shape to move it, click it
  to pick it: Width, Depth, Height, Turn, Delete shape; Clear shapes. Saved with the garden; Clear all clears them.
- Plants whose foot stands in a shape take it, one plant or a group. Set before Grow ("fill"): they grow up to the
  shape's top (or the whole plant smaller in proportion for a low shape), branch out more (vigor ×1.8, leaves ×1.2),
  upright. On plants already grown ("cut"): only cut. Either way each stem piece is cut where it leaves the shape,
  and leaves (by their middle), flowers, buds and fruits outside go. Species, colors, materials, Styling are kept;
  care still scales the plant. A bare trunk may run under a ball.
- Checked in own tab (flower "9", well kept): sphere set before Grow → a round dome; cube set after Grow → a cut
  block; L outline and arch also tried. No console errors.
- Limits seen: cutting is by organ, so edges are leafy rather than sheared flat; an arch's crown over its opening is
  not reached (plants grow up from its legs); letters need many small, well-kept plants — crowded ones end up
  seedlings by the care rules, and a sparse species reads faintly. The old cutBack is no longer reachable.

## 2026-12-12 — Taller grass allowed
- Owner: "raise the grass height limit". Plant → Grass Height now 3 cm – 1.2 m (was 50 cm); blades can reach 1.5 m
  with water and sun. Seen in own tab: a 1.2 m patch beside a 15 cm one reads as a tall soft meadow; no errors.

## 2026-12-12 — Ground cover dense enough to hide the ground from above
- Owner: "too sparse; from overhead you shouldn't see the ground". Grass.tsx: 36 blades per 12.5 cm cell at full
  Density (was 16, ≈ 2300 / m²), blades ~50 % wider, and a ground under the grass in the blades' own color (darker;
  straw where dry), as opaque as the grass is dense, clear on paths.
- Checked in own tab, Top view, Density 100 %: a solid carpet, no white through it; the path a clean white curve;
  no console errors. Not measured: foreground frame rate with the whole bed painted (up to ~147 k blades).

## 2026-12-12 — Grass becomes painted Ground Cover; white ground by default again
- Owner: grass should be optional Ground Cover, painted with the Plant tool, the default ground staying white (the
  minimal, futuristic look). Plant panel tabs are now Seeds | Grass | Vines (Vines once there are shapes).
- Grass tab: Density (0 rubs it out), Height (3 – 50 cm), brush Size, a color (six swatches or any color), Clear
  grass. Two new field layers `grass` / `grassH` (saved; copied by Grow's Reset; Clear all clears them); grassColor
  saved with the garden.
- Look (garden/Grass.tsx, rewritten): thin long blades, 72 % opaque, glossy clearcoat, a gentle sway. Sun and water
  where they stand: wetter taller and fuller, dry shorter and toward straw, sun brighter, shade darker; the wind
  leans them its way and sways them faster. No life cycle, no spreading. None on paths. Up to 16 blades per 12.5 cm
  cell, one draw call, rebuilt only when grass / paths / ground / color change.
- Removed: the full-bed lawn, the green underlay and Scene → Wild grass.
- Checked in own tab: Grass tab switches the brush, a painted band shows mint glass-like blades, the path through it
  stays white, a dried patch is paler; no console errors. Not measured: foreground frame rate with a lot of grass.

## 2026-12-12 — Grass fully covers the bed
- Owner: "完全铺满". Grass.tsx adds a grass-green ground under the blades (one 64 × 64 texture, clear on paths) and
  tufts every 8.5 cm (was 10). No white shows between tufts; paths stay clean white strips.
- Checked in own tab: a solid lawn with the wavy path; no console errors. Note: short flowers (e.g. "2") sit low
  in the 7 – 16 cm grass and are partly hidden.

## 2026-12-12 — Wild grass covers the whole bed
- Owner: "铺满". Grass.tsx now puts a tuft every 10 cm on a jittered grid (80 × 80 × 8 blades ≈ 51 k, one draw
  call), blades a little wider, tufts wider so neighbours meet. Paths still clear.
- Checked in own tab: the bed is fully green, the wavy path a clean white strip; no console errors. Frame rate in a
  throttled background tab: 4.7 fps without grass vs 4.3 with (about 10 % cost); foreground not measured.

## 2026-12-12 — Wild grass on the bed
- Owner: "the default plane should have wild grass". New garden/Grass.tsx: 1400 low tufts (7 thin blades each,
  6 – 16 cm, mostly green with ~12 % dry tufts), one InstancedMesh, no raycast (brushes paint through). No grass on
  paths, so paths read as clear strips; rebuilt only when the paths change. Scene → Wild grass On / Off (default On).
- Checked in own tab: grass covers the bed, a wavy path shows as a clean white strip; no console errors.

## 2026-12-12 — Plants lean even more beside paths
- Owner: "more again". PATH_LEAN 40° → 60°, reach 0.9 → 1.2 m, combined lean cap 60° → 72° (layout caps at 75°).
  Seen in own tab (low view, flower "9"): stems beside the path tilt clearly; no console errors.

## 2026-12-11 — Plants lean more beside paths
- Owner: "lean more". PATH_LEAN 22° → 40°, reach 0.6 → 0.9 m, and the strength rises sooner from the edge (√ of the
  path value nearby). Seen in own tab (front view): heads beside the path tip away; short rosettes show it less.

## 2026-12-11 — Path tool
- New Path tool (Garden, after Plant): draw freehand with a Width (0.2 – 3 m); Draw / Erase; Clear paths. A path is
  a new 64 × 64 layer (envField `path`, saved with the garden, copied by Grow's Reset). Drawing clears plants on it;
  sowing (Brush, Area, Rows) skips it; plants within 0.6 m lean away from it, up to 22° (GardenView pathAway). The
  ground stays white; the path shows as a faint grey only while Path or Plant is in hand (FieldOverlay PathOverlay).
- Checked in own tab: 150 seeds, a curved path through them → 30 cleared, none left on it, sowing on it places
  nothing; after Grow the path is a clear white gap; the faint grey shows with Path in hand; no console errors.
  Not measured: the lean itself (only seen in the picture).

## 2026-12-11 — Care tiers: growth, flowering and Styling all from care quality
- Owner: one care quality decides how far a plant grows, whether it flowers and how much Styling shows, with stronger
  visual differences. startGrowth now uses careQuality (comfort × tending) ± 0.08 luck, kept as GardenPlant.cq:
  < 0.1 never comes up, < 0.18 withers (dry grass), < 0.3 stays a seedling, then flowers. organStyle in tiers:
  < 0.48 plain, 0.48 – 0.72 partly (about ¼ – ¾ of the petals), ≥ 0.72 as designed. careVigor: size ×0.7 – 1.3,
  flower count ×0.45 – 1.55, flower size ×0.65 – 1.35 by cq. Water counts as fully given at 15 (sun, feed 30).
- Checked in own tab (flower "2", 2 seeds × 3 bands): untended → seedlings and small plain flowers (q 0.26 – 0.37);
  some care → plain flowers (0.37 – 0.53); full care → 4 fully styled and larger (0.75 – 0.85), 2 at the edge partly;
  the screenshot shows beige plain flowers next to the patterned pink ones; no console errors.

## 2026-12-11 — Withered plants stay in the final picture
- Owner: keep the dry grass in the final picture. A plant whose fate is "die" now begins its decline at endAge and
  is held 42 % into it (DRY_HOLD): dried out and still standing, before it would dissolve. growthLeft waits only for
  that, not for fading.
- Checked in own tab: 5 flowers × 3 sparse dabs → 20 flower, 8 stay seedlings, 4 wither, 3 never come up; the 4
  withered ones are still there (same age, alive) 40 days after Grow stopped; no console errors. Not seen up close
  (the test window was too small).

## 2026-12-11 — One growth cycle: every plant to its own final state, then stop
- Grow starts every unstarted seed at once (gardenStore startGrowth) and gives each a fate from its comfort where it
  stands (1 − stress from dark, dry, wet, hunger, crowding, wind) ± 0.15 luck: below 0.35 it never comes up (its
  seed mark fades), below 0.45 it withers as a seedling and fades, below 0.55 it stays a seedling, else it flowers
  and sets fruit. How much of the design shows is still care (organStyle).
- Each plant stops at its final state (holdFinal moves sowDay on); timing `hold` keeps opened flowers open and old
  leaves green. No self-sowing, no repeated flowering, no ageing. GrowRun plays until growthLeft is 0, then stops;
  Grow is greyed out until new seeds are sown. The care history is now keyed by age, so holding keeps grown organs'
  looks.
- Checked in own tab: suited patch → 6 / 6 flower; drowned patch → 5 never come up, 1 at the drier edge flowers;
  50 more days change nothing; Grow greyed out; no console errors. Untended spot by flower: 1 / 2 / 3 comfort 1,
  5 / 6 / 10 / 11 / 000 0.45 – 0.6 (mixed), 4 0.13 (mostly duds).

## 2026-12-11 — Styling by care, organ by organ
- The Construct design is the plant's full potential. Each plant keeps a care history (gardenStore careQuality,
  GardenPlant.qh): comfort (no stress from dark, dry, wet, hunger, crowding, wind; up to −70 %) × how well it is
  tended (sun, water and feed painted or brushed on it). Untended ≈ 0.15 – 0.3; well tended ≈ 0.65 – 0.9;
  overwatered drops again.
- Each new organ takes the quality of the day it began to form (growth.ts / layout.ts `born` on flowers, buds,
  fruits, leaves): a flower is fully styled, partly (some petals) or plain (organStyle); leaves, buds, fruits by
  chance at that level; the stem by its germination; seed leaves always plain. Grown organs keep their look.
- Drawing: assemble.ts flags each copy; PlantView draws the styled copies in the designed parts and the rest in the
  plain look (bloomStyle styledParts 0), two passes. The whole-plant look change and its fade are gone, and the
  Scene "Styling shows" choice with them.
- Checked in own tab: tended patch (sun 30, water 20, feed 30) → quality 0.55 – 0.65, flowers 70 – 100 % styled;
  untended → 0.3, flowers 0 – 40 %; no console errors. Not checked: how it looks close up with a strong Look, and
  the frame rate in a foreground tab with many plants (each part is now drawn twice).

## 2026-12-11 — Global panel removed (Wind too)
- Owner: "Remove Wind too". The Global panel (top right) is gone; the garden's overall sun, water and wind (and their
  directions) stay at the defaults (environment.ts ENV_DEFAULT), also in saved gardens. Only the Sun, Water and Wind
  brushes change the conditions.
- Checked in own tab: no Global tile; env 50 / 50 / 50 after opening a garden saved with wind 21; brushes all there.

## 2026-12-11 — No global Sun or Water, only the brushes
- Owner: "no global control for sun and water, only the brushes". The Global panel keeps only Wind (strength and
  direction); Sun, Sun direction and Water are gone from it. Opening the garden puts the overall sun and water back
  at 50 (as designed), also in gardens saved with other values. The Sun and Water brushes are unchanged.
- Checked in own tab: the saved garden (Sun 27, Water 15) opens at 50 / 50; the tile and panel show Wind only.

## 2026-12-11 — Growth-cycle redesign, part 2 (Grow, no time, Construct)
- GrowRun.tsx rewritten: Grow plays one growth cycle live (5 – 10 s, slow in / out) and pauses; first cycle to every
  plant's full bloom, later ones to the newest plants' bloom or a third of a typical life. After: Grow, Replay,
  Reset, Save image. Skip during a cycle.
- Botanical: Time side tab, Time panel / Time-lapse, the bottom timeline, the speed reset and the Clean tool removed.
- Construct: preview timelines and Seedling only / Show grown removed (always the finished plant); Save Your Preset
  opens the Garden with the saved plant in hand.
- Checked in own tabs: 9 plants sown → Grow → all 9 in bloom after ~7 s; Replay and Reset return the exact states;
  three more cycles: the first generation fades, self-sown seedlings come up and bloom; edit → Save lands in the
  Garden with that plant picked; no console errors. Not checked: how it feels in a foreground tab (frame rate).

## 2026-12-11 — Sown seeds are marked on the ground
- Owner: "after sowing, the user should see roughly where the seeds are". New garden/Seeds.tsx: until a seed
  sprouts, its spot shows a small patch of dark turned soil with a pale seed on it (one InstancedMesh), shrinking
  away over the last 30 % of germination.
- Checked in own tab: three dabs show their marks; after the longest germination (≈ 8 days) all are gone and the
  shoots stand there; no console errors.

## 2026-12-11 — Growth-cycle redesign, part 1 (defaults and speed fixes)
- gardenStore: germination 90 – 100 % (sproutChance); Plants can die off and Styling shows Always by default;
  sowing places seeds (a small head start for Spread) instead of grown plants; mature time × 1.6, decay × 0.35;
  remains fade in 10 days (ROT_DAYS, was 60).
- Brought back two speed fixes from earlier today: rounded water-taken / crowding selectors (2d486ba) and the
  200-triangle budget for copied parts (30e8320, gardenParts only).
- Type-check only; not tried in the browser. Still to do (owner's spec): Grow as one live growth cycle that pauses
  at maturity (replace Let it grow's spans and keyframes), buttons Grow / Replay / Reset / Save image (no Keep),
  remove the Time panel, timeline and Clean tool, Construct without Seedling only / Show grown / timeline, Save
  opens the Garden with the new plant picked.

## 2026-12-11 — Garden reverted to cacf868 (before the afternoon session)
- src/ and docs/GAME_DESIGN.md restored to cacf868; Rounds.tsx, Gallery.tsx and garden/gallery.ts gone again,
  GrowRun.tsx back. Uncommitted work on gentler survival and compressed big-plant timing dropped (never committed).
- Checked in own tab: type-check clean; the garden opens with the old tools (Global, Fill, Time, Let it grow); no
  console errors.
- Mistake while reverting: restoring src/ also overwrote the owner's uncommitted local src/play/motion.json. Put
  back from the last recorded diff (2026-12-09: spring 1.5, bounce 2.5, fade 1, pill / small scale 1.2, lift 30,
  spot 28); later tuning after that day, if any, is lost. Still not committed, as before.

## 2026-12-11 — Grow pauses at full bloom; gentle first round; slower; big plants in the defaults
- Rounds: SPEEDS 1 / 3 / 8; `atFullBloom` (flowering windows, plants new to this Grow) checked each day → stopGrow
  with `bloomed`; first Grow `gentle` (no weather, canDie off, restored); round `count` (reset by Clear all,
  restored by Undo). Botanical: GROW_SPEED 3 (was real time). playStore: BIG_PLANTS added to the defaults.
- Checked in own tab: owner's six flowers at Sun 60 / Water 55: the first Grow paused itself at day 101 after 34 s
  at Normal with 15 of 23 in flower and none dead (10 / 20 / 40 days later 12 / 10 / 2 would be); canDie off during
  it and back on after; the second Grow had weather and paused at the next bloom. With the owner's saved garden
  (Sun 27, Water 15) only 2 of 48 seeds came up (water 15 → 10 % germination). The six big plants appear in the
  default list. No console errors. Not seen on screen.

## 2026-12-11 — Grow smooth again; weather no longer shown or redrawing plants
- gardenStore: `weatherEnv`; stepGarden rewritten (day moves continuously, ecosystem in exact quarter steps, day
  hook at whole days); tick back to continuous; pendingDays / dryDays removed.
- Rounds: weather goes to weatherEnv (cleared on Stop and Undo); no weather text in the bar.
- Checked in own tab: 360 frames of 1/60 s at Normal = 60 days; `env` never changed while 10 different weather
  conditions acted; clock work per frame median 0.2 ms, p95 1.5, max 3.4; 20 of 22 good seeds up; bar "Day N"
  only; Stop clears the weather. The earlier "Grow didn't advance" was my test clicking before the button enabled.
  Smoothness not seen on screen.

## 2026-12-11 — Plants no longer die before they bloom, unless conditions stay bad
- gardenStore stressStep: death risk 0 until age ≥ growUntil (first flower), except at full damage; seedling ×1.3
  removed from damage.
- Checked in own tab with the owner's six flowers, 400 days: before, 7 of 29 died before blooming (6 Too dark, 1
  Windswept); now 9 of 10 bloomed, 1 died before (a wind-tender kind at Wind 50 all along). Sun 8 throughout: the
  young still die (Too dark, from about day 23). No console errors.

## 2026-12-11 — Garden reorganised: Plant places seeds, Grow plays live, Tend pauses; one clock
- Rounds.tsx rewritten: Grow = live time (Pause / Go on, Slow / Normal / Fast, Stop and tend); weather per day by
  gardenStore `setDayHook`; full Undo round (weather and growth history included); bar shows Day and weather, a line
  above shows the causes. runToBloom and the summary/forecast leftovers removed.
- gardenStore: tick steps whole quarter days (speed-independent); seeds sown at age 0 (+ Spread delay); `dud` seeds
  for one germination chance across Brush / Area / Rows; duds leave nothing. GardenView draws seeds not yet sown.
  Scene: "Seeds come up" removed. Dead code removed (catchUp, gardenSettled, saveSource, CSS).
- Checked in own tab (driving the clock by hand, the background tab doesn't animate): 24 sown by Area, 16 duds, all
  still seeds; Grow at Normal: 60 days in 600 × 0.01 s, day always on a quarter; weather shown and laid over env
  (Drought → water 0); Pause holds; Fast 30 d/s; Stop and tend restores env, time stays; Undo round restores the day
  and the plants exactly; 8 good seeds came up, duds gone without remains; in a dark dry Grow the line read "Died
  since this Grow began: 9 too dark"; no console errors. Not looked at on screen. One early run did not advance and
  could not be reproduced.

## 2026-12-11 — No look change by life stage; sun, water and feed decide the Construct look
- GardenView: `sunK` = min(sun, water, feed) as above (dead = 0); share always 1; POOR_BLOOM and the warm-up's
  quiet parts removed. gardenStore: bloomOnly / styleSun removed. Botanical Scene: the "Styling shows" choice
  replaced by one line. reveal.ts and Construct: no staged Styling.
- Checked in own tab: four of the owner's flowers grown to bloom at Sun 50, then Sun 10: the plant materials
  change (71 → 74 distinct); the choice is gone; no console errors. The look itself not seen on screen.

## 2026-12-11 — Flowers show their Construct look in ordinary sun; dry plants capped at 40 standing
- GardenView `sunK` = (garden Sun + painted sun − shade) / 50 + Sun care (was: only painted sun and Sun above 50,
  so the default garden was all plain). Scene's "With sun" text says so.
- gardenStore `DRY_STANDING` 40 and `standingDead` (cached per plants and quarter day): the newest dead stand
  (`isDryRemains`), older dead lie as litter (`isLitter` takes the plants); soil return from any uncleaned remains.
  Litter.tsx passes the plants.
- Checked in own tab with the owner's six flowers at Sun 50: Grow reached a bloom (14 in flower); 60 dead added: 40
  standing, 20 as litter (the oldest), Clean took an old one; no console errors. The look itself was not seen (the
  background tab doesn't draw); please check on screen.

## 2026-12-11 — Clear all also clears the planted areas and rows
- Botanical ClearAllButton now empties `plots` (and the stress, damage, steadiness and memory maps) with the plants;
  it set its own state and had missed them (the store's `clear` already did).
- Checked in own tab: one Rows outline → Clear all → 0 outlines, 0 plants, the hide-outlines button gone.

## 2026-12-11 — Forecast and round card removed; dead plants stay standing dry until Clean
- Botanical: no ForecastBar (Forecast.tsx deleted); Rounds: no summary card (Summary removed).
- gardenStore: `isDryRemains`; `isLitter` only for pulled plants and permanent until cleared; Clean (erase) also
  clears dry remains; soil return only over the first ROT_DAYS. GardenView draws dry remains and holds every
  plant's shown age at its driest (`hold`). Litter no longer shrinks away.
- Checked in own tab: no forecast, timeline or card after Grow; three plants killed and 400 days on: all 12 dead
  plants still drawn (~282 k triangles); Clean over one: 11 left (~210 k); no console errors. Not looked at on
  screen (how the standing dry plants look is unchecked).

## 2026-12-11 — Sowing over dead and withering plants
- gardenStore `holdsGround`: only seeds not yet up and standing plants refuse a new seed within 35 % of the spacing;
  withering (age or harm) and dead ones no longer do, and no longer count toward MAX_PLANTS. Used by sow,
  plantPoints and self-sowing.
- Checked in own tab: two plants, the same spots again refused (2 → 2); one made to wither: sowing again added one
  plant at its spot (0, 0) and none at the living one's; no errors. Not looked at on screen.

## 2026-12-11 — Grow to full bloom; setup tools in Plant; forecast previews the bloom
- Rounds.tsx: `runToBloom(weather)` (MAX_DAYS 365, NO_BLOOM_DAYS 30; best day = most plants newly blooming; stops
  10 days under 60 % of it); `grow()` runs it in one go; `Slice`, `takeSlice`, `putSlice` shared with Forecast.
  Steps and Stop removed; the card leads with "Full bloom on day N: X in flower" and groups weather by kind.
- Forecast.tsx: Now / Preview full bloom (runToBloom on a copy with `forecastWeather()`), Another outcome.
- Botanical: Plant tools Plant, Shape, Select, Sun, Water, Feed, Wind; global sliders in Plant and Tend.
- Checked in own tab (16 plants): Plant showed the 7 tools and open sliders; preview "full bloom on day 799 (in 73
  days): 15 in flower", Now back to day 726.75; Grow took ~2 s (background tab) to day 821 with 16 of 16 in flower;
  next round (self-sown only) stopped at a small bloom 28 days on; after sowing 6 more, the next stopped 140 days on
  with 37 in flower; no console errors. Not looked at on screen.

## 2026-12-11 — Growth Forecast in place of the timeline
- `src/play/Forecast.tsx` (new): Now / +7 / +30 / +90 days; `showForecast` keeps the real slice (plants, field,
  stress, damage, steady, grewIn, day, env, heat), works out all three horizons in one run with `forecastWeather()`
  (Rounds `nextDay` now takes a weather state), shows the picked one (catchUp); `backToNow` restores it; "Another
  outcome" re-rolls. Forecasts are dropped when the setup changes.
- gardenSave `saveSource`: the real garden is saved while a forecast shows. Botanical: ForecastBar replaces
  GardenTimeline (hidden in Grow); tools away and none in hand while forecasting; Grow goes back to Now first.
- Checked in own tab (12 plants): +90 worked out in ~60 ms, day 726 → 816, "11 plants, 11 blooming …", autosave still
  at day 726; +7 instant from the same run; Another outcome changed the weather; Now gave back the very same plants,
  damage, memory, env and day; Grow pressed during a forecast grew the real garden 726.75 → 727.75; no console
  errors. Not looked at on screen.

## 2026-12-11 — Garden flow Plant → Grow → Tend; Fill removed
- Rounds.tsx: phases plant / grow / tend (`usePhase`, `enterGarden`, `newGarden`); Tend shows the round summary as
  a closable card above the bar; "▶ Grow" / "▶ Grow again"; Undo round returns to the phase before the round.
- Botanical: tools by phase (Plant: Plant, Shape, Select; Tend: all but Fill; Grow: none); Fill tool and its panel
  out; Clear all in Tend only and starts Plant; the Environment map's sliders only in Tend; new tip.
- Checked in own tab: a garden with plants opened in Tend (10 tools + Clear all); Clear all → Plant (Plant, Shape,
  Select; Environment tile disabled); a day's Grow hid the tools; Tend showed the card and every tool, the card
  closed; Undo round went back to Plant; no console errors. Not looked at on screen.

## 2026-12-11 — Survival & Damage: Healthy, Stressed, Damaged, Recovering, Dead
- gardenStore: `damage` map, `healthOf`, `hardinessOf`, `GardenPlant.died`; stressStep builds and mends damage and
  rolls death (DAMAGE_FROM 0.6, DAMAGE_DAYS 10, HEAL_DAYS 25, DIE_RISK 0.3). Saved with the garden; Undo round puts
  it back.
- GardenView: damage keeps the wilt while a plant recovers. Select (PlantHealth) shows the state with damage %.
  Observe: counts of Healthy / Recovering / Stressed / Damaged, and Plant loss with its causes.
- Checked in own tab (20 plants, water 45 → 0): Stressed by day 8, Damaged from ~16, all dead by 24 if it stays dry;
  16 dry days then water: 4 dead at once, 15 Recovering, 14 Healthy after 30 days (6 lost in all); 20 dry days: all
  dead; a week round after a drought read "−9 Plant loss (thirsty 9)"; no console errors. Not looked at on screen.

## 2026-12-11 — Strong wind blows leaves off
- gardenStore stressStep: once a day, wind past what a plant bears (Windswept > 0.3) strips leaves
  (`stripped`, STRIP_DAY 0.25 at worst, ×0.6–1.3 by stiffness, at most STRIP_MOST 0.7); calm days grow them back
  (REGROW_DAY 0.015 while growing, a quarter once grown). layout.ts takes the share off the leaf count; GardenView
  passes it in steps of 0.1. Observe shows "Lost leaves" (plants that lost ≥ 10 % this round).
- Checked in own tab: calm 10 days 0; three days at wind 100: 0.08 → 0.17 → 0.25; three grown plants at 0.6 drew
  ~3 000 fewer leaf triangles; once grown, 10 calm days took 0.60 back to 0.56; no console errors. Not looked at on
  screen.

## 2026-12-11 — Weather spells: six events with strength, length and frequency
- Rounds.tsx: `EVENTS` (Gentle rain, Cloudy days, Heavy rain, Heatwave, Strong wind, Drought), `nextDay()` spells
  (SPELL_START 0.22, strength 0.35–1, length from its range, longer when stronger; runs on across rounds). Grow bar
  reads e.g. "🔥 Heatwave · moderate · day 2 of 5"; Observe lists each spell with strength and days, and a
  "Struggling" count (alive, stress ≥ WILT_FROM).
- gardenStore: `heat` (0 – 1) and the "Scorched" stress cause.
- Checked in own tab: Scorched 0 without heat and 0.38–0.40 in a severe heatwave at sun 95 for four kinds; a week
  round showed Mild, Gentle rain day 1–2 of 2, Heatwave day 1–2 of 5, and Observe "🌦 moderate gentle rain (2 days)
  · 🔥 moderate heatwave (2 days)"; heat back to 0 after; no console errors. Not looked at on screen.

## 2026-12-11 — Turn-based ecosystem (Care → Grow → Observe) and a Gallery
- `src/play/Rounds.tsx` (new): the round loop and its bottom bar (mode strip Care / Grow / Observe; steps; Grow;
  Stop; the Observe summary with Care →, Save to Gallery, Undo round). Weather table and the daily order there.
- `gardenStore`: `isBlooming`, `sproutDay` for the summary.
- `src/garden/gallery.ts` + `src/play/Gallery.tsx` (new): Save to Gallery, the Gallery screen (playStore screen
  "gallery"; "Gallery →" pill in the garden, "← Garden" back).
- Botanical: RoundBar replaces GrowBar; tools away in Grow and Observe; Time side panel removed;
  `GrowRun.tsx` deleted; new garden tip.
- Checked in own tab: the bar reads Care / steps / Grow / Save; a week round hid the tools, showed "Day 1 · 1 of 7 ·
  ☀ Heat", ended on Observe "Day 0 → 7 … ☁ Overcast · ☀ Heat" with the player's env restored; Undo round put day
  0 back; a week near flowering gave "2 Blooming (+2)"; Save to Gallery → the Gallery page showed the picture
  (Day 30 · 12 plants); no console errors. In a background tab a week took ~17 s (frames are throttled there; the
  aim is ~5 s); not looked at on screen.

## 2026-12-11 — Crowding, soil and care are irreversible too
- `gardenStore formUnder` takes the plant's crowding, the soil at its foot and its care on top of the remembered
  conditions; the grown form (h / v / l / t) grows toward it at the memory's pace and never back (was a plain max of
  the conditions' form). GardenView: height, counts, leaf size and stem are the grown form; while still growing a
  gain shows at once.
- Checked in own tab: sun + water care raised the form 0.85 / 1.08 → 1.00 / 1.38; then Shade + Drier for a third of
  its growth: unchanged; care again: 1.04 / 1.46. Crowded (crowd 2.0) from the start: counts 0.52, leaves 0.67;
  thinned: 0.88 / 0.84. Garden renders, no console errors. Not looked at on screen.

## 2026-12-11 — Grown form is irreversible; wind snaps branches
- Growth memory now also keeps the grown form as a ratchet (`formUnder` in gardenStore, h / v / l / t in `grewIn`,
  saved); GardenView uses the larger of it and the remembered conditions' form.
- Snapped branches: wind beyond what a branched plant or tree bears ("Windswept" > 0.3) can snap a branch, about
  one per SNAP_DAYS (12) days of full exposure, less on flexible stems; `GardenPlant.broken`, taken off the branch
  count in `layout.ts shapedBy`; never more than all but one.
- Checked in own tab: grown at water 45 (h 1.06, counts 1.23, leaves 1.09), then flooded at 100 for the same time:
  the memory's water went to 85 and the form stayed 1.06 / 1.23 / 1.09; three trees in wind 100 for 40 days lost 2
  branches each; garden renders, no console errors. Not looked at on screen.

## 2026-12-11 — Two maps top right; planted areas and rows keep an outline
- The Global tile is now two map tiles (Botanical `Weather`): **Environment** (the bed from above: water, sun or
  wind where it stands, global + painted; opened: a big map, a Water / Sun / Wind choice and the global sliders and
  dials as before) and **Planting** (plants as dots in their flower color, every planted area / rows outline;
  opened: a big map, Outlines on the ground Show / Hide, the list of plantings with Remove, Remove all outlines).
- `gardenStore` `plots` (+ `showPlots`, `addPlot`, `removePlot`; saved; cleared with Clear all): an Area / Rows
  planting that put plants down adds its outline. GardenView `PlotOutlines`: a dashed white outline and a faint green
  fill on the ground. A "Hide planted areas" / "Show planted areas" pill under the maps switches them.
- Checked in own tab: both tiles show; two plots give two dashed outlines, the pill hides them (0) and reads Show;
  the Planting list names both; the big maps draw; the Environment panel keeps its 3 sliders; no console errors.
  Not looked at on screen; the outline after a real drag was not driven (the call it makes was).

## 2026-12-11 — Stalls while time runs: plants no longer re-render every quarter day
- Timed in own tab (temporary counters, removed): a plant's growth step (layout + assembly + part updates) was only
  9 ms over 5 days for 120 plants; the stalls were re-renders: every plant re-rendered ~15 times per 5 days (1 860).
  Two store selectors in GardenView returned fractions that move a little every day as neighbours grow: the water
  taken by neighbours' roots and crowding. Now whole numbers / steps of 0.1.
- Result, same 120-plant garden, 10 half-day steps: re-renders 1 860 → 242, main-thread stalls 1 057 ms → 0
  (20 steps: 0 ms). No console errors. React dev-mode prop logging turned out to be a small share.

## 2026-12-11 — Lag: leaf triangles cut 3.5×, growth memory redraws less
- Measured in own tab on the owner's garden: 44 plants drew ≈ 1 000 000 triangles (twice with shadows). Leaves
  built as Pieces (one torus each) got the per-part budget of 2 000 triangles, but a leaf is copied ~40 times per
  plant. `gardenParts`: parts placed many times (leaves, petals, buds, center, fruit) now get 200 per copy, so a
  torus leaf is 192 triangles instead of 672. Same garden at 120 plants: ≈ 670 000 (was 1 M for 44).
- Growth memory updates once a day instead of every quarter day, and GardenView redraws on steps of 10 (was 5).
- Found, not changed: in the dev server React logs changed props on every re-render (react-three-fiber's
  instance props are big arrays, so this is a large share of the 70 – 150 ms stalls while time runs); a
  production build has none of it. The owner's long-open tab had a 909 MB heap from many hot reloads (a fresh
  tab: ≈ 265 MB); a reload frees it.

## 2026-12-11 — New branches grow toward the light
- `PlantLook.toLight` (0 – 1): sun level × sun tracking (`lookOf`), plus Sun care (`careLook`); in the garden it comes
  from the growth memory, so it reflects the light the plant grew in.
- `layout.ts`: in Branches and Tree, each branch aims part way to the sun's side and its tip bends further that way;
  later-born (upper) branches turn most (25 % → 100 %), a tree's twigs 1.3× their limb.
- Checked in own tab: with full toLight and the sun at 0°, the flowers at the branch tips move toward the sun on
  average 0.16 (Branches) and 0.31 (Tree), against 0.00 without; garden shaders link, no console errors. Not looked
  at on screen.

## 2026-12-11 — Growth memory; Traits instead of Adjust
- Garden: `grewIn` growth memory (gardenStore `conditionsAt`, `stressStep`, saved in gardenSave). GardenView shapes
  the grown form from it and the momentary look from today (see DECISIONS).
- Construct: Traits (read-only) replaces Adjust; the response follows the form.
- Checked in own tab: a plant sown at water 63, watered to 70: memory 82 a third of the way, 91 when it flowered;
  then water 10 and wind 100 for 5 days: still 91 / 29 (its form kept). Traits lists six words, no sliders; garden
  renders, no console errors. Not looked at on screen.

## 2026-12-11 — Dry leaves curl, dry plants drop buds
- Drought curl: a plant short of water rolls its leaf margins in, folds the halves into a V and lets them hang
  (`leafPose.ts dryPose`, LeafSpec `dryCurl` set by GardenView from the look's leaf droop in steps of 0.5, so a kind
  shares at most three leaf materials).
- Bud drop: `PlantLook.buds`; dry ground keeps down to 30 % of the buds (`lookOf`), Drier care down to 50 % more
  (`careLook`); applied to the bud count in `layout.ts shapedBy`.
- Checked in own tab: water 0 gives buds 0.30 and leaf roll 0.75 / 0.40 on the garden's leaf materials (was 0.05);
  shaders link, no console errors. Not looked at on screen.

## 2026-12-11 — Construct keeps the genotype; height, counts and sizes are grown in the garden
- Construct: Whole now only explains what the garden grows (and keeps Bunch hang for crowns); the Stem, Leaves,
  Petals and Buds forms hide Length, Thickness, Bend, Branching, leaf Number / Size / Angle, Bud Count, petal Size
  and Spread in the player site (`PlayerForm` context in ui/Panel.tsx); the Lab keeps them all.
- `environment.ts lookOf`: shade avoidance and long-term wind (see DECISIONS).
- Checked in own tab: sun 15 on a sun lover gives height 1.32, thickness 0.79, vigor 0.60; a shade plant hardly
  changes; wind 100 gives height 0.85, leaf 0.88, thickness 1.20 (1.13 if flexible); Construct forms list only
  shape, number, arrangement, pose, color and material settings; garden renders, no console errors. Not looked at
  on screen.

## 2026-12-11 — Lean is grown, not designed; care decides how much of the design a plant reaches
- Construct: no Lean / Lean direction (Whole, and the Stem form via `PlayerForm` context in ui/Panel.tsx); a note
  under Whole says size and counts are what it can reach. Plants are shown and grown upright (`upright` in
  garden/care.ts: GardenView, Construct preview and row, thumbnails).
- `careLook` always applies (untended plants too): height 0.85, counts 0.8, leaves 0.85, flowers 0.9, stem 0.9 of
  the design untended; full sun + water 1.08 / 1.15 / 1.05 / 1.2 / 1.05; Shade + Drier 0.7 / 0.3 / 0.65 / 0.55 /
  0.75; full wind care stem ×1.2 and 26° lean downwind.
- Checked in own tab: those numbers; Whole and Stem have no Lean; garden renders, no console errors. Not looked at
  on screen.

## 2026-12-11 — Construct shows the grown plant, the Garden sows seedlings
- Construct is back to the full picture: editor preview, flower row, tiles and the timeline's whole life (the
  Seedling-only chip is gone from there).
- Garden: Your plants tray thumbnails are seedlings (`useSeedlingView`: Seedling only and on the garden screen);
  Brush / Area / Rows sow seeds as seedlings (`gardenStore` `sownAge`, `setSowSeedlings`); Scene panel "Seeds come
  up: As seedlings / Grown".
- Checked in own tab: Construct timeline reads "100% · 140 Days" with no chip; 24 plants sown by Rows all in the
  Seedling stage; with Grown they are in flower; the Scene choice shows; no console errors. Not looked at on screen.

## 2026-12-11 — Big plants finished: lacy tree fern, frond skirt, cycad cone
- New leaf shape **Fern** (`plant/leaf.ts` `fern`, Builder "Fern 蕨叶"): a tree-fern frond twice cut, lobed pinnae
  almost square to the rachis and nearly flat; the Tree Fern uses it (was a palm frond). Counts as a frond for
  families and big-crown spacing (taxonomy `frondLeaf`, `bigCrown`). ≈ 1 500 triangles per frond in the garden
  (palm frond 670), 5 000 at full detail.
- **Skirt** (`layout.ts`, crown): a grown palm or tree fern (trunk over 0.8 m, whole crown grown) keeps 3–6 dead
  brown fronds hanging straight down under the crown; none while young.
- **Cycad cone** on a 0.24 m upright stalk (was 0.05), so it stands above the frond bases.
- Checked in own tab: all six big plants lay out young / in flower / finished with no NaN; the skirt shows on a grown
  palm and tree fern (5 fronds) and not on young ones; palm, tree fern and cycad in the garden: all programs link,
  no console errors. Not looked at on screen.
- Still open from the first pass: palms, cycads and tree ferns keep their long family timing (a one-year Let it grow
  from seed shows them young; planted ones start grown).

## 2026-12-11 — Draw and Area / Rows did nothing in an open page
- Owner: Shape → Draw from a shape did nothing, and drawn Rows / Area planted nothing. Their open page had hot-loaded
  a half-written GardenView (planRows without the spacingOf import), so every pointer-up threw before endDraw.
  A reload fixes it; the code itself was already right.
- The pointer-up handler now ends a Draw stroke first, then plants Area / Rows, so an error there can't keep Draw open.
- Checked in a fresh own tab through R3F's own event handlers (synthetic DOM events land at half the offset in a
  background tab): Area planted 22, Rows 32 with the preview shown, then Draw made a tube; no console errors.

## 2026-12-11 — Plant by Area and Rows
- New `src/garden/plantPlan.ts`: `inside` (even-odd), `areaPoints` (staggered rows, seeded jitter), `rowPoints`
  (rows along the long side, centred).
- gardenStore: `Brush.how` / `Brush.space`, `plantPoints(rows)` (grown, all come up, room check, a mix row by row).
- GardenView Bed: with Area / Rows the pointer draws an outline (`PlanPreview`: green line and dots), planted on
  release; the brush ring hides. Botanical BrushPanel: Plant by and Spacing chips; Size / Seeds / Grid rows off.
- Checked in own tab: a drawn quad (≈2 × 2 m) took 38 plants, a 4 × 0.9 m rectangle 3 rows of 12; the panel shows the
  new options; no console errors. The pointer drag itself was not driven (synthetic events land off by the page's
  zoom), so drawing on screen is not checked.

## 2026-12-11 — Plain parts skip the global Drawing
- Owner: "why do all the flowers have pixelate?" This browser's global Drawing is Pixel Art (pixels, size 15,
  outline 0.36). With sun, unstyled parts turned Natural, and the global Drawing draws every Natural part, so whole
  sunless plants came out pixelated.
- `styledParts` marks a part `plain` below 50 % of its Styling; `withRender` skips plain parts.
- Checked in own tab with that Drawing: sunless plants have no drawn parts except where sun is painted on the
  ground; sunned plants pick it up. All programs link. The Drawing itself is unchanged (Construct → Drawing (All
  plants) → Realistic turns it off).

## 2026-12-11 — Sun brings out the Styling, part by part
- bloomStyle.ts: `styledParts(parts, k, sun?)` with `SUN_ORDER` windows (petals → center → sepals → fruit → leaves
  → stem, smoothstep each); cached per parts, k and sun.
- GardenView: sun share from Sun care, painted sun and the garden Sun (steps of 0.1), passed with the stage share;
  the coat fade is keyed by both. gardenStore `styleSun` (default on). Scene panel: "Styling shows: With sun / With
  life / Always".
- Checked in own tab (owner's garden): at sun 0 / 0.3 / 0.5 / 0.8 / 1 petal saturation 0.55 / 0.98 / full / full /
  full while the stem is 0.55 / 0.55 / 0.55 / 0.78 / full. After sunning 1 in 6 plants: 433 programs (was 230), all
  link, no console errors. More distinct sun levels mean more material sets per kind. Not looked at on screen.

## 2026-12-11 — Sun, Water and Wind care: right away and for good
- New `src/garden/care.ts`: `Care` per plant (sun / water −1…1, wind 0…1 plus its direction), `addCare`, `careLook`
  (flowers, openness past 1, vigor, leaves, height, thickness, tint / warmth, lean toward the sun and downwind),
  `careBloom`, `careSeed`, and `pulses` (latest brush pulse per plant, read every frame).
- gardenStore: `GardenPlant.care`; Sun / Water / Wind (comb) brush dabs give care to the standing plants under the
  brush (falloff from the centre) and fire a pulse. Self-sowing: wind care carries seed further downwind.
- GardenView: careLook after nutrients; careBloom adds to the bloom. Pulses: Sun swells it and leans it to the sun in a
  gold glow, Water stretches it upright in a blue glow, Wind kicks the sway and twists it (new twist spring).
- Brush panel texts describe the new effects.
- Fixes: empty parts (a seedling's flowers) crashed Pieces rebuilds (`buildPart` / `ensureAlong` now skip empty
  geometry; came with Seedling only). A per-copy tint could push a Pieces part past WebGL's 16 vertex attributes
  ("Too many attributes"); the tint is now skipped when no slot is free.
- Checked in own tab (owner's garden, day 96): 78 plants given care, 333 programs all link, no new console errors;
  the pulse scale rises to 1.06 and settles back. Not looked at on screen.

## 2026-12-10 — Seedling only: the grown plant is found in the garden
- New `src/play/reveal.ts`: `useReveal` (on by default), `seedlingDays` (shown at germinate + vegetative × 0.2,
  timeline capped at × 0.24), `asSeedling` (grown to that day, with the garden's Styling share then).
- Construct: the editor preview, the flower row and their timelines stop at the seedling; the editor camera frames
  it close, the row shows it 2.2×. Thumbnails (Classification, Your plants) and the hover spin show the seedling,
  under keys of their own. "Show grown" / "Seedling only" chip on the timeline label.
- Checked in own tab: editor plant top 0.31 (seedling), row 0.68 (2.2×), 1.61 with Show grown; programs link, no
  console errors. Thumbnails bake slowly in a background tab, only one checked. Not looked at on screen.

## 2026-12-10 — Big plants: palm, banana, bird of paradise, cycad, tree fern, agave
- New Structure **Crown** (Construct's Structure row and the Builder's 07): trunk / pseudostem with a crown of leaves
  at the top (Alternate = flat fan), bunch stalks for flowers, buds (the banana bud) and fruits. Construct's Whole
  panel shows Bunches, Flowers, Bunch length, Bunch hang for it (`plant/layout.ts`, `ArchitectureSpec.bunchLength /
  bunchHang`).
- New leaf shapes **Frond** and **Paddle** (`plant/leaf.ts`), with leaf stalks built in. Slider ranges widened:
  height 4 m, leaf size 1.8 m, stem thickness 0.2 m (Construct Whole, Builder Stem / Leaves).
- Six starting plants in the Classification drawer after the owner's presets (`BIG_PLANTS`, `plant/taxonomy.ts`):
  Palm, Banana, Bird of Paradise, Cycad, Tree Fern, Agave. Four new families with timing, leaf pose, habit, sun
  tracking, roots and spread (growth.ts, leafPose.ts, habit.ts, response.ts, roots.ts). docs/PLANT_TAXONOMY.md 18–21.
- Garden: big crown plants get spacing up to 2 m and roots up to 1.8 m by leaf length (gardenStore `spacingOf`,
  roots.ts). The editor camera backs off when the plant gets much bigger (Construct `FitBig`).
- Wild randomizer can roll Crown plants (big trunk and leaves only then).
- Checked: old presets + 3 000 random old-style plants classify / need / root exactly as before (node script against
  the previous commit); every big plant lays out through all stages (seed → dead) with no NaN; triangles per plant
  in the garden: palm ≈ 9 400 leaf, cycad ≈ 13 400, banana ≈ 3 500. In own tab: all six render in Construct
  (screenshots), no console errors from this work.
- **Not finished / open:** Tree fern fronds are palm fronds with curled tips (no lacy bipinnate frond). The cycad's
  cone sits hidden inside the crown at full size. Old leaves don't fall off a palm as the trunk grows (the crown
  just rises). Palms, cycads and tree ferns live for years (their family timing), so a one-year "Let it grow" shows
  them young.
- **Next:** owner look at the six on screen; maybe a skirt of dead fronds on palms, a lacier tree-fern frond.

## 2026-12-10 — Construct previews the stage share
- Dragging the Construct timeline shows the plant with the share of its Styling the garden will show at that stage
  (EditorPlant: `styleShare` + `styledParts`, following the garden's "Styling shows" setting); the finished plant
  shows all of it.
- Checked in own tab: days 3 / 30 / 80 give saturation 0.55 / 0.60 / 0.69 (0 / 10 / 30 %), the finished plant has
  no reduction; all programs link, no console errors.

## 2026-12-10 — Styling follows the life cycle (stage 4)
- Instead of plain / styled, each life stage shows a share of the plant's Styling (bloomStyle.ts `styleShare`):
  0 / 5 / 10 / 30 / 50 / 100 / 70 / 20 / 5 % for Seed … Dead (Budding split out of Flowering). `styledParts`
  scales the material's effect values, saturation (55 % at 0), gradient ramps and Mix B by the share, cached per
  kind and share so plants at the same stage still batch together.
- Each change of share is a look change: the existing coat fade (GardenView), now keyed by share. While Let it grow
  takes keyframes the coat is done at once.
- Poor bloomers: at most 30 % (were plain). Scene panel: "Styling shows: With life / Always".
- Checked in own tab (owner's garden at day 1830, 64 plants): 194 programs, all link, no console errors; the
  share samples scale as planned. Not looked at on screen. The Construct preview still shows the full Styling.

## 2026-12-10 — Effects by parameters (last step)
- The six effects are presets of the panel's sliders: Soft Haze (edge fade, glow, color shift, soft tones), Frosted
  Grain (grain, edge fade), Aura (glow, edge glow, light map), Thermal (light map in Heat colors, glow), Glitch
  (glitch, grey, contrast, grain), Video Synth (flowing stripes, glow, heat light map, a little glitch). Picking one
  turns the part Natural and resets the other effect values; None clears them.
- Two new parameters: Glitch (`glitchFx`, edge.ts: screen bands jump sideways and break into grey or one channel,
  ~8 times a second) and Light map colors Own / Heat (`mapColors`).
- Checked in own tab (Whole, every preset): all parts Natural, all 14 programs link, no console errors. Not looked
  at on screen. The old effect shaders still draw parts set to them (older flowers, Advanced); the panel offers to
  convert.

## 2026-12-10 — Drawing by parameters
- The global Rendering (one named look) became Drawing: Tone steps, Screen (None / Dots / Grain / Pixels) with
  Screen size, Outline and Wobble, freely combined, for every plant (`scene/drawing.ts`, applied last on Natural
  parts via `material.drawing`, written by renderStyle `withRender`). The eight look names are Start from presets.
  A browser that saved an old look loads its preset.
- Ink, dots and outlines use very dark linear colors (0.015 – 0.03): 0.1 linear showed as mid grey after sRGB.
  The Edge outline (edge.ts) got the same fix.
- Checked in own tab: every preset's programs link (5 of 5 Natural meshes), Realistic removes the patch; rendering
  by hand and reading pixels, each preset changes 155 000 – 177 000 pixels and Halftone / Ink / Grain Print add
  6 000 – 17 000 dark ones. No console errors. Not looked at on screen (background tab).
- Per-part named looks (Advanced, Looks recipes) still draw their own shader; Airbrush has no parameter version.

## 2026-12-10 — Edge by parameters
- Surface gets an Edge row: Edge fade (see-through toward the edges), Outline (a dark line in the part's own
  darkened color) and Grain (fine screen grain). From Soft Haze / Frosted Grain / Ink, now on any Natural part.
- `scene/edge.ts`: the edge is where the surface turns from the eye, or on a flat blade its rim (aAcross; Plant
  passes `across` when the geometry has it). New MaterialSpec `edgeFade`, `outline`, `grain` (missing = 0).
- Checked in own tab (Whole): the values reach every part; the two Natural parts' programs link, the petals with the
  blade rim; no console errors. Not seen on screen (background tab).

## 2026-12-10 — Color by parameters (Tone)
- Color gets a Tone row: Saturation (0 – 2), Contrast (0 – 2) and Light map (0 – 1). Light map re-colors the lit
  part by its brightness through shadow → main → second color: Thermal's gradient-map idea, in the part's palette.
- New Natural settings `saturation`, `contrast`, `lightMap` (MaterialSpec; partMaterial.ts shader patches: the
  first two on the part's color before lighting, Light map on the lit result). Missing = as before.
- Parts drawn by their own shader (Pearl, the Effects) show a note instead.
- Checked in own tab: the sliders write the three values; the petals' program has both patches and links; no
  console errors. Not seen on screen (background tab).

## 2026-12-10 — Surface by parameters (Light)
- Styling's Surface shows the settings instead of eight surface names: Roughness, Metal, Clarity, Light through,
  Edge glow, Color shift and Glow, any mix. The names are a "Start from" row that sets the sliders (Pearl, its own
  shader, too; moving a slider brings a Pearl part back to Natural).
- New Natural setting `glow` (MaterialSpec, partMaterial.ts): the part's final color added as emitted light.
- Checked in own tab: the sliders write gloss / metal / glow; Start from Glass resets them to glass; the Glow
  program links. Not seen on screen (background tab draws no frames).
- Next in the parameter plan: Color (saturation, contrast, color mapping), then Edge + Drawing, then the six
  effects as parameters.

## 2026-12-10 — Styling consolidated
- Right panel: Looks, Color, Surface, then Rendering (all plants). Color has Color Distribution (Solid | Gradient,
  then a direction). Surface has Material, Pattern (None · Organic · Linear · Noise, then the variant) with Scale,
  Density, Intensity, and Effect. The Apply chips (Bumps, Glow, Holes, Contours) left the simple panel.
- Density is new in the shared texture engine (`density` on PatternSpec / TextureSettings, `u<P>Density`): it moves
  the pattern's threshold so it covers that share of the part. Missing = drawn as before.
- Rendering is global (`scene/renderStyle.ts`, kept in this browser as ctc-render): PlantView draws every Natural
  part in the chosen look. Control `play/RenderSwitch.tsx` in the Construct and the garden's Scene panel.
- Checked in own tab (owner's flower 1): the panel's sections and chips as above; Linear → Veins and Density 0.2
  reach the shader (the program links, uSpDensity 0.2); Halftone and Ink swap the Natural parts' shaders and back.
  Not seen on screen: the background tab doesn't draw frames.

## 2026-12-10 — Hide the shapes
- A Shapes | Hidden switch under the view switch (only when the garden has shapes). Hidden: the shapes placed with
  the Shape tool aren't drawn and can't be clicked; vines on them stay. With the Shape tool in hand they show again.
  Store `hideShapes` (not saved).
- Checked in own tab with two shapes added: hidden and shown as expected. The only console error was a duplicate
  React key from adding two shapes in the same millisecond by script (shape ids from the clock), not from this.

## 2026-12-10 — Let it grow: calculate, then frames
- Let it grow no longer draws the garden live. The store plays days at once (`advance`, the same quarter-day steps
  as ticks); at even steps the plants catch up at once (GardenView `catchUp`: no frame budget, every waiting plant
  built), and when `gardenSettled()` the view is saved as a JPEG keyframe. The view is locked meanwhile. The
  newest keyframe covers the canvas while it calculates (the plants jumping ahead aren't seen). Then the keyframes
  play as a cross-fading time-lapse and it ends on the live garden.
- Bar: "Growing · day N of M" with a meter and Cancel; then "Day N of M" with Skip; at the end Save image, Replay,
  Grow on, Back to setup, Keep. The keyframes sit inside the canvas's own box, so the panels stay above them.
- Checked in the owner's garden (own tab, day moved to 1830 in the tab only): A season calculated in ~5 s, a year in
  ~3–26 s depending on how many plants stand (background tab, throttled); playback, Skip, Replay, Cancel and Back to
  setup work; no console errors.
- Noticed: the owner's saved garden is at day 0 with plants sown around day 1770–1813, so nothing stands until the
  timeline reaches them.

## 2026-12-10 — Plants share water again
- Painted water lasts, so competition for it is now sharing: where two plants' roots cross (within 0.6 × their
  roots together), each grown neighbour takes up to 6 of the plant's water (0 – 100), 30 at most. Used in stress
  (Thirsty, slower growth) and in the look; Select says "Sharing water with neighbours" from 8.
- In the owner's dense garden: median 11 taken, a quarter of the plants 19 or more; thinning the 14 plants within
  50 cm of one gave it back 12 (19 → 7). No console errors.

## 2026-12-10 — Fixed views for composition
- The view switch under the axes is now 3D · Top · Front · 45° · Low (the professor's "Fixed Views": planting,
  irrigation, composition). The camera eases there; fixed views don't turn; 3D comes back to where it was; the
  ground brushes still go to Top and back to the view before.
- Checked in the owner's garden (own tab): Front, 45° and Low each frame the bed; no console errors.

## 2026-12-10 — Lag while growing: vines laid out every frame
- Idle the garden was already fast (~1 ms of script a frame, GPU ~5–8 ms in the owner's current garden). The lag was
  in Let it grow: 3–4 frames a second, 12 garden days in 10 s instead of 91. Taking the vines away: 34 frames a
  second. Each of the 10 vines re-laid itself out every frame as the day moved (not counted in the growth budget),
  even when fully grown.
- Fix: a vine's day stops once it is fully grown (VINE_FULL ≈ 189 days), and while the garden plays it is laid out
  every half day, not every frame (smoothly only while it grows in by hand).
- Stress below 0.3 no longer redraws a plant (it doesn't change the look); above, in steps of 0.1.
- An empty stem (a vine whose shape was removed) no longer crashes the layout.
- Not measured after the fix: the owner's garden had no vines by then, and the background tab was throttled.

## 2026-12-10 — Lighter styled flowers in the garden
- Glass in the garden is see-through and glossy without three's transmission pass (which renders the whole scene a
  second time every frame while any glass is on screen); three of the owner's five flowers use Glass.
- Vines now get the garden's detail caps too (they were built at Builder detail: the 0.26 m heads of 27 000
  triangles × 29). The caps moved to `garden/gardenParts.ts`.
- Owner's garden after: 9 million triangles (was 15 million, 41 million this morning), GPU ~15–30 ms a frame (was
  ~45). Measured in a background tab while the owner's own tab also drew the garden, so the numbers are rough. Looks
  the same in a screenshot; no console errors.

## 2026-12-10 — Lag: the garden was GPU-bound on triangles
- Measured in the owner's garden (96 plants, own tab, storage guarded): scripts were not the problem (per-frame
  callbacks ~1–2 ms, the simulation ~2 ms a quarter day). The GPU took 85–150 ms a frame on an M4 Pro: the scene
  had 41 million triangles (100 million drawn with the shadow pass). One 6.5 cm part built of 462 pieces was 22 000
  triangles, copied ~570 times.
- Fixes: a part built of pieces past its garden budget keeps an even share of them, each a little bigger
  (plant/build.ts); the garden budget 40 000 → 2 000 triangles a part; Fused detail in the garden 26 → 18; vines'
  wind in steps like the plants'.
- After: 15 million triangles, ~660 draw calls (were ~1 500), GPU ~40–50 ms a frame (timings in a background tab are
  noisy). Side by side the garden looks the same (the pink pixel heads are the owner's own style).
- Still heavy: the Styled flowers' MeshPhysical materials and their Mix layers (each a second copy of the mesh).

## 2026-12-10 — Set up, then let it grow; roots and spreading
- Grow bar: A season / A year / 3 years → Let it grow (40 s, tools faded) → final image: Save image, Grow on, Back
  to setup, Keep. Painted water lasts; the garden waits while the player is away.
- Roots and spreading from the form (`plant/roots.ts`); Select shows "Roots 0.5 m · Wind-blown seed".
- Checked in the owner's garden (own tab, storage guarded): a season grew 96 → 238 plants (self-sown, dead
  included), stopped exactly at day 120, water unchanged; Back to setup put back 96 plants, day and ground. After the
  wind fix: ~500 draw calls a frame (was ~1 340), but still ~29 ms of JS a frame: more to find. No console errors.

## 2026-12-10 — Lag: painted wind had broken the garden batching
- Measured in the owner's garden (96 plants): the simulation is cheap (a quarter-day step 2 ms; stress, steadiness,
  shading, soil together < 1 ms), but each frame drew ~1 340 times (≈ as before batching) with ~30 ms of JS.
- Cause: the Wind brush makes the wind differ at every spot, the sway goes into a plant's materials, so 96 plants
  had 73 different material sets and almost nothing was batched. Fix: local wind in steps of 10 and 30°
  (GardenView) → 16 sets. Frame time after the fix not measured: the background tab stopped drawing.
- Also seen, not fixed: ~74 buffer uploads a frame even when nothing changes.
- Roots and spreading (plant/roots.ts, used in gardenStore) written and type-checked, not committed: waiting on the
  owner's direction ("set up a system and let it grow" rather than a care game).

## 2026-12-10 — Regular watering makes a steadier plant
- Each plant builds a steadiness while its water stays in range (full in 10 days, lost in 7 dry or waterlogged);
  steady plants take stress half as fast and bloom better; Select says "Watered regularly, blooms better"; saved.
- Checked in the page with the store: 12 days watered then 5 dry → stress 0.24 (steady 0.29 left); 5 dry with no
  watering before → 0.35; no console errors.

## 2026-12-10 — Thirst slows growth
- A thirsty plant grows slower until it flowers (down to 30 % of its pace), dying or not; Select says "Thirsty,
  growing slowly".
- Checked in the page with the store: over 10 days a plant ages 10 days when watered, 5.6 at water 10, 3.2 at
  water 0; no console errors.

## 2026-12-10 — Design doc brought up to date
- GAME_DESIGN: shading marked done; today's features written in (white bed slab and sky, grow-in at sowing,
  Formal / Cottage planting, drawn tubes and live vines, wider variation, colour per plant, bloom quality, poor
  bloomers plain); a new "Open" list of what is still to do (simplify Construct, water slowing growth, steady
  watering, root range and reproduction, quieter look, vine area painting).

## 2026-12-10 — Bloom quality varies

- **Done:** `environment.ts` `genes.bloom`, `bloomLook`; GardenView applies it.
- Checked in the browser (own tab, storage blocked): three plants at bloom 0.98 – 0.99 beside three at 0.11 – 0.16,
  same kind and age: the poor ones have smaller, fewer, half-open flowers; no console errors.
- Poor bloomers (below 0.5, 18 % of plants) stay plain, no Styling: checked, the good three keep the pattern in
  bloom, the poor three are plain green.

## 2026-12-10 — Wider individual variation

- **Done:** `environment.ts` genes widened + life, open, lean, tint, hue; `variedTiming` life / decline;
  `PlantLook.tint` / `hue`; `layout.ts` whole-plant colour and wider part variation; `scene/tint.ts` (packTint,
  tintRGB) used by Plant.tsx and gardenBatch.ts; gardenStore `timingOf` (endOf, time-lapse, settle), sow at own
  flowering age, size 0.8 – 1.25.
- Checked in the browser (own tab, storage blocked): a row of 9 plants of one kind: flowering at 122 – 177 days, life
  282 – 364, size 0.81 – 1.17; heights and fullness visibly different; no console errors.
- **Not done:** per-plant material settings (see DECISIONS).

## 2026-12-10 — Sky and bed

- **Done:** GardenView `skyGradient`, `BedSlab`, `BED_DEPTH` clipping; PhotoPost `backgroundTop`.
- Checked in the browser (own tab, storage blocked): sky blue at the top, white near the horizon; zoomed out the
  white bed's edge and side read against it; Top view shows a white square with a soft shadow along its edges; no
  console errors. Owner could not see the bed: sky made bluer near the horizon and the camera starts farther back;
  at the default view the white bed now reads as a clear shape on the blue.

## 2026-12-10 — Plants grow in at once

- **Done:** gardenStore sow gives flowering age + `born`; GardenView scheduler eases a fresh plant's shown day from
  0 to its age over 4 s.
- Checked in the browser (own tab, storage blocked): 15 plants sown at ages 160 – 180 days (flowering from 155),
  seeds at first, all grown and flowering 4 s later; no console errors.

## 2026-12-10 — Vines grow as they are drawn

- **Done:** gardenStore `addVine(stroke, live)` returns the id, `extendVine`; VineView live vine per stroke
  (`liveVines`, `useThrottled`, job order instead of discarding), new vine on a shape jump.
- Checked in the browser (own tab, storage blocked): with the pen still down the vine was already on the sphere and
  grew with the stroke (11 → 41 points); after lifting it stays, no grow-in; no console errors.
- **Open:** painting an area with vines (owner asked "or an area?").

## 2026-12-10 — Vines strictly on surfaces

- **Done:** VineView stroke only on shapes, a new vine per shape jump; `vine.ts` creep wraps edges (no hanging),
  main stem skips off-surface gap points and stops at air jumps.
- Checked in the browser (own tab, storage blocked; the owner's save read only): the owner's 3 vines regrown as the
  app grows them (host frame) all lie within a few cm of a shape; the one with 8 air jumps in its stroke now stops at
  the first; no console errors.

## 2026-12-10 — Draw in the air

- **Done:** GardenView `DrawPen` (sheet facing the camera through the start, nearest of shapes / bed / sheet, Shift =
  surfaces only, window pointer); Bed no longer moves the pen; Shapes help text.
- Checked in the browser (own tab, storage blocked): a real upward drag from the ground drew a pole from 0 to 1.6 m;
  no console errors. Synthetic pointer events give r3f a wrong start point (offsetX), so test with real drags.

## 2026-12-10 — Drawn tubes; vine form fixed

- **Done:** `props.ts` tube type, `buildTube`, `propGeometryOf`, `propBounds`, `pathProp`; store `drawing`,
  `tubeThick`, `tubeRise`, `drawAt`, `endDraw`; GardenView / VineView pointer drawing and `DrawPreview`; Shapes panel
  Draw + Thickness / Rise, edit Scale / Thickness; Shape tool gets the docked room. Vines: no env regrow
  (`grownBy` removed), `vineLayout` reach and fullness.
- Checked in the browser (own tab, storage blocked; the owner's save read only): a mouse drag drew a tube; a wavy
  arch (Rise 1 m) and a flat spiral drawn; a vine on the arch hosts on it and grows (50 paths, 271 leaves); the
  owner's vine on the spheres keeps its form when Sun and Water are painted under it; no console errors.
- Shapes panel fits without scrolling (types in a 4-column grid, 300 px wide, shorter help): at 860 px high Draw
  333 px, other shapes 296, Edit 341 of 368.

## 2026-12-10 — Formal and Cottage planting

- **Done:** `gardenStore` sow rewritten (exact single seed, `brush.grid`, `brush.mirror`, mirrored twins, `mix` +
  `toggleMix`, kind per seed), `MIXED_CROWD` in crowdMap; Botanical Exact / Grid / Mirror row and mix hint in the
  brush panel, Shift-click mixing in Your plants; FieldOverlay `PlantingGuide` (grid, centre line); CSS.
- Checked in the browser (own tab, storage blocked): seeds land on 0.5 m grid points, mirrored (pairs come up
  together: 10 / 6 / 10 / 8 / 8 of 10); a 3-kind mix sowed all three; crowding same vs mixed as above; Top view
  shows a 3 × 8 symmetric planting on the grid; no console errors after fixing an infinite re-render (a selector
  that returned a new array each time).
- Garden types now: Formal, Wild, Cottage, Minimal, Clustered all reachable.
- **Next:** simplify Construct (owner to choose what stays).

## 2026-12-10 — Survival

- **Done:** `gardenStore` `stress`, `canDie`, `stressOf`, `stressStep` (in the quarter-day tick), `DIE_DAYS` 14;
  `environment.ts` `stressedLook`; `PlantLook.wilt` and `layout.ts` drying by it; GardenView; Botanical
  `PlantHealth` in Select, Scene "Plants can die"; `gardenSave` stress + days away (cap 0.6).
- Checked in the browser (own tab, storage blocked; the owner's save read only): a plant on painted dry ground
  reached 0.53 in 8 days, recovered to 0 in 7 after watering, died after 15 days dry again; its neighbour on normal
  ground stayed at 0; switch Off cleared stress; Select said "Struggling · Thirsty, Too dark"; the wilted plant is
  yellowed, smaller, fewer flowers; no console errors.
- **Not finished / known issues:** the owner's saved global settings (Sun 24, Water 0, Wind 83) are harsh enough to
  stress most kinds. Too dark counts below the plant's best sun, so sun just under it adds a little.
- **Next:** simplify Construct (owner to choose what stays).

## 2026-12-10 — Death from bad conditions: planned

- **Done:** plan written into GAME_DESIGN §4 with the owner's choices (14 days, all six causes, wilting only,
  switch On); DECISIONS entry; §4 / §5 rows for nutrients and competition brought up to date.
- **Next:** build it (stress in the tick, wilting look, Select panel cause, Scene switch, days-away cap).

## 2026-12-10 — Prune

- **Done:** `gardenStore` `cutBack`, `pruned`, `PRUNE_TO` 0.78, `MAX_PRUNES` 3, `prune` brush mode;
  `environment.ts` `prunedLook`; GardenView applies it and dabs; Botanical Prune tool + panel.
- Checked in the browser (own tab, storage blocked): two flowering plants; the cut one became a leafy plant with no
  flowers; 25 days later it was in full flower while the uncut one was dropping its petals; end moved from 69 to
  112 days ahead; no console errors.
- **Not finished / known issues:** the timeline before a cut shows the plant as if sown later. No clippings on the
  ground.
- **Next:** death from long bad conditions (needs the owner's decision first).

## 2026-12-10 — Variation per plant

- **Done:** `environment.ts` `genesOf`, `variedLook`, `variedTiming`; GardenView applies them per plant.
- Checked in the browser (own tab, storage blocked): six plants of one kind sown the same day: three are flowering
  (pace 0.91 – 0.94), three still in bud (1.02 – 1.05); heights and flower amounts visibly differ; no console errors.
- **Not finished / known issues:** shading height and crowding still use the kind's timing (small difference).
- **Next:** Prune.

## 2026-12-10 — Ground brushes go to Top view

- **Done:** `AxisTile` `ViewSwitch({ auto })`; Botanical turns it on for Sun / Water / Feed / Wind.
- Checked in the browser (own tab, storage blocked): 3D → Feed Top → Wind Top → Plant 3D; a Top the player picked
  stays after a brush; camera looks straight down; no console errors.
- **Next:** variation per plant.

## 2026-12-10 — Water spreading + Irrigate

- **Done:** `envField` `chan`, `spreadWater`, `drinkField`, `paintChannel`; tick spreads after drying; `soilStep`
  also drinks; `irrigate` brush mode (Channel / Rub out / Clear channels in the Water panel), filled-in strokes;
  overlay channels; save; taller dock for Sun / Water / Feed / Wind panels.
- Checked in the browser (own tab, 1280×860, storage blocked): water at one end of a 4 m channel: after 1 day 1.84
  at 2 m along it vs 0.07 at 1 m through soil; total water conserved; a grown plant drank ~6 in 5 days; a dragged
  channel is continuous and turns blue where water reaches; ~3 ms a tick; no console errors.
- **Next:** variation per plant.

## 2026-12-10 — Vine merged into Plant

- **Done:** `VineView` Pointer: Plant brush snaps to shapes (surface glow), a stroke starting on a shape draws a vine,
  Edit vines picks; `GardenView` Bed doesn't sow then and hides its ring; `brushGlow.ts` (glow + `snap`);
  `Botanical` Vine tool removed, Seeds | Vines switch in the Plant panel, Shape panel hint updated; CSS lets the
  vine panel scroll in the dock.
- Checked in the browser (own tab, 1280×860, storage blocked): glow sits on the sphere; a drag across it made one
  vine hosted on it and sowed nothing; a ground drag sowed 9 plants; Edit vines picked the vine with a click; no
  console errors (one from a hot reload mid-edit).
- **Not finished / known issues:** at smaller windows the last vine sliders need a scroll in the panel.
- **Next:** water spreading / absorbing + Irrigate.

## 2026-12-10 — Light follows the Sun direction

- **Done:** `GardenView` key light from `env.sunDir` (r 5, height 7) when the real-time sun is off; `CinemaLights`
  takes an optional `sunDir` for its key.
- Checked in the browser (own tab, storage blocked): at Sun direction 135° and 315° the drawn shadow and the grey
  shade patch fall on the same side; no console errors.
- **Next:** water spreading / absorbing + Irrigate.

## 2026-12-10 — Shading

- **Done:** `gardenStore` `heightOf`, `shadowOf`, `shadeMap`, `SHADE_SUN`; GardenView takes shade off each plant's
  local sun; FieldOverlay draws plant shadows with the Sun brush; Sun panel hint mentions them.
- Checked in the browser (own tab, storage blocked): a 1.37 m plant behind a 2.73 m one gets shade 0.6, the same
  plant on the sunny side 0; grey shadow patch shows behind the tall plant; no console errors.
- **Next:** water spreading / absorbing + Irrigate.

## 2026-12-10 — Nutrients + decomposition + Feed

- **Done:** `envField` `nutr` grid (saved); `gardenStore` `soilStep` in the tick, `ROT_DAYS` 60 (`isLitter` ends
  then); `Litter.tsx` darkens and shrinks rotting remains; `environment.ts` `nutrientLook`; GardenView applies it;
  Feed tool (`nutr` brush) with its panel and ground colors in `FieldOverlay`.
- Checked in the browser (own tab, storage blocked): 10 days of a grown plant took the soil at its foot to −3.4,
  litter gave +4.3; litter is gone after 60 days; a plant on painted rich soil is clearly bigger and fuller than one
  on poor soil; no console errors.
- **Not finished / known issues:** poor soil doesn't yet pale the leaves (colors untouched). Nutrients don't spread
  or wash away.
- **Next:** shading (plants shade the ones below them).

## 2026-12-10 — Bloom look change as a coating

- **Done:** `scene/fade.ts` rewritten (front from the top, film, `encodeFade`, vertex height after
  `project_vertex`); `Plant.tsx` writes the plant's top into the fade; `GardenView` packs height + progress,
  FADE_S 2.2. Fixed a shader error: the film's glow was added to Matcap shaders (the check matched the dissolve's own
  text; now it looks for the declaration).
- Checked in the browser (own tab, storage blocked; a 60 s run to see it slowly): the front starts at the buds and
  goes down; at 2.2 s frames show top Pearl / bottom plain with the film between; no new console errors (the ones
  listed are from earlier page loads).
- **Not finished / known issues:** the owner's open tab still lists the old errors until it is reloaded. Leaves
  that hang below their own node change when the front reaches their height, not with their node.
- **Next:** nutrients + decomposition + Fertilize.

## 2026-12-10 — Bloom look change fades

- **Done:** `scene/fade.ts` (FadeContext, fadeDiscard, applyFade); `batchPatch.ts` reads the fade from the plant
  texture's spare .w; `gardenBatch.ts` writes it (`BatchSlice.fade`); `Plant.tsx` hands the fade to slices and
  patches its own meshes; `GardenView` keeps the leaving view for FADE_S = 1.6 s and eases both.
- Checked in the browser (own tab, storage blocked): Pearl → plain and plain → Pearl both dust across in ~1.6 s,
  the leaving view goes away after; no console errors.
- **Not finished / known issues:** during the 1.6 s the plant is drawn twice (more GPU work if many plants flip at
  once, e.g. the Scene switch); the leaving view stops growing for that moment.
- **Next:** nutrients + decomposition + Fertilize.

## 2026-12-10 — Ecosystem design saved; Styling only in bloom

- **Done:** owner's Ecosystem System design saved in `GAME_DESIGN.md` (replaces "Care as the picture"; status per
  item; build order). New `garden/bloomStyle.ts` (inBloom, bloomDay, quietParts); `GardenView` picks the parts by
  bloom; `SeedWarmup` warms both looks; `gardenStore.bloomOnly`; Scene panel in the player garden (was empty).
- Checked in the browser (own tab, storage blocked): the owner's Pearl species, two plants side by side: before bloom a
  plain mauve stem; in bloom pearl chrome; In bloom / Always switch works; no console errors.
- **Not finished / known issues:** the switch is instant (no fade). Plants in Select / Species previews are not
  affected (they show the Styling).
- **Next:** nutrients + decomposition + Fertilize (design build order 2).

## 2026-12-10 — Care layer 2: self-sowing

- **Done:** `gardenStore.ts selfSow` (run in `tick` every quarter day), `GardenPlant.sowed` / `wild`.
- Checked in the browser (own tab, storage blocked): 10 plants played through their end → 32 wild seedlings around
  them, the parents' litter in the middle; cleaning (radius 2) right after the drop removed all 10 seeds of another
  run; no console errors.
- **Not finished / known issues:** with good water a bed fills to the 150-plant cap within a few generations. Wild
  plants are exact copies of their parent's species.
- **Next:** owner tries it; "the ground remembers" (always-visible wet ground, paths).

## 2026-12-10 — Care layer 2: litter until cleaned

- **Done:** `GardenPlant.pulled` / `cleared`; `endOf` (now exported) ends a pulled plant on its pull day; `isLitter`;
  Thin pulls instead of deleting; Clean (erase) also sweeps remains under the brush. New `garden/Litter.tsx`, mounted
  in `GardenView`. Clean and Thin panels say so.
- Checked in the browser (own tab, storage blocked): 81 plants sown, 30 thinned young; after their lives every one
  lay as litter (the thinned patch smaller bits); Clean over one patch left 41; the day before the cleaning still
  shows all; Top and 3D both draw it; no console errors. Fixed on the way: cleaning on the exact day left the remains
  drawn until the next quarter day.
- **Not finished / known issues:** remains never rot, so a long-neglected bed only grows messier (by design for now).
  Self-sowing and "the ground remembers" are still to do.
- **Next:** owner tries it; then self-sowing or the always-visible wet ground.

## 2026-12-10 — Care layer 2: chance sprouting, crowding, Thin

- **Done:** `gardenStore.ts`: `sproutChance` (from the water there) in `sow`, closer sowing (SOW_CLOSEST 0.35),
  `crowdMap` (cached per plants / kinds / whole day), `thin`. `environment.ts crowdLook` applied in `GardenView`.
  Player garden: **Thin** tool after Plant with its panel; the Plant panel shows the sprout chance at the global water.
- Checked in the browser (own tab, storage blocked): 300 seeds at water 50 → 121 came up (40 %); 30 thinned dabs took
  average crowding 0.42 → 0.01; no console errors. With the owner's current garden water near 0, sowing yields about
  1 in 10.
- **Not finished / known issues:** the look difference between crowded and thinned plants was not judged by eye (the
  test seed was a dense ground cover). Failed seeds leave no trace. Pulled seedlings vanish (dead material is next).
- **Next:** dead material stays until cleaned; maybe self-sowing.

## 2026-12-10 — Care as the picture: plan, water dries, Top view

- **Done:**
  - Read the professor's critique (owner's recording) and wrote the "Care as the picture 照料即画面" plan into
    `GAME_DESIGN.md` (four layers, smallest version first).
  - Layer 1: local Sun / Water / Wind brushes already existed. New: watered ground dries
    (`envField.ts dryWater`, half every 7 garden days, in `tick` and for the days away on load). New: **3D | Top**
    view switch (`AxisTile.tsx ViewSwitch`, eased, rotation locked in Top; the axes tile drag is ignored there).
  - Checked in the browser: water at a point went 23.6 → 11.8 after 7 days played; Top shows the bed from straight
    above, 3D returns; no console errors.
- **Not finished / known issues:** the water on the ground shows only while the Water brush is in hand, so the player
  can't see it drying otherwise. Dragging the timeline doesn't dry or re-wet the ground.
- **Next:** layer 2: chance sprouting plus a Thin brush, then dead material that stays until cleaned. Maybe a faint
  always-on tint for wet ground.

## 2026-12-10 — Motion removed from the player's Styling

- **Done:** owner chose to remove Motion (review point F). PartStyle (Advanced) has no Animation; Randomizer Keep is
  Color · Material; applyRecipe no longer sets a part's animation. Data, shaders, Builder and Lab untouched. Checked in
  the browser: Keep shows Color · Material, no Animation in Styling, no console errors.
- **Not finished / known issues:** a part that already has an animation (old save, or a Look applied before) keeps
  playing it, and the player can't turn it off.
- **Next:** none for this.

## 2026-12-10 — Styling second review: no duplicates, no silent overwrites

- **Done** (owner pasted a second review, points A–F):
  - **A:** Color no longer has the Texture spread; patterned color is Texture → Color only. (Advanced keeps Color By
    Texture underneath.)
  - **B + C:** The effects (Soft Haze, Frosted Grain, Aura, Thermal, Glitch, Video Synth) moved out of Rendering
    into **Texture & Effects → Effect**. Rendering is Realistic · Illustration · Print · Digital. When an effect is
    on, Surface and Rendering are greyed with a note and come back when Effect is None. Pearl + a drawn look: the
    look draws, Pearl stays picked with a note and returns with Realistic.
  - **D:** Drawn looks are Realistic shading underneath, so they keep the texture as a Pattern (Bumps and Holes
    still show). Under Pearl or an effect, Bumps / Holes are greyed and kept, not converted.
  - **E:** With Whole, a module whose parts differ shows **Mixed** and no chip on; picking one sets all parts.
  - New optional `material.simple` (spec.ts SimpleChoice) remembers the player's surface, rendering and texture;
    the renderer never reads it. It is ignored when it no longer matches the material (Advanced / Lab edits), and a
    Look clears it.
- **Checked** in a test tab (all parts Realistic first): Pearl → Woodcut Cartoon → Realistic gives Pearl back;
  Metal + Woodcut Cartoon + Spots Bumps keeps bump 0.8; Thermal turns it off with a note, None restores type toon,
  metal 1, bump 0.8; leaves Glass shows Mixed, Matte unifies. No console errors.
- **F (Motion) not done:** DECISIONS "Styling in four modules" keeps Motion on purpose; waiting for the owner.

## 2026-12-10 — Styling names say how it looks

- **Done** (owner: some names were confusing). Labels only; stored values unchanged, so saves, recipes and the
  garden are untouched.
  - Styles, one list in `src/ui/styleNames.ts` (simple Rendering and Advanced → Style): Natural → Realistic,
    Dream → Soft Haze, Hydra → Video Synth, Frost → Frosted Grain, Heat → Thermal, Halftone → Halftone Dots,
    Dither → Grain Print, Paint → Flat Paint, Ink → Ink Outline, Toon → Woodcut Cartoon, Pixel → Pixel Art,
    PS1 → Retro 3D, Airbrush → Airbrush Chrome. Pearl, Glitch, Aura stay. Group Special → Effects.
  - Color spread (simple and Advanced Color By): Solid, Base to tip, Bottom to top, Center to rim, Blotchy,
    Patterned; Advanced also Per piece, Rainbow sweep.
  - Texture: Wood → Wood grain, Noise → Blotches; uses Relief → Bumps, Cutout → Holes, Lines → Contours.
    Surface Velvet slider Softness → Fuzz.
  - Looks: built-in starters renamed by look (e.g. Default → Pearl Cells, Glow veins → Glowing Cells, which really
    is cells). The owner's saved "1" and "4" show as Pearl Chrome Scales and Retro Chrome Wood (display map in
    Construct.tsx; recipes.json is rewritten by the Lab, so not renamed there).
  - Illustration variants in 2 columns so the longer names fit.
- **Checked** in a test tab: all chip and Look names show, none clipped.
- **Not renamed:** the 54 pattern names and the deep Advanced sliders.

## 2026-12-10 — One texture engine, one color mapping (P0 refactor)

- **Done** (owner: "Keep going" on the P0 suggestion):
  - New `src/scene/texture.ts`: the one texture engine (coordinates, 3D / Surface / TSL sampling, Flow, Sharp,
    Bleed). Pattern (`surface.ts`, prefix Sp), Mix Mask (`mix.ts`, Mx) and Input (`texInput.ts`, Ti) all use it;
    their own copies are gone.
  - Sharp and Bleed now on Input and Mask too (Advanced editor and Lab).
  - Shared color mapping `colorMap` (glsl.ts): ColorSpec `shift` and `levels`, used by part color, Dream, Frost,
    Natural motion and Input. UI: Color → More → Shift / Levels.
  - Color By "Texture": a texture picks the spot on the ramp per pixel (texInput.ts with prefix Pt, so it can sit
    with an Input on the same part).
- **Old saves:** all new fields are optional and default to no change.
- **Verified:** pixel comparison of old vs new code, 65 scenes (14 patterns × solid/round, surface map,
  sharp+bleed, bump+holes, depth+glow, TSL depth, 16 Input cases, 16 Mask cases): 0 pixels differ. Shift, Levels,
  Texture and Texture+Input all change the picture. All 16 styles compile in the editor with no console errors;
  tsc and build pass.
- **Not checked by eye:** the new options in the real UI. Known edge: Image → Project with a Surface-map pattern no
  longer uses the surface position for the image.
- **Added after** (owner: "Yes, add it"): SimpleStyle Color has a 6th spread, **Texture**. It shows 6 textures
  (Spots, Stripes, Veins, Marble, Cells, Camo) and a Scale slider, and spreads the part's two colors by that
  texture. Checked in a test tab: Whole sets every part, picking Marble changes it, the plant shows marble
  coloring, no console errors.

## 2026-12-10 — Styling in four modules

- **Done** (owner: "Yes, build it", after the modular-Styling review). New `src/play/SimpleStyle.tsx`. The Construct
  right panel now reads: Editing (Whole or part), Looks (6 recipes plus All looks), Surface, Color, Rendering,
  Texture, then Advanced (the full editor, parts only).
  - **Surface:** 8 chips, each a preset of the Natural settings (or Pearl), with one slider. It stays under drawn
    looks; Special looks go back to Realistic.
  - **Color:** 8 palettes, one chip per part (Main/Second on a part), Solid/Gradient/Up/Facing/Noise, Shuffle
    colors.
  - **Rendering:** 5 groups with their variants, and a size, Bands or Outline slider where it applies.
  - **Texture:** 8 patterns. On Realistic it applies as Color/Relief/Glow/Cutout (Pattern), on other looks as
    Color/Glow/Lines (Input). It moves across when the look changes.
- **No data changes:** old flowers, Lab recipes and the garden are untouched.
- **Verified** in a test tab:
  - Metal on Whole sets every part; Ocean and Gradient set the colors and ramp;
  - Illustration → Toon keeps metal underneath;
  - the texture moves between Input and Pattern;
  - Velvet on Leaves leaves the petals alone;
  - the panel looks right at 1440×900.
- **Not done:** the reviewer's shader merges (texture engine, color mapping, Glitch+Hydra), deliberately. Motion is
  kept (only in Advanced and the Keep chip).

## 2026-12-10 — Living brush, part 1: response, Try, Duplicate, locks

- **Done** (owner picked 5 items from a design review):
  - **Garden link:** owner chose to **keep planted plants in sync** with their flower. Added **Duplicate** on the
    Construct page to keep an old version.
  - **Response fixed at creation:** saved with the flower (`withResponse`, playStore `clean` and load). Editing the
    form no longer changes it; Auto recomputes it once. Sun tracking now comes from the family table in
    plant/response.ts.
  - **Optimum-range curves:** EnvResponse is sunOpt/sunRange/waterOpt/waterRange plus flex/turn. lookOf grows
    lusher toward the optimum and smaller beyond the range, measured against 50 (SUIT_GAIN 1.8). Flower opening and
    sun lean still follow the light itself.
  - **Try panel:** a button on the data tile with Sun, Sun from, Water, Wind, Wind toward and Reset. Only the
    preview plant (EditorPlant) changes; nothing is saved.
  - **Randomizer locks:** form locks Structure, Stem, Leaves, Flower; style locks Color, Material, Motion. The
    response and growth are always kept.
- **Verified** in a test tab:
  - family values look right (fern shade, cactus dry, sunflower tracking);
  - vigor curves for aster and fern;
  - response unchanged after a leaf edit;
  - Duplicate inserts "1 copy" and every flower carries a full response;
  - Try leaves the spec untouched;
  - each lock holds.
- **Old saves:** the old sun/water multipliers are ignored. Those flowers get their family's curve values the first
  time they load.
- **Not checked by eye:** the preview plant changing under Try, since the test tab's rendering is throttled.

## 2026-12-10 — Construct gaps fixed (6 of 7)

- **Done** (owner: "the first one stays, fix the rest"):
  - **English labels:** the player site's English-only cleaner (PlayApp.tsx) no longer leaves "( )" spaces or a
    trailing "/". The part buttons are now **Center** and **Buds** instead of pinyin.
  - **Fruit** is in Parts; the grid is 4 per row.
  - **Mix:** a Material B fold styles the second material in Construct (style, settings, color).
  - **Classification:** an Undo under the tab brings back the replaced flower. It disappears once anything changes.
  - **Styling:** with a part picked, only the recipes show; Fine-tune opens the full settings.
  - **Whole Advanced:** Height, Lean, Lean direction, Branches, Flowers, Leaves, Leaf size, Flower size
    (the same values as in each part).
- **Left as is (owner):** slider values and hints stay hidden.
- **Verified** in a test tab: labels, the Fruit controls, B switches to Pearl while A stays Natural, Undo restores the
  same spec object, the Whole sliders, no Chinese in the panels.
- **Not checked by eye:** how the 4-per-row grid and the Undo button look in a normal window.

## 2026-12-10 — Construct mechanics in full detail

- **Done** (owner: "very detailed: what can be controlled"): docs/CONSTRUCT_MECHANICS.md rewritten to list every
  control, with its range or options and when it appears:
  - every part's shape sliders, leaf pose (9 presets, 11 sliders), Build (3 modes, 3 presets, piece settings);
  - Color (8 modes), all 16 materials with their own controls, the 55 patterns by group, leaf look and photo,
    texture input, Mix masks, Motion;
  - the environment response with its ranges, Classification, the timeline, saving.
- **Gaps added:**
  - the player site hides every hint and slider value (play.css);
  - control labels are half Chinese;
  - material B can only be changed in the Lab;
  - Classification replaces the whole plant with no undo.

## 2026-12-10 — Construct mechanics written down

- **Done:** docs/CONSTRUCT_MECHANICS.md (in Chinese, for the owner) describes everything a player can do in
  Construct, read from the code:
  - the flower row and the editor (parts, structure, shape sliders per part, Build modes, the Mild / Medium / Wild
    randomizers);
  - Styling (recipes, color, 16 materials, mix, motion);
  - the data tile with environment response and Adjust, Classification, naming, saving, the life timeline;
  - how the flowers are used in the garden.
- **Gaps noted there, not changed:**
  - fruit has no entry in Parts;
  - "Huaxin" / "Hualei" are pinyin;
  - sliders show no values;
  - Styling is very technical;
  - Whole's Advanced is almost empty.

## 2026-12-10 — Wind Brush

- **Done:**
  - New **Wind** tool (between Water and Shape).
  - **Blow:** drag over the ground and the wind follows the stroke. Each dab combs the cells under the brush part of
    the way toward the stroke's direction at the brush strength (100 % = a full Wind slider), so curves stay smooth
    and crossing strokes blend.
  - **Calm:** combs it out. **Clear wind** clears it.
  - The field stores the wind as two more 64 × 64 channels (windX, windZ, +32 KB), saved with the garden.
  - **windAt (envField.ts):** global wind plus the painted wind. The global wind fades out where the painted one
    reaches 50, so drawing against the global wind does not cancel it: it blows the way you draw.
  - Every plant and vine reads the wind where it stands: lean (lookOf), and sway amount and direction (per plant
    already). Flexible plants lean most (plant/response.ts).
  - While the brush is in hand, a 20 × 20 grid of arrows on the ground shows the wind, as long and dark as it is
    strong.
- **Checked in a test tab** (counter-clockwise arc stroke, radius 1.6 m, global wind 15 toward 40°):
  - the arrows show the swirl, with the global wind outside it;
  - at the arc's four sides the wind points 105° / 191° / 281° / 348° (the tangents: 90 / 180 / 270 / 0), and the
    plants there lean 114° / 176° / 263° / 11° (the sun at 135° pulls a little);
  - outside the arc: wind 15 toward 40° as before.
- **Not seen:** the leaning plants on screen. The test tab was throttled to about one frame a second, so the 60
  test plants never finished building.

## 2026-12-10 — Each plant responds to the environment in its own way

- **Done** (owner chose: worked out from the form, with an optional Adjust):
  - src/plant/response.ts gives four multipliers, used by environment.ts lookOf for plants and vines:
    - **flex:** wind lean and sway;
    - **sun:** on the sun's effect; negative = shade-loving, less lush in full sun;
    - **water:** on water's effect;
    - **turn:** sun lean and flowers facing the sun.
  - **Derived from the form:**
    - sun and water come from the classifier's needs (taxonomy.ts needsOf: the nearest real plant families nudged
      by leaf area, stem thickness, fleshy leaves), mapped so that sun 60 / water 50 = as before;
    - flex comes from stem length ÷ radius (trees stiffer);
    - turn comes from petal spread and size.
  - spec.response (saved) holds only what the player set; the rest keeps following the form.
  - **Construct, top-left data tile:** the family plus up to three words ("Sun-loving · Drought-hardy · Sturdy",
    or "Easygoing"). **Adjust** opens four sliders (Sun, Water, Wind bend, Sun tracking) with the word in each
    label and "· set" on the player's own values; **Auto** clears them. The old Sun / Water / Wind need bars are
    gone.
  - No plant dies of its environment: these only change how strongly it is shaped.
- **Checked:**
  - The 17 family presets read sensibly: cactus sun-loving, drought-hardy, sturdy; ferns and aroids shade-loving
    and thirsty; grasses flexible.
  - Wind 100: grass leans 57°, aster 42°, cactus 15°.
  - Water 0: cactus keeps 0.84 of its height, a plant with no response 0.6.
  - In Construct, the Adjust panel opens over the left panel, and moving Water to the left shows
    "Drought-hardy · set".

## 2026-12-10 — The environment shapes vines

- **Done:**
  - Each vine reads the environment as a plant does (environment.ts lookOf). It uses the global Sun and Water plus
    the local brushes, sampled at its shape, or at the middle of its stroke when it is on the ground.
  - **Laid out on each change, no regrow** (vineLayout(…, look)):
    - stem thickness (water);
    - leaf size (water, a little sun);
    - flower size and openness (sun);
    - flowers turned toward the Sun direction as much as it is sunny.
  - **Grown in the worker, once things settle** (VineView grownBy):
    - branch length × height^0.6 (water);
    - branches × vigor^0.6;
    - leaves per metre × vigor^0.5;
    - flower chance × vigor (sun).
    - Softened because they multiply.
  - Wind already sways vines (half the plants' sway).
- **Measured** (1.2 m sphere spiral, default vine settings):

  | Sun / Water | Leaves | Flowers | Worker time |
  | --- | --- | --- | --- |
  | 0 / 0 | 83 | 7 | 28 ms |
  | 50 / 50 | 282 | 42 | 67 ms |
  | 100 / 100 | 584 | 117 | 123 ms |

  Before the softening, 100 / 100 gave 1016 leaves and took 1.8 s.
- **Checked in a test tab:**
  - dry and shaded: a sparse, thin vine with small leaves and few flowers;
  - wet and sunny: the sphere is covered in big leaves.

## 2026-12-10 — Vines grow in a worker and grow in by themselves

- **Done** (owner: "vine growth to a background thread; when drawn it should grow right away; the timeline is for
  when it's wanted"):
  - The vine skeleton (growVine) now runs in a Web Worker (src/garden/vine.worker.ts, one shared worker, jobs by
    id). The main thread only posts the stroke and gets the skeleton back. 48 ms in the worker for a 1.2 m sphere
    spiral, nothing on the main thread. While it regrows, the old vine stays up.
  - A new vine is sown 60 days back, so on the timeline it is already grown today, and it grows in by itself over
    4 s (eased) from when its skeleton arrives (GardenVine.born). Dragging the timeline back still shows it growing.
  - vineLayout lists every leaf and flower from the start (unborn ones at a speck), so the copy counts stay. A grow
    step then only rewrites numbers: 5–14 ms instead of re-building the whole vine on each frame.
- **Checked in a test tab:** the vine starts from nothing and grows over the sphere. The test tab's own frame rate
  was throttled (about 1 frame a second, even with nothing growing), so only the per-step times were measured.

## 2026-12-10 — Vines follow their shape live while it is dragged

- **Done** (owner: "follow live, the most memory-saving way, like the GitHub reference"):
  - A vine drawn mostly on one shape is attached to it (GardenVine.host). Its stroke is kept in the shape's own
    frame (props.ts strokeFrame: turned back, divided by size). The vine grows in that frame and is drawn inside a
    group with the shape's place and turn.
  - So moving or turning a shape moves its vines every frame with no regrowing and no new memory: the batch reads
    each plant's matrix every frame. This is how the reference keeps ivy on its model.
  - A vine regrows (after 250 ms of calm) only when something changes as seen from its shape: its size or height,
    another shape around it, or the vine's settings.
  - Picking, the green stroke line and Clean use the garden-space stroke (worldStroke).
  - Deleting a shape leaves its vines where they were.
  - Vines saved before today are attached to their shape on load.
- **Measured** (6 s scripted drag with turning of a 1.2 m sphere with its vine): frame median 8.3 ms, p95 9.5 ms,
  max 15 ms. No regrow hitch (one is ~80 ms); the vine stays on the sphere every frame.

## 2026-12-09 — Edit and erase shapes and vines

- **Done:**
  - **Shape tool, Place | Edit:**
    - Edit picks a shape with a click; dragging moves it over the ground.
    - Size, Height and Turn sliders, and Delete shape.
    - Vines drawn on a shape (60 % of their stroke within its reach) move with it.
  - **Vine tool, Draw | Edit:**
    - Edit picks the vine whose stroke passes nearest the click (within 25 cm) and shows its stroke in green.
    - Its own Branches, Branch length, Wildness, Leaves and Flowers sliders.
    - Regrow (a new random), "Use <flower>" (swap in the flower chosen in Your plants), and Delete vine.
  - **Clean:** erases a vine whose stroke passes under the brush.
  - Vines regrow only once the shapes or their settings stop changing for 250 ms (useSettled), so dragging and
    sliders don't regrow them on every step.
  - Leaving a tool ends editing.
- **Checked in a test tab:**
  - a click on the stroke picks the vine;
  - Branches 2 regrows it sparser;
  - moving the sphere by −0.8 m moved its vine with it;
  - Clean removed the ground vine and kept the sphere vine.
- **Not done:** the skeleton still builds on the main thread (~80 ms); while a shape is dragged its vine jumps
  after the drag rather than following it live.

## 2026-12-09 — Shapes and vines: Construct plants grow as vines over drawn shapes

- **Done** (owner: "plants become vines"; reference: VegetationGeneratorThreeJS ivy):
  - **Shape tool** (garden/props.ts, VineView.tsx):
    - seven white shapes: sphere, box, cylinder, cone, ring, arch, wall;
    - click the ground to place one, or click a shape to stack on it; Size slider; Remove last.
  - **Vine tool:** drag over the shapes or the ground. garden/vine.ts grows the skeleton up front:
    - the main stem follows the stroke;
    - branches leave it to both sides and creep over the surface, re-attaching with a ray after every step;
    - past an edge they hang down until they catch a surface or the ground;
    - every point, leaf and flower has a birth time.
  - **Drawn with the Construct plant itself:** plant/vineLayout.ts turns the skeleton into a normal PlantLayout on
    the garden day (PlantSpec.vine), so the plant's own stem, leaves, flowers, Lab looks, batching, shader stems
    and wind all work.
    - The tube list never changes, each tube is only trimmed to its grown length, so growth updates in place.
    - A vine grows out over VINE_DAYS = 60 garden days.
  - **Vine panel:** Branches, Branch length, Wildness, Leaves, Flowers; Remove last vine.
  - The old space-colonization tool is now called "Fill".
  - Shapes and vines are saved with the garden; Clear all removes them.
- **Measured:** a spiral stroke around a 1.5 m sphere: 70 paths, ~1 000 points, 438 leaves at 22/m (default is now
  14/m), 36 flowers; skeleton 82 ms on the main thread.
- **Not done:**
  - move the skeleton build to a worker (82 ms is a small hitch per stroke);
  - move, turn or delete one chosen shape or vine (only "Remove last");
  - environment brushes and look effects on vines;
  - erasing vines with Clean.

## 2026-12-09 — Environment ranges tuned

- **Done:** all ranges are in one table, RANGES in plant/environment.ts ([at 0, at 100]; 1 at 50). Each effect
  mixes its main driver with some of the other.
  - height 0.6–1.6 (was 0.5–2), thick 0.6–1.5, leaf 0.7–1.35, flower 0.7–1.4, open 0.55–1;
  - vigor 0.45–1.6 (was 0.35–1.8).
  - Corners:
    - dry shade: height 0.6, vigor 0.45;
    - dry sun: height 0.6, flower 1.2, vigor 1.36;
    - wet shade: height 1.6, vigor 0.67;
    - wet sun: height 1.6, leaf 1.35, flower 1.4, vigor 1.6.
  - Checked in a test tab with 49 plants; the wettest, sunniest plants still read as the same plant.

## 2026-12-09 — White background; idea 1: environment pushed to the limit, Sun and Water brushes

- **Done:**
  - Botanical garden background is white at any hour. The real-time sun and night are off (GardenView without
    realSun).
  - lookOf (plant/environment.ts):
    - water → up to 2× as tall (½× when dry), bigger leaves and flowers, thicker stems;
    - sun → "vigor" 0.35–1.8×, which multiplies leaf count, flowers, buds and branches (layout shapedBy).
  - Sun and Water brushes (left tools):
    - they paint a 64×64 field (garden/envField.ts, 2 × 16 KB, saved with the garden), with More / Less, Size,
      Strength and Clear;
    - each plant reads the field where it stands (rounded, so strokes elsewhere don't re-render it);
    - the field shows on the ground while the brush is in hand (garden/FieldOverlay.tsx).
- **Measured:** 49 plants with painted sun / shade / wet / dry: frame median 16.8 ms (60 fps vsync), one dab 0.3 ms.
  The sunny side was visibly lush, the shaded side sparse, the wet side tall, the dry side short.
- **Not done:** growth speed from water (event log, later); the global sliders don't show the local field.

## 2026-12-09 — Prototype: Shape tool (draw a volume, a plant fills it)

- **Done:** a new "Shape" tool in the Botanical garden.
  - Clicking the ground places a sphere; clicking a sphere stacks a new one on it; dragging leaves a ridge of them.
  - Grow fills the volume with the current seed by space colonization: garden/colonize.ts, run in a Web Worker
    (colonize.worker.ts).
  - garden/ShapeView.tsx draws it. Branches stretch from their parent and thicken in the vertex shader by birth
    step, so the timeline drags with no rebuild. The shape fills over SHAPE_DAYS = 60 garden days.
  - Leaves and flowers use the seed's own leaf and petal shapes and colours (not its material styles yet).
  - Shapes are saved with the garden; Clear all removes them.
- **Measured** (an 8-sphere arch, ~1 500 nodes): colonization 5.5 ms in the worker; geometry ≈ 1.0 MB per shape.
- **Not done:**
  - material looks (Lab styles), wind sway and batching for shapes;
  - per-shape erase (only "Remove last grown");
  - undo beyond the sphere being drawn.

## 2026-12-09 — Research: environment to the limit vs drawing volumes

- **Done:** docs/GROWTH_TOOL_RESEARCH.md compares the two options with memory estimates.
  - Idea 1 (water → taller and bigger, sun → lusher): most feasible; about 1–1.5 MB more for the whole garden.
  - Idea 2 (draw a volume, plants fill it): feasible with space colonization; about 0.7–1 MB per filled volume.
    It is a new plant system, 3–5× the work.
  - Recommended: idea 1 first, then idea 2 as a prototype that reuses its fields.
- **Next:** owner picks; step 1 still needs its browser test.

## 2026-12-09 — Step 1: Sun / Water / Wind shape the plants (not tested in the browser yet)

- **Done (code, type-checks and builds):**
  - environment.ts lookOf: the environment no longer shortens lives (kindInfo timing per spec only); defaults are 50/50/50.
  - Sun: flower size and openness, leaf size, saturation (GARDEN_SAT uniform), stems lean to the sun, heads face it.
  - Water: stem thickness and height, leaf droop. Wind: downwind lean and sway.
  - Sway is now in world space (animation.ts anWd); the scene light is fixed (SCENE_SUN 0.65), not tied to Sun.
  - Global panel: Reset per slider, Sun and Wind direction dials.
- **Not done:** test in my tab (slider drag cost: every plant re-lays out on each change, may lag); growth speed
  from Water (waits for step 2, the event log); tuning of the amounts with the owner.

## 2026-12-09 — Agreed: environment as a drawing tool

- **Done:** agreed with the owner, written to DECISIONS.md:
  - Sun / Water / Wind shape the plants instead of shortening their life; 50 = as designed.
  - Sun and Wind each get a free direction dial.
  - Stems bend toward the sun and downwind; flower heads face the sun.
- **Next:** step 1 (no environment death; 0–100 sliders with Reset; the two dials; the effects shown at once to
  tune them). Then "grow into new growth", then per-kind sensitivity.

## 2026-12-09 — Research: the garden Control System spec

- **Done:** checked the owner's "Digital Garden — Control System" spec against the engine; written up in
  docs/CONTROL_SYSTEM_RESEARCH.md.
  - Verdict: good direction (the environment shapes plants instead of killing them) and it fits today's engine.
  - Changes recommended before building:
    - Build the event log first: history, timeline scrubbing and undo all depend on how environment changes are
      stored.
    - The environment acts only through per-plant numbers (layout / assembly, stem rings, the batch's per-plant
      row), never by rebuilding part meshes. So "leaf thickness" and "petal volume" become leaf turgor and petal
      cup.
    - The owner decides how far "no death" goes.
  - Recommended design: an event log plus pure-function growth; each organ takes its shape from the environment
    on its birth day; a 64×64 environment field for the brushes; a wind-field texture for sway.
- **Next:** owner answers the 4 open questions in §7, then step 1 (event log, plant seeds, no environment death).

## 2026-12-09 — D: garden stems drawn in the shader

- **Done:** owner: "Yes, do D". In the garden, a Smooth stem is no longer built as a mesh each time its plant grows.
  - plant/layout.ts keeps the stem tubes as recipes (`StemTube`: curve, radii, rings, sides, tip pinch).
    `stemGeometry` is built only when something reads it (Builder, Construct, Pieces / Fused stems).
    `disposeLayout` frees it without building it.
  - scene/stemRings.ts:
    - one shared template per list of tube sizes (main stem 64×10, pedicels 8×6, …);
    - per plant, a small float texture with every ring's center, radius and frame;
    - a vertex patch that places each corner as TubeGeometry + taperedTube did, and works out aAlong / aAcross
      the way build.ts measures them.
  - Plant.tsx uses it for the stem inside the garden (FastContext), Smooth mode only. While growing, the driver
    only rewrites the rings; a new tube (a flower's pedicel appearing) re-renders through React. SeedWarmup plants
    get drivers, so these shaders are compiled ahead.
- **Checked in my tab** (owner's garden):
  - Same corners: the 4 kinds × 3 ages (up to 11 tubes) match the built stem to ~1e-7 in position, normal, aAlong
    and aAcross. Day 150 looks the same.
  - Speed, time-lapse day 40 → 130 at speed 20, old → new:
    - frame (JS + render) 9.7 → ~7 ms on average, median 10.3 → 6.2–6.7 ms;
    - the same 90 days now take ~400 frames instead of ~235, so the time-lapse runs smoother.
  - Memory: stems of the 84 plants alive at day 150 go from 3.0 MB to 0.57 MB (3 templates + the ring textures).
    GPU geometries 211 → 131.
  - Day jumps leave geometry / texture counts flat. Construct (old path) works. No console errors.

## 2026-12-09 — Plants grow without re-rendering

- **Done:** the owner picked "make the whole growth update cheaper" over D. In the garden, a plant's growth no
  longer goes through React (scene/Plant.tsx `PlantDriver`).
  - The scheduler calls `driver.apply(day)`. PlantView lays the plant out and assembles it for that day, then hands
    the result to each part:
    - batched parts write it into their batch slices;
    - parts drawn by themselves (the fused-flower petals) rewrite their InstancedMeshes;
    - the stem mesh gets the new geometry, and wither / dissolve are set as uniforms.
  - A part that can't take it as it is answers false and the plant re-renders as before: a copy count changed, or
    what its geometry is built from changed (e.g. cotyledons appearing).
  - The Builder and Construct views have no driver and are unchanged.
- **Measured in my tab** (owner's garden, 115 plants, time-lapse from day 40 at speed 20, 200 frames), before → after:
  - One plant update: 2.1 → 0.26 ms.
  - Plants grown per frame: 3.7 → 16.
  - Plants waiting to grow: ~65 → ~18.
  - Scheduler time per frame: 7.9 → 4.2 ms (under its 6 ms budget).
  - Frame: 11.2 → 9.1 ms.
  - Re-renders: 1 in 120 updates, all cotyledons appearing or going.
- **Checked:**
  - Grown to day 150 frame by frame vs. opened at day 150: the same plants.
  - GPU geometry count stays flat over repeated time-lapses and day jumps. The first version leaked one stem when a
    setting changed mid-growth; fixed.
  - No console errors in the garden or in Construct.
- **Next:** the stem tube is now the biggest share of an update (~0.35 of 0.26–0.6 ms); D would remove it.

## 2026-12-09 — D (stem growth in the shader): measured first, not built yet

- Owner: "做 D，把茎的生长放到着色器里". I measured first, in my tab, on the owner's garden (115 plants, kinds
  k301/k323/k354/k386) during a time-lapse, with temporary timers (removed again):
  - Every stem in the garden is **Smooth**, so a stem is only a tapered tube from layout.ts. The heavy 357k-vertex
    Pieces stems the research was written for aren't in this garden.
  - The growth scheduler spends ~8 ms a frame and updates only ~3.7 of ~65 waiting plants, so each plant grows
    roughly every 18 frames.
  - One plant update costs ~2.1 ms (one run gave 4.6 ms, likely garbage collection). Of that:
    - the stem tube is 0.35 ms (~17 %);
    - layout without the tube is 0.1 ms;
    - the PlantView / PartMesh / Part render bodies are ~0.5 ms;
    - the other ~1.1 ms is React reconciling the plant's parts and running their effects.
- So D alone would give each update back ~17 % (plus one stem upload). Even the full version, which would move the
  stem curve (hypocotyl, hook, circumnutation, branches, pedicels) into GLSL, could only remove that share.
- **Next:** asked the owner whether to do D anyway, or to make a plant's growth update cheaper as a whole.

## 2026-12-09 — Square bed and a plant cap

- **Done:** owner: "给一个方形plane 设定一个范围这样也可以减少memory". Their choice: a square bed plus a cap.
  - gardenStore `GROUND_HALF = 4` (an 8 × 8 m bed). Sowing keeps 0.2 m inside each side.
  - `GROUND_RADIUS` is now centre to corner (5.66 m), for the lights, shadows and motes.
  - `MAX_PLANTS = 150`.
  - The floor in GardenView is a plane.
  - The brush panel (play/Botanical.tsx) shows "Plants n / 150", and "Garden full" when the garden is full.
- **Checked in my tab:** the owner's 115 plants are all inside the square. A burst of sowing stops at 150, and the
  new seeds all land within ±3.8 m. No errors.
- **Not finished / known issues:** a saved garden with more than 150 plants keeps them; only new sowing stops.

## 2026-12-09 — Garden batching: one draw per kind × part × layer (research C)

- Owner: "Yes, do C". In the garden, a plant's petals, leaves, sepals, fruit … no longer draw as their own small
  InstancedMeshes. They hand their copies to the garden (`src/scene/gardenBatch.ts`), which draws every plant's
  copies of the same shared geometry and material as one InstancedMesh.
  - Plants of a kind now share one material per part (a ref-counted cache in Plant.tsx, like the shared geometry).
  - What differs per plant (its matrix with the breeze lean, its clock rate/offset, its scatter-death dissolve) lives
    in a small float texture, one row per plant; each copy carries its row (`src/scene/batchPatch.ts`). A shader
    may read only 16 attributes, so wither/unfold/bloom/gone are packed in one attribute.
  - Every material clock is "time × a constant", so the garden ticks shared materials once at time 1, and each
    copy multiplies the constant by its own plant's time.
  - Stems and roots (drawn per plant) and the fused-flower rig stay one mesh per plant. The Builder is unchanged.
  - SeedWarmup gets its own batcher, so the batched shaders are compiled before the first sowing. A material can be
    drawn by both batchers, so each batch sets its own plant texture right before it draws.
- Measured on the owner's garden (82 plants, day 102), in my tab, old path vs new:
  - Draw calls 1,326 → 346; CPU 8.3 → 2.4 ms; frame (CPU+GPU) 18.4 → 11.6 ms. Triangles unchanged (7.5 M).
  - Time-lapse day 60 → 176: median JS+render per frame 22.9 → 12.1 ms.
  - Looks: day 175 side by side, the same. No console or shader errors, also while sowing a new kind.
- **Not finished / known issues:** the first try put the plant data in attributes and broke on "too many
  attributes"; fixed with the texture. Dissolve and lean only checked in passing (time-lapse with blown petals).
- **Next:** D (stem growth in the shader) is the last open item in docs/INSTANCING_RESEARCH.md.

## 2026-12-09 — Garden GPU work: what's left, and leaves at half mesh detail

- Owner: "Cut GPU work first". Measured in my tab, on the owner's current garden (82 plants, day 102), with
  `readPixels` timing:
  - An empty scene costs 1 ms, so the frame time is the plants.
  - Drawing at a quarter of the resolution barely helps, so the GPU spends its time on vertex work, not pixels.
  - The frame time follows the triangle count. Most triangles are leaves: flower 1 has 2,688 triangles a leaf
    × 708 leaves, flower 2 has 1,536 × 971.
  - The Mix layer draws each part a second time, so it doubles that work. The Frost / Heat looks themselves are
    not special; they just sit on the most triangles.
- Change: in the garden, leaves, petals and sepals are built at half the rows and columns (a quarter of the
  triangles):
  - `detail` on the blade shapes, set by GardenView `capParts`; plant/blade.ts `buildBlade` keeps the column count
    even for the midrib fold.
  - Not saved, and the Builder is unchanged.
- Measured, same view (smaller window, Gloss): triangles 10.3 M → 7.5 M, frame 21.3 → 19.5 ms. A close-up of a
  flower-1 plant looks the same.
- Also: each part's group is named by its part (`stem`, `leaf`, …) and each garden plant carries `userData.kind`,
  so the scene can be measured per flower and part.
- Now the CPU (~8 ms for ~1,300 draw calls) is about as big as the GPU (~11 ms), so step C (fewer draw calls) is
  worth it next.

## 2026-12-09 — Where the garden's frame time goes, and the two biggest GPU costs removed

- Owner asked for step C (fewer draw calls). I measured first. Rendering with the GPU forced to finish (`readPixels`)
  at the old garden's day 1950: 64 ms a frame, but only 18 ms of it is the CPU issuing ~2,200 draw calls. The rest
  is the GPU drawing 97 M triangles.
- 73% of those triangles came from one flower: flower 6's fruit, built as Pieces count 14 spheres. On a round fruit
  that is ~1,060 spheres of ~670 triangles, 708,000 triangles a plant.
- Fix 1, garden triangle budget:
  - plant/build.ts `template` has 3 levels of primitive segments.
  - In the garden, each Pieces part gets `build.budget` = 40,000 triangles (GardenView `capParts`), and it steps
    down a level while over it.
  - Not saved, and the Builder is unchanged.
- Fix 2, Color by Piece per pixel (scene/partColor.ts):
  - The ramp spot inside a piece is linear, so the fragment shader works it out from a varying.
  - Cubes no longer need 8×8×8 subdivision (`fine` is off).
  - Natural Motion's color flow follows it per pixel too.
- Measured on the owner's new garden plus 18 flower-6 plants sown in my tab (nothing saved), day 680, old → new:
  - Triangles: 115.7 M → 27.8 M; largest part: 708,240 → 49,032.
  - Frame: 59 ms → 30 ms; CPU part: 8 → 6 ms.
  - Close-up: the fruit keeps its look; its small spheres are simpler.
- Draw calls are now a small share of the frame, so step C would gain little until the GPU side is lighter.

## 2026-12-09 — Pieces stems drawn as instances of one primitive (instancing research step A)

- A stem or roots built as Pieces used to merge a copy of the primitive per piece into one big mesh, per plant, and
  rebuild it as the plant grew.
- Now it is an `InstancedBufferGeometry`:
  - The cached primitive is shared, and each piece is one record (matrix, color, ramp start).
  - New file scene/pieceInstances.ts adds a shader patch, run after every other patch. It rebuilds each corner's
    position, normal, aAlong, aPiece and aAcross on the GPU, so the looks, motion, wither and dissolve layers
    work unchanged.
- Only for parts drawn once per plant (stem, roots), because petals and leaves are already shared since step B.
- Not used in part-picking mode (Builder), because clicking hits a mesh's real triangles.
- Measured on the owner's garden at day 1950, same view:
  - Geometry on the GPU: 162 MB → 106 MB (it was 736 MB before step B).
  - The image looks the same side by side, with no console errors.
  - 72 stems are drawn from 5,260 piece records over 2 shared primitives.
  - Growing while playing: memory stays flat.
  - Jumping days back and forth three times leaves the buffer count and bytes exactly the same, so no leak.
- Left for later: draw calls are still ~2,200 per frame (step C), and stems are still rebuilt on the CPU as they
  grow (step D).

## 2026-12-09 — Plants of one flower share their geometry (instancing research step B)

- Saved the version before this work as git tag `save-2026-12-09-before-instancing` (owner asked to keep it).
- One kind per flower (gardenStore.ts):
  - Sowing a flower whose settings equal a kind already in the garden reuses that kind.
  - Loading a garden merges kinds with identical settings. The owner's 27 kinds became 12; no plants are lost.
- Shared part geometry (scene/Plant.tsx `sharedGeos`):
  - Parts that don't follow the plant's own layout are built once per settings and shared, with a ref count. This
    covers petals, leaves, centers, sepals, buds, fruit and seeds; stems and roots are still per plant.
  - Each plant gets a thin wrapper geometry over the shared buffers, for its own per-copy attributes.
  - The garden caps `parts` once per kind (GardenView `gardenParts` cache), so plants of a kind match.
- Measured on the owner's garden at day 1950 (117 plants alive), old → new:
  - Geometry on the GPU: 736 MB → 162 MB.
  - Frame rate: 18 → 23 fps.
  - Draw calls are about the same (2,409 → 2,226); that is step C.
- Looks the same side by side.

## 2026-12-09 — Research: drawing the garden with far less geometry (docs/INSTANCING_RESEARCH.md)

- Owner: use instances that reference shared geometry to reduce memory; research it.
- Measured the owner's garden (310 plants, 27 kinds) in my own tab:
  - 1,936 draw calls per frame, averaging 4.6 copies per instanced draw.
  - 886 MB of geometry on the GPU and 1.6 GB of JS heap; ~15 fps.
- Found three causes:
  1. Pieces-built stems are ~84% of all vertices: 29 stems of 357k vertices each, every piece a copy of a
     486-vertex cube merged into one mesh.
  2. Petal, leaf and other part geometry, materials and InstancedMeshes are built per plant, never shared between
     plants of a kind.
  3. One flower picked again becomes a new kind: 27 kinds are really 9 flowers.
- Options, written up with sources (three.js InstancedMesh / BatchedMesh, Houdini packed primitives, GPU Gems
  vegetation):
  - A: Pieces as instances of one primitive.
  - B: one shared geometry per kind and part, plus the kind dedupe.
  - C: one InstancedMesh per kind and part across the garden.
  - D: stems that grow in the vertex shader.
  - E: less detail where it can't be seen.
- Suggested order: B → A → measure → C/D. Nothing implemented yet.

## 2026-12-09 — Time-lapse: the living time takes 90%

- Owner: in the time-lapse, the living time should take 90%.
- `lapsePace` (gardenStore) cuts the time-lapse span into 300 buckets.
  - A bucket is "living" when some plant is sown and not yet in its decline.
  - Living buckets share 90% of the 30 s and the rest (dying only, or empty ground) share 10%. TimeLapse
    (Botanical.tsx) sets the garden speed per bucket as it plays.
  - If the span is all living or all dying, the pace is even.
- One batch sown together: its life plays slowly and the dying goes by quickly. Overlapping sowings count as living
  while any plant is still alive.
- The owner's garden (82 plants, days 2–733): 27.0 s living, 3.0 s rest. Its sowings overlap so much that the
  speeds only differ a little (23.6 vs 31.7 days/s).

## 2026-12-09 — Garden growth plays smoothly (no more GIF look)

- Owner: why is it so choppy, like a GIF? Make the animation smoother.
- **Cause:**
  - Each garden plant redrew its growth only 60 times in its whole life (every ~2.5 days), and plants of a kind sown
    together all redrew in the same frame.
  - In a 30 s time-lapse that is ~10 redraws a second per plant, all at once: 82 plants → 19 fps, median frame
    50 ms, worst 108 ms.
- **Fix:** a growth scheduler (GardenView `GrowthScheduler`).
  - Each frame it redraws the plants furthest behind the garden's day, measured in parts of their own life.
  - The redraws run in small `flushSync` batches, so their cost is measured, until 6 ms of the frame is spent.
  - A small garden updates every plant almost every frame; a big one shares the budget, most behind first.
  - The fixed 60-step grid is gone.
- **Result** (same 82-plant garden, time-lapse, dev server): 33–37 fps, median 25 ms (paused: 64 fps).
- **Limit:** one plant's redraw costs ~2 ms (dev), so in a garden of ~80 plants each one still updates only a few
  times a second during a fast time-lapse. Smaller gardens, slower speeds and the production build look smoother.
  Making a single redraw cheaper (for example, sharing growth geometry between plants of a kind at the same age)
  would be the next step.

## 2026-12-09 — Scatter death: no withering droop

- Owner: go back to the scatter effect for dying, with no withering droop (the plant shouldn't bend over).
- `makeGrower` scatter (growth.ts) now has two steps:
  1. The plant yellows while the petals blow away.
  2. From 45% into the decline, it dissolves standing upright.
- `droop` is held at 0, so the stem no longer leans over and the leaves no longer hang down. The withering step that
  ran to 70% is gone.
- Checked with the script (Asteraceae timing; % = how far into the decline):

  | Into decline | Yellowing | Droop | Dissolve |
  |---|---|---|---|
  | 25% | 0.65 (petals gone) | 0 | 0 |
  | 50% | 1.00 | 0 | 0.02 |
  | 70% | 1.00 | 0 | 0.43 |
  | 100% | 1.00 | 0 | 1 (gone) |

- Builder hint updated.

## 2026-12-09 — Garden: Time-lapse of the plants' whole life; plants live longer

- Owner: a way to play their whole life like a time-lapse, and let them live longer.
- **Time-lapse:** the Time panel (right column) has "▶ Time-lapse: their whole life" at the top (Botanical.tsx
  `TimeLapse`).
  - It jumps back to the first sowing of the plants still around, then plays to the last plant gone in 30 s.
  - While it runs, the button shows "Time-lapse · N days to go". At the end it pauses and the speed goes back to
    what it was.
  - Pause, the speed slider or moving the timeline ends it.
  - The span comes from gardenStore `lifeSpan`.
- **Longer lives** (environment.ts `timingIn`, garden only):
  - Each flower stays open 1.6× as long, and life gains the same number of days.
  - A poor fit now shortens life more gently: 40% of the life is always kept, and the other 60% scales with the fit
    (it used to be all of it).
  - The decline is 1.3× as long.
  - The Digital Garden seed card's "full life" figure now uses the same timing.
- Asteraceae example, full cycle new (old):

  | Fit | Full cycle | Flower open |
  |---|---|---|
  | 1 (perfect) | 152 days (140) | 16 days (10) |
  | 0.5 | 108 days (75) | 16 days (10) |
  | 0.1 | 72 days (23) | 16 days (10) |

- Checked in my own tab (storage writes blocked), with the owner's 82 plants: Time-lapse jumped to day 2 and played
  toward day 733, about 24 days a second.

## 2026-12-09 — Scatter death: yellow while the petals blow, then wither, then dissolve

- Owner: the dying steps are yellowing while the petals blow away, then withering, then dissolving.
- New order in `makeGrower` (growth.ts):
  1. From the end of life the plant starts to yellow, and at the same time the petals blow away. Each flower goes
     at its own fade day, or at the end of life (upper ones a little later).
  2. The plant withers (browns and droops) until it is fully dry at 70% into the decline.
  3. From there it dissolves from the top down, gone at the end.
- Before, it dried completely first and only then scattered.
- Checked with a script (Asteraceae timing, life 120, decline 20; % = how far into the decline):

  | Into decline | Yellowing | Petals blown | Droop | Dissolve |
  |---|---|---|---|---|
  | 0% | 0 | 0.17 | – | – |
  | 25% | 0.37 | 1.00 (gone) | 0 | 0 |
  | 50% | 0.84 | – | 0.51 | 0 |
  | 70% | 1.00 | – | 1.00 | 0 |
  | 85% | – | – | – | 0.5 |
  | 100% | – | – | – | 1 |

- Builder's Growing State hint updated. Not yet watched in the browser.

## 2026-12-09 — Garden: Clear all button; seed shaders compiled ahead of time

- **Clear all (owner: "clear the garden, and add a button that clears all plants"):**
  - At the foot of the left tools (Plant / Select / Clean) there is now "Clear all". The first click turns it into
    "Sure?" (red) for 3 s, and a second click removes every plant and species. The garden day is kept.
  - No window.confirm (the owner doesn't want pop-ups). The button is disabled when the garden is empty.
  - The owner's garden lives in their own browser's localStorage, which I don't write, so the owner clears it with
    this button.
  - Checked in my own tab (storage writes blocked): 15 plants → first click "Sure?", plants still 15 → reverts
    after 3 s → two clicks → 0 plants, button disabled.
- **Pre-compiled shaders (owner: "yes, pre-compile"):** GardenView `SeedWarmup` keeps the seed in hand mounted at
  four ages on a layer the camera never draws, and runs `compileAsync` when the seed is picked.
  - It has to stay mounted: three.js frees a program once no material uses it. The first version unmounted after
    compiling, and the first stroke recompiled everything.
  - Shaders compiled during a first stroke, counted with a linkProgram/shaderSource hook (dev server, where
    StrictMode adds some extra compiles):
    - flower 9: 0 (it compiled 15 when picked);
    - flower 11: 4, down from 8.
  - Frame timings couldn't be measured cleanly, since the test tab kept being throttled while the owner used the pane.

## 2026-12-09 — Smoother sowing in the garden

- Owner: fix sowing stutter. Measured in my own tab with a React Profiler on each plant (since removed), using the
  owner's flowers.
- **Every stroke re-rendered every plant already there:** each dab made a new plant list, so the whole garden
  re-rendered, 1–2 ms a plant (84 plants: 58 re-renders, 44 ms a dab; ~100 ms at the owner's 189).
  `GardenPlantView` is now `memo`, so only new or changed plants render (0 re-renders a dab).
- **All seeds of a dab were built in the same frame:** a plant takes 13–36 ms to build, and a dab sows several.
  New plants now wait in a queue and one is built per frame (two when a long line waits, e.g. loading a garden).
- **Fused parts were melted at the Builder's detail:** the garden caps Fused detail at 26 (garden plants are small),
  since cost grows with detail³. Flower 2 (Fused petals, detail 40): 26–36 ms → 13–21 ms a plant.
- **Result:** a stroke of flower 2 in a garden of 84 plants has a median frame of 8.8 ms and a worst of 42 ms.
- **Still there:** the first stroke of a flower kind not yet in the garden has a few slow frames (170–280 ms) while
  its shaders compile. They happen once per kind.

## 2026-12-09 — Time panel: Speed is a slider

- Owner: make Speed a slider.
- The four Speed buttons are now one slider (Botanical.tsx `TimePanel`). It runs on a log scale from real time
  (far left, exact) to 1 month/s, so each step multiplies the speed by the same amount.
- The value reads as Real time, N min/s, N hour/s, N day/s, N week/s or N month/s.
- Checked in my own tab, at 0 / 30 / 60 / 85 / 100% of the slider: Real time, 1.4 min/s, 2 hour/s, 3.3 day/s,
  1 month/s (the right end read "4 week/s" from float rounding at first; fixed).

## 2026-12-09 — Garden: Time panel replaces Filter; sowing stagger back on

- Owner: "everything comes up one after another" was right. What they meant was that the player chooses when the
  timeline plays and how fast, in a right-hand panel, with Filter turned into Time.
- **Sowing:** the stagger is back by default. Brush `spread` defaults to 1 (100%), and the Spread row in the brush
  panel can still bring it down to "Together" (0).
- **Time panel:** the right column's Filter is now Time (Botanical.tsx `TimePanel`).
  - Timeline: ❚❚ Pause / ▶ Play.
  - Speed: Real time / 1 day/s / 1 week/s / 1 month/s.
  - The garden still opens paused.
- Checked in my own tab:
  - The right nav reads Species / Scene / Light / Time, and Spread shows 100%.
  - At 1 week/s, Play moved Day 1860 → 1863 in 2 s (less than 14, since the tab was throttled), and Pause held it.

## 2026-12-09 — Timeline doesn't start playing by itself

- Owner: the timeline shouldn't start playing by default.
- The garden store starts paused (`playing: false`).
- **Digital Garden:** waits for its Play 播放 button.
- **Player garden (Botanical.tsx):**
  - It no longer switches playing on when it opens, and moving the timeline no longer resumes it. The timeline
    stays where it's put.
  - Leaving the garden leaves it paused.
  - Time away still counts when the garden is loaded again (gardenSave.ts).
- Checked in my own tab:
  - Digital Garden opened with the button reading "Play 播放".
  - Player garden: Day 1860 → arrow step → 1870 and still 1870 2.5 s later.

## 2026-12-09 — Garden sowing: everything comes up at the same time by default

- Owner: by default, everything is planted at the same time.
- Sowing used to give each dab and each seed a random delay (up to 12% + 12% of the plant's life cycle), so plants
  came up one after another.
- New brush setting `spread` (gardenStore `Brush`), default 0: every seed sown starts on today.
- The brush panel (Plant tool) has a third row, "Spread": "Together" at 0, up to 100%, where it staggers as before
  (delays × spread). Reset ↺ puts it back to Together.
- Checked:
  - With a script on the store: 8 seeds at the default all started at +0 days; at Spread 1, between +8.5 and
    +20.9 days.
  - In my own tab: the brush panel shows Size / Seeds / Spread "Together".

## 2026-12-09 — Builder: one obvious "Publish all to the player page" button

- Owner: make it obvious, like one push of all presets to the player page's defaults.
- **The button:** the Builder's "My presets" has one big green button, "⬆ Publish all to the player page
  全部发布到玩家页", in place of the two small "→ Player defaults" / "→ Player classification" buttons. Dev only.
- **What one click does** (vite.config.ts `/__publish`):
  1. Writes every saved preset as the player's default flowers (starters.json), Classification
     (classification.json) and presets (presets.json), and the Lab recipes to recipes.json.
  2. Commits only those four files (`git commit -- <files>`, whatever else is changed or staged) and pushes.
- **What it says:** "✓ Published N flowers (sha), live in 1–2 min", "✓ Already on the player page", or "✗ Not
  published: <git's error>".
- Returning players get new default flowers added (the entry below), so publishing reaches them too.
- Checked: the endpoint answers (empty list → "no presets to publish"; GET → 405), and the button shows under the 8
  presets with the count.
- Not pressed in testing, since that commits and pushes for real.

## 2026-12-09 — Default flowers reach returning players; owner's data pushed

- Owner: "I set default flowers, why aren't they there?" Two reasons:
  1. The Builder's "→ Player defaults" had written 8 flowers (1–8) to src/play/starters.json on disk, but the file
     wasn't committed, so the live site still had the old 3. The same held for presets.json, classification.json
     and recipes.json.
  2. Defaults were only given on a first visit. A browser with saved flowers (the owner's: 1, 2, 3) never got new
     ones, even locally.
- **Fix:** playStore remembers which defaults a browser has been given (`starters`, by name). On load, defaults it
  hasn't had yet are added to the end of the row. Each is given once, so a deleted one doesn't come back. Older
  saves count a default as given if a flower of that name is already in the row.
- **Data:** committed the owner's dev-saved starters.json (8), presets.json, classification.json and recipes.json,
  so they go live. motion.json stays uncommitted, as agreed.
- Checked in my own tab (reading the owner's save, not writing it): saved row 1, 2, 3 → Construct shows 1 / 8.

## 2026-12-09 — Material Lab: flower preview and one-click random colors

- Owner: random all parts needs a preview, and a global control to randomize the colors in one click instead of one
  part at a time.
- **Flower preview:** the Lab (LabView.tsx) has a live preview of the flower in the bottom-right corner, turning
  slowly. It is framed to fit and re-framed after every change, and can be folded away.
  - Send, Send to all parts, 🎲 Random all parts and the new button show their result there right away.
  - It is `PlantPreview` in play/Thumbs.tsx, which shares the thumbnails' camera fit with more margin for parts
    swinging round.
- **🎨 Random colors 一键随机颜色:** next to "Random all parts". Every part of the flower and its Mix layer gets a
  new random palette (`randomRamp`); materials and everything else stay.
  - A part on its own colors switches to "Along" so the new colors show.
  - Undo 撤销 puts them all back, and the footer note says "Every part got new colors".
- Checked in my own tab:
  - The preview canvas is there and shows the whole flower.
  - Random colors recolored it with no errors, and Random all parts updated it too.
  - A first version clipped the flower head as it turned; fixed with more margin.

## 2026-12-09 — Scatter death: dry up first, then scatter

- Owner: when it dies, it should first dry up, then scatter (先干枯再散落).
- Scatter death (`makeGrower`, plant/growth.ts) used to skip drying: flowers blew away at their fullest and the
  plant dissolved fresh. Now there are two phases:
  1. **Drying (first half of the decline):** everything withers as in Wither death (browns, droops, each flower
     wilts at its own fade day), on a decline half as long, so the plant is fully dry by the middle. Dry petals stay
     on instead of dropping.
  2. **Scattering:** each flower's dry petals blow away. A flower that faded early goes 25% of a decline after it
     wilted; the rest go from the middle of the decline, upper ones a little later. Default 30% of the decline per
     flower, or ~3 s of Play.
- From just after the middle, the dry plant dissolves from the top down and is gone by the end of the decline.
- The Growth panel hint now says so.
- Checked with a script over the decline (Asteraceae timing, 20-day decline):
  - Plant dryness 0 → 0.58 → 1.00 at 0 / 25 / 50%, droop 1.00 by 50%.
  - A late flower was 0.68 → 1.00 dry before its petals blew (blow 0.17 at 25%, 1.00 by 50%).
  - Dissolve 0 until 55%, then 0.21 / 0.71 / 1.00 at 70 / 85 / 100%.
- Not looked at in the browser.

## 2026-12-09 — Randomize in three strengths: Mild / Medium / Wild

- Owner: split it into three, one most conservative, one medium, one most destructive.
- `randomizeLevel(spec, level)` (plant/randomize.ts):
  - **Mild 保守:** `randomizeInFamily`, same family, numbers jittered, every choice kept (a cactus stays a
    cactus).
  - **Medium 中等:** `randomizeMedium` takes a random family's plant and pulls it 40% of the way toward a wild one.
    Numbers land in between, and each choice (shape, arrangement, Build mode, architecture…) switches to the wild
    one 30% of the time. The flowering habit changes 30% of the time.
  - **Wild 大胆:** `randomizeWild`, everything from its whole range.
- Builder's Plant Type card: "🎲 Randomize 随机形态" with three buttons, Mild 保守 / Medium 中等 / Wild 大胆.
- Player editor: the single Form "Randomizer" under the left panel is now a row of three buttons, Mild / Medium /
  Wild, at the same spot.
- Checked in my own tab:
  - Five clicks each: Mild stayed 菊科; Medium gave 兰科, 天门冬科, 菊科, 菊科, 棕榈科; Wild gave 百合科, 菊科,
    天南星科, 兰科, 仙人掌科. No errors.
  - The editor row sits under the left panel.

## 2026-12-09 — Randomize: everything that can be random is

- Owner (with a screenshot of Build 构成 Smooth / Pieces / Fused): everything random, choices included; whatever
  can be randomized should be.
- `randomizeWild` (used by the player editor's Form Randomizer and the Builder's 🎲 Randomize) now also randomizes:
  - **Build:** each part's Build (Smooth / Pieces / Fused) and every Build setting (primitive, count, scale, width,
    thickness, variation, tilt, align, blend, detail, whole-flower fusion with its stalks).
  - **Leaves:** the leaf pose (arch, droop, tip, side, fold, twist, roll, wave, waves, asymmetry, vary) and how
    eaten the leaves get when dying.
  - **Hand-drawn shapes:** "drawn" is now one of the random choices for leaf, petal, sepal and bud shapes. Each gets
    a fresh random outline (a smooth bulge with a few ripples).
  - **Growth behaviour:** the flowering habit (petal order, stagger, cup, hook, twist, turn, hold, reflex, drop) and
    the way of dying (wither / scatter).
- Colors, materials, animation and scene stay; Styling has its own Randomizer.
- **Speed:** a part with many copies (lots of leaves or petals) gets fewer pieces and no Fused, and fused detail is
  32–48, so a click stays quick. A first version could take ~6 s on one click.
- Checked in my own tab:
  - Build modes came out mixed per part (e.g. P P F F S P).
  - 25 clicks in front: median 0.2 s, 90% under 0.55 s, slowest 1.35 s; no errors.

## 2026-12-09 — Builder: bold Randomize too

- Owner: the Builder should get the bold form Randomize too.
- In the Builder's Plant Type card (ui/PlantTypeCard.tsx):
  - "🎲 Randomize 随机形态" now uses `randomizeWild`: every shape setting and the architecture random, any family.
  - The old one stays beside it as "Same family 同科 · <family>" for a random plant that keeps its family.
- Checked in my own tab: six clicks gave Asteraceae, Asteraceae, ferns, Asparagaceae, Lamiaceae, ferns; no errors.

## 2026-12-09 — Form Randomizer: bolder, every parameter random

- Owner: randomizing the plant form should be bolder, with every parameter generated at random.
- New `randomizeWild` (plant/randomize.ts), used by the player editor's Form "Randomizer".
- **What's random:** every shape setting of every part (stem, leaves, petals, center, sepals/buds, fruit) and the
  architecture are drawn fresh from their whole ranges in spec.ts.
  - It is no longer limited to the current family; it used to jitter ±35% around the family preset and reject
    results that left the family.
  - Kind-of-shape choices are random too: stem / leaf / petal / sepal / bud / fruit shape, leaf arrangement,
    center type, symmetry, stacked layers and architecture (single, branched, spike, cluster, tree, or none).
  - Counts lean toward the low end, so huge numbers happen but less often.
- **What stays:** hand-drawn shapes are left out (they need a drawing); colors, materials, animation, scene and
  growth are kept.
- The Builder's "Randomize" (PlantTypeCard) still keeps the family.
- Checked in my own tab: 12 clicks in a row, no errors; three results looked very different (a tall spike, a big
  tangle of large leaves, a branched plant with flowers on several stems).

## 2026-12-09 — Material Lab: randomize color

- Owner: allow randomizing color in the Material Lab.
- `randomRamp(n)` (new src/plant/randomRamp.ts) builds n colors that belong together:
  - one random base hue, the others by a random scheme (close neighbours, opposite, or thirds);
  - saturation varied a little;
  - lightness running dark → light (or the reverse) along the ramp, so it reads as a gradient.
- **Random row:** the Lab's top "Random 随机" row has a new "Colors 颜色" button. It gives layers A and B new
  palettes and changes nothing else. A layer on its own colors ("Part") switches to "Along" so the new colors show.
- **Each layer's Color:** next to the ramp presets there is "Random 随机" (Lab only), a new palette with the same
  number of colors for that layer.
- Checked in my own tab:
  - The ramp button gave two different 5-color palettes in a row.
  - "Colors 颜色" turned both layers from own colors into new gradients, and the specimens showed them.

## 2026-12-09 — Garden dock can grow higher

- Owner, picking "let it grow higher" for the bottom-right panels.
- With a side panel open (Species / Scene / Light / Filter), the right-hand tool column slides up to just under the
  Global tile, in 0.35 s with a light ease-out. The dock may then grow up to just below the column.
- With no side panel open, the column goes back to the middle.
- Checked in my own tab (1000 × 997):
  - The column moved 411 → 161 with Species open, and back to 411 when closed.
  - Species (114 px) and Light (191 px) now show in full with no scrolling.

## 2026-12-09 — Garden: every panel opens bottom right

- Owner: panels opened in the garden should not appear beside the buttons, but bottom right like the brush panel.
- Botanical.tsx has a `.pl-dock` at the brush panel's spot: right edge, bottom just above the help row.
  - The side panel (Species / Scene / Light / Filter) stacks over the tool's panel (brush or Select), right-aligned.
  - The dock stops below the right-hand tool column, so it never covers it; a taller panel scrolls inside.
- Checked in my own tab (1000 × 997):
  - Species sat at 600–715 over the brush (728–855).
  - Light over Select both end at the right edge (987).
  - The right column (411–587) is untouched.
  - In this window Species and Light scroll slightly (154 / 191 px of content in 116 / 173 px).

## 2026-12-09 — Garden Select: paint to pick, picked plants glow green

- Owner: Select is painted with the brush over what you want to pick, and the picked plants give off the same
  fluorescent green glow.
- **Store:** gardenStore `selected` is now a list of ids, with new `selectAt(x, z)` and `removePlants(ids)`.
- **Painting:**
  - With the Select tool, dragging the brush adds every standing plant within its radius. It follows closely, a dab
    every 0.15 radius.
  - Each new stroke starts a new selection, and Shift adds to the current one.
  - A click on empty ground clears.
- **Glow:** each picked plant has the brush's glow (same texture, #2bff5e, 0.9) on the ground at its foot, sized to
  the plant. It fades in and out, replacing the old thin ring. Clicking a single plant no longer selects it; the
  brush does.
- **Inspector:**
  - One plant: its name, family, age and life, as before.
  - More: "N plants".
  - Remove takes them all out; ✕ clears.
- Checked in my own tab with a real drag: 4 plants picked, each glowing green, panel "4 plants · Remove · ✕"; a
  click on empty ground cleared it.

## 2026-12-09 — Garden brush glow: fluorescent green, fading out

- Owner: a fluorescent green glow, green in the middle and fading out towards the edge.
- Sowing glow colour is #2bff5e at opacity 0.9, with no tone mapping so it stays vivid. Erasing is a bright red
  (#ff4a3a).
- The glow texture's fall-off is now a gaussian (exp(-(2.2t)^2) × (1 - t²)): a strong core that fades smoothly to 0
  at the brush edge.
- Checked in my own tab: hovering the ground shows a bright green centre fading out, no edge.

## 2026-12-09 — Garden brush glow: green

- Owner: make it a green glow.
- The sowing glow is now the brush's old green (#4f8a5b) instead of grey; erasing stays red.
- Not re-checked in the browser: one colour changed.

## 2026-12-09 — Garden brush: a grey glow, no ring

- Owner: replace the green brush ring with a grey radial glow from the centre, no stroke.
- The brush (GardenView.tsx) is now a disc the size of the brush radius with a radial glow texture: opaque in the
  middle, fading smoothly to nothing at the edge.
- Colours:
  - Sowing: grey (#7a7a7a, opacity 0.55).
  - Erasing: the same glow tinted red (#d0604f), so the two modes stay apart.
- The green "picked plant" ring when selecting a plant is unchanged.
- Checked in my own tab: hovering the garden ground shows a soft grey round glow with no hard edge and no green
  stroke.

## 2026-12-09 — Classification bubble follows the pointer, in the UI's look

- Owner: the bubble should follow the mouse, and look like the rest of the UI.
- The name bubble now sits just below-right of the pointer and moves with it over the tile.
- It is placed inside the zoomed editor UI (`.ed-ui`), so it has the same size, font (14 px design, ABC Favorit),
  radius and padding as the other pills.
- It is in the Flat / Glass / Gloss look lists:
  - Flat: the grey `--surface` pill.
  - Glass: frosted with the rim.
  - Gloss: the top light and the panel shadow.
- Its base colour has zero specificity, so the looks win. The white pill with its own shadow and system font is
  gone.
- Checked in my own tab with pointer events: the bubble moved with the pointer (36/38 px for a 36/36 px move), had
  font 14 px ABC Favorit, radius 13 px and the #f6f6f6 surface; switching the class to glass / gloss gave their
  backgrounds, shadows and blur.

## 2026-12-09 — Classification: name bubble and slow turn on hover

- Owner: hovering a flower should pop up a bubble with its name, and the flower itself should turn slowly.
- **Name bubble:** the browser's own tooltip (`title`, the grey "3" box) is replaced by a white pill under the tile
  with the flower's name. It pops in with a light ease-out.
- **Live view:** `TileSpin` (Thumbs.tsx) puts a live view of the plant over the tile, framed exactly like the baked
  thumbnail (shared `fitCamera`).
  - Once it has settled (12 frames), it swaps in for the picture at the same angle, so there is no jump.
  - Then it turns slowly about the stem, one turn in 9 s.
- **Placement:** both the bubble and the live view are portalled to `<body>` at the tile's on-screen rectangle, so
  the row's overflow and the editor's zoom don't clip or scale them.
- **Letting go:** leaving the tile, scrolling the row or closing the drawer removes them; the picture comes back at
  once.
- Checked in my own tab with synthetic hover events: the bubble reads "3", the live view becomes ready and hides the
  picture, two frames 1.5 s apart show the flower turned, and leaving restores everything.
- The owner clicked in the test tab while it was in front, so I drove the hover with events in the background.

## 2026-12-09 — Timeline: the past in dark grey

- Owner: the past part should be dark grey, not black.
- Ruler ticks up to the needle are now #8c8c8c; the rest stay #dadada.
- Not re-checked in the browser: one colour and a class name changed.

## 2026-12-09 — Timeline: all ticks light grey, half as many

- Owner: make them all light grey, and fewer of them.
- Ruler ticks are all #dadada; the black "past" colouring is gone. The needle stays black.
- The gap is now about 48 bar px instead of 24, so there are half as many ticks. It is still whole device pixels.
- Not re-checked in the browser: two values changed in code already checked below.

## 2026-12-09 — Timeline: every line the same thickness and spacing

- Owner: keep the grey lines the same thickness and evenly spaced.
- Before:
  - Ticks sat at fractional positions, so antialiasing drew some thicker or lighter than others. This was worse in
    the CSS-zoomed editor.
  - The longer grey stage-start lines broke the rhythm.
- Now (`TickTimeline`):
  - **Spacing:** the gap is about 24 bar px, rounded to whole device pixels.
  - **Thickness:** the line width is about 1.5 px, also rounded to whole device pixels.
  - **Snapping:** the ruler's shift is snapped in screen pixels, taking the editor's zoom and the bar's on-screen
    left edge into account, so every tick starts on a whole device pixel at any value. The needle uses the same
    width.
  - **Stage starts:** the stage-start lines are gone; the names stay.
- Checked in my own tab at DPR 2 (after scrolling the ruler too), each screen has one gap size and one width, all
  ticks within 0.04 device px of a whole pixel:
  - Construct and garden: gap 48 / width 3 device px.
  - Editor (zoomed): gap 28 / width 2 device px.

## 2026-12-09 — Timeline motion: light ease-out

- Owner: the timeline doesn't need such a strong animation; it should just be smooth, a slight ease-out.
- The timeline's curve is now cubic-bezier(0.25, 0.4, 0.4, 1), a light ease-out with no strong slow start (it was
  the slow-in / slow-out curve).
- It's also quicker: the ruler moves in 0.2 s; height, ticks, needle and info in 0.3 s; names fade in 0.25 s.
- Not checked in the browser: only timing values changed, and the behaviour is the one checked in the entry below.

## 2026-12-09 — Timeline: centred info, dial ruler, hover to expand, scroll to turn

- Owner, with a reference of a dial ruler under a fixed needle:
  - Keep the timeline, but keep its info always in the middle.
  - Hovering the bottom should double the timeline's height.
  - Scrolling (only with the pointer there) should turn the dial, with state names such as "Decay" in it.
  - Don't change the layout.
- `TickTimeline` (Construct.tsx), used by the editor, Construct and the garden:
  - **Shape:** the grey bar and ticks stay (black = past). A fixed needle sits in the middle and the info (e.g.
    "74% · 340 Days", now one line) is centred above it.
  - **Ruler:** it moves under the needle. The whole span is twice the bar's width, so the current moment is always
    at the needle.
  - **Hover / drag / focus:** the bar doubles in height (0.45 s, slow-in / slow-out), growing upward around the info,
    which stays put inside the top of the bar; it would hit the buttons above if it rose. Ticks and needle step
    down, and the names fade in along the bottom.
  - **Input:**
    - Scroll over it turns the ruler, 1px of scroll = 1px of ruler. It doesn't reach the Construct flower switch,
      and the garden resumes playing 0.4 s after the last scroll.
    - Drag pulls the ruler, a click brings that spot to the needle, and arrow keys step.
  - **Names:**
    - Editor / Construct: the plant's life stages from plant/growth.ts (Seed, Germinating, Seedling, Leafy growth,
      Flowering, Fruiting, Declining, Dead). Each is at the middle of its span with a grey start tick, the one at
      the needle in ink.
    - Names on spans narrower than 56px are hidden.
    - The garden's day timeline has no names.
- Checked in my own tab:
  - Construct: info centred; hovering grew the bar with the info inside it and showed Fruiting / Declining.
    Scrolling moved 100% → 74% and turned the names (Leafy growth at the needle) without switching flowers.
  - Editor: 8 names and the needle.
  - Garden: "Day 375" centred over the needle.

## 2026-12-09 — Construct: the row slides with ease-in-out

- Owner: switching by scroll should animate with the same ease-in-out as before.
- Switching flowers (scroll, arrows or clicking a neighbour) now slides the row instead of jumping.
  - `view` is the row's position in flower units, eased to the new flower over 0.7 s on cubic-bezier(0.55, 0, 0.45,
    1) (the owner's slow-in / slow-out), the short way round.
  - `RowItem` places each flower at offset × 1.25 and scales it 100% in the middle → 70% one place out. So the old
    middle shrinks as it moves aside and the new one grows as it comes in; flowers further out slide off-screen.
  - Flowers within two places of the old or new middle are drawn. Spin stays on the flower in the middle only.
- Checked in my own tab with real scrolls: a frame 0.3 s in shows 2 shrinking to the left and 3 growing in from the
  right; at the end 2 / 3 sits in the middle with 1 and 3 beside it.

## 2026-12-09 — Construct: scroll switches flowers

- Owner: use scrolling to go to the previous or next flower.
- Mouse wheel or trackpad on the Construct stage: down / right goes to the next flower, up / left to the previous,
  wrapping like the arrows.
  - Amounts add up to one step (60px; line-mode wheels × 30), then there's a 450 ms pause, so one swipe or one
    burst of wheel ticks moves one flower.
  - Ignored over the "+ New flower" species picker.
- Checked in my own tab with real scrolls of 3 ticks each: 1 / 3 → down → 2 / 3 → up → 1 / 3 → up → 3 / 3.

## 2026-12-09 — Construct: the middle flower also tips up and down

- Owner: turn in place, but also up / down / left / right.
- `Spin` now has two axes:
  - Left / right spins the flower about its upright axis, as before.
  - Up / down tips it toward or away from you about its middle (pivot 0.45), up to ±70°.
  - Both follow the drag, and both coast after a fling.
  - The angles reset when another flower comes to the middle.
- The canvas uses touch-action none, so a vertical drag turns the flower instead of scrolling.
- Fixed an older layout bug: `.pl-stage` had no min-width. A canvas sized while the pane was wider (1355px) held the
  stage wide after the window shrank (1000px), so the right arrow and right flower were off-screen and the middle
  flower was off-centre. Now `min-width: 0; overflow: hidden`.
- Checked in my own tab with a real downward drag: the middle flower tipped toward the camera (seen from above),
  the side flowers stayed upright, and it stayed on Construct. After the fix the stage is 1000px and both arrows
  show.

## 2026-12-09 — Construct: arrows both sides, drag spins only the middle flower

- Owner: on Construct, put arrows on both sides; turning should turn only the flower in the middle, not all the
  presets together.
- Arrows:
  - The row wraps around, so ◀ and ▶ always show and work; they're hidden only with fewer than 2 flowers.
  - With 3 or more flowers the neighbours wrap too, so the first flower has the last one on its left.
- Turning:
  - OrbitControls (which orbited the camera around all three) is gone; the camera is fixed and looks at the
    flowers' mid height.
  - Dragging on the stage spins only the middle flower (`Spin`): it follows the drag, a fling coasts and slows down,
    and the angle resets when another flower comes to the middle.
  - A drag no longer counts as a click (R3F e.delta > 4), so it doesn't open the editor.
- Checked in my own tab with a real drag: the middle flower turned, the two side flowers didn't move, and it stayed
  on Construct. At 1 / 3 both arrows show. Two ◀ clicks (made by the owner in the test tab) went 1 → 3 → 2, so the
  wrap from the first to the last works; then my ◀ gave 1 / 3 and ▶ gave 2 / 3.

## 2026-12-09 — Timeline half as tall

- Owner: halve the timeline (first said width, then corrected to height).
- `--bar` is now 32px (was 63px); the ticks are 16px tall at top 8px (were 29px at 17px). Everything that sits on
  the timeline's line (panels' bottom, the Save button, the look switch, the garden drawer) follows through
  `--panel-bot` / `--above-bar`, so the panels are 31px taller.
- The width change was undone before committing.
- Checked in my own tab: the bar measures 32px on Construct, and the editor screenshot shows the thin bar with ticks
  inside and Save above it.

## 2026-12-09 — Hand-over: ready to continue from another account

- Owner: wants to share this project's conversation with another account and continue there; chose the most
  suitable way. That is the repository itself, not the chat.
- AGENTS.md: §6 now says to reply in Chinese and that the labs are linked from the player. New §7 "Working
  agreements" covers: never-commit files, the background test-tab routine with saving blocked, the three looks,
  motion taste, and no window.confirm. New §8 "Continuing from another account" gives three steps to pick up.
- **State of the project now:**
  - Player site: Title → Construct → flower editor → Botanical Garden.
  - Looks: Flat / Glass / Gloss.
  - Editor: joined left column with folding sections; hover a part fades the others; Classification shows the
    owner's saved presets with a blur-and-turn reveal; in-page leave / delete prompts.
  - Garden: per-plant clocks, breeze, motes.
- **Open / next:**
  - recipes.json is still empty: no Lab recipes are saved in this browser yet.
  - Saving presets while the dev server runs writes presets.json / recipes.json, which still need a commit to go
    live.
  - Lab links are visible to players.
  - Glass look hides the editor's liquid necks.

## 2026-12-09 — Save button visible, labs linked, presets pushed, Classification turns

- Owner:
  - Where did the Save-your-plant button go?
  - I must still be able to go freely in and out of my labs.
  - All my saved flower presets and material presets should go straight to the player page.
  - The Classification animation shouldn't zoom; it should turn by the same angle while it sharpens.
- Save Your Preset: it was still there, but in Flat it was #f6f6f6 on white, so practically invisible. It is now an
  ink pill with white text in Flat; it stays the glossy pill in Gloss.
- Labs:
  - All four (#builder, #lab, #digital, #motion) load with their tab bar.
  - New `LabLinks` (LookSwitch.tsx): Builder · Lab · Digital · Motion, above the look switch on Construct and Garden,
    and in the editor's ☰ menu.
- Presets to the player (see DECISIONS):
  - New dev routes /__presets and /__recipes write src/play/presets.json and recipes.json on every save or delete,
    plus a one-time send of existing ones. Your 3 presets ("1", "2", "3") were written on the first load.
  - Classification shows them (live list + file + classification.json, deduped). Thumbnails are keyed by a hash of
    the spec, so a re-saved preset re-bakes.
  - Styling shows built-in starters, then your Lab recipes (live + file). This browser has no saved Lab recipes yet,
    so recipes.json is [].
- Classification reveal: no scaling any more. Each picture starts blurred and turned −24°, then turns upright while
  it sharpens, every tile by the same angle.
- Checked in my own tab:
  - The lab links are on Construct.
  - Classification tiles are 1, 2, 3.
  - Save is computed black with white text, and a screenshot shows the black pill.
  - Tiles paused mid-reveal are blurred and turned.

## 2026-12-09 — Classification plants: blurred wash → real picture

- Owner, with a heavily blurred colour-wash reference: the Classification plants should first show like that, then
  animate to the real picture.
- Each tile picture starts as a soft wash of its own colours and eases to the real picture.
  - The wash is the picture blurred 11px, enlarged ×2.6 so its colours fill the tile, and richer (saturate 3.2,
    contrast 1.35). A plain blur of a thin plant on white is nearly white.
  - The ease is 1.2 s on the slow-in, slow-out curve, tile after tile, 70 ms apart, left to right.
- It plays when the drawer opens and when a picture first arrives (marked ready after load and one painted frame).
  Pulling the drawer up washes the tiles out again quickly. Before a picture is baked, the tile shows a drifting
  pastel wash.
- Only the editor drawer; the garden's plant row is unchanged. Off under reduced motion.
- Checked in my own tab by pausing the transitions: at the start the tiles are soft green and pink washes, mid-way
  they're sharpening, and at the end all 17 are the real plants. The washes are lighter than the reference because
  the plants are mostly green on white.

## 2026-12-09 — Delete asks in the page

- Owner: yes, switch Delete on the Construct screen to the in-page prompt too.
- Construct's Delete no longer uses window.confirm. It opens a small panel above the action row (`.pl-ask`, the same
  float spot as "Pick a species"): "Delete {name}? This can't be undone.", with Delete and Cancel buttons styled like
  the editor's leave prompt.
- Opening "+ New flower" closes the prompt, and the reverse; clicking Delete again closes it.
- The player site now has no window.confirm left.
- Checked in my own tab with saving disabled: 1 / 3 → Cancel keeps 1 / 3 → Delete makes 1 / 2. A screenshot shows the
  prompt above the buttons.

## 2026-12-09 — Editor top row: name pill, working nav, wide Sun tile

- Owner:
  - "Name your plant" should use the same UI effect.
  - The top-right panel must really work; nothing can be pressed.
  - The Sun tile at top left should stretch to line up with the panel below.
- Name field: in Gloss it's a glossy pill (gloss body, band as a soft white ellipse in the background since inputs
  can't hold ::before, gloss shadow; a stronger shadow on hover and focus).
- Top-right nav (EditorNav):
  - Leaving used window.confirm, which embedded browsers like the app's preview pane may never show, so clicks did
    nothing.
  - Now Back / Garden (pill or ☰ menu) open an in-page prompt under the pill (`.ed-ask`): Save (saves this flower,
    then goes), Don't save, Cancel. It's glossy in Gloss and frosted in Glass.
  - The pill's faint icons became words: "← Back", "Garden", "Tips".
  - The prompt's buttons join the hover-light and tilt list.
- Sun / Water / Wind tile: width is col-l − 131 − m, so the two top-left tiles end exactly where the left column ends
  (226.25 vs 226.27 px in my tab).
- Checked in my own tab with real clicks: Garden opens the prompt and "Don't save" goes to the garden. Screenshots
  show the glossy name pill and the aligned tile.
- Delete on the Construct screen was switched in the next entry.

## 2026-12-09 — Buttons tilt toward the pointer

- Owner: on hover, a button should lean left when the mouse is on the left and right when it's on the right,
  following the mouse direction.
- `useGlassPointer` (PlayApp.tsx) now also tilts the hovered button, for every button in the GLASS list (all looks).
  - The side under the pointer dips away in 3D: perspective 520px, rotateY for left/right, rotateX for up/down.
  - Up to 12°, less on wide or tall boxes (× min(1, 130 / size)), so long pills don't swing far.
  - The angle eases toward its target every frame: about 90 ms to follow, about 220 ms to settle flat after leaving.
  - It uses an inline transform only; the hover grow stays on the separate `scale` property.
  - Off under reduced motion, for touch and for disabled buttons.
- Checked in my own tab with real hovers on "+ New flower": the right side gave rotateY +5°, the left side −5.4°, and
  it settled back to 0 after leaving. The direction was confirmed with DOMMatrix: rotateY(+) shrinks the right edge,
  so the side under the pointer recedes. Then I raised the strength from 9° / 90 to 12° / 130 because the lean was too
  subtle on wide pills.

## 2026-12-09 — Fold: the middle a little slower

- Owner: slow the middle a little too.
- The fold curve is now cubic-bezier(0.55, 0, 0.45, 1), a softer middle than (0.65, 0, 0.35, 1), and it still starts
  and ends at zero speed. Timings are 1.15 s to open and 0.95 s to fold (were 1.0 / 0.8). Peak speed is about a third
  lower.
- The tab's rounding transitions use the same curve.
- Not checked in the browser: only the constants changed, and the timeline code is the one checked in the entry
  below.

## 2026-12-09 — Folding eases in and out as one motion

- Owner: the fold timing is odd; it should start very slowly and end very slowly.
- Before: CSS transitions and keyframes with their own delays, and each keyframe step had its own easing, so the
  motion stopped and restarted.
- Now `Sec` (Construct.tsx) drives it all with Web Animations on ONE timeline with one ease-in-out over the whole run
  (cubic-bezier(0.65, 0, 0.35, 1)): 1.0 s to open, 0.8 s to fold.
  - The steps are linear between keyframes: neck grows in the first 20%, height opens after 12%, body goes drop →
    pill (50%) → full, content fades in after 60%.
  - Folding plays the same timeline backwards. Turning around mid-way carries on from the current shape.
  - CSS keeps only the resting states.
- Fixed: the animated height came from getBoundingClientRect, which is in screen px. The editor UI is CSS-zoomed, so
  the height grew to 58% and then jumped. It now uses offsetHeight.
- Checked in my own tab by sampling Advanced's height. Folding: 1135 → 1131 → 1109 → … → 73 → 0. Opening:
  0 … 13 → 131 → … → 1127 → 1135. Slow at both ends, no jump; turning around mid-way kept the height.

## 2026-12-09 — Left panel sections fold and unfold

- Owner: the left panel's big groups should fold. Opening one (e.g. Advanced) should first reconnect it to the
  column, then unfold it with the earlier animation.
- `Sec` (Construct.tsx) has a fold state (open / opened / closing / shut). Its tab is the toggle: click, Enter or
  Space, with aria-expanded.
- Folding: the body plays the morph backwards (full → pill → drop) while the section's height closes (`.ed-fold` grid
  rows 1fr → 0fr). The tab rounds into a whole pill, and the neck from the block above pulls back up, so a folded
  section is a separate pill.
- Unfolding: the neck grows back down first, which reconnects it. Then the height opens and the body is born from a
  drop under the tab: drop → pill → full, with the content fading in last.
- Grid rows use minmax(0, …), so a folded section is exactly its tab's height; the body's padding no longer holds it
  open. Off under reduced motion.
- Checked in my own tab: folded Parts and Advanced become pills, with the necks into them gone. Paused mid-unfold,
  Advanced's neck was joined and the body was a pill under the tab. After unfolding, everything joined again; no
  console errors.

## 2026-12-09 — Part focus is a real fade, not a mask

- Owner: hovering only gives a mask; make it live and more natural.
- `scene/PartFocus.tsx` no longer paints over the screen. It fades the other parts' own materials: opacity down to
  18%, transparent, no depth write. So the hovered part shows through them, lit and moving as usual, and the faded
  parts keep their shading, wind and growth.
  - Each part has its own 0.35 s ease-in-out clock, so moving between parts cross-fades.
  - Original opacity, transparent and depthWrite are kept in material.userData and put back when the fade ends or the
    editor closes.
  - Rendering is back to R3F's own (no priority-1 takeover).
- Checked in my own tab with real hovers: on a leaf, the stem goes see-through and the leaves show through it. On the
  stem, the leaves fade. Moving off restores everything. No console errors.

## 2026-12-09 — Editor column joined by liquid necks; entrance chains down it

- Owner: the panels are separate, which makes the recording hard to imitate; join them, then use its animation.
- Necks: each block hangs a neck down to the next (Plant Form → Parts → Structure → Advanced, and the Styling head to
  its body). It's pinched in the middle with concave sides, like the recording's liquid bridge. Necks are the upper
  block's ::after (replacing the old straight connector), so they can grow while the block below is being born.
  - In Gloss the necks are back (they were hidden). Each panel column casts one shared drop-shadow (filter) and the
    pieces keep only their inner light, so the joined column reads as one shape.
  - Glass still hides the necks.
- Entrance: Plant Form is born as a drop and stretches into a pill. Its neck grows down, and Parts is born at the
  neck's end: drop → pill → opens down. Then Structure, then Advanced.
  - Each block starts 0.75 × its time after the one above (`--m-enter`, default 0.55 s).
  - Titles show once their pill forms, and content fades in at the end.
- Checked in my own tab with the animation slowed and paused: the necks join the column with one shadow. At set
  times, Parts is a drop under Plant Form's neck, then a pill opening down while Structure starts below it.

## 2026-12-09 — Hover a part: the others fade (no glow)

- Owner: no green glow; hovering a part should fade the other parts so it stands out, easing in and out.
- `scene/PickGlow.tsx` became `scene/PartFocus.tsx`. Each frame it draws the scene, then a white mask of the hovered
  part's meshes (by userData.pickPart). It softens the mask a little and paints the background colour over
  everything outside it at the fade amount: up to 0.8, so the others keep 20%.
  - The fade runs 0.35 s each way on an ease-in-out curve. While fading out, the last hovered part stays the focus.
  - Only hover fades; a selected part alone changes nothing in the view.
- The mask is plain white, not the parts' own materials. The stem's glassy (transmission) material came out nearly
  transparent in the mask, so the stem faded too. The mask's softened edge covers small sway offsets.
- Checked with real hovers in my own tab: hovering the stem fades the leaves; hovering a leaf fades the stem; moving
  off brings everything back.

## 2026-12-09 — Picked part glows outward

- Owner: the picked part should glow outward, not be covered in translucent green.
- The green copies laid over a hovered or selected part are gone (Plant.tsx GLOW). New `scene/PickGlow.tsx` in the
  editor canvas draws a soft green halo outside the part's silhouette:
  - mask: only the picked part's meshes (tagged userData.pickPart), with their own materials, into a target whose
    alpha is coverage, so it follows wind and sway;
  - blur: two separable passes at half size, twice;
  - paint: glow where the blurred mask is and the sharp mask isn't, normal blending, so it shows on white.
  - Hover is full strength, selected 0.75.
- Checked in my own tab: the selected Leaves have a green halo around them and keep their own colours. No console
  errors.

## 2026-12-09 — Editor sections enter as a liquid morph (Parts → Structure → Advanced)

- The owner wants the panels to appear in this order: Parts, then Structure, then Advanced. The first try (fade,
  rise, unblur) was made without seeing the recording; macOS blocked reading it. The owner then copied it into the
  project ("Screen Recording 2026-12-09 at 11.51.40.mov", untracked; not committed). I read it by playing it in a
  browser tab: a blob is born as a small round drop, stretches sideways into a pill, then opens into the full shape,
  and the text fades in last.
- Each left-column section now does that from its top centre (play.css "Editor entrance"):
  - 0–18%: a 40px drop appears; 18–50%: it stretches into a full-width pill; 50–100%: it opens down to the whole
    section, corners settling to the panel radius;
  - each step eases out with no overshoot;
  - the tab title shows once the pill is formed, and the content fades in near the end;
  - 0.7 s each, 0.14 s apart (`--m-enter`, `--m-enter-gap`). The clip exists only while it plays. Off under reduced
    motion.
- Checked in my own tab with the animation paused at set times: drop, then pill, then opening, in order, with no
  clipped letters in the drop.

## 2026-12-09 — Curve graph on #motion for the hover slide

- Owner: a graph on the motion tool to design the animation curve.
- #motion has a new "划动 Slide" group at the top with a curve editor (`src/motion/BezierEditor.tsx`):
  - drag the two handles of a cubic-bezier (x 0–1, y −0.5…1.5, so overshoot or wind-up is allowed);
  - presets: Linear, Ease, Ease-out, Snappy, In-out, Overshoot;
  - a track where a dot plays the curve at the set time (click to replay), and a Slide time slider (0.05–0.8 s);
  - Slow-mo applies.
- The values (slideTime, slideX1, slideY1, slideX2, slideY2) drive `--m-slide` / `--m-slide-ease`, which the hover
  pill uses (play.css), so the stage on the right uses the curve at once.
- Older motion.json files without these keys use the defaults (0.18 s, cubic-bezier(.2,.8,.2,1)). Save on #motion
  writes them into motion.json. I didn't touch the owner's uncommitted motion.json.
- Checked in my own tab with fetch and storage blocked: dragging a handle updates the curve, the code line and the
  live CSS variable, and Save becomes enabled. Save wasn't pressed.

## 2026-12-09 — Hover pill slides again, fast and without overshoot

- Owner: keep the slide, just don't pop. The pill slides between items again, over 0.18 s on an ease-out curve with
  no overshoot. The old spring bounced past the group's edge.
- A fresh pill fades in over 0.12 s where it is, and it stays clamped inside its group.
- Build passes. Not checked on screen.

## 2026-12-09 — Hover pill: no delay, stays inside its group

- Owner: the hover highlight should have no delay and never go outside its area.
  - The hover pill (useHoverPill) now lands on the hovered item at once in every look: no slide, no fade.
  - Its box is clamped to the group's inner box.
  - In Gloss its shadow is tight, so it doesn't spill past the panel.
- Checked in my own tab with a real hover on "Spike": the pill's right edge is within the group's, and the
  transition is 0s.

## 2026-12-09 — Gloss panels: soft top light instead of the white band

- The owner found the white gloss bands on panels too abrupt; the ones on buttons are fine. Panels now get a soft,
  blurred radial light along the top instead of the hard band; body and shadow are unchanged. The buttons keep
  their band.
- Checked in my own tab (editor): no hard bands on panels or tabs, and buttons unchanged.

## 2026-12-09 — Clear-glass Gloss undone

- The owner asked to undo the "clear thick glass" version of Gloss (4c79a6c). It was reverted (4b4c35d). Gloss is
  back to glossy pills and panels in the buttons' glossy material, with the gloss band, hover light and no dark
  outline.

## 2026-12-09 — Gloss panels look like the buttons

- Owner: the panels should have "the same effect as the buttons". The frosted-glass panels from the previous entry
  are replaced: in the Gloss look every grey panel gets the glossy pill's material at panel size.
  - The pill body: a darker middle, a brighter bottom, a white bounce at the bottom.
  - A bright gloss band across the top, inset from the sides, with a faint line under it. It's a background layer,
    because tabs already use ::before / ::after.
  - A soft drop shadow, smaller than the buttons'.
  - Tall panels keep the band and grey middle near the top.
  - Joined tabs have no seam shadow, and plain buttons inside are clear.
- Checked in my own tab (editor): every panel shows the band and shadow, and picked items are glossy pills on them.

## 2026-12-09 — Need bars labelled in words; Gloss panels are glass

- The editor's plant data tile and the garden's Global tile label their bars "Sun / Water / Wind" in 12px words
  instead of the ☀ 💧 🌬 icons. Tile side padding is 14px so the bars keep ~56px.
- Gloss look: every grey panel is now the Glass look's frosted panel: translucent cool fill, blur and saturation,
  light rims, a soft lift, and the liquid bend on big panels. The glossy pills stay on top.
  - The panel rules use :where, so the pills' rules always win.
  - Plain buttons inside panels are clear, and the tab fillers are hidden.
- Checked in my own tab (editor, Gloss): frosted panels with glossy picked items, and the words fit. The garden
  wasn't reached in that tab (a leave-unsaved confirm blocked it); it uses the same rules.

## 2026-12-09 — Gloss: hover light back, no dark outline

- Gloss look only:
  - The first glossy pills' hover light is back. A soft white spot follows the pointer across the hovered button,
    with a faint cool rim at its edge (::after at --mx/--my from useGlassPointer; size and strength from #motion).
  - The gloss band leans toward the pointer, and the shadow grows a little.
  - Every glossy button gets it, plus all buttons in groups and the look switch.
  - No enlarging.
  - The dark hairline outline is gone (pills and the hover bead).
- Checked in my own tab with a real hover: the spot follows the pointer (opacity 1, --mx moving) and the border is
  0 px. On a white pill the spot is subtle.

## 2026-12-09 — Look switch on every screen

- Owner: "I need this mode to be switchable". A Flat / Glass / Gloss switch (`play/LookSwitch.tsx`) now sits left of
  the "?" on the Construct row and in the garden; in the editor it's in the ≡ menu.
- The choice is saved in this browser (localStorage `ctc-look`), and open player tabs follow it.
- Choosing a look drops any `?look=` from the address, so the saved choice takes over.
- Checked in my own tab: the switch shows in the garden, picked look highlighted, clear of the brush panel and the
  timeline. I didn't test clicking it there, because that tab blocks storage writes.

## 2026-12-09 — Gloss look: the glossy white pills are back, as a third look

- The owner sent the glossy pill picture again and asked to switch to that earlier UI. New look "gloss" (look.ts,
  play.css "Gloss look") puts the first player site's glossy pill (07165b2) on the current layout:
  - the white body with a darker middle and a brighter bottom, a mid-grey hairline, a gloss band over the top half,
    and a big soft drop shadow;
  - standalone buttons (pills, arrows, help, save, Randomizer, menu, chips) are always glossy;
  - in groups, the picked button is the glossy pill and the hover pill is a lighter glossy bead;
  - panels stay flat, hover doesn't enlarge, and pressing tucks the shadow in.
- Switch: #motion "Look 外观" → Gloss 光面 (saved in the browser), or `?look=gloss`. Flat is still the default for
  everyone.
- Checked in my own tab: Construct row (pills match the picture) and the editor (picked items, Randomizer, menu).

## 2026-12-09 — Glass look tuned for night and white pages

- Night: when the real sky is dark, the garden screen gets `.dark` (Botanical, from `useRealSun`, now exported).
  - The glass becomes a smoky dark tint with white text and dimmer rims.
  - Past timeline ticks turn white; brush preview and number fields are dark glass.
- Day / white pages (editor, Construct): clear glass vanished on white, so the day glass is now a faintly cool
  frost (rgba(236,240,246,.5)) with a firmer two-step shadow. Picked items are near-white glass, and faint labels
  are darker (#9aa0aa).
- Checked with `?look=glass` in my own tab: garden at night (readable), brush panel, editor (panels visible, picked
  items clear). Not checked: the garden in daytime.

## 2026-12-09 — Glass look to try (Flat / Glass switch)

- New look "Glass" for the whole player site, beside the flat one (`play/look.ts`, play.css "Glass look").
  - Panels become frosted glass: a see-through white fill; what's behind is blurred and more saturated; a bright
    top-left rim, a soft lower rim and a faint float shadow.
  - In Chromium the big panels also bend what's behind with a slow liquid wobble (SVG displacement `#pl-liquid`).
  - Picked items are milkier glass. Buttons inside a panel stay clear, so the glass never stacks.
  - The hover pill is a lit glass bead.
- Turn it on with "Look 外观" on #motion (saved in this browser; open player tabs follow at once), or for one visit
  with `?look=glass` in the address. Flat stays the default.
- Checked with `?look=glass` in my own tab: garden at night, Construct, brush panel. On the dark night sky the glass
  reads grey and faint labels (Select, Your plants) lose contrast. Not checked yet: the editor, and the garden in
  daytime.

## 2026-12-09 — Pointer breeze and glowing motes in the garden

- Pointer breeze (after digitalgarden.si): moving the pointer over the garden brushes through it. Bed tracks the
  pointer on the floor and its speed. Every plant within ~1 m leans away from it, more the faster it passes and also
  along its path, then springs back with a little bounce; the gust fades in ~0.5 s. The lean is a tilt group around
  the plant's base in `GardenPlantView`, and the spring stiffness follows the plant's own clock rate. It works in the
  player garden and the owner's #digital.
- Motes (`garden/Motes.tsx`): two point clouds, all motion in the vertex shader.
  - 650 tiny warm dust specks rise slowly from the floor to 3.2 m, swaying and fading in and out.
  - 45 bigger fireflies loop around at 0.25–1.4 m and blink slowly. Each has a bright core and a wide soft halo.
  - At night they glow (additive blending); in daylight they are faint warm specks (normal blending).
- Checked in a tab with writes disabled (player garden at night). The fireflies glow warm among fine dust. After a
  mouse sweep, the plants it passed lean away.

## 2026-12-09 — Garden plants sway out of step

- Every plant's materials ran on the one shared clock, so a whole garden swayed in perfect step, which looked eerie.
- New `PlantClockContext` (scene/Plant.tsx): a plant's animation time is shared time × rate + offset. In the garden
  (`GardenPlantView`) each plant takes, from its id, an offset of 0–60 s and a pace of 0.85–1.15×. This covers wind,
  sway, pulse, glitch and pattern flow. The builder and editor keep the default (offset 0, rate 1).
- tsc and build pass. Plants were sown in #digital, but the motion wasn't watched on screen: the tab was in the
  background, where animation doesn't run.

## 2026-12-09 — Older garden plants spread out; no hover enlarging

- The owner felt growth and dissolving were in step again. Their saved garden showed why: 45 of 51 plants were sown
  before staggering existed, all on day 0.1, and so lived and died together.
  - `gardenSave` now spreads every plant not yet marked `staggered` once when the garden loads, by up to 24 % of its
    life cycle (the range a new sowing gets). The spread comes from the plant's id, so it is the same on every load.
  - New sowings are marked `staggered` (new `GardenPlant.staggered`).
  - Checked in a tab with writes disabled: the owner's day-0.1 plants now start between day 0.3 and 14.2 (Asteraceae,
    61-day cycle) and between 1.9 and 108.5 (flower "2", 495-day cycle).
  - The owner's already open garden tab still holds the old copy until it reloads.
- Hover no longer enlarges anything on the player site: pills, arrows, help, tool tiles, recipes, ghost buttons,
  Classification thumbnails and slider knobs. Hover only lights up white; pressing keeps its squish. The #motion
  page's Pill / Chip / Tile scale sliders now have no effect on the player site.

## 2026-12-09 — Garden: brush on arrival, Your plants drawer

- Plant is picked on arrival, so the brush panel (bottom right) shows right away. The first flower is put in hand if
  none is.
- The Plant panel is replaced by a "Your plants" drawer, made like the editor's Classification. It sits bottom left
  above "← Construct": a tab that pulls a strip of flower thumbnails up, with a concave shoulder where the tab joins
  the strip. Clicking a thumbnail puts that flower in hand and picks Plant; the one in hand is outlined. ✎ (on hover)
  edits a flower, and the + tile goes to make a new one. Thumbnails come from `Thumbs.tsx` and are made again when a
  flower changes. The drawer starts closed.
- It is anchored left rather than centered, so when open it doesn't run into the brush panel (at a 1000 px window:
  drawer 13–573, brush panel from 652).
- Checked in a tab with writes disabled: Plant on and the brush panel showing on arrival, 3 thumbnails rendered,
  picking works. Screenshot taken.

## 2026-12-09 — Fix: garden tool column vanished on hover

- The flat-hover script adds `hover-group` to a group of choices, and `.hover-group { position: relative }` overrode
  the garden tool column's `position: absolute`. On the first hover the Plant / Select / Clean column jumped below the
  screen; the editor's ☰ menu list had the same problem.
- Fix: `:where(.hover-group)` (zero specificity), so groups that are already positioned keep their position.
- Checked live in the owner's garden tab: both tool columns are absolute again (left 13 px, right edge).

## 2026-12-09 — Brush panel, bottom right of the garden

- New `BrushPanel` (Botanical.tsx), after the owner's paint-app brush box, in the flat look. It sits bottom right,
  above the help button.
  - Left: a white preview square showing the brush circle to scale, a light crosshair, and one dab's seeds as dots.
  - Right: Size (m) and Seeds rows, each with its label, a ↺ reset to the default (0.6 m, 3), a white value field and
    an editor-style slider.
- It shows while Plant or Clean is picked. Under Clean the Seeds row is greyed out, like the reference's disabled
  Hardness.
- The Brush / Seeds sliders moved out of the Plant panel, and the Clean panel is gone: the brush panel is all Clean
  needs.
- Checked in a background tab with writes disabled: no panel on arrival; under Plant it reads "0.60 m" and "3", shows 3
  seed dots, and sits just above the help button. Screenshot taken.

## 2026-12-09 — Fix: runaway garden day ("Day 808620299887870")

- Cause: the garden timeline's right end grew with the day itself (player garden: day × 1.5; owner garden: day × 1.25).
  Dragging to the end set the day to the end, which moved the end further out. Within one drag this compounded until
  the day reached about 8 × 10¹⁴.
- Fix: `timelineEnd(s, min)` in gardenStore. The end is now the last plant's end of life, at least `min` (120 player /
  365 owner) and at least today, and never a multiple of the day. Both timelines use it.
- Repair: `gardenSave` puts an absurd saved day (not finite, or more than 100 years) back to one day after the latest
  sowing. The owner's saved garden is already repaired (day 1.1, 45 plants), since their open tab reloaded and saved.
- Checked in a background tab with writes disabled: the label reads "Day 1", and after five drags to the far right
  the end stays at 500.

## 2026-12-09 — Garden opens with no tool picked

- On entering the Botanical Garden no tool is picked and no panel is shown. The brush is in "look" mode, so a drag only
  turns the view. Clicking Plant / Select / Clean picks that tool and opens its panel; clicking it again puts it down
  and hides the panel.
- Checked in a background tab with storage writes disabled: no panel on arrival, the panel shows after one click on
  Plant and hides after a second.

## 2026-12-09 — Wider sowing stagger

- The owner asked for a wider spread: each dab now starts up to 12 % of the life cycle later, and each seed adds up to
  another 12 % (was 5 % + 5 %).
- Tested in a background #digital tab with storage writes disabled: three dabs on a 127-day Asteraceae started on
  days 13–25, 3–17 and 14–27, so up to about 24 days apart.
- Lesson: the owner clicks in whichever tab is in front. A fronted test tab got navigated to the player garden
  mid-test. Its storage turned out unharmed (the owner's own tab rewrote the same garden). From now on, test tabs stay
  in the background, scripts check `location.hash` first, and storage writes are disabled in them.

## 2026-12-09 — Staggered sowing

- `gardenStore.sow`: each dab starts a little later as a whole, by up to 5 % of the plant's life cycle. Each seed in it
  adds its own delay of up to another 5 %. Patches sown one after another therefore come up in waves and ragged inside,
  not all at once.
- A seed whose start is still ahead is hidden (as before for not-yet-sown plants). It still keeps its spot (spacing
  check) and can be erased.
- Tested in the owner test garden (#digital, which saves nothing). Three dabs of 12 seeds on a 127-day Asteraceae
  started between day 1.9 and 10.2. On day 30 the seedlings clearly differ in size within and between patches; by
  day 58 the difference is smaller.

## 2026-12-09 — Plants die by scatter (飘散) by default

- New default death style: `scatter`. It is set in `DEFAULT_SPEC.growth.death`, in `makeGrower`'s default, in the
  Growth panel's fallback and for missing values in older saves.
- `src/play/starters.json`: the three starters' "wither" changed to "scatter".
- Player site: players can't choose how a plant dies, so every flower scatters. `playStore` sets it when flowers load
  and when starters are created; `gardenSave` sets it on the garden's species when the garden is restored. Flowers
  saved earlier with "wither" scatter too.
- The Builder and Lab can still pick Wither in the Growth panel. Their saved presets keep whatever they had.
- Not watched on screen: tsc and build pass.

## 2026-12-09 — Garden header and Global tile in the editor's look

- Header: one 40 px #f6f6f6 block with the date, "Botanical Garden" and the time, all in the one text size. The
  striped monospace title is gone.
- Global control: the round dial is replaced by a tile like the editor's data tile, "Global" with one bar each for
  sun, irrigation and wind. Clicking it shows the sliders in a panel right below it; the tile is #d9d9d9 while open.
  The dial CSS is removed.
- Checked in my own tab with a screenshot, Global open.

## 2026-12-09 — The editor's look on every player screen

- The editor's design tokens (`--m` 13, `--block` 40, `--tile`, `--bar`, `--now`, `--ed-bg`, `--ed-on`, `--ink-off`,
  `--ink-soft`, `--edge`, `--sh`) now live on `.pl-app`, so every screen uses them.
- Timeline: `TickTimeline` (Construct.tsx) is shared. The editor, the flower list (`LifeTimeline`) and the garden
  (`GardenTimeline`) all draw the same full-width grey bar, black ticks up to now, and the current mark with its label
  above. The list's old "Full" chip is gone: dragging to the end shows the finished plant. In the garden the label
  sits on a grey block, because the sky can be dark.
- Flower list: 13 px edges and gaps, 40 px round arrows. Actions and help sit on one line above the timeline.
- Garden:
  - The colored drei gizmo is replaced by the editor's XYZ tile (grey dots, drag to orbit), wired to the garden camera
    via `ViewBridge`.
  - The tool columns are one grey block each, with light-grey labels; the picked tool is #d9d9d9 with dark text, and
    the sliding white hover pill works there too.
  - Panels are padded like the editor's and their titles centered.
  - Header, weather dial, tip and back button sit on the 13 px margins.
- Checked in my own tab: list and garden screenshots. The editor layout measures exactly as before.

## 2026-12-09 — Styling panel as wide as the nav

- The right panel uses `--col-r` (364 design px), so it lines up with the nav above it (1351–1715). The recipes are now
  a three-column grid of squares filling that width, instead of one column of 84 px tiles.
- Measured and screenshotted in my own tab.

## 2026-12-09 — Editor in three columns; Classification drawer only in the middle

- Per the owner's sketch, the editor is three columns:
  - left: tiles, then Plant Form, `--col-l` 378;
  - right: nav, then Styling, `--col-r` = nav width 364;
  - middle: the Classification drawer, hanging from the top edge between the two columns with one 13 px margin to
    each.
- Open, the drawer body is 108 tall and its tab's lower edge lines up with the tiles' bottom (148), so the name stays
  on the panel line (161). Closed, only the tab shows (0–40). Nothing else moves any more: tiles, nav, panels and name
  stay put, and the tip sits under the name.
- Measured in my own tab (design px): left column 13–391, drawer 404–1338, nav 1351–1715, tab 108–148 open and 0–40
  closed, name 161 in both states. Also checked with a screenshot.

## 2026-12-09 — One corner radius

- `--r: 13px` (on `.pl-app`) is now the only corner radius on the player site. It replaces the 6 / 9 / 11 / 12 / 15 /
  18 / 22 / 37 / 999 px values on pills, tiles, panels, buttons, chips, fields, recipes, thumbnails and the hover pill.
  `--ed-r` and the concave shoulder size `--sh` use it too.
- Kept as they are: true circles (arrows, help, dial, color dots), 1–2 px tick and knob lines, and the tab shapes that
  are rounded on one side only by design.
- Checked in my own tab: every visible element on the flower list and in the editor (Petals panel open) measures
  13 px, apart from those exceptions.

## 2026-12-09 — No roots, no shadows in Construct

- Roots are off everywhere: `ROOTS = false` in `plant/layout.ts` means the growing-state root geometry is never built.
  This covers the Builder, Lab, garden and player site. `growRoots` is kept but not drawn. The seed and seed leaves
  stay.
- Construct page (flower list and editor): removed `ContactShadows` and the Canvas `shadows` flag, so the plant casts
  no shadow there. The garden keeps its shadows.
- Checked in my own tab: the flower list and the editor show no shadow under the plant.

## 2026-12-09 — Flat hover replaces the hover light

- The owner didn't want the pointer glow and asked for a flat hover. Following flat UIs (Vercel / Linear tab bars,
  Apple segmented controls):
  - In a group of choices (Parts / Structure grids, option rows, nav pill, chip rows, menu list), one white pill slides
    to the hovered button on the #motion spring, and the label darkens to #333. `useHoverPill` (PlayApp.tsx) adds the
    pill node to the group.
  - A single control (pills, Save, Randomizer, menu, drawer tab, tool tiles, dial, name field) turns white with a
    hairline edge.
- No glow, gloss or shadow. The pointer-glow CSS from the previous entry is removed.
- Checked in my own tab with a real mouse: the pill appears on Leaves and slides to Petals.

## 2026-12-09 — Hover light is back (without the glass)

- The owner liked the old glass hover's light. Hovered controls on the player site now brighten with a soft white
  glow that follows the pointer. There is no gloss band and no shadow, and the old darker-grey hover fill is gone.
- It covers the pills, chips, tool tiles, dial, option buttons, Parts / Structure buttons, Save, Randomizer, nav, menu,
  drawer tab and the Classification thumbnails.
- `useGlassPointer` (PlayApp.tsx) now sets `--mx` / `--my` as percentages of the hovered box, so the glow lands right
  inside the zoomed editor too. Size and strength still come from the #motion page (`--m-spot`, `--m-spot-a`).
- Checked in my own tab: hovering a Parts button draws the glow at the pointer.

## 2026-12-09 — Slider knobs all the same thickness

- Every slider knob on the player site is now a 2 px black line (was 1.5 px, which rendered unevenly when zoomed).
  Hover makes it taller only, never thicker: the shared rule used to make it 2× wider.

## 2026-12-09 — Shape preview pad in the flat look

- `ui/DrawPad.tsx`: inside the player site (`.pl-app`), the shape preview draws a #d9d9d9 silhouette with no
  outline (the owner had the #333 outline removed). The center axis is a solid #a6a6a6 line drawn on top, and the player's strokes are #333. The owner tools keep the
  part color and the dashed axis.

## 2026-12-09 — XYZ tile is a live view gizmo

- New `src/play/AxisTile.tsx`, replacing the Figma arrow SVGs (removed). At rest the tile shows six grey dots, the two
  ends of each axis as the editor camera sees them, and they follow the camera.
- Press and drag on the tile to orbit the camera (azimuth / polar on the OrbitControls). While held, or while
  orbiting the 3D view itself, lines grow from the middle out to the dots and X / Y / Z labels fade in. Everything is
  shaded by depth (nearer is darker). Release and it goes back to dots.
- Z is drawn as the vertical axis (world up), as in the owner's sketch. `ViewBridge` inside the editor's Canvas
  shares the camera and controls with the tile.
- Checked in my own tab: the dots follow the camera, a drag turns the view, and the lines and labels show while held
  and fade on release.

## 2026-12-09 — Classification is a top drawer you can pull up

- Classification is now a drawer across the very top of the editor, edge to edge and above everything. It holds the
  row of 80 px thumbnails, and a "Classification" tab hangs from its lower edge with concave shoulders.
- Clicking the tab pulls the drawer up: only the tab stays at the top, and the rest of the editor slides back up.
  Clicking it again brings the drawer down. While the drawer is open, the tiles, nav, name, panels and tip sit
  `--drawer` (106 px) lower; `--drawer` is an animated `@property`.
- It starts open. Measured both states: open = drawer 0–106, tab 106–146, everything else 106 px lower; closed =
  tab 0–40, everything back at its usual place.

## 2026-12-09 — Section tab titles no longer spread

- The owner asked to drop the letter spreading: tab titles ("Parts", "Structure", "Advanced") are plain centered words again, in dark grey.

## 2026-12-09 — All text medium, never bold

- The owner asked for medium, not bold. Every text on the player site is now weight 500 (`.pl-app *` rule). Only the garden's striped
  title keeps its heavy cut. Measured in the editor: all 177 visible texts are 500.

## 2026-12-09 — One 8 px inner edge in every panel block

- The small gap around the Parts buttons (8 px left, right and top, `--edge`) is now the inner edge of every panel
  block: Parts, Structure, Advanced (slider labels included) and the Styling column. Measured: 8 / 8 / 8.

## 2026-12-09 — Section tabs and choice buttons after the owner's close-up

- A section tab's title spreads its letters evenly across the tab ("P a r t s"); the tab is 62 % of the panel and 36 px tall.
- Parts / Structure buttons and the option buttons in Advanced are semibold, with 12 px corners. The picked one is dark
  grey (#333) on #d9d9d9; the others are light grey (#c4c4c4) and turn dark on hover. This light grey is a deliberate
  exception to the "no grey text" rule, because the reference shows it.

## 2026-12-09 — Tighter Parts / Structure sections

- The owner said the padding was too big. Section tabs are 30 px (were 40), section bodies have 5 px padding (were 13),
  the Parts / Structure buttons have 5 px gaps (were 13) and are 34 px tall.

## 2026-12-08 — Text centered in its block

- The owner asked for the text to be centered (居中). Text in pills, heads, tabs, Parts / Structure buttons, option
  buttons, chips, tool tiles and the Classification title is now centered both ways. The padding stays: 26 px at the sides of pills, heads and tabs,
  13 px for buttons inside panels. Advanced slider labels stay on the left, beside their tracks.

## 2026-12-08 — Text placed in its color block like the reference

- The owner meant how the text sits in its color block. As in the reference, text is now left-aligned and vertically
  centered, inset 26 px (`--inset`) from the block's left edge. This applies to the pills (name, Save, the site's
  pills), panel heads, tabs, the Classification title, the data tile, tips and floating panels.
- Inside panels, buttons sit 13 px (`--half`) in from the panel edge and carry another 13 px of padding. So the text of
  the Parts / Structure buttons, option buttons and Advanced labels lines up with the panel title at 26 px (measured).
- Option buttons keep a 32 px minimum height.

## 2026-12-08 — One text size and the reference's block spacing

- Measured on the owner's reference (a portfolio page): one text size, 40 px blocks, about 13 px between blocks.
- Player site (`play.css`):
  - `--fs: 14px` for every text, the shared editors included (`.pl-app *` rule). Only the title-screen logo and the
    garden's striped title stay bigger.
  - `line-height: 1.25`, `letter-spacing: 0.02em`.
  - Grey text is gone: `--ink-2` and `--ink-3` are now black.
- Editor:
  - `--m` (screen edges and gaps between blocks) goes from 8 px to 13 px. This replaces the earlier 0.5 rem, because
    the owner asked for the reference's spacing.
  - Pills, heads, tabs and Parts / Structure buttons are all `--block: 40px` tall.
  - Classification thumbnails are 80 px, so they fit the 135 px top row.
- Checked in my own tab: every visible text in the editor computes to 14 px and black.

## 2026-12-08 — Classification moved to the top, above the name

- The owner asked for Classification to sit at the top, above the name, not in the left column. It is now a top-center block with the same top and
  height as the corner tiles, ending one margin before the nav. The name pill moved down one margin under it, onto the
  panels' top line. The left column starts with Plant Form again.
- The thumbnail row also scrolls sideways with the mouse wheel.

## 2026-12-08 — Editor: Classification (preset thumbnails) above Plant Form

- New block at the top of the editor's left column, joined to Plant Form by the same 8 px neck. It shows a sideways
  row of 84 px plant thumbnails. Clicking one loads that plant's form and style into the flower being edited; the
  flower's growth state stays.
- Source: `src/play/classification.json` (`[{name, spec}]`). The owner fills it from the Builder: My presets →
  "→ Player classification 设为玩家分类". That button is dev only and posts to `/__classification` (vite.config.ts).
  While the file is empty (now), the list falls back to one preset per plant family (17).
- Thumbnails come from `src/play/Thumbs.tsx`. One hidden 168 px canvas renders the presets one by one, fits the
  camera to each plant's bounds, and keeps each picture as a data URL for the visit. That costs one WebGL context in
  all.
- Checked in my own tab (fronted briefly, because background tabs don't run animation frames): 17 thumbnails rendered;
  picking Lamiaceae loaded the spike plant.

## 2026-12-08 — Player site: English only, no grey notes

- `src/play/*.tsx` strings rewritten in English (Construct row, editor, Garden panels, tips, confirms). New flowers
  are named from the family's English name.
- Shared editors (ui/Panel, MaterialEditors …) keep their bilingual labels for the owner tools. On the player site
  `useEnglishOnly` in PlayApp.tsx strips Chinese from text nodes and from title / placeholder / aria-label as they render.
- Grey small notes are hidden on the player site: hints, `.zh`, slider read-outs, counters, the recipes' "→ part" note.
- Checked in my own background tab: the Construct row, the editor with every part, and every Garden tool show no Chinese and no grey notes.
- Note: flower names the player typed in Chinese would also be stripped.

## 2026-12-08 — Flower editor: one 8 px margin, aligned, scales with the window

- The owner asked for every margin to be 0.5 rem (8 px), with everything aligned. In `play.css` `.ed`, `--m: 8px`
  is used for every screen edge, the gaps between blocks, the panel necks and the grid gaps; inner spacing is a
  multiple of it.
- Alignment:
  - Left edge: the tiles, Plant Form and the timeline.
  - Right edge: the nav, Styling and the timeline.
  - Top line: the tiles, name and nav.
  - Panel tops: both panels share them, one margin under the tiles.
  - Bottom line: both panels and Save, one margin above the timeline's label row.
- The editor UI (`.ed-ui`) is laid out in the design's 1728 × 1117 pixels and CSS-zoomed to the window
  (`useFrameScale` in Construct.tsx), so the proportions hold on any screen. The 3D canvas stays full-window.
- Timeline ticks are now CSS lines (the SVG ticks vanished when zoomed down); `tick-*.svg` removed.

## 2026-12-08 — Flower editor re-proportioned to the owner's second picture

- Measured on the new picture (same 1728 × 1117 frame, scaled 1.146).
- Left panel: sections hang on a 50 px neck. Each tab is ¾ of the panel wide, with 20 px concave shoulders.
- Both Randomizers moved to straddle the bottom edge of their panel.
- Advanced: labels are 16 px and the sliders are spaced like the design.
- Styling: a tall head that narrows into the body, then one column of 84 px recipe squares without names.
  The part's color and material editors follow below the squares, but only when a part is picked.
- Top tiles, name, nav, Save and the timeline are nudged to the picture. The timeline has 23 ticks; its label shows % and the life in days.
- Open: the picture shows Flower / Layers / Size / Spread sliders while "Whole" is picked. Those whole-plant
  sliders don't exist yet; "Whole" shows a hint instead.

## 2026-12-08 — Whole player site in the Figma flat look, editor strictly to the design

- `src/play/play.css`: all glossy pills, gloss bands, light spots and shadows removed. Pills, chips, tool tiles,
  dial, panels, tips, timeline and the shared controls (sliders, option buttons, ghost buttons, color inputs) now use
  #f6f6f6 / #d9d9d9 / black. Sliders everywhere are the design's 10 px grey track with a thin black knob.
- Editor: the Styling column is 164 px as in the frame (recipes 2 per row, option buttons 2 per row). Advanced
  sliders sit beside their labels.
- Checked Construct, Garden and the editor at 1728×1117 in my own tab: no element in `.pl-app` has a box-shadow.
- Left over: `useGlassPointer` in PlayApp still sets `--mx/--my`, which nothing reads now, and the #motion page's
  "光" (spot) sliders no longer affect anything.

## 2026-12-08 — Flower editor follows the owner's Figma (NewlyFormed 482:160)

- `src/play/Construct.tsx` `FlowerEditor` rebuilt to the Figma frame: full-screen white canvas; top-left XYZ axis tile
  and plant data tile (family + sun / water / wind bars from `needsOf`); "Name your Flower" pill; top-right nav pill
  (← Construct, 🌱 Garden, ? tips) + ☰ menu; left "Plant Form" (Randomizer, Parts grid Whole/Leaves/Petals/Stem/
  Huaxin/Hualei, Structure grid, Advanced = the picked part's shape sliders in the design's grey-track style);
  right "Styling" (Randomizer = random recipe, recipes, part color/material); "Save Your Preset"; bottom tick
  timeline (black up to today, % + day label).
- Styles in `src/play/play.css` under "Flower editor" (`.ed-*`). The panel "Union" outline is CSS (tab + concave
  corners) so content can grow; axis arrows, menu lines and ticks are the design's SVGs in `src/play/figma/`.
- Right panel is 280 px instead of the design's 164 px so the color/material editors fit. Sepals ("Hualei") and
  fruit: fruit is not in the Parts grid (design has 6 cells).
- Verified at 1728×1117 in my own tab; tsc + build pass.
- Open: nav pill icons are placeholders (design says "icons of navigation" TBD); the plant data tile is a first pass.

## 2026-12-08 — Aura 光晕 as a Layer Style (plus the screen effect)

**Done:** The owner pointed out that Aura belongs in Layers, not only in the after-effects (they had said so before), and asked to keep the screen effect as well.
- **New material:** `MaterialType` gains `"aura"`, built by `scene/auraMaterial.ts`.
  - Glow body: facing / light → edge → body → core.
  - Patches: liquid noise bent by Melt, leaning to the lit side, above Amount. Flat color bands inside each patch, from palette 2 to 4.
  - Dark strokes along the noise's mid line, then grain.
  - An additive halo shell (like Dream's) so the glow spills past the outline.
- **Wiring:** `partMaterial.ts` builds it, and its halo where the part allows one. The Style choice in `MaterialEditors.tsx` and the Lab's random styles (`labStore` STYLES) include it.
- **Settings:** `MaterialSpec.aura` reuses `AuraSpec`, plus `scale` / `light` (material only). `AuraEditor` has a `surface` mode: Halo instead of Spread, Light and Scale instead of Background.
- **Tuning:** three passes against the reference. Too much pink core → toned down. Patches covering everything → higher threshold. All patches one color → bands inside each patch.

**Checked in a background Lab tab** (A = Aura, B hidden, black tray): red bodies with a halo, sage / beige / lavender patches, dark strokes. No console errors. Build passes.

**Mistake:** while testing I reloaded the owner's own tab while they were using the Builder, which may have lost unsaved Builder changes. From now on I test only in my own background tab.

**Not finished / known issues:**
- The halo shell has a visible outer edge on thin blades.
- Flow needs Animation → Pattern, like the other shader styles.
- Not tried yet on a Builder flower part.

**Next:** Owner tuning; maybe an "Aura" Lab starter (black tray).

## 2026-12-08 — Aura 光晕 screen effect (owner's red-head reference)

**Done:** The owner sent a reference: a red glowing head on black with hard-edged cool patches inside, and asked how to make it in the Lab. Then they asked for it to be built.
- **The effect:** a new screen effect mode, `aura`.
  - `scene/auraFx.ts` (`AuraPass`) does the work. The scene is drawn without its background (`CutoutRenderPass` in `Effects.tsx`), so alpha is the silhouette.
  - A small blur at half size gives a "melted" copy. A big three-round blur at quarter size gives the glow cloud.
  - Paint: glow amount → background / edge / body / core colors. Patches go where the picture is brighter than its surroundings (local contrast), colored by its brightness step from a 4-color palette. Much darker spots become dark strokes. Then vignette and grain.
- **Settings:** `AuraSpec` / `AURA_DEFAULT` in `plant/spec.ts` (`effect.aura`): spread, strength, glow ramp, background, patch palette, amount, dark strokes, levels, melt, opacity, flow, grain.
- **Where it shows:** the Builder's 10 Effect section and the Lab's Screen effect section (`labStore.aura`), both through `ui/AuraEditor.tsx`.
- **Tuning:** the first version painted patches by absolute brightness and covered the Lab's pale specimens almost entirely. Switching to local contrast made it mostly red glow with patch accents, like the reference.

**Checked in the browser:** Lab tray and a Builder flower. Red glow spills past the outline; there are cool patches and dark strokes; no console errors. I set the Builder back to None afterwards. Build passes.

**Not finished / known issues:**
- The player site's canvases don't run screen effects, so Aura isn't on Construct or the garden yet.
- The Builder ground disc and shadow are part of the silhouette; hide the ground for a clean look.
- Lab recipes don't save the screen effect.

**Next:** Owner tuning; maybe an Aura preset button (black background, ground hidden).

## 2026-12-08 — Construct starts with the owner's presets 1, 2, 3

**Done:** The owner asked for their Builder presets "1", "2" and "3" to be the Construct defaults.
- **The flowers:** they now live in `src/play/starters.json` (copied from this browser's `ctc-presets-v1`, no images inside). `playStore.starters()` uses them for a new player and falls back to the old one-per-family flowers if the file is empty.
- **Builder button:** under My presets, a dev-only "→ Player defaults 设为玩家默认花" writes the current saved presets to `starters.json`, so the owner can change the defaults again.
- **Dev save:** the `vite.config.ts` endpoint is now `devSave` with two routes: `/__motion` (numbers only) and `/__starters` (a list of `{name, spec}`).

**Checked in a background tab:** I backed up the owner's `ctc-player-v1`, removed it and reloaded. Construct showed 1 / 2 / 3 with the flowers drawn and no console errors. Then I restored the backup and checked it was byte-identical (菊花, 兰花, 百合花, 菊 4). Build passes.

**Not finished / known issues:**
- Defaults apply only to players with no saved flowers. Anyone (the owner included) who already has a Construct row keeps theirs.
- The flower names are "1", "2", "3", exactly as saved.
- `starters.json` is about 140 KB, bundled into the site.

**Next:** Give the flowers real names if the owner wants; maybe a "reset to defaults" for players.

## 2026-12-08 — #motion page: tune the player buttons' motion live

**Done:** The owner asked how to design UI motion. The answer: Figma for screen flow, Rive for animated assets, and fine-tuning of micro-interactions in the browser. They then asked for a tuning page.
- **CSS variables:** every motion number in `src/play/play.css` is now a `--m-*` variable: spring time, bounce, fade, press time, hover scale for pills / chips / tiles, lift, squish width / height, light spot size / strength, gloss lean. The gloss lean moved from JS pixels to CSS (`--px` from `useGlassPointer`).
- **Saved values:** they live in `src/play/motion.json`. `src/play/motion.ts` applies them on load, for the player site and the motion page.
- **`#motion` page:** `src/motion/MotionPage.tsx` + `motion.css`, a new ModeTabs entry.
  - Left: grouped sliders (a "•" marks changed ones), a spring-curve drawing, and Slow-mo ×1 / ×3 / ×6 (preview only).
  - Buttons: 保存 Save, 恢复 Revert, 复制 Copy JSON.
  - Right: the real player controls (pills, arrows, ?, chips, Random, tool tiles, dial, recipe tiles, slider), live.
- **Saving:** 保存 POSTs to `/__motion`, a dev-only Vite middleware in `vite.config.ts` that accepts only finite numbers and writes `motion.json`. On the live site, saving is off (preview and copy only).
- **New dev dependency:** `@types/node`, referenced only in `vite.config.ts`.

Checked in a background tab: a slider changes the live variable. 保存 wrote the file, Vite reloaded it, and Save went back to disabled. I then put the test value back to 1.04. The player site still gets the values after a reload. Build passes.
**Not finished / known issues:** Only button hover / press is tunable. Screen transitions and panel open / close have no motion yet. Saved values go live only after a commit + push.
**Next:** Add screen and panel transitions (with Motion for React) and expose their numbers on this page.

## 2026-12-08 — Player site: liquid-glass hover on every control

**Done:** The owner said yes to the same liquid-glass hover everywhere. The green hover glow is gone from:
- chips, the tool tiles (Plant/Select/Clean, Species/Scene/Light/Filter) and the weather dial;
- the editor's small buttons (`.ghost`, pattern picker).

These now swell and lift on hover, show a light spot that follows the pointer, and squish when pressed. Recipe tiles swell and lift. Slider knobs grow on hover. `useGlassPointer` in `PlayApp.tsx` covers these controls too. The recipe grid got 6 px padding so swollen tiles aren't clipped.

Green stays only for what is picked (`.on` chips and tools, the dial while open, the selected flower part, the timeline thumb). Checked in a background tab at 1280×800: the dial and tool tiles scale and show the spot, with no green on hover. Build passes.
**Not finished / known issues:** The editor screen's chips and recipe tiles were not hovered in the browser (same rules, not seen).
**Next:** Owner feedback on the feel.

## 2026-12-08 — Player site: liquid-glass hover on the pills

**Done:** The owner asked for no outer glow on hover and a liquid-glass feel instead. Pills, ◀ ▶ arrows and "?" (`src/play/play.css`, "Liquid-glass interaction") now:
- **Hover:** swell slightly (scale 1.04) on a springy curve and lift (bigger shadow). A soft light spot (`::after`) follows the pointer, and the gloss band leans toward it. No green ring.
- **Press:** squish like jelly (wider, flatter), then spring back on release.
- **Pointer tracking:** `useGlassPointer` in `PlayApp.tsx` sets `--mx/--my/--dx` on the hovered button (one document listener).
- **Reduced motion:** scaling is off when the system asks for less motion.
- `.pl-pill.save` now centres with `translate` instead of `transform`, so `scale` can combine with it.

Checked in a background tab: hover scale 1.04, light spot on, no green; type check and build pass.
**Not finished / known issues:** Chips, tool tiles, the weather dial and recipe tiles still use the green glow on hover. There is no real background refraction (the buttons sit on white, so a blur would show nothing).
**Next:** Apply the same interaction to the other controls if the owner likes it.

## 2026-12-08 — Player site: glossy pill rebuilt from the owner's picture

**Done:** The owner sent a picture of a glossy white pill button and asked for an exact CSS copy. `.pl-pill`, the ◀ ▶ arrows and "?" in `src/play/play.css` are now built like the picture:
- **Body:** white, greyer in the middle and brightest at the bottom.
- **Outline:** a hairline grey (0.5 px).
- **Gloss band:** a `::before` layer over the top third, inset 10 % from the ends, round at the top and flat underneath with a faint grey line. It stays under the label (`isolation` + `z-index: -1`).
- **Shadow:** a big soft drop shadow, heaviest below.
- **States:** green glow on hover; pressed sinks 1 px.

The top bar now sits above the 3D view so the pills' shadows aren't cut off.

**Checked:** Compared a 5× test pill with the picture in a background tab, then the real-size Construct screen. No console errors, and `npm run build` passes.

**Next:** Owner feedback. The same pill could be used for the tool tiles and chips if wanted.

## 2026-12-08 — Player site: panel look after the owner's sketches

**Done:** The owner asked to tune the panels' look first. Rewrote `src/play/play.css` as one light design system, scoped to `.pl-app` so the owner tools keep their dark look:
- **Base:** white world, light-grey rounded panels (#f3f3f3, radius 24–30), glossy white pills with a soft drop shadow, black Helvetica, and a green glow for what is picked or hovered.
- **Shared builder controls**, restyled for the light page:
  - sliders: thin grey line with a white knob;
  - option buttons: a grey well with the chosen one as a raised white pill; long lists wrap four per row;
  - colour inputs: pills;
  - folds: thin light rules;
  - pattern picker and draw pad: light.
- **Editor:** small uppercase group titles ("部件 Part", "花瓣 的形状 Shape", "材质配方 Recipes → 花瓣"). Lab recipes are now a 4-column grid of picture tiles (`RecipeTile` in `Construct.tsx`, also used in the garden's Species panel).
- **Garden:**
  - The striped title (monospace cut by thin lines, like the sketch).
  - The weather dial now shows three rings filled by sun, irrigation and wind. Its sliders open to the left of the dial, clear of the right-hand panels.
  - Grey tool tiles, the active one glowing green.
  - The timeline thumb is a glowing green bar.

**Checked in my own browser tab at 1280×800:** the editor (petals selected, Styling scrolled) and the garden (Plant panel, Species panel, weather open). No new console errors, and `npm run build` passes.

**Not finished:**
- The Construct row's flowers look small in a wide window (camera framing).
- Placeholder Scene and Filter panels.
- The inner editors are still the owner's full control set (long).

**Next:** Owner feedback on the look.

## 2026-12-08 — Player site: the title shows on every visit

**Done:** The owner couldn't see the "Cyber Garden" title page. Returning visitors skipped it (the `visited` flag in `playStore.ts`), and the owner had already clicked through once. Now every page load starts on the title; only the tips are skipped on later visits. The browser tab title is now "Cyber Garden" (`index.html`).

**Checked:** In my browser tab with `visited` = true, a reload shows the title. No console errors, and the type check passes.

**Next:** The owner tries the skeleton.

## 2026-12-08 — Player site skeleton: Title → Construct → Botanical Garden

**Done:** The owner answered the last questions and asked for a working skeleton first:
- the garden really goes dark at night;
- growth runs in real time, and the timeline skips it;
- a species edited in the garden can overwrite its flower or be saved as a new one.

Built `src/play/`. It is now the public page (no URL hash); the owner tools moved to `#builder`, `#lab` and `#digital`. Full list in `docs/GARDEN_UX.md` §8.7:
- **Title, then Construct row:** three flowers, ◀ ▶, + new from a species template, delete, a life timeline, and "去种花". On the first visit the row has 3 example flowers.
- **Flower editor:**
  - Hover a part and it glows green; click to select it. Part tabs on the left stay in sync with the 3D picking.
  - Form on the left (architecture, or the part's shape + build). Styling on the right: Lab recipes, then the part's color / material / mix / motion.
  - Name, 🎲, Save, and a life timeline.
- **Botanical Garden:**
  - Top: real date and clock. Corners: XYZ gizmo and a weather dial (sun, irrigation, wind).
  - Tools: Plant / Select (inspector) / Clean.
  - Species panel: edit a planted species, so every plant of it changes, then overwrite or save as new. Light panel. Scene / Filter are placeholders.
  - Real-time sun, dark at night. Real-time growth with a garden-day timeline. The garden is saved in localStorage, and the days away are added on return.
- One-time tips, and "?" to show them again.

**Code changes outside `src/play/`:**
- `Plant.tsx`: `PartPickContext` + glow.
- `Panel.tsx`: exports.
- `gardenStore.ts`: `kindMeta`, `editKind`, select, `removePlant`, `restore`, no plant cap.
- `GardenView.tsx`: click-select, `realSun`, children.
- `ModeTabs.tsx` / `App.tsx`: routing.

**Checked in my own browser tab (port 5174):**
- title → row → timeline (day 33 / 140) → editor → hovered petals glow → clicked petals selected → save;
- garden: sowed 9 daisies, skipped to day 78 (17:51, low evening sun, long shadows), selected one (inspector shows 菊科, 127-day life, 90%), species → Pearl spots changed all 9, overwrite updated the saved flower;
- reload skips the title; `#builder` still works;
- no console errors, and `npm run build` passes.

I cleared the test save afterwards.

**Not finished / known issues:**
- No performance work.
- The glow doesn't follow wind sway.
- The title is not over a live garden yet.
- Tips are dismissed by hand.
- The sun model ignores season.
- Not built yet: Scene, Filter, photo, share, move / rotate, seed thumbnails.
- The editor borrows the builder store.
- The player garden shares its store with `#digital`.

**Next:** The owner tries the skeleton and says what to deepen first. Likely: the look of the panels, performance (instancing per species), and Scene / Filter.

## 2026-12-08 — Garden UX: owner's answers recorded

**Done:** Recorded the owner's answers in `docs/GARDEN_UX.md` §8.5:
- **Species panel:** the right-hand panel edits a species already planted, and all its plants update.
- **No limits** on constructed flowers or garden plants.
- **Clean** is the erase brush.
- **Real date:** the clock shows the real date and time, and the sun follows the real time.
- **Intro:** the owner left it to me. I chose the title over a live garden, then learn-by-doing tips.

Also updated `DECISIONS.md` and the Player flow in `GAME_DESIGN.md`. Docs only.

**Not finished / risks:** "No limit" needs performance work, since the cap is 40 today. New open questions are in §8.6:
- The garden at night.
- Sped-up garden time or real time for growth.
- Whether a species edit syncs back to the Construct flower.

**Next:** The owner answers §8.6. Then measure how many garden plants run smoothly today, and start building the Construct editor.

## 2026-12-08 — Garden UX: owner's sketches reviewed

**Done:** The owner shared six sketches: title, intro, Construct row, flower editor and Botanical Garden (two states). They also said players never see the Builder or the Lab.
- Recorded the sketches and my suggestions in `docs/GARDEN_UX.md` §8.
- **Suggestions:**
  - Title over a live 3D garden, with an intro of learn-by-doing tips.
  - Construct: a "+ new" slot that starts from a species template, a "go plant" button, a plant cap, and part tabs next to the hover-picking.
  - Styling uses Lab recipe thumbnails.
  - The clock drives play / pause and maybe the sun.
  - Global Control becomes a weather dial.
  - Scene = world / ground, Light = soft / cinema + time, Filter = Dream / Mono / Glitch.
  - The "global" Species / Color / Materials panel becomes the Select inspector, so it doesn't overwrite every plant.
  - Clean = the erase brush.
- **Decision:** `DECISIONS.md` (player flow; Builder and Lab are owner-only).
- **Game design:** new "Player flow" section in `GAME_DESIGN.md`.

Docs only, no code.

**Next:** The owner answers `GARDEN_UX.md` §8.4. Then build: Construct editor (part glow + Form / Styling), Construct row, Botanical Garden layout, then Title / Intro.

## 2026-12-08 — Airbrush: no strokes by default

**Done:** the owner asked to drop the strokes. Airbrush now starts with 0 contour lines (`AIRBRUSH_DEFAULT.lines`
= []); the Lines slider still adds them, picking colors from `AIRBRUSH_LINE_COLORS`; Line width / Gap only show when
there are lines. Checked "Airbrush red frame" in the Lab: plain chrome, no outline, no console errors.
**Next:** owner feedback on the chrome.

---

## 2026-12-08 — Airbrush chrome metal

**Done:** the owner wanted the metal feel of the poster. Airbrush now mirrors a painted world like airbrushed chrome:
sky darkening upward, a bright wobbly horizon line, a dark band and ground below, a hot glint, still shaded by the
light. New slider Metal 金属 (`look.metal`, default 0.85; 0 = the old soft spray). Checked both Lab starters on
the black tray: reads as chrome, no console errors.
**Not finished / known issues:** not checked on a whole flower in the Garden.
**Next:** owner feedback; maybe star-shaped glints and a colored sky option.

---

## 2026-12-08 — Airbrush 喷枪 drawn look

**Done:** from the owner's airbrush poster. New Material Style "Airbrush 喷枪" (`look.ts` mode 8): soft spray shading
from Dark through the part color to Light with fine grain, a glow at the edges, and up to 4 colored contour lines
running parallel to the outline (Lines, per-line colors, Line width, Gap, Glow in `AirbrushControls`). Lab starters
"Airbrush grey 喷枪灰" and "Airbrush red frame 喷枪红框" on a black tray.

Checked in the Lab: compiles with no console errors, lines follow the outline of each specimen.
**Not finished / known issues:** not tuned on a whole flower in the Garden yet; the lines are thin on small parts.
**Next:** owner feedback on the look; maybe darker default shading to match the poster.

---

## 2026-12-08 — Dying leaves: patchy yellow, spots, holes, bitten edges

**Done:** worked from the owner's reference of a dying leaf. New `scene/leafDecay.ts` on leaf blades replaces the plain
straw → brown wither (wither.ts skips its color change when `LD_DECAY` is defined). Per copy, growing with aWither:
- yellow spreads in from the margins and tip, and green blotches hold out longest;
- small dark brown spots appear;
- holes are eaten through and the edge gets bitten (smooth blades), each with a thin brown rim;
- it only turns brown all over at the very end.

Every leaf is different and some are hardly eaten. The holes also show in the shadow (the posed depth material).
New slider Leaves → "Eaten when dying 枯死时虫洞" (`leaves.shape.damage`, default 0.7).

Checked in the browser on a rosette of big leaves with a custom timing, stepping through the decline: yellowing in
patches, then spots, holes, bites and brown. No console errors with natural / pearl / dream / halftone leaves.

**Not finished / known issues:**
- The yellow reads a bit paler than the reference under our lighting.
- The brown streak along the midrib (in the reference) isn't done.
- Dream / Glitch leaves keep their own look.

**Next:** waiting on the owner.

## 2026-12-08 — Leaf poses: leaves arch, curl, fold, twist and wave, each one different

**Done:** built the plan from `docs/LEAF_POSE_RESEARCH.md`.
- `plant/leafPose.ts`: the `LeafPose` fields (arch, droop, tip, side, fold, twist, roll, wave, waves, asym, vary),
  9 presets, a pose per family (`CLASS_LEAF_POSE`, all 17) and `leafPoseOf`.
- `scene/leafPose.ts`: a vertex-shader pose for leaf copies.
  - Cross-section: edges roll and wave, then each half folds.
  - The midrib is walked in 12 steps (arch, droop, tip curl, side bend), so leaf length is kept.
  - Then a twist about the midrib. Normals turn with the frame.
  - Each copy is varied by a seed (its instance index). Drying adds droop, fold and a tip curl.
  - Leaf shadows use a posed depth material.
- Shader order: unfold → pose → wither → animation.
- The flat blade replaces the old fixed −0.3 droop. Leaves have 48 rows.
- Panel: Leaves → "Pose 叶子姿态" with Auto (family), presets and sliders. It is also in the Digital Garden's Advanced
  settings. `spec.leaves.shape.pose` missing = auto.
- Checked in the browser on a rosette with big leaves, close up: flat vs auto, hook, twisted, folded, crescent and
  wavy all read clearly. Leaves differ from each other. No console errors. Type check and build pass.

**Not finished / known issues:**
- Leaves drawn with Dream / Glitch / drawn looks (non-standard materials) stay flat.
- Pieces / Fused leaves are posed as a whole.
- Petiole curve and leaf damage (holes, ragged edges) are not done.
- The family poses are estimates.

**Next:** waiting on the owner.

## 2026-12-08 — Research: natural leaf poses

**Done:** looked at the owner's two leaf reference sheets and wrote `docs/LEAF_POSE_RESEARCH.md`.
- The poses come down to seven moves: arch, tip curl, fold, twist, side bend, edge roll / wave, and asymmetry.
  Every leaf is posed differently.
- Why our leaves look straight: the bend is a shear (`y = κ·v²`) with one fixed droop, there is no fold, twist,
  side bend or wave, and all leaves share one pose.
- Compared with SpeedTree (fold / curl / twist + per-side variance), PlantGeom.jl, maize leaf models, Disney's
  midrib + cross-section, and the physics of drying leaves.
- Proposal: a per-instance pose in the vertex shader (cross-section → 12-step midrib curve → twist) with a seed per
  leaf for variation, pose presets and sliders, family defaults, and wither adding curl.

**Not finished / known issues:** research only, nothing built.
**Next:** waiting on the owner to approve the plan (§6 steps).

## 2026-12-08 — Garden UX doc: users, screens, workflows

**Done:** The owner is about to build the real Garden UI and asked for user architecture and workflows. Wrote `docs/GARDEN_UX.md` (in Chinese), based on the current code and docs:
- Three users: player, creator, owner. The current UI is built mostly for the owner.
- Information architecture, today vs proposed. Proposed: the Garden is the home screen, and the Builder becomes a "Seed Studio" for editing one seed. The Lab is that studio's material drawer. All three share one current seed.
- Seven workflows, each "today vs proposed": first visit, tend, arrange, make a seed, Lab material, save / share, owner preset → built-in seed.
- 17 problems in the current UI. Examples: the tab names are swapped (the "Garden" tab is the Builder), the three pages don't connect, nothing is saved, plants can't be selected.
- Proposed layouts (Garden with floating panels, seed bag, timeline; Seed Studio with a part list) and a 7-step build order.
- 10 open questions for the owner.

Added the doc to the table in `AGENTS.md`. No code changed. No decision was made yet, so `DECISIONS.md` is unchanged.

**Next:** The owner answers the open questions in §7 of `GARDEN_UX.md`. Then record the answers in `DECISIONS.md` and `GAME_DESIGN.md`, and start build step 1 (names and home screen).

## 2026-12-08 — Input 输入: styles can draw with a mask texture

**Done:** Built step 1 of `docs/MASK_AS_INPUT_RESEARCH.md`, following the owner's idea: each style's settings get an **Input 输入 · texture 纹理** fold.
- **Picking the texture:** Texture is the same picker as Mask, with Scale, TSL sliders, Map and Flow, plus Along and Up.
- **Use as 用作:**
  - **Color 颜色** picks the color on the layer's Color ramp before lighting, so Natural shades it, Pearl paints it and the drawn looks print it.
  - **Tone 明暗** becomes the heat value on Heat, and the brightness the drawn looks read (halftone dot size, dither level, toon bands); on other styles it lightens or darkens the result.
  - **Lines 等高线** draws contour lines in a chosen color.
  - **Glow 发光** adds light colored by the ramp.
- **Controls:** Amount and Invert.
- **Where it works:** On every style and on both layers. The mask is unchanged.

**Code:**
- `mix.ts`: the texture part is now `textureGlsl` / `textureSetup` with a name prefix; the mask behaves as before.
- `scene/texInput.ts` (new).
- `MaterialSpec.input` / `TEX_INPUT_DEFAULT`.
- `TexInputControls` in `MaterialEditors.tsx`.
- `tickMaterials` advances `texInTime`.
- Six Lab starters, "In · …": Heat clouds, Halftone noise, Zebra color, Contours, Toon spots, Glow veins.

**Checked in my own Lab tab:**
- All six starters render with no console errors.
- The Pearl spots mask still cuts as before.
- The Input panel shows.
- `npm run build` passes.

**Not finished:** Warp 扭曲 and Delay 动画延迟 from the research. Per-style "main input" for Dream, Frost, Glitch and Hydra (Tone only darkens them). Random does not pick an Input yet.

**Next:** The owner looks at the six starters and says which to keep or tune. Pearl motion is still waiting.

## 2026-12-08 — Research: mask textures as an input

**Done:** The owner wants the Lab's mask textures to become an input for the styles, with the mask itself unchanged. Wrote `docs/MASK_AS_INPUT_RESEARCH.md`:
- How Blender, TouchDesigner, Substance and synth mod matrices use a texture as a per-pixel number (8 patterns).
- A per-style table of what the texture could drive.
- A proposed **Input 输入** block (Source / Use as / Amount / Range / Invert) and a 3-step build order.

No code changed.

**Next:** The owner picks what to build first. Pearl motion tuning is still waiting.

## 2026-12-08 — Natural motion redone to the owner's picks

**Done:** The owner said the suggested motions were not what they wanted, and we are now tuning them one style at a time. For **Natural** they picked four motions, built in the new `scene/naturalMotion.ts` (runs only when Motion = Pattern 图案流动):
- **Breathing gloss 呼吸光泽**: roughness eases down to 35 % and back, about every 6 s.
- **Color flow 颜色流动**: the part's own color ramp slides along its length, root → tip, re-computed in the vertex shader. Parts without a ramp get a soft light/dark band that travels instead.
- **Light sweep 光扫过**: a bright band with a slightly noisy edge sweeps from one end to the other and loops.
- **Ripple 表面起伏**: small vertex waves travel over the surface, with a matching normal bump so the shading follows.

Removed the earlier Natural suggestions: the dew drip / glint in `wear.ts` and the forced pattern drift (`surfaceFlow`). Wear is static again.

**Checked in my own Lab tab:** Natural + Motion Pattern, color by Along. The bands move and the shapes ripple between screenshots, with no console errors. `npm run build` passes.

**Next:** #2 Pearl. Ask the owner how it should move, then Dream, Glitch, Hydra, Frost, Heat, Halftone, Dither, Paint, Ink, Toon, Pixel, PS1.

## 2026-12-08 — Every style moves (Animation → Pattern 图案流动)

**Done:** The owner asked for every Lab material and style to move, using my suggested motions. **Pattern 图案流动** is now offered for every style. One pattern clock per material (`patternTime` in `shaderPatch.ts`) is set by `tickMaterials`, and it is 0 unless the motion is Pattern.

| Style | Motion | Where |
|---|---|---|
| Natural | (replaced, see the entry above) | `naturalMotion.ts` |
| Pearl | Painted light turns round the ball (matcap lookup rotated) | `partMaterial.ts` (`turnMatcap`) |
| Frost | Grain flickers; flecks slide along; stripes scroll round | `frostMaterial.ts` |
| Halftone | Dots breathe in rings from the screen centre; grids turn slowly | `look.ts` |
| Dither | Bayer pattern re-rolls 12× a second | `look.ts` |
| Paint | Brush noise and streaks drift | `look.ts` |
| Ink | Boiling outline (re-drawn 8× a second) | `look.ts` |
| Toon | A light wave sweeps the band edges | `look.ts` |
| Pixel | Pixel size swells and shrinks | `look.ts` |
| PS1 | Vertices jitter between grid cells 15× a second | `look.ts` |

Dream, Glitch, Hydra and Heat already moved and are unchanged.

**Checked in my own Lab tab:**
- All 14 styles compile, with no console errors.
- Measured frame-to-frame change with Motion None vs Pattern:

  | Style | None | Pattern |
  |---|---|---|
  | Halftone | 1.8 | 8.8 |
  | PS1 | 1.6 | 4.7 |
  | Pearl | 0.8 | 2.9 |
  | Pixel | 3.2 | 4.7 |

- Ink and Natural were too subtle, so the boil and the dew drip / glint were made stronger. Not re-measured after that.

**Not finished / known issues:**
- Natural with Metal or Glass and no Pattern has no Wear, so Pattern motion does nothing there.
- The screen effect Mono is still still.

## 2026-12-08 — Heat 热感 material (Heatfield look) + Photo heat in the Heatfield artifact

**Done:**
- **Heatfield artifact** (the owner's claude.ai tool):
  - New **Looks → Photo heat**: the field is the photo's own tones (Field → "From photo tones"). A new **Rings** slider crowds the bands into thin contour lines where tones change fast. New **Solarize** palette, taken from the owner's solarized photo.
  - The new shader code compiles in a local check. The page itself was not opened: it needs a claude.ai sign-in.
- **New Style Heat 热感** (`scene/heatMaterial.ts`), the same idea on the flower:
  - Heat = how much the part faces you (Light mixes in the key light), bent by liquid fBm warp and ripple.
  - It is read through a looping palette in Bands, with Rings, a Core 过曝 color for the hottest part, and Grain.
  - Palettes: Solarize, Thermal, Solar, Acid (256×1 textures, cached).
  - Animation → Pattern drifts the warp and cycles the palette.
- **Lab starters** (black tray): Heat solarize 热感曝光, Heat thermal 热像仪.
- Checked in my own Lab tab:
  - The first build failed because NOISE needs HASH; fixed.
  - The first look was too noisy, so I made the bands smoother and the white core smaller.

**Not finished / known issues:**
- The heat comes from facing and light, not from the part's Color.
- Looks best on black.

## 2026-12-08 — Frosted Dream 磨砂梦幻 material

**Done:** a new Style, **Frost 磨砂梦幻** (`scene/frostMaterial.ts`), after the owner's reference of four grainy glowing tubes.
- **Unlit gradient:** the part's Color ramp is drawn as a soft unlit gradient, like Dream. Color By → Along gives the tube look.
- **Grain 颗粒** (with Grain Size): screen-pixel grain that dithers where each pixel reads the ramp, so bands become airbrush stipple. It uses a sine-free hash; the sin-based `hash21` showed a cross-hatch.
- **Edge Glow 边缘化开** + Edge Color: edges fade, grainy, into a light color. **See-through Edge** is optional.
- **Flow:** soft wobble, moved by Animation → Pattern.
- **Second Layer 第二层:**
  - Flecks 碎点 (terrazzo chips from thresholded noise) or Stripes 斜条纹 (wrap round parts, Lean 倾斜).
  - Only between From and To along the length, with a grainy Fade.
- **Lab starters** (one per tube in the reference), on a white tray:
  - Frost pink teal 粉青磨砂
  - Frost flecks blue 碎点蓝
  - Frost sunset 日落橙
  - Frost stripes 条纹磨砂

  Recipes can now carry a `background`.
- Checked all 4 starters in my own Lab tab; the console has no errors.

**Not finished / known issues:**
- The grain is fixed to the screen, not the surface: it stays put while the plant turns, like a print. Surface grain would shimmer on small parts.
- The look needs a light background. On the dark tray the edges glow white.
- Not checked on a whole flower in the Garden (same pipeline as Hydra / Dream).

## 2026-12-08 — Stronger environment light 环境光

**Done:** The owner asked for stronger environment light.
- **Soft light, room environment** (`ENV_SOFT` in `scene/SceneLights.tsx`): 0.15 → 0.55. It is used in:
  - the Garden builder
  - the Lab
  - the Digital Garden, which had none before and now scales it with the Sun (0.5–1×)
- **Cinema** keeps a little more room light: 0.01–0.12 → 0.04–0.3 by Darkness.
- **Metal and glass reflection boost:** 1 + 5× → 1 + 1.5×, since the room is brighter now.
- `SoftEnvironment` no longer rebuilds its environment map when only the intensity changes.
- **Checked in my own tab:**
  - The Garden flower's shadow side is lighter and softer.
  - The Lab default and hammered metal (now bright silver) look right.
  - The Digital Garden loads with no console errors.

**Then (same day):** an **Environment 环境光** slider, 0–2×, default 1× = the values above, in Soft and Cinema. It appears in three places:
- Garden builder: Scene → Light (`scene.lightEnv`, saved with the flower).
- Lab: View 预览 (`labStore.env`).
- Digital Garden: Light (`light.env`, not saved, like the rest of its light).

Checked in the Lab: 0× looks darker and richer, 2× looks washed out. The Garden slider shows, and the console has no errors.

## 2026-12-08 — Metal & Glass, Hammered pattern, Blender-example Lab starters

**Done:** follows up `docs/BLENDER_SHADERS_RESEARCH.md`.
- **Natural → Surface 质感** has new sliders, all optional in the spec, so older flowers still load:
  - Roughness 粗糙度 (missing = the part's own).
  - Metal 金属.
  - Glass 玻璃: transmission, with IOR 折射率 and Dispersion 色散. It uses `MeshPhysicalMaterial`, with thickness set by part size.
- Metal and glass parts get a reflection boost (`boostReflections` in `partMaterial.ts`). Wear is skipped on them.
- **Pattern Hammered 锤纹**:
  - Smooth Voronoi F1 (`sfSmoothF1` in `glsl.ts`) ^ 2.5, the same chain as Blender's Voronoi Smooth F1 → Power → Bump.
  - With Amount 0 and Bump on, it is relief only, with no color.
- **Lab starters:**
  - Glossy 光滑球
  - Hammered metal 锤纹金属
  - Glass 玻璃
  - Wavy glass 波纹玻璃 (Noise as bump only)
- The Lab view now has the Garden's soft room environment, so metal and glass reflect something. Plain materials in the Lab are a little brighter.
- Checked in my own tab:
  - Hammered metal looks like the Blender ball.
  - Glass shows a light background through it and reflections on the dark tray.
  - The Garden default flower is unchanged, and the console has no errors.

**Not finished / known issues:**
- Glass on the dark Lab tray looks dark: it shows what is behind it. It looks best on light backgrounds or over a ground.
- Glass costs an extra scene render (three's transmission pass): watch this with many glass plants in the Digital Garden.
- There is no reflective floor yet, so the glossy ball has no floor reflection.
- Dispersion units differ from Blender's, so it is tuned by eye.

**Next:** a reflective floor (drei `MeshReflectorMaterial`) if wanted; Lab background presets for glass.

## 2026-12-08 — Research: Blender shaders in three.js

**Done:** wrote `docs/BLENDER_SHADERS_RESEARCH.md` (research only, no code).
- There is no direct way to move a Blender shader. glTF export drops procedural nodes (Noise, Voronoi, Bump). Baking to textures gives a fixed copy. MaterialX support is partial on both the Blender and three.js sides.
- Recommended: rebuild each node in our GLSL patch system. Most nodes already have a match (Noise, cells, ramp, bump, Mix). three r187 also has `MeshPhysicalMaterial` transmission, ior and dispersion.
- The doc covers how to make each of the owner's 4 examples.

**Not finished / known issues:** Natural has no Metal or Glass control yet, and there is no Smooth-cells pattern.
**Next (if the owner wants):** add Metal 金属 and Glass 玻璃 to Natural, plus a Smooth cells pattern and Lab starters (hammered metal, glass, wavy glass).

## 2026-12-08 — Simple default, family-safe Randomize, Lab send/random to all parts

**Done:**
- **Simple default (owner's pick):** the Garden builder starts with just the flower on white. `DEFAULT_SPEC.scene` is world white, ground off, Photo Look off, background #ffffff. Ground, grass, Photo Look and Cinema are still in Scene. Family presets inherit this.
- **Randomize 随机形态 · <family>** (Plant Type section, `src/plant/randomize.ts`):
  - Starts from the current family's preset and jitters every number in every part's shape: sizes and counts ±35%, angles in degrees, bend and curvature by ± amounts, random lean direction, plus the flower count.
  - The family's kind-of-shape choices stay (leaf shape, arrangement, center type, architecture). A 0 stays 0, so a cactus keeps no leaves.
  - `classify()` must still put the result in the same family. If not, it retries with less jitter, and after 40 misses it uses the preset shapes.
  - Colors, materials, scene and growth are kept.
  - The family is read at click time; reading it from the last render produced the wrong family on a fast click.
- **Lab 实验室, footer:**
  - "Send to all parts 用到所有部位": the experiment goes onto every part at once.
  - "🎲 Random all parts 所有部位随机": each part gets its own random A style and colors (Natural often with a random Pattern), and a random layer B and mask (B on 60%).
  - One Undo for either: `LastSent` now keeps every changed part.
  - Send now copies layer B as it is: off stays off. It used to switch B on.
- Checked in the browser:
  - 8 randomizes in each of 仙人掌科, 菊科, 禾本科, 兰科 and 棕榈科 stayed in their family. 4 cacti and 4 菊科 plants were checked by eye.
  - Default, Send to all and Random all were viewed in the Garden. Undo clears.
  - No console errors. Build passes.

**Not finished / known issues:**
- Randomize changes shape only, not colors.
- Random all parts can pick clashing palettes per part. It uses the same random pool as the Lab's 🎲.

## 2026-12-08 — Wear 自然痕迹: "stage 2" materials on every default flower

**Done:** the owner asked for the video's stage 2 on every flower's default state, meaning parts with no material or texture added.
- New `src/scene/wear.ts`, applied in `partMaterial.ts` to Natural parts with no Pattern and no Image.
  - That covers the Garden builder, the Lab and the Digital Garden.
  - It replaces one flat color and one fixed roughness with procedural marks.
  - One value drives color, roughness and relief (a derivative bump, no extra vertices) together:
    - Cells: fine grain everywhere, tiny relief, uneven shine.
    - Blemishes: sparse brown, matte, sunken spots with a darker rim.
    - Dry: on blades, tips and edges turn tan, matte and crinkled behind a ragged front.
    - Dew: a few wet patches, darker and much glossier.
    - Fibres: streaks along round parts.
- Marks are in the part's rest space plus a per-copy offset, so every leaf differs and the marks stick through animation.
- It runs after part color and the leaf/petal looks (hooked after `<metalnessmap_fragment>`).
- Metalness stays 0: plants have no bare metal.
- `MaterialSpec.wear?` (0–1; missing = `WEAR_DEFAULT` 0.6), so every existing flower gets it.
- Slider "Wear 自然痕迹" in Surface 质感; it shows only for plain Natural.
- Checked in the browser:
  - In the Lab, 0% vs 60%: flat plastic vs dried edges, spots, relief and fibres.
  - The default Garden rose now has cream-tan petal edges and textured leaves.
  - No console errors. Build passes.

**Not finished / known issues:**
- Wear is off as soon as a Pattern or Image is added (the owner's scope: default state only).
- Drawn looks (halftone…) don't get it.
- Mark sizes are relative to the part's length, so very small parts get very fine marks.
- Needs the owner's eye on the amounts (spots vs dry edges).

## 2026-12-08 — Cinema light in the Digital Garden too

**Done:** the owner couldn't see Cinema in the Digital Garden. It has its own view (`garden/GardenView.tsx`) with its
own white-world lights, so the builder's Scene setting never reached it.
- Moved the lights to `scene/SceneLights.tsx`: `SoftEnvironment`, `SceneLights` (the builder) and `CinemaLights` (with a `sun` scale and a shadow `extent`).
- Digital Garden → Environment 全局环境 gets its own "Light 光影" choice, Soft / Cinema, with Darkness and Warm/cool sliders (`useGarden().light`).
- With Cinema:
  - Sun 阳光 still scales the key light.
  - Floor shadows are darker.
  - When every sown kind is Natural / Pearl, it also runs PhotoPost (AO, vignette, grain) with no depth of field and no haze.
- New PhotoPost option `keepWhite`: after tone mapping, white stays white. Without it, ACES turned the invisible white floor grey and showed the disc edge.
- Checked in the browser: sowed 10 plants and compared Soft vs Cinema. Cinema shows long side shadows, darker plants with a lit side, and a slight vignette; the background stays white. Build passes.

**Not finished / known issues:**
- The Digital Garden light is not saved (the garden itself is not saved either).
- It is separate from the builder's Scene → Light.
- I only looked at young plants.

## 2026-12-08 — Garden Light 光影: Cinema 电影光 ("stage 3" of the VibeCoding video)

**Done:** the owner shared a Xiaohongshu video on why AI-made 3D looks fake. In it, stage 2 changes only materials
and stage 3 changes only light and shadow, with the same model. Stage 3 is now in the Garden as Scene → Light 光影.
- **Soft 柔光:** the old lights, and still the default. Saves without `scene.light` keep it.
- **Cinema 电影光:**
  1. The fill-everything light is cut: hemisphere 0.45 → 0.02–0.3, environment 0.15 → 0.01–0.12.
  2. The lighting gets a direction and a temperature: a lower warm key from the side (longer shadows), a cool fill from the other side, and a warm rim from behind.
  3. With Photo Look on: harder ambient occlusion in crevices, a stronger vignette, more film grain, and a darker blurred garden behind. ACES tone mapping was already there.
- Sliders: Darkness 暗部 (`scene.lightDark`) and Warm / cool 冷暖对比 (`scene.lightWarm`).
- Files: `SceneLights` in `scene/Viewport.tsx`, a `cinema` prop on `PhotoPost.tsx`, Scene controls in `ui/Panel.tsx`, `SceneSpec` in `plant/spec.ts`.
- Checked in the browser: the default flower in Soft vs Cinema, side by side. Cinema has one lit side, warm light, long shadows and dark soil. No console errors. Build passes.

**Not finished / known issues:**
- The video's "real-time reflections on wet ground" is not done; we have no wet ground, and it would need screen-space reflections.
- Pearl / Dream / Glitch / Hydra light themselves, so Cinema does not change them.
- The AO / vignette / grain part only runs with Photo Look on, which needs all parts Natural / Pearl.
- Stage 2 (procedural roughness / normal maps that change color, bump and shine together) is only partly there: Pattern bump and Natural roughness.

**Next:** owner compares Soft vs Cinema on their flowers. Maybe make Cinema the default. Maybe a stage-2 "wear" map
on Natural, where one mark changes color, roughness and bump at once.

## 2026-12-08 — Hydra 故障纹理: the glitch texture as a material on the flower

**Done:** the owner pointed out that every material and texture belongs on the flower itself, not in a post effect.
The screen effect stays, but the work now goes into the Lab material.
- New material style "Hydra 故障纹理" (`MaterialType "hydra"`, `MaterialSpec.hydra?: GlitchFxSpec`, `src/scene/hydraMaterial.ts`):
  - It is the same Hydra-style chain, drawn in the part's own surface coordinates (across × along), so rows run base → tip and round parts wrap without a seam.
  - Light and shade can be mixed in as the "Light" source.
  - It moves only with Motion → Pattern: flow, plus the rows jump `fps` times a second.
- Default (`HYDRA_MATERIAL_DEFAULT`) follows the texture the owner sent: warped noise with a slight diagonal lean, 3 flat colors (#dcdcdc / #78e6b0 / #6650d0), 9 rows that slide sideways, pixel-sharp edges.
- `HYDRA_PRESETS`: the owner's texture first, then the 6 reference palettes on the same surface structure.
- `GlitchFxEditor` has a `surface` mode: no trails, its own presets and Reset, labels and hints for a material.
- It is the editor shown for Style → Hydra in Material editors, so it is in Lab layers A/B and in every Garden part.
- Lab:
  - New starter "Hydra mint 故障纹理", with B off. Starters may now leave B off; tiles show "A + B" only when B is on.
  - Random styles include Hydra.
  - Motion → Pattern is offered for Hydra (also in the Garden).
- Checked in the browser:
  - The starter shows the mint/indigo texture on all four specimens.
  - The Hot pink and Grey blue looks work.
  - The editor shows 6 looks and 7 stages.
  - No console errors. Build passes.

**Not finished / known issues:**
- The Color By controls still show for Hydra but do nothing; it uses its own palette.
- Fine stripes can moiré on small parts.
- Light and shade are a simple built-in light, not the scene lights.

**Next:** owner tunes it on a real flower (Send to petals / leaves); maybe hide Color By for Hydra; maybe use the
part's Color ramp as the palette.

## 2026-12-08 — Glitch 故障画面 screen effect (Hydra-style, our own code)

**Done:** built option B from `docs/GLITCH_RESEARCH.md` §6 so the owner can make their own glitch textures.
- `src/scene/glitchFx.ts`: one shader pass, a fixed Hydra-style chain written from scratch:
  - Coordinate ops: warp → repeat → cut into rectangles and shift some → thin bands step sideways → drag (wide flat cells = horizontal bars) → macroblocks.
  - Source: the 3D picture and/or generated noise / bands / cells.
  - Color: contrast → invert → Bayer dither → posterize → 2–6 color palette → 1 px stripes on chosen levels → grain.
  - Feedback trails from the last frame (ping-pong targets), and random layouts that jump N times a second.
  - `GlitchFxPass` (three.js Pass) plus six presets after the six references.
- `EffectSpec.mode` gains `"glitch"` with `effect.glitch: GlitchFxSpec` (`GLITCH_FX_DEFAULT` in `plant/spec.ts`); `scene/Effects.tsx` runs it.
- `src/ui/GlitchFxEditor.tsx`: the editor, laid out as the chain runs.
  - Looks (6 presets), then the stages 1 Source, 2 Cut, 3 Drag, 4 Blocks, 5 Color (+/− color, Flip), 6 Texture, 7 Time.
  - Core sliders are open; the rest sit in More folds. "New layout" (new seed) and Reset.
- Garden: Effect gets "Glitch 故障画面" with the same editor.
- Lab: the screen effect moved out of the View overlay into a new panel section, "◧ Screen effect 画面效果" (None / Mono / Glitch).
  - Save PNG 存为图片: downloads the whole tray picture.
  - Use on A / Use on B: the tray picture becomes that layer's Image color (128 px PNG). The effect then turns off so you see it, and Send can carry it to a flower part.
  - `captureLab` takes an image type, and there is a new `downloadLab`.
- Checked in the browser:
  - All six presets render full-frame and look different from each other.
  - "Use on A" puts the glitch picture on the specimens.
  - The Garden option shows the editor.
  - No console errors. `npm run build` passes.

**Not finished / known issues:**
- Presets were matched by eye, not measured against the images.
- The Lab's glitch settings are not saved in recipes and are lost on reload. To keep a look: Save PNG, Use on A/B, or Garden (part of the flower spec).
- Use on A/B captures the center square of the tray, so it includes the 3D specimens unless Source mix is 100%.
- Image color only shows on Natural / Pearl.

**Next:** owner tries it and says which looks need tuning; maybe save glitch "looks" like recipes; maybe a
"pattern only" capture that skips the specimens.

## 2026-12-08 — Glitch research: the references were made with Hydra

**Done:** the owner said the 6 references were made with Hydra. Added section 6 to `docs/GLITCH_RESEARCH.md`:
each recipe step mapped to Hydra functions (noise / osc / modulate, pixelate(fewX, manyY) for horizontal bars,
modulateScrollX for band steps, modulatePixelate for blocks, posterize + layer/mask palette, high-frequency osc
for 1 px lines, src(o0) feedback), a Hydra sketch for a ref-1-like look, and two ways in: A = run hydra-synth on
our canvas (exact, but likely AGPL-3.0 + a second canvas) or B = our own Hydra-style ops in `Effects.tsx`
(recommended). Plan changed: feedback moves up to step 2. No code changed.

**Not finished / known issues:** hydra-synth's license is inferred from its wrappers/forks; check its LICENSE.
The Hydra sketch in the doc is a guess, not tested.
**Next:** ask the owner for the Hydra code of the references and A vs B.

## 2026-12-08 — Glitch research (proposal only)

**Done:** the owner shared 6 glitch reference images and asked how they are made, what they share, and how to
build our own glitch shader. Wrote `docs/GLITCH_RESEARCH.md`: per-image palette and features, the common recipe
(soft source → big rectangle displacement → horizontal drag → macroblocks → posterize + gradient map to 3–5 colors
with the accent between levels → 1 px vertical stripes → dither / grain; no RGB split), why our Glitch material
can't do the first half (needs other pixels → screen effect), a design for a "Glitch 故障画面" screen effect in
`Effects.tsx` (two passes, stepped time, presets per reference), and a 5-step plan with sources. No code changed.

**Not finished / known issues:** nothing built. The reference images are only in the chat, not in the repo.
Open questions for the owner at the end of the doc.
**Next:** owner picks; then step 1 (screen effect v1).

## 2026-12-08 — Motion 动画 in the Lab

**Done:** the owner asked for animation in the Lab ("实验室里也要有动画").
- `labStore`: the experiment has an `animation` (AnimationSpec, starts None), saved in recipes (older ones keep
  the current motion), **sent to the part with Send** (and undone by Undo), read by Load from flower; Reset sets
  it back to None. Starters don't change it.
- `LabPanel`: new **▶ Motion 动画** section under the layer editor (closed; its title shows the motion when on).
- Shared `AnimationEditor` in `MaterialEditors.tsx` (Motion: None / Sway / Pulse / Glitch / Pattern 图案流动 +
  Amount / Glitch Bands / Speed); the Garden's part Animation now uses it too (same controls as before).
  Pattern is offered when A, or B while it is on, is Dream or Glitch.
- `LabView`: the specimens' materials get the Lab's animation instead of a fixed "none"; `tickMaterials` already
  advanced time every frame.
- Checked in a tab of my own (spin off, comparing frames): still = no change; Sway, Pulse, Glitch tearing and
  Pattern all move; no console errors. Build passes.

**Not finished / known issues:** the specimens all use the "petals" part kind for motion, so Sway looks like a
petal/leaf sway on every specimen. The Garden's whole-plant animation (wind, plant-wide tearing) is not in the Lab.
**Next:** owner's feedback.

## 2026-12-08 — Pattern / mask thumbnails in the pattern picker

**Done:** the owner asked for the mask thumbnails (last part of step 5 in `docs/LAB_UI_RESEARCH.md`).
- New `ui/patternThumbs.ts`: draws each pattern's 0–1 value as a 64 px grey picture (white = strong / where B
  shows) with the same GLSL as the materials (`glsl.ts` PATTERN, `tslTextures.ts`), on one small offscreen
  renderer, one pattern per tick so the page doesn't freeze, cached for the visit; the renderer is freed when the
  queue is empty. `usePatternThumbs()` re-renders the picker as pictures arrive.
- `PatternPicker`: a small picture of the current pattern at the left, and a **▦** button that opens a grid of
  pictures grouped like the menu (Along / Up / None as CSS gradients). Click a tile to pick. Works everywhere the
  picker is used (Lab mask, Lab / Garden Pattern, Garden Mix).
- `styles.css`: `.ctl` columns are `minmax(0, 1fr) auto` so a wide row (the picker now has 5 items) can't push the
  panel wider than 300 px (it did: 332 px, panel scrolled sideways).
- Checked in a tab of my own: all 53 pattern pictures drawn in ~2.5 s, picking a tile sets the mask, no horizontal
  overflow in the Lab or Garden, no console errors. Build passes.

**Not finished / known issues:** pictures use each pattern's default sliders (not the saved TSL params) and a fixed
scale, so they show the kind of pattern, not the exact look. TSL textures show their value in grey, not their own
colors.
**Next:** owner's feedback on the new Lab.

## 2026-12-08 — Recipe pictures + starter recipes, step 5 of LAB_UI_RESEARCH

**Done:** the owner asked for step 5.
- **Thumbnails:** Save keeps a 96 px JPEG of the 3D tray with the recipe (`Recipe.thumb`, ~3–4 KB in
  localStorage). `lab/capture.ts` reads the tray canvas from the page (`.lab-view canvas`; LabView now sets
  `preserveDrawingBuffer`), center-cropped. If nothing is drawn yet it saves no picture. A first version kept the
  grabber in module state; Vite hot reload left two copies of that module, so it was changed to the DOM read.
- **Starters 起步** (`labStore.STARTERS`, `applyStarter`): Default 默认, Pearl spots 珍珠斑点, Dream clouds 梦境云,
  Glitch cells 故障细胞, Toon stripes 木刻条纹, plus B&W print 黑白图案 (still `monoPrint`, which also sets the
  View). Other starters set the View back to plain (no Mono, default background).
- **Recipes section** is now a 3-column grid of picture tiles: Starters, then Saved 我的配方 (click = load, ✕ =
  delete). Tiles without a picture (starters, older saves) show A's and B's ramps side by side + "Style + Style".
- Checked in a tab of my own: every starter sets the layers as expected, Save stores a picture, no console errors.
  The test recipes were removed afterwards (localStorage back to empty, as before). Build passes.

**Not finished / known issues:** mask thumbnails in the pattern picker (also in step 5 of the doc) are **not** done:
they need each of ~55 patterns rendered to a picture; left for later. Starters' swatches show ramps even when a
layer uses its own colors. Recipes still don't store the View (background / Mono).
**Next:** owner's feedback on the whole new Lab; mask thumbnails if wanted.

## 2026-12-08 — Core vs More in the shared editors, step 4 of LAB_UI_RESEARCH (Lab + Garden)

**Done:** the owner said yes to changing the Garden too ("可以，一起改").
- New `More 更多` fold (`ui/controls.tsx`): closed by default, open/closed remembered per id in localStorage
  (`panel-more:<id>`, shared by every part); its title shows "n changed 已调" / "on 已开" when something inside
  is not at its default, so a closed fold never hides a setting that is on.
- `MaterialEditors.tsx`:
  - Color: ramp + presets stay; **More**: + / − Color, Repeat, Spread.
  - Natural / drawn looks: Translucency / Iridescence / Sheen / Petal look → **Surface 质感** fold (under a drawn
    look it says "Natural shading underneath 底层光影"). Leaf look + Photo → **Leaf 叶片质感 · Photo 照片** fold.
  - Pattern: picker, its sliders / Scale + Color, Amount stay; **More**: Map, Sharp, Bleed, Bump, Holes, Depth,
    Fade, Glow, Flow and the hint.
  - Pearl: preview + 4 colors + Part Colors stay; **More**: sizes, softness, rim, light angle.
  - Glitch: preview, Levels, Stripes, Accents stay; **Colors & more** fold: 5 colors, stripe width, block, grain.
  - Dream and the drawn looks' own settings were short and stay as they were.
- `MaskControls` (Lab B and Garden Mix): mask, Scale / its sliders, Balance, Blend, Softness stay; **More**: Map,
  Invert, Flow.
- Checked in a tab of my own: Lab A 1210 → 1040 px, A with a pattern 1229 px, B (Pearl) 2043 → 1736 px, B Glitch
  1550 px. Garden: folds show in every part, Leaves' says "on 已开"; no console errors. Build passes.

**Not finished / known issues:** in the Garden, Leaves' leaf look (on by default) is now behind a fold (its title
says it is on). Fold state is shared across parts by design. Step 5 (thumbnails, starter recipes) not started.
**Next:** step 5 when the owner says; or adjust what is core if the owner misses something.

## 2026-12-08 — Lab layers, step 3 of LAB_UI_RESEARCH

**Done:** the owner asked for step 3. Sections 01 A / 02 B / 03 Mix are replaced (`LabPanel.tsx`):
- **Layers 图层**: two rows, B above A like a layer stack. Each row: name, a strip of its color ramp (hatched =
  own colors 原色), and a summary (style · mask · blend for B; style · color driver for A). B's row has an eye
  button = on/off (replaces step 1's On/Off switch); off rows are dimmed and say "off 已关闭".
- **One editor** below for the selected row (A by default). A: Color + Material. B: **Mask & Blend 遮罩与融合
  first** (the old Mix section, same `MaskControls`), then **Material 材质**; when B is off a hint + "Turn on 显示".
- Swap swaps what the rows show (the selection stays on the same row).
- Checked in a tab of my own: rows, selecting, eye off/on, Swap, no console errors. Panel height: 1210 px with A
  selected, 2043 px with B. Build passes.

**Not finished / known issues:** B's editor is still long (mask + full material); step 4 (Core vs More) shortens
it. `MaskControls` is shared with the Garden's Mix and wasn't changed.
**Next:** step 4 needs the owner's OK because it changes the shared editors (Garden too).

## 2026-12-08 — Lab layout, step 2 of LAB_UI_RESEARCH

**Done:** the owner asked for step 2: the old "04 Experiment 实验" junk drawer is split up.
- **Sticky toolbar** at the top of the Lab panel: Random 随机 (🎲 All / Styles / Mask), Swap A↔B, Reset.
- **☰ Recipes 配方** section (closed, count in its title): Starters 起步 (B&W print 黑白图案) + saved experiments.
- **Sticky footer 使用**: name + Save 保存; one part menu + Send 用到花上 → / ← Load 读取. Send shows "Sent to …"
  with **Undo 撤销** (`labStore.lastSent` / `undoSend` put back the part's old Color + Material + Mix). Load asks
  first (window.confirm) because it replaces the experiment.
- **View 预览** box floating over the 3D tray (`LabView.tsx`, top right, collapsible): Spin, Background, Effect
  None / Mono + Mono sliders.
- Checked in the browser: panel 1644 → 1178 px by default, toolbar stays at the top and footer at the bottom while
  scrolling, Send → Undo works, cancelling Load does nothing, no console errors. Build passes.

**Not finished / known issues:** Undo covers only the last Send. Reset still doesn't reset View settings. Not looked
at on a phone-width screen.
**Next:** step 3 (layer list A/B + one editor) when the owner says.

## 2026-12-08 — Lab cleanup, step 1 of LAB_UI_RESEARCH

**Done:** the owner asked for step 1 of `docs/LAB_UI_RESEARCH.md`.
- `LabPanel.tsx`: B and Mix sections start closed; Layer B has an On 显示 / Off 关闭 switch at the top of its
  section, a hint when off, "· off 已关闭" in its title, and a hint in Mix. Leaf look + Photo show in A / B only
  when that material already has them on (`leafLookOn`), e.g. after Load from flower → Leaves.
- `MaterialEditors.tsx`: `ColorEditor` takes `lab`: no Piece option (unless set), Part hint says "each specimen's
  own colors" instead of the Form colors. Garden unchanged.
- `styles.css`: `.ctl-label` is 12px everywhere, so row titles (Random 随机, Save 收藏, Leaf 叶片质感…) are no
  longer bigger than section titles. This also applies in the Garden and Digital Garden panels.
- Checked in the browser: default Lab panel height 3663 → 1644 px; B&W print shows B as off and the switch turns
  it back on; Load from flower → Leaves shows the leaf controls, Reset hides them; no console errors. Build passes.

**Not finished / known issues:** Reset doesn't reset Background / Effect (as before). Steps 2–5 of the research
doc not started; the open questions there still need the owner.
**Next:** step 2 (sticky toolbar / footer, view settings on the canvas) when the owner says.

## 2026-12-08 — Lab panel UI research (proposal only)

**Done:** the owner said the Lab 实验室 page is too messy. Wrote `docs/LAB_UI_RESEARCH.md`: every Lab control in
order, measurements in the browser (panel 3663 px = 4.8 screens by default, 5246 px with patterns on A and B;
Random / Save / Send sit at the bottom), 12 problems (A/B are full copies of the Garden editor, Leaf look + Photo
show in the Lab, "Experiment" mixes making / viewing / output, B&W print turns B off with no visible switch, same
names like three "Flow"), notes on Substance / Blender / Figma / node-less mixers / progressive disclosure, a new
structure (sticky toolbar → recipes → layer list A/B → one editor → sticky Use footer; view settings on the canvas),
a before/after table and a 5-step plan. No code changed.

**Not finished / known issues:** nothing built. Open questions for the owner are at the end of the doc (labels
language, Leaf look in the Lab, apply Core/More to the Garden too). Found in passing: "Apply B&W print" sets
`mix.on = false` and nothing in the Lab panel turns it back on except Load / Load from flower / Reset.
**Next:** owner picks; then step 1 (quick cleanup) of the plan.

## 2026-12-08 — Digital Garden: jump to any day

**Done:** the Time section now has two parts, as the owner asked: **Play 播放时间** (play / pause, speed, clear) and
**Jump to a day 跳到某一天**: a day slider (0 → a year, or far enough to see every sown plant to its end) plus
**After jump 跳转后**: Stay 停在这天 / Play on 继续播放. Dragging pauses; letting go plays on if chosen. Dead plants are
kept (hidden) so going back shows them again; plants show only between their sowing day and their end. Going back
clears declines that hadn't begun by then, so the garden replays with the current environment. The 40-plant cap,
spacing, erase and census count only the plants standing on the current day; history kept up to 300 plants.
Checked the store logic from the command line (tsx script): play to day 100, jump to 400 (all gone, paused), back
to 80 (all back), dry garden → decline starts that day and they are gone ~30 days later, back to 60 in a wet garden
→ alive again, sowing on day 5 after going back. Type check and build pass.

**Not finished / known issues:** the new slider wasn't looked at in the browser (the owner was using the pane).
Sowing on an earlier day doesn't stop plants that were sown later from being in the same spot.
**Next:** waiting on the owner.

## 2026-12-08 — Digital Garden: white world

**Done:** the owner asked to remove the soil and grass and keep the background white. The Digital Garden now stands
on white: no soil mesh, white background (sun no longer tints it, only the lights), an invisible floor that only
shows the plants' shadows (ShadowMaterial, darker with more sun) and catches the brush; plants sit at y = 0; a
renderer clipping plane cuts away seeds and roots below the floor. Brush ring is green (red for erase). Checked in
the browser: asters + lilies on white with soft shadows, no roots showing.

**Not finished / known issues:** same as the entry below.
**Next:** waiting on the owner.

## 2026-12-08 — Digital Garden page (players sow with a brush)

**Done:** new page **Digital Garden 数字花园** (`#digital`, third mode tab; `src/garden/`). The Garden 花园 tool stays
the owner's preset maker and gets **My presets 我的预设** (save by name, load, delete, export JSON; localStorage,
`state/presets.ts`). In the Digital Garden: pick a seed (one preset per family + My presets), tune it in **Advanced 高级设置**
(structure, height, stem, branches, flowers, leaves, petals, colors, center, fruit) while the card shows the family it
now falls into, its needs and its life here; **Brush 画笔** sow / erase / look with size and seeds per dab (left drag
paints, right drag orbits, max 40 plants); **Environment 全局环境** sun / irrigation / wind; **Time** play / pause /
speed / clear and a per-family list with each family's life here. Life = family life × fit (`plant/environment.ts`:
1 at the optimum, 0.8 at the range ends, 0 at 30 beyond; wind from the tolerance); a plant whose life ends before
its flowers never opens them (`growth.ts` gate). When the garden turns worse, plants already past their new life
start declining that day (wither, then disappear) instead of vanishing. Plants are drawn by the builder's own
renderer (`PlantView` in Plant.tsx, now taking a spec prop), each stepped ~60 times over its life. Checked in the
browser: sowing asters / lilies / cacti, each on its family's timing; irrigation 50 → 5 cut asters from 127 to 29
days and they withered away; dry-garden asters die before flowering; cactus at irrigation 50 shows "水太多";
saved preset appears as a seed; 20 plants at 8 ms / frame (dev); the Garden tool still works.

**Not finished / known issues:** no saving of a garden; plants can't be moved; sun only dims the light (no shade
between plants); the brush can't sow on slopes beyond the bed (radius 5 m).
**Next:** waiting on the owner.

## 2026-12-08 — Flowering habit per plant family

**Done:** new `src/plant/habit.ts` with `CLASS_HABIT` for all 17 classes: petal order + stagger, bud cup / hook /
twist, whole-flower turn while opening (orchid 180°), cup hold, opening reflex, petal drop. Applied in `assemble.ts`
(per-petal openness by order, ring spread, bud twist, head turn, drop) and `bloom.ts` (`uBlHabit` scales the bud cup,
bud hook and opening flick); the fused flower rig follows. Panel: Growth → "Flowering habit 开花习性" (auto per
family, edit, Back to auto; stored as `spec.growth.habit`). Checked in the browser on the rose preset (2 petal
rings, bigger petals in the test tab), day 142: rose habit = outer ring opening while the inner ring is still a
closed cup; lily = all petals together; orchid = flower turned about its axis. Per-petal openness numbers match
(rose / daisy outer ring first, lily / pepper together). Panel edits and Back to auto work.

**Not finished / known issues:** no day / night opening rhythm (one day is < 0.2 s of Play, it would flicker);
values are estimates to calibrate with videos.
**Next:** waiting on the owner.

## 2026-12-08 — Fused whole flower grows; fused stem plays smoothly

**Done:** the owner asked to fix the two Fused problems from the audit.
- Fused whole flower: new `scene/fusedRig.ts`. The melted flower is skinned to its petals (fused.ts `rigPetals` →
  `aOrgan` / `aOrgW`); `assemble(..., fusedFlower)` gives each petal's move per head (`Assembly.fused`), Plant.tsx
  loads it into a float texture, the vertex shader blends the moves; petal dissolve goes to dissolve.ts (`fzGone`);
  the shadow material gets the same rig. Checked in the browser: day 67 a closed cup opening, day 69 open as
  designed, day 82 (wither) brown and drooping petal by petal, day 93 (scatter) petals dissolving one by one.
- Fused stem: materials are no longer rebuilt every growing frame for Pieces / Fused stems and roots (`live`
  geometry); while growing they melt at detail ≤ 40; the colour pass in `fusePieces` looks up nearby pieces through
  a grid (receptacle 0.43 s → 0.13 s). Production build, fused stem, Play: median 9 ms per frame, none over 40 ms.
- Correction to the audit: the "1–2 s per step" was the test tab running in the background of the browser pane
  (1 frame per second); fixed in GROWTH_RESEARCH §11.4.

**Not finished / known issues:** a fused receptacle with a high piece count is still ~0.13 s to rebuild (slider
changes only); fused flower petals don't get the per-petal cup / curl of bloom.ts, only their open / droop motion.
**Next:** waiting on the owner (Dream / Glitch growth shading, or the per-family flower habit table).

## 2026-12-07 — Audit: which features break or miss the growth effects

**Done:** the owner asked which other features need the growth effects reworked. Audit in docs/GROWTH_RESEARCH.md
§11.4. Measured in the browser: stem Build = Fused re-melts the stem every growing frame (1–2 s per day step vs
17 ms smooth, ~25 ms pieces). Dream / Glitch materials get no wither / unfold / bloom shading (Dream petals stay flat
in the bud). Also: halo shell and shadows don't bend; centers and fruits only scale.
**Next:** waiting on the owner's choice of what to fix first.

## 2026-12-07 — Research: growth for every form, per-family flower opening

**Done:** the owner asked why switching petals to Fused loses all the opening / wilting / blow-away work, and whether
any form could grow the way its family does. Research only, written up in docs/GROWTH_RESEARCH.md §11. Cause
(checked in code and in the browser at day 68): a fused whole flower is one rigid melted mesh per head, built fully
open and drawn on the `heads` list, while all petal growth lives on the `petals` list. Families today differ only
in timing.
**Next:** waiting on the owner. Proposal: (1) skin the fused flower (`aOrgan` per vertex) so it follows each petal's
opening; (2) a per-family `FLOWER_HABIT` table (bud pose, opening order, open pose, daily rhythm).

## 2026-12-07 — Dissolve dust removed

**Done:** the owner asked to take the dust particles out again. Deleted `src/scene/Dust.tsx` and its mount in
Plant.tsx; ARCHITECTURE / GAME_DESIGN / AGENTS table back to the dissolve without dust. Scatter death is now: petals
blow off and dissolve, then the plant dissolves top-down (no particles).
**Next:** —

## 2026-12-07 — Scatter death: dust drifting off as the plant dissolves

**Done:** the owner asked for dust particles drifting away during the dissolve.
- New `src/scene/Dust.tsx`: one `THREE.Points` (soft round sprite, size in meters, shimmer + twinkle, no depth write),
  mounted by Plant.tsx in scatter death while petals blow or `layout.dissolve > 0`.
- Stateless: grains are placed from the dissolve progress, so Play and the Day slider both work. Plant dust is sampled
  once on the stem vertices, leaves, heads, sepals, buds and fruit, released along the same top-down wave as
  dissolve.ts; each grain rises and is carried downwind on the plant's wind, then fades. Each blown petal also sheds a
  trail of dust left upwind behind it.
Checked in the browser at day 106.5: a drifting cloud off the flower head plus grains lifting along the stem. The
first try (3.5 mm grains, ~1000) was invisible; now ~3000 grains of ~11 mm.

**Not finished / known issues:** the petal trail was not checked on its own in the browser; the dust ignores the
Mono / white-world look (always pale cream).
**Next:** maybe a Dust amount slider if the owner wants more or less.

## 2026-12-07 — Scatter death: the whole plant dissolves instead of shrinking back

**Done:** the owner asked that, while the petals dissolve, the rest of the flower (and plant) dissolves too instead of
retracting into the soil.
- `growth.ts` scatter decline: the plant stays as it was at `life` (no backwards growth); new `Grower.dissolve`
  0 → 1 from 25 % of the decline → `layout.dissolve`.
- `dissolve.ts` now covers every part in Growing State: whole-plant `uDsAll` as a wave from the top down (instanced
  copies by their height, stem / roots per vertex, so the stem frays from the tip to the ground), combined with the
  petals' own `aGone`; finer crumbs on stems and heads; blades fray from the rim.
- Shadows dissolve too: each material gets `userData.dsDepth` (a depth material with the same holes), set as the
  mesh's `customDepthMaterial` (this also fixes blown petals' full shadows).
Checked in the browser: day 131 (flower head and top of the stem crumbling, pale edges, petals blowing) and day 134
(last bits near the ground, no leftover shadow).

## 2026-12-07 — Scatter death: petals carried off by the wind and dissolving (after "Still")

**Done:** the owner asked for the dying flower to blow away and dissolve like Codrops "Still". Re-read the article:
petals leave a few at a time, lift and fan out (hash-staggered), then the stem retracts; the idea is teamLab's "a
flower falls apart at its fullest".
- `growth.ts` scatter: a flower no longer wilts or drops; at its own fade day (or the plant's death) it blows away
  over `blowDays` (Plant.tsx: ~3 s of Play). Before, the flowers had already wilted long before the decline, so
  there was nothing left to blow.
- `assemble.ts flyPetal`: let go (eased lift + fan out from the flower's middle) → carried by the plant's own wind
  (Wind / Wind Direction of section 08; with no wind they still drift and sink) with a falling-leaf side swing and
  tumble; each petal leaves at its own moment (45 % of the blow time each).
- New `scene/dissolve.ts` (`aGone` = seed + gone per copy): the flying petal frays from the rim and tip inward with
  noise in its own rest shape, a thin pale glowing breaking edge; applied with bloom on petals (and their Mix layer).
Checked in the browser: petals leaving a few at a time, a near petal crumbling, the decline retracting the plant.

**Not finished / known issues:** shadows still show the whole petal (the shadow pass doesn't run dissolve or wind);
no separate dust particles.

## 2026-12-07 — Black-and-white surface look in the Lab

**Done:** the owner asked for the new look in the Lab too.
- Surface patterns / Map / Sharp / Bleed already show in the Lab's A and B editors (same MaterialEditor).
- Mix mask: new **Map 贴法** Solid / Surface (`mix.maskMap`); the Surface patterns are always surface-mapped as masks
  (mix.ts MX_SURFACE / MX_ROUND, round = not double-sided, same as surface.ts). Works on flowers too.
- Lab Experiment: **Effect 后期效果** None / Mono 黑白照片 with the same sliders (shared `MonoSliders`), and
  **Apply B&W print 一键黑白图案** (A = dark base + white surface stripes, Mix off, black tray, Mono on).
  `Effects` now takes optional `settings`, so the Lab passes its own.
Checked in the browser: the B&W print on all four specimens, and a surface Dots mask (B white) on top.

**Not finished / known issues:** dots masks look a little stretched on long specimens (repeats along = 2 × scale).

## 2026-12-07 — Surface patterns + Mono black-and-white photo effect

**Done:** the owner showed a black-and-white reference: printed patterns that follow each shape (stripes along leaves,
bands on petals, dots on a ball, ikat zigzag, triangles), hard white-on-dark, glowing whites, old-photo grain.
- Pattern → **Map 贴法**: Solid 3D 实体 (as before) / Surface 沿表面 — drawn in the part's (aAcross, aAlong), so it
  follows each blade and wraps round stems (round parts use cos/sin of the angle: no seam).
- New **Surface 沿表面** pattern group: Stripes 纵条纹, Bands 横带, Dots 波点, Triangles 三角格, Ikat Zigzag 伊卡特锯齿,
  Checker 棋盘 (always surface-mapped; whole number of repeats around).
- **Sharp 锐利** (soft → hard two-tone edge) and **Bleed 扎染渗边** (edges shifted per thread + ragged wobble, ikat) on
  every pattern.
- Effect **Mono 黑白照片**: grey only, Contrast, Brightness, Halation 白光晕 (whites bleed light into the dark), Soft 柔焦,
  Grain, light vignette. Plus **Apply pattern set 一键黑白图案**: one surface pattern per part, dark base, white print,
  black background, ground hidden.
Checked in the browser: surface patterns on stem / leaves / petals / sepals, Mono effect on black.

**Not finished / known issues:** the zigzag on round parts and checker need an even repeat count to close perfectly;
surface patterns on fused / piece shapes use their own across / along (may look different).

## 2026-12-07 — Grass show / hide, grass form + material, White world

**Done:** the owner asked for a way to show or hide the grass, an all-white world, and grass form / material options.
- Scene: **World 世界** Natural 自然 / White 全白. White makes the soil white plaster (relief kept as soft shading),
  the grass white, the background and photo-look haze pure white, the ground bounce light grey, and the vignette
  weak; only the plant keeps its colors. Backdrop / Background pickers are hidden then.
- **Grass 草坪** Show / Hide, **Amount 数量**, and two sub-groups:
  - **Grass Form 草的形态**: Tufts 草丛 / Lawn 草坪 / Meadow 野草 / Broad 宽叶 presets, Height, Width, Curl,
    Tip (pointed → round);
  - **Grass Material 草的材质**: Root / Tip colors, Dry 枯黄 (share of dry tufts), Gloss, Glow 透光.
- All are shader uniforms (no rebuild of the field). Saved in `scene.grassOn`, `scene.grassLook`, `scene.world`.
Checked in the browser: White world with grass, Broad form in Natural, Hide / Show.

**Not finished / known issues:** grass is still only shown with Natural / Pearl plant materials.

## 2026-12-07 — Grass tufts on the soil

**Done:** the owner sent GrassSystemThreeJS (MIT, same author as VegetationGeneratorThreeJS). I read its `src/grass.js`
(not run, nothing installed) and ported the method into a new `scene/grass.ts`:
- one instanced draw call; each blade is a strip that the vertex shader bends into a circular arc (exact normals),
  turns and pushes with the wind;
- placed as tufts (10–31 blades fanning out, outer ones shorter and more curled) in noise patches, with bare soil
  between and a cleared ring (r < ~0.25 m) around the stem;
- base height from `groundHeight()`; the plant's wind (same gust wave and clock as animation.ts), so grass and flower
  sway together;
- darker at the tuft's heart, ~10 % dry yellowed tufts, light through the blades when the sun is behind them;
- Scene panel: **Grass 草** slider (0 – 1, default 0.6; `scene.grass`), only with realistic materials and the ground.
Checked in the browser: finished view and the close growing camera (seed spot stays bare). ~85 fps at DPR 2
(was ~102 without grass).

**Not finished / known issues:** grass casts no shadow (cost) and doesn't bend away from the plant's leaves; no
pebbles or leaf litter yet; grass ends at r = 4 m (the haze hides the edge).

**Next:** if the owner wants: pebbles / leaf litter scatter, soil heave where the seedling breaks through.

## 2026-12-07 — Procedural soil ground

**Done:** the owner asked for better soil; I researched the methods and the owner picked the procedural shader.

New `scene/ground.ts`:
- relief mesh with a loose-soil mound at the stem;
- world-space soil shader:
  - macro dry / humus;
  - two sizes of rounded crumbs with dark gaps;
  - sand / grit / flecks;
  - moss cushions;
  - damp darker soil near the stem and in hollows;
  - bump;
- the ground receives the plant's real shadow.

The first version used Voronoi plates with cracks and read as dried mud, so I switched to crumbs. Checked close up on a seedling and far away; ~100 fps.
**Not finished / known issues:**
- No scattered 3D detail yet (pebbles, leaf litter, grass): the owner sent GrassSystemThreeJS to look at next.
- No soil heave or cracks where the seedling breaks through.

**Next:** grass / scatter layer.

## 2026-12-07 — Photo look: depth of field, ambient occlusion, garden backdrop

**Done:** the owner still found it a bit fake. The biggest giveaways were the flat dark background, the hard-edged ground disc and the "everything sharp, nothing touching" CG look. New `scene/PhotoPost.tsx`, on by default (Scene → Photo Look, Backdrop):
- ambient occlusion from the real depth, so the inside of the flower and the leaf joints get darker;
- depth of field focused where the camera looks;
- a soft out-of-focus garden with bokeh, which turns as you orbit;
- haze that melts the ground into it;
- lens vignette and film grain;
- mossy soil texture on a wide ground.

Turns itself off for drawn looks / Dream / Glitch or a screen effect.

Checked in the browser:
- finished plant;
- growing plant: the see-through soil first vanished and was fixed by making it write depth;
- toon: photo off;
- 120 fps, worst frame 9 ms (DPR 2).

**Not finished / known issues:**
- The stem has no surface detail yet (ribs, fine hairs).
- AO is screen-space, so it disappears at the screen edges.
- No real self-shadows.

**Next:** owner review; then stem and leaf surface detail if still needed.

## 2026-12-07 — Petal look and softer daylight

**Done:** next realism step after the wind.

**Petal Look 花瓣质感** (`scene/petalLook.ts`) is on for every petal by default (60%; slider in Petals → Material):
- fine veins fan out from the base and split toward the tip;
- the rim and tip are thinner and paler;
- light from behind glows through in a richer pink;
- matte, velvety sheen at grazing angles;
- the base is shaded where the petals overlap.

**Lighting:**
- soft light from all around (three's RoomEnvironment, generated locally);
- warm key light with a finer, softer shadow;
- warm back light (rims and glow through petals);
- cool fill, and a cooler sky with a greener ground bounce.

The first try washed the colors out, so I lowered it until the pink came back. Checked from the front and from behind; no console errors.
**Not finished / known issues:**
- No real ambient occlusion: it needs a post-process library we don't have.
- The plant does not shadow itself: shadows ignore wind and sway, so they would slide.
- Lighting changed for every material: Natural / looks / Toon look softer; Pearl / Dream / Glitch are unchanged.

**Next:** owner review of the look.

## 2026-12-07 — Wind: leaves and petals flap on their stalks, the stem leans in gusts

**Done:** the owner agreed that the next step for realism is wind (the plant was frozen between frames). Ported the hinge-wind model from VegetationGeneratorThreeJS `wind.ts` into our vertex shaders (`scene/animation.ts`):
- A gust wave runs downwind. The stem leans with it, and everything attached follows.
- Each leaf, petal and sepal flaps on its base. How far it flaps depends on how square its face is to the wind, plus its own flutter; it also twists a little.

It is on by default at 30%. Settings are in **08 Whole Plant Animation 整体动画 · 风**: Wind, Wind Speed and Wind Direction.

Checked in the browser, for the finished plant and for the growing plant (together with the petal bend), at 30% and 100%. No console errors.
**Not finished / known issues:**
- Shadows don't move with the wind (same as sway).
- Fruits and flower heads only follow the stem; they don't swing on their own.

**Next:** owner review. Then petal detail (veins, thin edges, light through) and softer lighting.

## 2026-12-07 — Petals bend as they open, scatter death, toon material (ideas from Codrops "Still")

**Done:** owner compared us with Codrops "Still" and asked for three things.
(1) **Petals bend** while growing (`scene/bloom.ts`, per-petal `aBloom` + `aWither`):
- In the bud they are cupped and hooked in, so the tips meet over the center.
- A ripple runs through each petal as it opens, and the tip flicks slightly back at the bloom overshoot.
- Wilting petals roll in, curl back and crinkle.
- The finished plant is unchanged.

(2) **Death style** (Growth → Death 死亡方式), Wither 枯萎 or Scatter 飘散:
- Scatter: over the decline the petals let go one by one and fly downwind, spiralling and tumbling.
- Then the plant grows backwards into the soil: the stem shrinks from the tip, the leaves fold back up, the roots retract.

(3) **Toon 木刻卡通**, a new drawn-look material. It is woodblock cel shading:
- 2–4 light bands with noisy cut edges;
- cool shadow tint and a warm highlight;
- ink outline and paper fibers.

Checked in the browser: bud, opening, wilting, the petals in flight, the shrinking stem and the toon look. No console errors.
**Not finished / known issues:**
- A class with a short bloom (daisy: 10 days) has already dropped its petals before the decline, so Scatter only shows the plant drawing back. Petals fly only from flowers still open at that point.
- Toon is per part; the ground is not toon.
**Next:** owner review of the bend amounts. Maybe an ink-wash ground shadow (Still) for Toon.

## 2026-12-07 — Growing State: fixed time-lapse camera, calmer tip and leaves

**Done:** owner said playback looked weird. Watched a full Play: (1) the camera zoomed with the plant, so it never
looked like it grew and stayed tiny — now a fixed side view framed on the finished plant, like the reference
videos and VegetationGeneratorThreeJS; (2) the tip circling was one loop per 1.2 days, which at per-frame Play
(~7 days/s) whirled ~6×/s into a corkscrew — now ~8 slow loops per life, smaller; (3) young leaves stayed folded
into thin spikes too long — fold 77° → 57°, less narrowing, unfolding finishes sooner.
**Not finished / known issues:** leaf wind not ported yet; owner to judge the look again.
**Next:** owner review; then hinge wind / stem wander if wanted.

## 2026-12-07 — Growing State: smooth playback

**Done:** owner ran VegetationGeneratorThreeJS in the preview (temp copy, `vegetation` launch config, not in this
repo) and wants that natural growth feel. Biggest gap was playback: ours stepped 20× a second and rebuilt the stem
materials each step (one 0.5 s stall). Now Play advances every frame, keeps stem / root materials, and the Speed
slider is "whole life in N seconds" (default 20 s) so every class plays in the same time. Measured 119 fps, worst
frame 15 ms (was 100 fps with a 523 ms stall).
**Not finished / known issues:** no wind on leaves yet; stems are smooth curves (no wander).
**Next:** port the hinge wind (leaves always moving) and a little stem wander, then owner review.

## 2026-12-07 — Growing State v2 step 3: branches, first leaves, tip circling

**Done:** branches start close to the stem and swing out to their angle as they grow; tree limbs / twigs grow on
their own clocks (leaves follow each limb's tip, twigs come once the limb is long); a tree sapling has leaves up its
young trunk that shed as the limbs take over; a seedling's first true leaves are smaller; the growing tip circles
slowly (circumnutation) while playing. Checked: default flower day 37, Moraceae tree day 400 / 900 / 1400.
**Not finished / known issues:** leaf day / night movement not done (too fast to read at play speeds); the existing
Sway animation is still the wind model (VegetationGeneratorThreeJS's hinge wind not ported).
**Next:** owner review of the overall look; then calibration against the video or the hinge wind.

## 2026-12-07 — Growing State v2 step 2: variation, bloom pop, petal stagger

**Done:** `docs/GROWTH_RESEARCH.md` §10 #4–6. While growing, every leaf / bud / flower / fruit gets a stable random
seed: born a few days earlier or later, ±10% size, leaves ±12° angle, a slight brightness / warmth shift (instance
color). Flowers swell as buds to about half size, then pop to full size with a spring overshoot as they open.
Each petal opens slightly on its own and wilts on its own day: spreading outward, shrinking, browning and
falling, so the last petals hang on after the rest. Finished plant unchanged. Checked in the browser (day 70,
76, 84, 92).
**Not finished / known issues:** smaller first true leaves; branches still follow the main stem's timing (§10 #7);
no wind / nutation (§10 #8).
**Next:** §10 #7 / #10 branches, then #8 movement.

## 2026-12-07 — Growing State v2 step 1: pointed tip, folding young leaves, ease-out

**Done:** the top three from `docs/GROWTH_RESEARCH.md` §10. The growing stem ends in a pointed shoot tip that fills
out when the stem is done; young leaves (and cotyledons before they open) come out folded along the midrib,
curled up toward the tip and paler yellow-green, then flatten and darken (`scene/unfold.ts`, per-copy
`aUnfold`); leaf / bud / fruit size now bursts out of the bud and settles (ease-out), with unfolding lagging
behind, so the top of a growing shoot reads as a bud of folded leaves. Checked in the browser (day 18, day 30,
finished plant unchanged, no console errors).
**Not finished / known issues:** first true leaves are as big as later ones (real seedlings start with smaller
leaves); flowers still only scale + open; no per-organ variation or movement yet.
**Next:** §10 #6 variation, #4/#5 bloom spring and petal stagger, then branches and wind / nutation.

## 2026-12-07 — Growing State: picked techniques for v2

**Done:** read the owner's suggested repo VegetationGeneratorThreeJS (MIT, same stack) and the earlier sources;
`docs/GROWTH_RESEARCH.md` §10 lists the 10 techniques that fit our layout + instancing setup, where each goes
in our code, and what we leave out. Top three: pointed growing tip, folded young leaves that unfold, ease-out
organ growth.
**Not finished / known issues:** not implemented yet.
**Next:** v2 in the §10 order.

## 2026-12-07 — Growing State: why v1 looks fake (research)

**Done:** owner said v1 still looks fake. Researched existing work (Prusinkiewicz 1993 dL-systems, Codrops "Still"
WebGPU garden, Tian's PUBG plant grow shader, Ijiri 2008 flower opening, Pirk 2012 tree morphogenesis, nutation
papers); wrote `docs/GROWTH_RESEARCH.md` §9: the timing model is fine, the fake look comes from organs scaling as
miniature adults, no folded young leaves / apical bud, flowers only scaling + opening, no movement, everything too
regular, and the camera zoom hiding growth. Proposed v2 order.
**Not finished / known issues:** nothing implemented yet; Ijiri and Pirk PDFs could not be read in full.
**Next:** owner picks; then v2 starting with leaf folding / unfolding + apical bud.

## 2026-12-07 — Growing State v1

**Done:** `plant/growth.ts` (per-class timing for all 17 classes, Beta S-curves, stage names, `makeGrower`);
layout.ts grows the plant on a day: seed in the soil, tap + side roots, hypocotyl climbing with the hook that
straightens after emergence, two cotyledons that open and later yellow and drop, stem growing from the top node by
node, leaves born with their node (unfold from the stem), branches, buds, flowers in order (spike bottom-first,
umbel outside-in), petals wilting / dropping, fruits swelling, then the whole plant yellowing, browning and
drooping. New 00b Growth section (Finished / Growing, Day slider with stage, Play, Sow again, Speed, see-through
soil, Timing auto / edited); each part's Growing State shows its timing. Wither shader (`scene/wither.ts`).
Presets keep the growth settings. Camera follows the plant's height.
**Not finished / known issues:** timing numbers are first guesses from the video notes, not fitted; Dream / Glitch
materials don't change color when drying; no circumnutation (growing tip wobble) yet; the garden's real-time
growth is not hooked up; with very different class timings the Play speed may need adjusting.
**Next:** calibration page against the video; garden real-time growth using the same Grower; per-class
cotyledon shapes if wanted.

## 2026-12-07 — Growing State: owner decisions + reference video notes

**Done:** owner answered: both editor slider and real day-by-day garden growth; start from sowing / germination;
include wilting, fruiting and death; cycle length per plant class; parts auto-set by class, owner adjusts (DECISIONS).
Went through the owner's video (youtube QYMPB9Wkw6s, 20 plants, Day counter + temperature on screen) with frame
contact sheets: mapped its 20 chapters to taxonomy classes, read rough stage days for zucchini / jalapeño / potato,
and the germination sequence (radicle → hypocotyl hook → cotyledons → first true leaves) from the side-view clip.
Added §7–8 to `docs/GROWTH_RESEARCH.md`.
**Not finished / known issues:** stage days are read from screenshots, not fitted; Aizoaceae, Sapindaceae (lychee)
and Fagaceae (oak) from the video have no class yet.
**Next:** build v1 (growth.ts + time slider + germination organs + organ S-curves + senescence), then a calibration
dev page.

## 2026-12-07 — Growing State research (realistic growth)

**Done:** owner wants Growing State to follow real plant growth, calibrated with their time-lapse videos. Wrote
`docs/GROWTH_RESEARCH.md`: what real growth looks like (per-organ sigmoid curves, Beta growth function, plastochron
/ acropetal order, leaf unfolding, bud → opening → senescence, inflorescence order, circumnutation), the models
(timed L-systems, Prusinkiewicz 1993 animation of development, AMAP / GreenLab), a design for this codebase
(`src/plant/growth.ts`: Beta curve + birth schedule from the existing layout + state at time t driving
`Placement.scale / openness`, instance matrices, stem by internodes, leaf fold / senescence in shaders,
circumnutation in `animation.ts`, per-class timing in `taxonomy.ts`) and a video calibration flow (mark organs per
frame with Tracker or a dev page → fit birth time + tₑ + tₘ → per-class defaults).
**Not finished / known issues:** nothing built; waiting for the owner's video links and answers (time as slider vs
real-time garden, start from seed or seedling, include wilting / death, time scale).
**Next:** owner answers → build v1 (time slider + organ S-curves).

## 2026-12-07 — TSL Textures checked side by side with the originals

**Done:** rendered the original library live (its online page, default params, same sphere / lights) next to a new
dev page `compare.html` (`src/dev/tslCompare.ts`, `?only=a,b&cols=&cell=&p=type=v1:v2`) and went through all 42.
Fixes: exact MaterialX hashes (lookup3 3- and 4-arg; cell noise and vec3 noise) so layouts are identical; Worley now
returns squared distances (three's TSL wrapper uses metric 1 — circle decor, runny eggs, reticular veins, rough clay,
smoke, caustics, roman paving); 2D Perlin where TSL noise() gets a float (bricks' per-brick color — was green);
wood colors (the original's `Color(0.8, 0.4, 0)` is linear); the "height only" marker is now rgb −100 (−1 hid any
texture whose red went below 0: caustics, rust showed white); water drops NaN (`sqrt` of −1e−7) → black; static
lost a wrong lower clamp; halftone is the original's square dot grid. Now 39 of 42 match the original by eye.
**Not finished / known issues:** halftone and static are screen-space in the original (here fixed to the part, sized
like the demo sphere); protozoa has no matcap (view) term; karst's dark specks have slightly grayer halos. Concrete /
rough clay / water drops are normal maps in the original, compared only as bump.
**Next:** owner check in the app.

## 2026-12-07 — TSL Textures ported one by one, with their own parameters and colors

**Done:** read every texture's source (boytchev.github.io/tsl-textures/src/*.js, MIT) and its page's slider ranges;
new `src/scene/tslTextures.ts` ports all 40 + marble + wood formula by formula into GLSL (MaterialX Perlin hash /
gradients, Worley, fractal, HSL helpers), each with its own sliders (`PatternSpec.params`, per pattern) and colors
(`PatternSpec.colors`); only the chosen texture is compiled. Surface: a TSL texture is a full color image (Amount
= how much), value 0–1 drives Bump / Holes / Fade / Glow / Depth; height-only ones (concrete, rough clay, water drops)
drive Bump. Mix / Lab masks use the same textures with their own sliders (`MixSpec.maskParams`). Panel shows each
texture's sliders + colors + "Defaults". Checked in a Lab tab: tiger fur (A) + zebra mask (B) render, no shader errors.
**Not finished / known issues:** only 2 of 42 checked by eye; not yet compared side by side with the site. Screen-
space ones (halftone, static) use the surface instead; protozoa without matcap term; random layouts differ.
**Next:** compare each against its online page and fix differences.

## 2026-12-06 — 40 new patterns after TSL Textures (Lab + every Pattern menu)

**Done:** owner asked to add https://boytchev.github.io/tsl-textures/ to the Lab. New catalog `src/scene/patterns.ts`
(47 patterns in 6 groups: Basic, Nature, Animal, Stone & Material, Geometric, Light) and their GLSL in
`glsl.ts patternAt` (ids 8–47: brain, bricks, camouflage, caustics, circle decor, circles, clouds, concrete, cork,
crumpled fabric, dalmatian, entangled, fordite, grid, halftone, isolayers, isolines, karst rock, neon lights, perlin,
polka dots, processed wood, protozoa, reticular veins, roman paving, rough clay, runny eggs, rust, satin, static,
tiger fur, turbulent smoke, voronoi cells, water drops, watermelon, waves, zebra, stars, gas giant, photosphere).
Each is one 0–1 value, so they work as Natural Pattern (color / bump / holes / depth / glow / flow) and as the Lab /
Mix mask. New `ui/PatternPicker.tsx`: grouped dropdown + ◀ ▶ to step through. Lab Random picks from all. Mix mask
ids for along / up moved to 100 / 101. Checked in a Lab tab: bricks, tiger, polka, watermelon, dalmatian, veins,
paving render; fixed bricks / grid (lines were inverted).
**Not finished / known issues:** written from the textures' look, not ported code, so they are not identical; they use
one pattern color (TSL's multi-color ones like camouflage / fordite show as levels of one color). Left out: whole-
object textures (planet, dyson sphere, darth maul, scream, scepter head, cave art) and the deformers.
**Next:** maybe let Pattern color use the part's Color ramp for multi-color patterns.

## 2026-12-06 — Leaf photo maps 叶片照片贴图 (like the Owl lab's registered maps)

**Done:** Material → **Photo 照片贴图** on leaves / petals / sepals (`src/scene/leafPhoto.ts`, `src/ui/LeafPhotoControls.tsx`).
Upload a flat leaf photo → background removed (border median color + Background Cut), base / tip marks guessed from
the leaf's long axis (drag to fix, Auto, Swap) → the leaf is straightened into a 256 × 512 map whose columns run edge
→ edge and rows base → tip, i.e. the blade's own (aAcross, aAlong) = the UV. From it: color, vein map (thin lines
lighter / darker than around them) → height (veins sunk, blade bulging) → normal map; thickness (veins thick) for the
Habel translucency. Optional own Normal / Height maps (same framing as the photo) and an underside photo. Sliders
Relief (normal strength, negative flips) and Displacement (height moves vertices; broad only, mesh is coarse).
"Use photo outline → Form" turns the leaf's width per row into the Drawn profile. Tested in the browser with a
generated leaf picture: marks found, maps and outline right, leaves show the photo with natural color.
**Not finished / known issues:** photo is stored in the flower spec as a ≤ 512 px JPEG (not saved anywhere yet, like
the rest of the spec); compound / succulent leaves reuse the same UV, so the photo covers each leaflet / face whole;
the drawn profile is symmetric (asymmetric leaves are averaged); not yet tried with a real photo.
**Next:** test real photos (owner); maybe offer the photo in the Lab specimens.

## 2026-12-06 — Realistic leaves (Habel 2007 leaf look 叶片真实感)

**Done:** Natural material on blades (leaves, petals, sepals) has a new **Leaf 叶片** block, based on Habel,
Kusternig & Wimmer 2007 "Physically Based Real-Time Translucency for Leaves": procedural vein map (midrib +
Vein Pairs side veins, sunk on the front as bump, lighter/yellower), two-sided shading (glossy waxy front, pale matte
back), thickness-based translucency (light through the leaf from behind, veins and thick leaves block it, warm
yellow-green tint), per-copy shade variation + tip yellowing. New file `src/scene/leafLook.ts`; sliders Veins, Vein
Pairs, Gloss, Pale Back, Thickness, Variation. Leaves default to it; petals/sepals start off.
**Not finished / known issues:** maps are procedural, not scanned like the paper; compound/succulent leaves use the
same vein UV so veins there are approximate. During testing the Lab A material was overwritten by "Load from flower".
**Next:** maybe a vein-pattern choice (parallel for grasses/lilies, palmate), and shadow-based thickness.

## 2026-12-06 — Trees and palms: Lauraceae, Moraceae, Arecaceae (木本科)

**Done:** new architecture **Tree 树** (stem = trunk; Branching = limbs from the upper trunk at 50°, each forking
into two twigs; flowers at twig tips; leaves and fruits spread over the limbs) and leaf arrangement **Crown 顶生叶冠**
(all leaves at the stem top, like Rosette at the bottom). Leaf count now up to 60, fruit width up to 250 %. Presets
can now also set a surface pattern per part (bark = Cracks on trunks, Scales on palm trunks / jackfruit / snake
fruit). Three new families: **樟科 Lauraceae** (tree, oval glossy leaves, big one-seed fruit — avocado), **桑科
Moraceae** (tree, huge fruit — jackfruit), **棕榈科 Arecaceae** (unbranched trunk with a crown of fronds, fruit
cluster under it — palm / snake fruit). Receptacles are now capped by flower size, so thick trunks don't put big
knobs under tiny flowers. 17 families; every preset classifies as its own at 100 %.
**Not finished / known issues:** limbs fork only once; jackfruit grows on limbs, not on the trunk; the default
camera is close for tall trees (zoom out). 番杏科 Aizoaceae and the containers (jars) still not done.
**Next:** owner review.

## 2026-12-06 — Presets are families only; + Cucurbitaceae, Brassicaceae, Asparagaceae

**Done:** owner: "我要的是不同的科，不是具体的植物" — removed the Plants 植物 row (jalapeño / golden berry presets);
Solanaceae keeps one family preset. Added three families from the owner's plant list as classes with presets:
**葫芦科 Cucurbitaceae** (long fruit, big heart leaves, yellow 5-lobed trumpet, sprawling stem), **十字花科
Brassicaceae** (4 petals in a cross, leafy rosette, raceme), **天门冬科 Asparagaceae** (upright thick sword leaves
from the base, spike of small 6-tepal flowers). Crassulaceae got a "small spreading leaves" feature and Solanaceae's
fruit feature now excludes long fruit, so the new families don't overlap. All 14 presets classify as their own
family at 100 %.
**Not finished / known issues:** woody families from the list (樟科 avocado, 桑科 jackfruit, 棕榈科 snake fruit) need a
trunk / crown of leaves at the top, not built; "alien succulent" (番杏科 Aizoaceae) and the jars (containers) not
done. Lauraceae / Moraceae / Arecaceae / Aizoaceae are listed in PLANT_TAXONOMY.md as next.
**Next:** owner review; decide on trees / palms and containers.

## 2026-12-06 — Fruit part (果实) + Solanaceae (茄科): jalapeño, golden berry

**Done:** owner reviewed a list of 13 plants (Chinese names, garden fit, what is new) and agreed to start with fruit +
Solanaceae. New part **Fruit 果实** (`plant/fruit.ts`, panel section 06): shape round 圆果 / pepper 辣椒形 / long 长条,
count, size, width, curve, hang, color, and **Husk 宿萼** (small = cap on top, 1 = closed 5-ribbed paper lantern) with
its own color. Fruits hang on stalks along the middle of the stem (below the flowers of a spike); full part with
Build / Material / Mix / Animation like every other part (two meshes: fruit + husk). New class **Solanaceae 茄科**
(fruit, 5 star petals, anther cone, oval leaves, branched) and a **Plants 植物** preset row: 墨西哥辣椒 Jalapeño (the
class preset) and 灯笼果 Golden Berry. Panel sections renumbered (Architecture is now 07).
**Not finished / known issues:** the golden berry inside a closed lantern is hidden (husk is opaque); jalapeños are
green and partly hidden by leaves at the default camera; fruits do not ripen over time yet (Color → Along with the
ramp gives unripe → ripe as a look only).
**Next:** owner review; other new classes from the list (Cucurbitaceae 西葫芦, Brassicaceae 羽衣甘蓝, snake plant,
woody / bonsai, containers) if wanted.

## 2026-12-06 — Plant taxonomy built: 10 classes, presets, classifier, needs card (植物分类)

**Done:** owner said "都做,按比例混合两类的需求" (do all 10 classes; blend the needs of the two closest classes in
proportion). New `src/plant/taxonomy.ts`: 10 classes with feature signatures (weighted, flower structure heaviest),
needs (sun / water min–opt–max, wind 0–100), abilities and a preset each; `classify()` = similarity % per class;
`needsOf()` = top two classes blended by share (measured above the third-closest score), then nudged by traits
(leaf area → water & wind, stem thickness → drought & wind, thick leaves → drought, tall + thin stem → wind).
New panel section **00 Plant Type 植物种类** (`ui/PlantTypeCard.tsx`): 10 preset buttons, "X 100% · 次接近：Y 40%",
blend bar, sun / water range bars, wind bar, ability chips, trait adjustments, and a "Why" list.
New shapes so every class can be built: leaf **Succulent 肉质厚叶** (two puffed faces, blade.ts `puff` / `flip`),
**Compound 羽状复叶** (leaflet pairs on a midrib), arrangement **Rosette 莲座**, petal count **0** (no petals) and
**1** (cupped spathe), petal **Symmetry: Bilateral 两侧对称** (lip petal), architecture **None 无花**. Stem length
now 10 cm – 2 m, thickness up to 80 mm. All 10 presets checked in the browser; each classifies as its own class
at 100 %.
**Not finished / known issues:** cactus spines not modeled; grass "flowers" are small columns + 2 narrow sepals;
needs are only shown, nothing uses them yet (needs the garden). Fused whole-flower build with 0 petals untested.
**Next:** owner review of the presets' looks; then Growing State / wind / garden simulation per PLANT_SYSTEM_REVIEW.

## 2026-12-06 — Plant taxonomy draft (植物分类)

**Done:** owner's plan: classify plants (taxonomy) with sun / water / other needs → one preset per class →
a player's flower is classified from its part values and inherits that class's needs. Drafted 10 classes (real
families with consistent shape + habitat: Cactaceae, Crassulaceae, Asteraceae, Lamiaceae, Rosaceae, Liliaceae,
Araceae, Poaceae, Orchidaceae, ferns) with shape signatures, min/opt/max needs and what the builder can already
make, plus a similarity-% classification method, in `docs/PLANT_TAXONOMY.md`. No code changed.
**Not finished / known issues:** waiting for the owner to confirm the list and the 4 open questions.
**Next:** presets for the 5 classes the builder can already make, then the classifier.

## 2026-12-06 — Review of the plant-system PDF (植物生存机制解释)

**Done:** read the owner's 14-page "Virtual Garden — Plant System" design and checked its key claims against
research (FSPM papers, trait databases, real-time wind papers). Verdict in `docs/PLANT_SYSTEM_REVIEW.md`:
adopt now = growth stages for Growing State, visual feedback (droop / dry / fade), wind with per-plant
flexibility, extra shape vocabulary; later = 3 environment sliders, min/opt/max needs, Water + Energy balance,
traits computed from the designed shape, strategy tags; not now = 3-layer soil, reproduction / genetics,
competition, root meshes. No code changed.
**Not finished / known issues:** needs the owner's call on the direction (player designs the plant, then only
controls the environment).
**Next:** owner picks; suggested first build = Growing State.

## 2026-12-06 — Color → Spectrum 光谱: drag the gradient direction on a ball

**Done:** new Color By option **Spectrum 光谱** (`ColorSpec.by = "direction"`, `dir`, `dirBy`): a ball painted
with the part's ramp (`ui/SpectrumBall.tsx`); drag the white handle to set where the end color is, the dark dot is
the start. Buttons Flip 反向, Front/Back 前面/背面, → X / ↑ Y / ⊙ Z. Follow 依据: Across shape 按形状 (position
projected on the direction inside the geometry's bounding sphere) or Facing 按朝向 (normal). Works in Garden and
Lab (shared ColorEditor) for Natural, Pearl (tinted), Dream and the drawn looks. Checked in the browser.
**Not finished / known issues:** the ball is the part's own space, so on a flower each petal's gradient turns with
the petal (right = toward the tip). Thin blades barely change along ↑ Y / ⊙ Z with "Across shape" (they are flat):
use Facing for front/back color.
**Next:** owner feedback.

## 2026-12-06 — Material Lab 材质实验室 + Mix 融合

**Done:**
- New **Lab 实验室** mode (tabs at the top of the panel, URL `#lab`): one experiment = layer **A** (Color +
  Material) + layer **B** (Color + Material) + **Mix 融合** (mask + blend), shown on four specimens (petal, leaf,
  ball, bud) in a 2×2 grid. Random (everything / styles / mask), Swap A↔B, Reset, Spin, Background.
  Saved experiments (localStorage), **Send to flower 用到花上** (any part) and **Load from flower 从花上读取**.
- **Mix** is part of every flower part now (`spec.parts[part].mix`, `scene/mix.ts`): material B is drawn over
  the part, kept by a mask (Noise / Cells / Spots / Scales / Cracks / Marble / Wood / Along / Up; Scale, Balance,
  Softness, Invert, Flow) and blended Cut / Mix / Add / Multiply. Any two styles can mix (Pearl + Glitch, Ink +
  Dream…). Garden → Material shows Mix on/off, the mask settings and "Edit in Lab".
- Refactors: material editors moved to `ui/MaterialEditors.tsx` (value + setter, shared by Garden and Lab);
  pattern GLSL moved to `glsl.ts PATTERN` (shared by surface and mix); `aAlong` declared once via `ALONG`;
  per-frame material clocks in `partMaterial.ts tickMaterials`.
- Checked in the browser: Lab specimens, random mixes, sending to petals; no shader errors.
**Not finished / known issues:** B's own style and color are only editable in the Lab (Garden shows the mask).
Mix/Add/Multiply are see-through layers, so they can sort wrongly against other see-through parts; Cut is safest.
Halo shells are not mixed. Recipes with big images may not fit in localStorage.
**Next:** owner feedback; maybe more specimens (stem piece, fused flower) and a compare view of saved recipes.

## 2026-12-06 — Research section B (procedural patterns) finished

**Done:** Pattern 图案 gained Scales 鳞片 (Voronoi, darker to each cell's rim), Cracks 龟裂 (noise-warped Voronoi
lines at two sizes), Marble 大理石 (noise-bent veins) and Wood 木纹 (rings around the length axis), written for
WebGL after the tsl-textures ideas. New pattern sliders: Fade 褪色 (pattern → see-through), Glow 发光 (pattern and
its Depth give off light) and Flow 流动 (pattern drifts through the part, uSfTime from Plant.tsx). Triplanar and
the volume look were already in (image Project mapping; patterns are 3D in part space; Depth = 6-step march).
Checked in the browser, no console errors.
**Not finished / known issues:** Glow uses the pattern color, so the default dark color barely glows. Fade makes
the whole part transparent-sorted (can draw in the wrong order against other see-through parts). No real
Data3DTexture: the 3D noise is computed instead (same look, no memory).
**Next:** owner feedback.

## 2026-12-06 — Drawn looks moved from screen effects into Material Style

**Done:** at the owner's request ("不要后期效果，要材质选择"), Halftone 网点 / Dither 抖动 / Paint 绘画 / Ink 水墨 /
Pixel 像素 / PS1 are now Material Style options per part (`src/scene/look.ts`), not 09 Effect modes. Each is a
lit Natural material, so Translucency / Pattern / Image / Iridescence still work under it. Shared settings in
`material.look`: Size, Levels, Paper, Ink, Outline. 09 Effect is back to None / Dream. All six checked in the
browser, no console errors.
**Not finished / known issues:** Pixel can't make true screen pixels per material: it snaps vertices to a
`size`-px grid + flat shading + color steps, so edges are diagonal. Ink outlines thin blades by their rim
(aAcross), so the fused whole-flower may show a seam line.
**Next:** owner feedback.

## 2026-12-06 — Texture research items: surface layer + screen styles

**Done:** all seven items from the texture research doc (the owner asked to keep every one):
- **Translucency 透光** (leaves 0.5, petals 0.6, sepals 0.4 by default): light from behind shines through.
- **Image 图片** as a Color By option: upload a picture, shrunk to 4–128 px with nearest filtering (pixel look);
  Mapping Wrap 包裹 (new `aAcross` × `aAlong` coordinates) or Project 三向投影 (triplanar).
- **Iridescence 虹彩 / Sheen 绒面** on Natural (switches to MeshPhysicalMaterial when > 0).
- **Pattern 图案**: Noise / Cells (Voronoi) / Spots with Scale, Color, Amount, Bump 凹凸, Holes 镂空, Depth 体积深度
  (a short ray march into the noise = volume look).
- **Screen styles** (moved to Material Style the same day, see entry above): Halftone 网点, Dither 抖动, Paint 绘画 (Kuwahara), Ink 水墨, Pixel 像素, PS1
  (240-line, 15-bit color, vertices snap to a coarse grid).
- All checked in the browser with no console errors; screenshots shown to the owner.
**Not finished / known issues:** Paint is subtle at small brush sizes. Halftone / Ink "paper" multiplies the
scene, so they read best with a light 08 Scene background. Sepals' Depth was not checked by eye. Shadows ignore
holes and PS1 snap.
**Next:** owner feedback on the styles; Growing State design is still open.

## 2026-11-09 — Cat game idea moved to its own repo

**Done:** The owner's new idea (木木的家, a real-cat stop-motion pet game) was sketched here, then moved to a
separate repo at `~/Desktop/MumuHome` at the owner's request. Nothing in this repo changed.
**Next:** unchanged (see the entry below).

## 2026-11-06 — Restructure phase 4: spec.parts + part registry

**Done:**
- `PlantSpec` regrouped: `spec.parts[part] = { shape, build, color, material, animation }` (PartSpec), plus
  plant-level `architecture`, `plantAnimation`, `scene`, `effect`. Removed the separate `materials`, `animations`,
  `builds`, `colors` records and the top-level `stem` / `leaves` / … keys. `MaterialPart` is now `PartName`.
- Store: `setPart(part, layer, patch)` merges into the latest state; `update(key, patch)` is for plant-level keys.
- New `src/scene/parts.ts` registry `PART_MESHES`: one entry per drawn mesh (stem, receptacle, leaf, petal,
  center, sepal, bud) with its source geometry, axis, list of copies, anim kind, size, roughness, halo, follow.
  `Plant.tsx` is now one `<PartMesh>` component run for every entry (was 7 geometry memos + 7 material memos).
  `layoutPlant` / `assemble` take `shapesOf(spec)`.
- Panel: one `useLayer(part, layer)` hook for every control; part sections come from a `PART_SECTIONS` list.
- No visible change. Tested: stem Pieces + stem Glitch, whole fused flower, center Dream, sepals Pieces, leaves
  Glitch, spiral stem, Spike architecture, petals Along + Blender ramp, center Noise, Reset. No console errors.

**Not finished / known issues:** same as phase 3 (shadows don't animate, Glitch ignores Color, center sub-parts
share one ramp). Growing State still to design.
**Next:** Growing State (a new layer in PartSpec + one step in `<PartMesh>`); save / load of `PlantSpec` is now easy.

## 2026-11-06 — Restructure phase 3: one Color per part

**Done:**
- New `spec.colors[part]` (ColorSpec: by, ramp 2–5, repeat, spread) shown as **Color 颜色** at the top of each
  Material category. By: Part (default, Form colors as before) / Along / Up / Facing / Noise / Piece. Ramp presets
  (Cubes, Dream, Blender), + / − color.
- Geometry now stores data instead of ramp colors: `aAlong` everywhere (blade.ts, build.ts, fused.ts,
  `ensureAlong`), `aPiece` for pieces. Removed Build's colorBy / color2 / bands / gradient / palette and Dream's
  input / ramp / repeat — all now come from the part's Color.
- `scene/partColor.ts` injects the ramp into Natural and tinted Pearl materials; Dream reads the same uniforms;
  Glitch keeps its greys. `scene/shaderPatch.ts` lets part color and animation patch the same material.
- GLSL snippets got include guards; `rampN(name, count)` replaces `ramp5`.
- Tested: petals Along + Blender ramp, leaves Noise, stem Up + stem Glitch animation together, petals Cubes
  preset (switches Color to Piece), leaves Dream with Noise + Dream ramp, petals Pearl with Part Colors on. No
  console errors.

**Not finished / known issues:** Dream's own default ramp (lavender/olive/pink) is now the "Dream 梦境" ramp
preset — switching a part to Dream uses that part's ramp. Glitch doesn't use the part Color. Center sub-parts
(dome, florets, pistil) share one ramp when by ≠ Part. Phase 4 (registry, spec regroup) still to do.

---

## 2026-11-05 — Restructure phases 1 + 2: shared helpers, one Build system

**Done:**
- Phase 1 (no visible change): `src/scene/glsl.ts` (hash, noise, ramp, ping-pong) now used by Dream, Glitch,
  Animation and Effects shaders; `src/plant/ramp.ts` for JS builders; one `RampEditor` for Dream ramp, Effect ramp
  and piece palettes.
- Phase 2: abstract petals (abstract.ts), Blocks/Cubes (cubes.ts) and fused petals merged into one
  `Build 构成 = Smooth / Pieces / Fused` for **every** part (`src/plant/build.ts`, `spec.builds[part]`).
  Pieces work with any primitive; Fused melts any part's pieces (or the whole flower for petals, old behavior).
  Abstract / Blocks / Cubes are now Preset buttons. Petal "Style Abstract" removed; its stacked layering is a
  petal Form option (Layering Natural / Stacked). fused.ts now exposes `melt()` + SDF piece helpers.
- Tested: petals Abstract preset, leaves Blocks, stem Fused, sepals Pieces, petals Fused whole-flower and
  each-petal, petals Cubes; Dream material + Glitch material + Dream effect still compile. No new console errors.

**Not finished / known issues:** The old abstract petal bent with Curvature; a single fitted piece doesn't bend.
Fused with many pieces (e.g. 80 on the stem) rebuilds slowly. Phases 3 (unified color) and 4 (part registry,
spec regroup) still to do — see docs/WORKFLOW_PLAN.md.

---

## 2026-11-05 — Code review: restructure proposal (no code change)

**Done:** User asked to research how to optimize the workflow, since e.g. ellipsoid petals and cube builds are the
same category. Reviewed the code; overlaps and a 6-stage per-part pipeline (Shape → Build → Attributes → Color →
Material → Animation) with 4 phases are written in `docs/WORKFLOW_PLAN.md`.

**Next:** user picks a phase (recommended: 1 then 2).

---

## 2026-11-05 — Build: Blocks 积木 kept, new Cubes 立方体 (big gradient boxes)

**Done:**
- User: the small-cube build feels like building blocks (keep it), but wants the feel of their references — big
  boxes, each with a rich multi-color gradient (orange/pink/lavender/olive/dark green), scattered/overlapping.
- Build is now Smooth / Blocks 积木 (the previous mode) / Cubes 立方体 (new `buildCubes`): Count, Variation,
  Tilt, Gradient, 5-color Palette per part.
- Tested: all parts as Cubes on a light background, hidden ground — big tilted gradient boxes; no console errors.

**Not finished / known issues:** Stem Cubes are chunky (box size from stem length ÷ count, not thickness).
No film grain on the boxes (could add with the 09 Effect grain or a material option).

---

## 2026-11-05 — Form → Build: parts made of gradient cubes (立方体构造)

**Done:**
- User: new Form option — each petal assembled from gradient-colored cubes whose positions follow the petal's
  shape; same for the other parts.
- `src/plant/cubes.ts` `cubify()` works on any finished part geometry; `spec.cubes[part]` = { build, size,
  align (follow / grid), gap, color2 }. Every part's Form category ends with Build 构造 (Smooth / Cubes) + Cube
  Size, Align, Gap, Gradient End.
- Tested: all five parts as cubes (petals pink→cream, stem/leaves green→light green), no console errors; switching
  all five takes ~2 s total in the throttled preview browser.

**Not finished / known issues:** very small cube sizes on the stem make many cubes (slower rebuild). The stem's
gradient runs bottom→top over the whole plant height. Cubes don't cast per-cube detail in the halo shell (it's the
same cube geometry enlarged).

---

## 2026-11-05 — Parts follow the stem's animation (incl. glitch)

**Done:**
- User: each part's animation must stay connected — e.g. when the stem glitches, leaves must move with it.
- Every copy of a part now knows its attach point on the stem (`Assembly.anchors`, `anchor` instance attribute).
  When the stem sways or glitches, leaves, buds and whole flower heads move rigidly by what the stem does at that
  point (same screen band test as the stem's tear). Receptacles follow instead of tearing on their own.
- Tested: stem glitch → flower head and bud jump with the torn stem section; stem sway still keeps parts on.

**Not finished / known issues:** Stem Pulse isn't followed (≤ 1 cm bulge). Parts attached to other non-stem
parts (e.g. petals on sepals) don't follow each other — they only follow the stem. Shadows don't animate.

---

## 2026-11-05 — One motion per part + whole-plant glitch

**Done:**
- User correction: each component chooses **its single motion** (they liked a glitch that moves only the stem),
  and the current all-together glitch must stay.
- `AnimationSpec` is now `{ type, amount, glitchBlock, speed }`; panel: Motion 动态 choice (None / Sway / Pulse /
  Glitch / Pattern — Pattern only with Dream/Glitch materials) + Amount + Speed (+ Glitch Bands).
- A part's own glitch uses per-part random bands, so only that part tears.
- New section **07 Whole Plant Animation 整体动画** (`spec.plantAnimation`): glitch tearing shared by all parts.
  Scene → 08, Effect → 09.
- Tested: stem-only glitch (only the stem tears) with petal sway; whole-plant glitch tears stem + leaves together.

**Not finished / known issues:** same as below (shadows don't animate; Growing State still a placeholder).

---

## 2026-11-05 — Four categories per part: Form / Material / Animation / Growing State

**Done:**
- User: put the glitch motion in a separate **Animation** category (not only glitch); keep the flat
  pattern/texture in Material; every part gets **Form, Material, Animation, Growing State**.
- Panel: parts 01–05 now use `PartSection` with collapsible `Category` blocks (Form open by default).
  Growing State is a placeholder ("Coming later 之后再设计").
- Materials are now still images: removed Dream `speed`, Glitch `tear` and `speed`.
- New `spec.animations[part]` (`AnimationSpec`) + `src/scene/animation.ts`: Sway, Pulse, Glitch tearing (+ band
  height), Pattern Motion (Dream/Glitch only), Speed. Works on every material via onBeforeCompile. Stem sway moves
  the whole plant so leaves/flowers stay attached.
- Tested: categories render; petal sway + glitch + pattern on Glitch material; stem sway with leaves/flower
  following; leaf pulse; glitch tearing on Natural petals and Pearl leaves. No new console errors.

**Not finished / known issues:** Shadows don't follow animation. Pulse on parts scales around their attach
point. Dream now moves only if Pattern Motion > 0 (was moving by default before). Growing State not designed yet.

**Next:** talk with the user about Growing State (生长状态).

---

## 2026-11-04 — Glitch material (故障材质) from the user's glitch image

**Done:**
- User asked to read the image's metadata and turn its parts into a material. The file (2000×1125 WebP) only has
  an sRGB ICC profile (Google 2016) — no EXIF/XMP, nothing about how it was made. So the parts were measured from
  the pixels instead: greys #3e3e3e / #a4a4a4 / #d8d8d8 / #f0f0f0 (≈ 90% of the image), neon green #07fe15 /
  #00aa04 and cyan #31ceb4 / #6eb8af accents, vertical stripes with a 4–7 px period, horizontal torn bands,
  fine grain (±3 levels).
- New 4th material type **Glitch 故障** on every part (`src/scene/glitchMaterial.ts`, `GlitchSpec` in spec.ts,
  `GlitchControls` in Panel.tsx). Defaults use the measured colors.
- Tested: all five parts on Glitch, grey background + hidden ground looks like the reference, Reset → Natural,
  no console errors.

**Not finished / known issues:** Stripe/band sizes are in screen pixels (they don't scale with zoom, on purpose).
Tearing moves vertices, so a triangle that spans two bands stretches (reads as smear). No halo for Glitch.

**Next:** maybe a screen-effect version of Glitch in 08 Effect (whole-frame tearing incl. background).

---

## 2026-11-04 — Material choice in every part (每个部件的材质)

**Done:**
- User correction: they want a **Material** option on *each component*, with Pearl as one of the choices — not
  one global look. The global "07 Look" section is gone.
- Every part section (01 Stem, 02 Leaves, 03 Petals, 04 Center, 05 Sepals & Buds) now ends with a
  **Material 材质** block: Natural / Pearl 珍珠 / Dream 梦境, each with its own full settings per part.
  Stem's material also applies to receptacles; Sepals' to buds. "Length" is only offered on blade parts.
  Halo is offered on everything except the stem (a single tube can't be scaled around a center sensibly).
- New **07 Scene 场景**: background color and ground show/hide (previously Pearl hid the ground automatically).
- Code: `spec.materials` (+ `MaterialSpec`, `PearlSpec`, `DreamSpec`, `SceneSpec`), new `src/scene/partMaterial.ts`,
  `Plant.tsx` `<Part>` component, `Panel.tsx` `MaterialControls` / `PearlControls` / `DreamControls` / `SceneControls`.
- Tested: different materials on every part at once, per-part pearl settings stay independent, fused + dream
  halo, scene hide ground, Reset → all Natural. No console errors.

**Not finished / known issues:** same as the two entries below (fused limits, edge-fade sorting).

**Next:** user feedback; maybe material presets / copy a material to all parts.

## 2026-11-04 — Dream material (梦境材质), the per-part version of Dream

**Done:**
- User asked whether the Dream look can live inside a single petal, and wanted **both** options.
  Explained: a material can only color the pixels its part covers, so blur across parts / spill onto the
  background needs the screen effect; a halo shell fakes the spill.
- 07 Look → **Dream 梦境材质** (`src/scene/dreamMaterial.ts`, a ShaderMaterial that works with InstancedMesh):
  Apply To (petals only / all parts), Color By (facing / length / noise), 5 ramp colors, Repeat, Fringe,
  Flow, Speed (animated), Edge Fade, Halo size / color / opacity. Halo = a second enlarged, see-through copy
  of each petal (or fused flower) that fades out at its edge.
- 08 Effect → Dream (screen) is unchanged; both can be combined.
- Bug fixed: dream sliders changed quickly in a row undid each other (they copied a stale settings object);
  `set` now reads the latest store state.
- Tested: natural / abstract / fused petals, all inputs, all parts, edge fade, halo on/off. No console errors
  (only three.js' own deprecation warnings about Clock and PCFSoftShadowMap, which were there before).

**Not finished / known issues:**
- Buds, stem and center have no length axis, so "Length" falls back to "Facing" on them.
- Edge Fade makes parts see-through without sorting; overlapping faded petals can look slightly off.
- Other panel sections still copy their part's settings per render; only an issue for scripted rapid changes.

**Next:** user feedback; ramp presets shared by both Dream versions.

## 2026-11-04 — Dream screen effect (梦境)

**Done:**
- User shared a reference: melted, blurred shapes in lavender-grey with pink halos fading to white, olive bands,
  and rainbow fringes. This is a post-process, not a material.
- New **08 Effect 后期效果** section: None / **Dream 梦境**. `src/scene/Effects.tsx` uses three.js'
  EffectComposer: render → 3 rounds of separable Gaussian blur → gradient map (brightness → 5-color ramp,
  optional ping-pong Repeat for contour rings) with color fringes and grain. Sliders: Blur, Contrast, Offset,
  Repeat, Fringe, Grain, plus 5 ramp colors and a ramp preview strip.
- Works with both Natural and Pearl looks. Tested: on/off, extreme values, no console errors.

**Not finished / known issues:**
- Ramp stops are evenly spaced (no per-stop position sliders yet).
- The effect reads only brightness, so very different colors with the same brightness get the same ramp color.

**Next:** user feedback; maybe ramp presets, stop positions, depth-based blur.

## 2026-11-04 — Pearl look + fused (blobby) abstract petals

**Done:**
- User wanted a *stylized, not realistic* look matching a reference image: pearl-like balls (lavender-pink
  highlight, olive-yellow glow/rim, off-white body) joined to a center by smooth, melted stalks, on black.
- **07 Look 风格** section: Natural 自然光照 / **Pearl 珍珠风格化**. Pearl paints the light into a matcap
  (`src/scene/matcap.ts`) with Highlight / Glow / Body / Shadow colors, Highlight Size, Softness, Rim,
  Light Angle, Part Colors on/off and Background. Ground and shadows are hidden in Pearl. A 72 px preview ball
  shows the current matcap.
- Petals → Abstract → **Join 连接: Separate / Fused 融合**. Fused builds one melted mesh per flower
  (`src/plant/fused.ts`): center ball + one ellipsoid per petal + tapered stalks, smooth-min blended, meshed
  with three.js MarchingCubes, then instanced on every flower head. Sliders: Stalk Length, Stalk Width,
  Blend 融合度, Detail 精度 (32–96).
- Bug fixed on the way: `Instances` now re-applies matrices when the material changes (the mesh is rebuilt).
- Tested: 7 fused petals + Pearl closely matches the reference image (top view). Toggled every new option,
  spike architecture, part colors on/off, natural ↔ pearl. No console errors after a fresh load.
  Rebuild times in the (throttled) preview browser: detail 64 ≈ 50–130 ms, detail 96 with 72 petals ≈ 400 ms.

**Not finished / known issues:**
- Fused uses rounded ellipsoids only (the Primitive choice is hidden) and ignores petal curvature.
- Fused flowers on a spike all use the fully open shape (no younger, closed flowers).
- High Detail + many petals lags while dragging sliders; a low-res-while-dragging mode could fix that.
- Pearl light follows the camera (that's how matcaps work); a world-fixed light would need a custom shader.
- No bloom/glow post-processing yet.

**Next:** user feedback on the pearl look; maybe bloom, more matcap presets, fused leaves/center.

## 2026-11-04 — Abstract petals (抽象几何)

**Done:**
- User asked for an "abstract" option that replaces parts with geometric shapes, like their Blender Geometry
  Nodes video (Curve Circle → Instance on Points of a squashed Ico Sphere → Rotate 57.5° → 3 stacked copies with
  separate materials). Started with petals, as asked.
- Petals → **Style 风格: Natural 自然 / Abstract 抽象几何**. Abstract replaces each petal with a primitive:
  Sphere 球 / Gem 多面体 / Cube 方块 / Cone 圆锥 / Torus 圆环 / Capsule 胶囊, with Width and Thickness sliders.
  Number, Layers, Size, Curvature and Spread still apply. Layers become identical stacked copies with a
  **Layer Gap 层间距** (negative = stack downward). Two colors with a **Gradient 渐变** (Top ↔ Under / Base → Tip)
  and **Bands 色带** (repeat count, for stripes).
- Code: `src/plant/abstract.ts` (new), `petal.ts` (routes the abstract style), `spec.ts` (new fields),
  `Panel.tsx`, `styles.css` (6-option grid).
- Tested in the browser: all 6 primitives, both gradients, bands, gap ±, curvature, switching styles. No console errors.

**Not finished / known issues:**
- Only petals have the abstract style. Leaves, sepals, buds and the center could get the same option next.
- The video's per-layer materials (different colors per copy) aren't there yet; every layer uses the same two colors.

**Next:** ask the user whether to extend Abstract to other parts, add per-layer colors, or start the Material section
(MeshPhysicalMaterial presets + procedural textures; plan given to the user on 2026-11-04).

## 2026-11-04 — Milestone 4: free drawing

**Done:**
- `src/plant/profile.ts`: `strokesToProfile` (drawing → 65-sample half-width profile), `profileAt`, `sampleProfile`.
- `src/ui/DrawPad.tsx`: canvas pad (mouse, pen, touch), silhouette preview, Clear.
- "Drawn 手绘 ✎" option for petal shape, leaf shape, sepal shape and bud shape, each with its own starter drawing.
- Tested: a drawn circle converts within 0.6% of the true shape; one-sided and full drawings match; tiny
  scribbles are ignored; drawing on each pad updates the 3D (lobed leaves, needle sepals, onion bud). No console errors.

**Not finished / known issues:**
- Notches/holes and asymmetric shapes can't be drawn (see DECISIONS.md).
- No undo beyond Clear; drawings are lost on page reload (save/load is milestone 6).
- Testing tip: in the dev page, `import('/src/state/store.ts')` from the console can give a *different* copy of
  the store than the app uses (HMR), so read state from the UI instead.
- GitHub Pages source still needs to be set to GitHub Actions by the user. "CTC" meaning still unknown.

**Next:** Milestone 5 (panel polish: presets, randomize) and 6 (save/load flower as JSON).

## 2026-11-04 — Milestone 3: leaves, sepals & buds, architecture

**Done:**
- Leaves: heart / oval / slender / serrated, count, size, alternate / opposite / whorled, angle, color.
- Sepals & buds: sepal count + shape (pointed/round/narrow), bud shape (round/oval/pointed), bud count, color.
- Architecture: Single, Branched (uses Stem → Branching 1–6), Spike, Cluster (Flowers 3–30 for the last two).
- Refactor: shared blade builder (`blade.ts`); `layout.ts` + `assemble.ts` pipeline; instanced rendering in
  `Plant.tsx`; stamped flower-center parts. Default leaf size 16 cm.
- Tested in the browser: every mode × every shape/type option, max and zero values, Reset. No console errors.
  `npm run build` passes.

**Not finished / known issues:**
- Branches don't fork again, and leaves only grow on the main stem.
- Leaves start at the stem's center line (their base is hidden inside the stem); fine visually, no petiole.
- Frame rate untested on a real device (preview browser is throttled). Worth checking on a phone.
- GitHub Pages source still needs to be set to GitHub Actions by the user. "CTC" meaning still unknown.

**Next:** Milestone 4: drawing pad → outline → `w(v)` profile for petals, leaves and sepals.

## 2026-11-04 — Milestone 2: stem, petals, center with sliders

**Done:**
- Settings model `src/plant/spec.ts` + zustand store `src/state/store.ts`.
- Builders: `stem.ts` (straight/curved/spiral, tapered tube, lean), `petal.ts` (round/pointed/wavy, curvature,
  spread, layers, color fade), `center.ts` (disc/column/stamens, sunflower-spiral density).
- `src/scene/Plant.tsx` puts it together; flower head follows the stem's tip direction. Placeholder plant removed.
- Panel: working controls for Stem, Petals, Center + Reset. Camera can zoom to 25 cm; extra fill light.
- Tested in the browser: every shape/type, sliders at min/max, Reset. No console errors. `npm run build` passes.

**Not finished / known issues:**
- Leaves, Sepals & Buds, Architecture, Branching: not started (milestone 3).
- GitHub Pages: check the user switched Pages source to GitHub Actions (the first deploy failed for that reason).
- "CTC" meaning still unknown.

**Next:** Milestone 3: leaves (shapes, arrangement), sepals & buds, and the 4 architecture modes incl. branching.

## 2026-11-04 — Milestone 1: app skeleton

**Done:**
- Replaced the static placeholder with a Vite + React + TypeScript + React Three Fiber app.
- Layout: slider panel on the left with the 6 part sections (empty for now), 3D preview on the right
  (orbit camera, lights, ground, soft shadow). Stacks vertically under 720px wide.
- `src/scene/PlaceholderPlant.tsx`: a simple stem + 6 petals + center, only to prove 3D works.
- Added `.github/workflows/deploy.yml` (GitHub Pages via Actions).
- Checked in the browser: renders, no console errors, desktop and narrow layouts both fine. `npm run build` passes.

**Not finished / known issues:**
- Pages source must be set to **GitHub Actions** in repo Settings → Pages, or the deploy job fails.
- Panel sections have no controls yet.
- "CTC" meaning still unknown.

**Next:** Milestone 2 in `docs/ARCHITECTURE.md`: zustand store + real procedural stem, petals and center driven by sliders.
Delete `PlaceholderPlant.tsx` when done.

## 2026-11-04 — Pushed to GitHub

**Done:** The user created `https://github.com/MiniRunRun/CTC_MiniGame` (GitHub username confirmed: `MiniRunRun`)
and cloned it. Local history was merged in and pushed. The working copy is the clone.
**Not finished / known issues:** GitHub Pages must be turned on (Settings → Pages → `main`, `/ (root)`).
Tech stack approval and the meaning of "CTC" are still open.
**Next:** Milestone 1 in `ARCHITECTURE.md` once the user approves.

## 2026-11-04 — Dropped the node editor

**Done:** User clarified: no node editor in the game; nodes were only for picturing the plan. Updated
`GAME_DESIGN.md`, `ARCHITECTURE.md`, `DECISIONS.md` and `AGENTS.md` to a slider panel + 3D preview.
**Not finished / known issues:** Same as the entry below (tech OK pending, repo not on GitHub, "CTC" unknown).
**Next:** Milestone 1 in `ARCHITECTURE.md` once the user approves.

## 2026-11-04 — Flower builder researched and planned

**Done:**
- Wrote the user's flower builder requirements into `docs/GAME_DESIGN.md` (parts, sliders, 4 architecture types, free drawing, Blender-node UI).
- Researched feasibility and wrote the technical plan in `docs/ARCHITECTURE.md`. Result: everything is doable in the browser.
- Added the tech choice and drawing approach to `docs/DECISIONS.md` (marked *proposed*).

**Not finished / known issues:**
- Tech choice waits for the user's OK.
- "CTC" meaning still unknown.

**Next:**
- After approval, start milestone 1 in `docs/ARCHITECTURE.md` (Vite + React + R3F skeleton, deploy to Pages).

## 2026-11-04 — Repository created

**Done:**
- Created the repo skeleton: `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/` (progress, decisions, game design), a placeholder `index.html`, `src/main.js`, `src/style.css`, `assets/`.
- Set up git locally (not pushed yet; GitHub repo not created).

**Not finished / known issues:**
- No game exists yet. `index.html` is a placeholder page.
- The game idea is not defined. `docs/GAME_DESIGN.md` is mostly empty.
- "CTC" meaning is not yet recorded — ask the user and write it in `docs/GAME_DESIGN.md`.
- GitHub Pages may need to be turned on: repo Settings → Pages → Source: `main` branch, `/ (root)`.

**Next:**
- Ask the user what the game should be, fill in `docs/GAME_DESIGN.md`, then build the first playable version.
