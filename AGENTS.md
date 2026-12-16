# AGENTS.md — Read This First

This file is for **any AI agent or new developer** working on this repository.
Assume you have **no memory** of past conversations. Everything you need to know
must be in this repository. If it isn't written here, it doesn't exist.

## 1. What this project is

- **Name:** CTC MiniGame
- **Owner:** MiniRunRun (GitHub)
- **Goal:** A *Digital Garden* browser minigame, published with **GitHub Pages**. First feature: a 3D flower building tool (slider panel + live 3D preview).
- **Current status:** See [`docs/PROGRESS.md`](docs/PROGRESS.md). The top entry is the latest state.

## 2. Where things are

| Path | What it is |
|------|------------|
| `index.html` | Vite entry page; loads `src/main.tsx`. |
| `src/main.tsx`, `src/App.tsx` | React entry and top-level layout (panel + 3D view). |
| `src/plant/` | Pure flower logic, no React. Pipeline: `spec.ts` (settings + defaults) → `layout.ts` (where flowers/buds/leaves/branches go, per architecture) → `assemble.ts` (one Matrix4 per copy of each part). Geometry builders: `blade.ts` (shared bendable sheet), `build.ts` (Form → Build: rebuilds any part from pieces — primitives or fused — along its surface), `fused.ts` (SDF melting + whole fused flower), `ramp.ts` (shared ramp/ping-pong helpers), `profile.ts` (drawing → width profile), `taxonomy.ts` (10 plant classes, presets, classifier, blended needs), `growth.ts` (Growing State: per-class timing, Beta S-curve, the Grower that tells layout how big / open / dry each organ is on a day), `habit.ts` (flowering habit per plant family: petal order, bud shape, opening, petal drop), `leafPose.ts` (leaf pose: arch, droop, tip curl, side bend, fold, twist, roll, wave, variation; presets + per family), `environment.ts` (garden sun / irrigation / wind → how well a plant fits → its lifespan), `petal.ts`, `leaf.ts` (incl. succulent + compound), `fruit.ts` (fruit + husk), `center.ts`, `stem.ts` (curves + tapered tubes). |
| `src/state/store.ts` | zustand store holding the current `PlantSpec` (`spec.parts[part]` = shape / build / color / material / animation / mix). Panel writes with `setPart` / `update`, scene reads. |
| `src/ui/` | 2D interface: `Panel.tsx` (sections per part), `MaterialEditors.tsx` (Color + Material editors shared by Garden and Lab), `ModeTabs.tsx` (owner tools switch: Builder `#builder` / Lab `#lab` / Digital Garden `#digital` / Motion `#motion`; no hash = the player site), `SpectrumBall.tsx` (drag a gradient direction on a ball), `PlantTypeCard.tsx` (00 Plant Type: presets, My presets save / load, class / needs card), `LeafPoseControls.tsx` (leaf pose presets + sliders, Garden and Digital Garden), `GrowthPanel.tsx` (00b Growth: day slider, play, timing; each part's Growing State timing), `LeafPhotoControls.tsx` (leaf photo upload, base / tip marks, map previews), `PatternPicker.tsx` (grouped pattern dropdown with ◀ ▶), `controls.tsx` (Slider, Choice, ColorPicker), `DrawPad.tsx` (drawing pad for drawn shapes). |
| `docs/GROWTH_RESEARCH.md` | Growing State research: how real plants grow (per-organ S-curves, order, opening, circumnutation), models, proposed design and video calibration. |
| `docs/LEAF_POSE_RESEARCH.md` | Leaf pose research: how real leaves arch, curl, fold, twist and wave (owner's reference sheets, SpeedTree, plant models) and the proposed per-leaf pose shader + controls. |
| `docs/PLANT_TAXONOMY.md` | Plant classes (families): shape signature, sun / water / wind needs, how a flower is classified (built in `taxonomy.ts`). |
| `docs/PLANT_SYSTEM_REVIEW.md` | Review of the owner's plant-system PDF: what to adopt now / later / not, with research notes (proposal). |
| `docs/LAB_UI_RESEARCH.md` | Lab 实验室 panel research: what makes it messy (measured), how material tools organize UI, proposed new structure and step plan (proposal). |
| `docs/GARDEN_UX.md` | Real Garden UI/UX (proposal, in Chinese): who uses it, screens and how Garden / Builder / Lab connect, step-by-step workflows (plant, tend, arrange, make a seed, Lab material, save / share), current UI problems, proposed layout, build order, open questions for the owner. |
| `docs/GLITCH_RESEARCH.md` | Glitch look: analysis of the owner's 6 references (common recipe), why a screen effect is needed, design of a "Glitch 故障画面" effect and step plan (proposal). |
| `docs/BLENDER_SHADERS_RESEARCH.md` | Moving Blender shader nodes to three.js: export/bake/MaterialX routes, node → our-code table, the owner's 4 examples, recommended Metal/Glass plan (research). |
| `docs/MASK_AS_INPUT_RESEARCH.md` | Mask textures as an input: how other tools use a texture as a per-pixel number (lookup, remap, mod matrix, warp, height, contour, steps, delay), what each style could take from it, proposed Input 输入 design and order (research). |
| `src/play/` | **Player site** (the public page, no URL hash; skeleton, `docs/GARDEN_UX.md` §8): `PlayApp.tsx` (Title → Construct → Botanical Garden, "?" replays tips), `playStore.ts` (screen, the player's flowers, tips seen; localStorage), `Construct.tsx` (row of flowers + life timeline; flower editor: hover-glow part picking via `PartPickContext` in `scene/Plant.tsx`, Form left, Styling right with Lab recipes, name, save), `Botanical.tsx` (garden screen: real date / clock, XYZ gizmo, weather dial, Plant / Select / Clean, Species / Scene / Light / Filter, garden-day timeline), `gardenSave.ts` (garden kept in localStorage, real-time growth while away), `Tip.tsx`, `play.css` (button motion reads only `--m-*` CSS variables), `motion.ts` + `motion.json` (the saved motion values, applied as `--m-*`). `starters.json` (a new player's first Construct flowers, set from the Builder's My presets → "Player defaults"; empty = one per family). `classification.json` (the editor's Classification thumbnails, set from My presets → "Player classification"; empty = one per family), `presets.json` + `recipes.json` (every Builder My-presets save and every Lab recipe save, written automatically by the dev server; the player's Classification and Styling show them) and `Thumbs.tsx` (renders preset thumbnails in one hidden canvas), `AxisTile.tsx` (the editor's XYZ view gizmo: grey dots, drag to orbit); `src/garden/Motes.tsx` (glowing dust and fireflies over the garden); `src/play/look.ts` + `LookSwitch.tsx` (player-site look: Flat / Glass / Gloss); `src/motion/BezierEditor.tsx` (#motion curve graph for the hover slide); `src/scene/PartFocus.tsx` (editor: hovering a part fades the others). The owner's labs are linked from the player (`LabLinks` in `LookSwitch.tsx`). |
| `src/paint/` | Painted Plant 颜料植物 page (`#paint`, owner only): the Builder's plant alone (its Plant Type, part and Architecture sections; same store) with a simulated paint layer laid over every Natural part. `paintSim.ts` (GPU wet / dry film: auto brushes → deposit → land, run, dry; an atlas of tiles so copies differ), `paintSurface.ts` (shader patch: colour, wet gloss, relief; paint UVs for parts that have none), `PaintView.tsx`, `PaintPanel.tsx`, `paintStore.ts` (settings, not saved). |
| `src/motion/` | Motion 动效 page (`#motion`, owner only): sliders for the player buttons' hover / press motion beside the real controls, slow-mo preview; 保存 writes `src/play/motion.json` through a dev-only endpoint in `vite.config.ts` (commit the file to put it live). |
| `src/garden/` | Digital Garden 数字花园: `gardenStore.ts` (seed, sown plants = kinds/species + kindMeta, clock, environment, brush incl. select, editKind, restore), `GardenView.tsx` (white world with a shadow-only floor, brush sowing / erasing / selecting, every plant drawn with `PlantView`; `realSun` = light from the real local time, dark at night), `GardenPanel.tsx` (the owner's test panel at `#digital`). The player site reuses the store and view. |
| `src/state/presets.ts` | My presets 我的预设: plants saved by name in the Garden tool (localStorage), offered as seeds in the Digital Garden. |
| `src/lab/` | Material Lab 材质实验室: `labStore.ts` (experiment A + Mix, saved recipes, send to / load from a flower part), `LabPanel.tsx`, `LabView.tsx` (specimens: petal, leaf, ball, bud; optional Mono effect). |
| `src/scene/` | 3D: `Viewport.tsx` (camera, soft daylight lighting + environment, ground, controls) `parts.ts` (registry of every drawn mesh: source geometry, axis, copies, animation kind), `Plant.tsx` (runs the same pipeline for each registry entry and draws it as one `InstancedMesh`; `PlantView` draws any spec, used by the Digital Garden), `partMaterial.ts` (a part's material settings → natural / pearl / dream / glitch three.js materials), `matcap.ts` (paints the Pearl "lit ball" texture), `dreamMaterial.ts` (Dream shader + halo shell), `glitchMaterial.ts` (Glitch shader: grey levels, stripes, accents), `animation.ts` (motion injected into any material: one per-part motion — sway / pulse / glitch tearing — plus whole-plant glitch), `glsl.ts` (shared shader snippets: hash, noise, ramp, ping-pong, part color, all 3D patterns), `patterns.ts` (pattern catalog: names, menu groups, GLSL ids), `tslTextures.ts` (TSL Textures ported to GLSL: per-texture params, colors, MaterialX noise), `partColor.ts` (Material → Color: one ramp per part, injected into every material), `leafLook.ts` (realistic leaf shading: veins, two-sided, thickness translucency, photo maps), `petalLook.ts` (realistic petal shading: fan veins, thin bright rim, light through, velvet, shaded base), `leafPhoto.ts` (leaf photo → straightened color / normal / height / thickness maps + outline), `surface.ts` (translucency, pixel images, patterns with bump / holes / volume depth, surface-mapped patterns, sharp / ikat bleed), `shaderPatch.ts` (stacks onBeforeCompile patches), `wither.ts` (Growing State: per-copy yellow → brown drying), `unfold.ts` (Growing State: young leaves folded, curled and pale, opening per copy), `leafPose.ts` (every leaf copy bent into its own pose in the vertex shader: midrib curve, fold, twist, wavy edges), `leafDecay.ts` (dying leaves: patchy yellowing, brown spots, holes and bitten edges, per copy), `bloom.ts` (Growing State: petals cupped and hooked in the bud, rippling open, curling as they wilt), `dissolve.ts` (scatter death: blown petals and then the whole plant fray and dissolve, top first, shadows too), `fusedRig.ts` (Growing State for the fused whole flower: the melted shape skinned to its petals), `mix.ts` (Mix 融合: second material B masked over a part), `look.ts` (drawn-look materials: halftone, dither, paint, ink, toon, pixel, ps1, airbrush), `Effects.tsx` (screen effects after the 3D render: Dream, Mono black-and-white photo, Glitch, Aura), `auraFx.ts` (Aura 光晕 screen effect: soft glow on black past the outline + hard flat patches of contrasting colors), `auraMaterial.ts` (Aura 光晕 as a Style in Layers A / B and on every part: glow body, patches, dark strokes, additive halo shell; both use `ui/AuraEditor.tsx`), `ground.ts` (realistic ground: relief mesh with a soil mound at the stem, procedural soil shader — crumbs, grains, moss, damp), `grass.ts` (instanced grass tufts on the realistic ground, curled blades swaying with the plant's wind), `PhotoPost.tsx` (photo look: depth of field, ambient occlusion, blurred garden backdrop, haze, vignette, grain). |
| `compare.html`, `src/dev/tslCompare.ts` | Dev-only page (not in the build): every TSL texture on a sphere, to compare with the original library at http://localhost:5173/compare.html (`?only=a,b&cols=4&cell=200`). |
| `src/styles.css` | Global styles. |
| `assets/` | Images, sounds, fonts. |
| `vite.config.ts`, `tsconfig.json`, `package.json` | Build setup. |
| `.github/workflows/deploy.yml` | Builds and publishes to GitHub Pages on every push to `main`. |
| `.claude/launch.json` | Dev server config for Claude's preview browser. |
| `docs/PERFORMANCE_RULES.md` | Memory and speed rules the owner wants kept. **Read before adding or changing anything that is drawn, built or cached.** |
| `docs/PROGRESS.md` | Running log of what was done, newest first. **Always update.** |
| `docs/DECISIONS.md` | Why things were done a certain way. **Add an entry for every real choice.** |
| `docs/GAME_DESIGN.md` | What the game is: rules, controls, art style, goals. |
| `docs/ARCHITECTURE.md` | How it is built: tech stack, node types, how each flower part becomes 3D, build order. |
| `docs/WORKFLOW_PLAN.md` | Proposed restructure (one 6-stage pipeline per part) and its phases. Check status before refactoring. |
| `README.md` | Short public description for humans visiting the repo. |
| `CLAUDE.md` | Points Claude Code to this file. |

Keep this table up to date when you add or move folders.

## 3. How to run it

Vite + React + TypeScript + React Three Fiber. Needs Node.js 22+.

```bash
npm install        # first time only
npm run dev        # dev server at http://localhost:5173
npm run build      # type-check + attachment check (about a minute) + production build into dist/
npm run bake       # after a build: presets' small pictures and outlines (src/play/baked.json); then build again
npm run check:attached   # only the check that nothing on any plant hangs in the air
```

The build warns that the JS bundle is over 500 kB. That is expected (three.js). Ignore unless it grows a lot.

If the dev page goes blank with "Invalid hook call" in the console after adding a new library: stop the dev
server, delete `node_modules/.vite`, start again, and add the library to `optimizeDeps.include` in `vite.config.ts`.

## 4. How it gets published

- Repo: https://github.com/MiniRunRun/phytopia
- `.github/workflows/deploy.yml` runs `npm run build` and publishes `dist/` on every push to `main`.
- One-time repo setting: Settings → Pages → Source: **GitHub Actions**.
- Live site: https://minirunrun.github.io/phytopia/
- `vite.config.ts` uses `base: "./"` so asset paths work under the `/phytopia/` sub-path. Don't change it.

## 5. Rules for every agent (mandatory)

These rules exist so the next agent can pick up without anyone explaining anything.

1. **Read before working:** read this file, `docs/PROGRESS.md`, `docs/GAME_DESIGN.md` and `docs/ARCHITECTURE.md` before changing code.
2. **Log every session:** add a new entry at the **top** of `docs/PROGRESS.md` with:
   - the date (YYYY-MM-DD),
   - what you changed (files and features),
   - what is **not** finished or is broken,
   - what should happen next.
3. **Record decisions:** whenever you pick between options (library, structure, mechanic, art style), add an entry to `docs/DECISIONS.md` with the reason.
4. **Keep design current:** if the user changes how the game should work, update `docs/GAME_DESIGN.md` in the same commit.
5. **No hidden context:** never rely on chat history or agent memory. If the user told you something important (a preference, a requirement, a name), write it into the docs.
6. **Comment code for humans:** short, plain comments that explain *why*, not just *what*. Each file in `src/` starts with a one-line comment saying what it does.
9. **Check the build:** run `npm run build` before committing; it must pass.
10. **Nothing hangs in the air (owner, 2026-12-13):** holds for every plant, also new forms. Build new forms on
   `src/plant/joints.ts`. New families and presets are checked by themselves; a new drawn part only once it is in
   `PART_MESHES` (`src/scene/parts.ts`). If the check fails, fix the cause, don't loosen the check.
7. **Commit messages:** describe what changed and why in plain words. Commit docs together with the code they describe.
8. **Don't break the live site:** before pushing to `main`, open the page locally and check it loads with no console errors.

## 6. User preferences (known so far)

- The user writes in both Chinese and English. **Reply in Chinese** (that is what the owner has used throughout); code, comments and docs stay in English.
- The user wants the repository to be fully self-explanatory to future agents (that is why this file exists).
- The user likes **Blender-style node diagrams** for picturing plans and data flow. Use them when explaining structure to the user. **Do not** build a node editor into the game; players use a slider panel.
- Everything in the flower builder must be **3D**.
- **Looks from the owner's references go into the Lab's Layers (a Style 风格 / material) first**, so they can be layered, masked and sent to parts. A screen effect version is extra, never instead (the owner has repeated this; see DECISIONS 2026-12-08 Aura).
- The public site is the **player site** (Title → Construct → Botanical Garden). The Builder, Lab, Digital Garden test page and Motion page are the owner's tools, reached by URL hash (`#builder`, `#lab`, `#digital`, `#motion`). Since 2026-12-09 the owner wants to move freely between them and the player, so the player links to them (see DECISIONS 2026-12-09 "Saved presets reach the player…").
- The owner prefers to get a **working skeleton first**, then go deeper step by step.
- The owner gives feedback in short rounds, often with a screenshot or a reference image; small visual changes are expected to be done, checked in the browser and pushed in the same turn.

## 7. Working agreements with the owner (2026-12-09)

Written down so a new agent, or the owner on another account, can continue without the old chat.

- **Commit and push** every finished change (only the files you changed). Pushing to `main` deploys to GitHub Pages.
- **Never commit:** `.claude/launch.json`; `src/play/motion.json` while the owner has uncommitted tuning in it (check
  `git status` / `git diff` first); screen recordings or other media the owner drops into the project folder.
- **Testing in the browser:** use your own tab, kept in the background (the owner clicks in a fronted tab). In it,
  before anything else, block writes so the owner's saved data and files are never touched:
  `Storage.prototype.setItem = function () {}`, `window.fetch = () => Promise.reject(new Error("blocked"))` (stops the
  dev-only save endpoints), `window.confirm = () => true`. Front the tab only briefly for a screenshot; close it after.
  Reading the owner's localStorage is fine; writing it is not.
- **Look work:** new looks from references go into the Lab's Layers first (see §6). The player site has three
  switchable looks, Flat / Glass / Gloss (`src/play/look.ts`); keep changes working in all three.
- **Motion:** the owner likes slow-in / slow-out easing (`cubic-bezier(0.55, 0, 0.45, 1)`), no overshoot, no
  hover enlarging; prefer one continuous timeline over chained steps.
- **No window.confirm / alert on the player site:** embedded browsers (like the app's preview pane) never show them,
  so ask inside the page instead (`.ed-ask`, `.pl-ask`).

## 8. Continuing from another account or a new chat

Everything needed is in this repository; no chat history is required.

1. Open this folder (or clone the repo), run `npm install` and `npm run dev` (§3).
2. Read this file, then the top of `docs/PROGRESS.md` (newest first: what was done, what's open, what's next) and
   `docs/DECISIONS.md`.
3. Start the new chat with: "Read AGENTS.md and the top of docs/PROGRESS.md, then continue."

