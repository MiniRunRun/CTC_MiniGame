# Decisions

Why the project is built the way it is. Newest first. Add one entry per real choice.

Template:

```
## The loading bar is a 1 px line with no fill (2026-12-15)

Owner: the thinnest line, and no colour for what is loaded. The haze window in the bar (2026-12-14) is gone; only the upright mark shows how far it is. Also saves the bar's own haze canvas while loading.

## YYYY-MM-DD — decision
**Choice:** what was picked
**Why:** reason
**Alternatives considered:** ...
```

## 2026-12-15 — The look comes from random textures; the six algorithms are textures

Owner: "我不想要风格和pattern是分开的,我想要texture randomnize 形成这个style". The Random (Lab, Random all parts, Styling's Wild) no longer draws a Style and then a Pattern. It builds the look: a base (Natural or Pearl) with 1 – 4 random texture layers, or one of the six own-algorithm textures (Dream, Frost, Heat, Aura, Glitch, Hydra) kept whole and exact, as the base or as layer B over a mask; a Natural base may get a drawn look as an Effect. The owner sets how: layer count, the chances, the blends, which bases / algorithms / looks, and every texture's ranges. Saved flowers and the Style editors are unchanged. Phase 4 (same day): textures can now be laid over an algorithm base too (over its finished color); an algorithm is still not placed on top of other textures, except as layer B over a mask.

## 2026-12-16 — Natural's default: brush strokes, no colour

Owner: Natural's default carries the brush feel, strokes only, random. Done as a default Paint layer with `color: 0` (not a new material field), so it is edited, hidden or removed like any layer. Strokes only never changes hue; the film is shared by all parts with the same brushes (colors are not in its key).

## 2026-12-16 — Paint is also a layer, one a part, on top

Owner: paint as a stackable layer. A paint layer is a `PatternLayer` of type "paint" (so it sits in the same list and Random), but it is drawn by the paint film (lit-material patch), not the texture engine: so only on Natural and the drawn looks, only one a part (one film a material), and always over the texture layers whatever its place in the list. The Paint look keeps its own film and ignores a paint layer.

## 2026-12-16 — Texture layers blend Normal only

Owner: hide the layer Blend in the Lab, "只用 Normal". Random lays every texture layer with the Normal blend; the Lab shows no blend choice for layers. The blend field stays in the spec, so flowers saved with Multiply / Screen / Add / Overlay still draw as before.

## 2026-12-15 — No shared ranges: each texture has only its own

Owner: "去掉Every pattern 所有纹路的全局设置". Replaces the decision below. The "Every pattern 所有纹路" settings (the general Size / Amount / Sharpness spans and the settings merged by shader principle) are gone from the Lab and from Random. Random uses, per setting: the texture's own range, else its default (Size / Amount / Sharpness: their built-in default range; the other settings: their default value). Values the owner had saved for the shared settings stay in storage but are ignored.

## 2026-12-15 — A texture's own range wins over the shared one (replaced above)

Owner: "把所有的最高最低给我我重新设置". The shared groups (settings merged by shader principle) stay, but every texture now shows all its settings and can have its own lowest / highest for any of them, including Size, Amount and Sharpness. Random uses, per setting: the texture's own range → its shared group → its default. "Use shared 用共用" removes the own one.

## 2026-12-15 — Pattern Layers: one shader, shared coordinates, on top of Pattern and Field

Phase 3 of the Style & Pattern refactor. Up to 4 layers per material, drawn in the part's own shader (no mesh, no pass), each the shared texture engine under prefix L0 – L3, so a texture looks the same as a Pattern, Input or Mask. The layers share one set of varyings (and a second only for surface-mapped layers): four separate sets would pass the varying limit of phones. They sit after every <color_fragment> patch (Pattern, Field, Input) and before Saturation / Contrast, lighting and the looks, so Effects act on the layered color. A part with no layer on gets no patch at all: its program is byte-for-byte the old one (checked with tools/visual). Blends: Normal, Multiply, Screen, Add, Overlay. The old Pattern and Field stay as they are (layers 1 and 2 in the Recipe panel); nothing is moved into the layer list.

## 2026-12-15 — Style & Pattern refactor: the owner's five answers
**Choice:** (1) the visual baseline is the current working copy (with the Glitch-on-surface and style-color changes of the same day); (2) the Field (`field.ts`) becomes one more Pattern Layer source, its code unchanged; (3) at most 4 Pattern Layers per material; (4) the 8 looks are not offered as Effects on Dream / Frost / Heat / Aura / Glitch / Hydra (it would need new code, i.e. an approximation); (5) baseline images are committed under `tools/visual/baseline/`.
**Why:** owner: "照做" to the recommendations in `docs/STYLE_PATTERN_REFACTOR_PLAN.md` §5. Parity first: every step must match the baseline pixel for pixel.
**Alternatives considered:** baseline at 159338c (would flag the owner's own changes of the day as regressions); no cap on layers (unbounded per-pixel cost).

## 2026-12-15 — Look-alike textures are one texture with variants in the Random
**Choice:** patterns that look the same when drawn side by side form a family; the Random picks the family once, then a checked variant. Settings that show no change are left at their default.
**Why:** owner: judge by eye, and merge look-alikes' settings so one texture reaches different effects. Picking per family keeps look-alikes from crowding the Random; keeping the variants keeps their extra settings. The patterns stay in the game (saved flowers use them by name).
**Alternatives considered:** dropping the look-alikes from the Random (tried first, same day: lost their settings); deleting the patterns (breaks saved flowers).

## 2026-12-15 — Pattern settings that work the same way share one range
**Choice:** the Random's ranges are 3 common (Size, Amount, Sharpness) + 14 merged settings, grouped by what the shader does (threshold, multiplier, smoothstep width, octaves, warp …), each a 0 – 100 % share of every member's own span (some flipped); the 19 settings like no other keep a range in their pattern.
**Why:** owner: merge settings of different textures that use the same principle. Grouping by name was wrong (one name, different math); shares let spans like 0 – 1 and 1 – 200 be one setting.
**Alternatives considered:** grouping by name or meaning (tried first, same day; mixed unlike settings); absolute values (meaningless across spans).
## 2026-12-15 — The Random's ranges are the owner's, set in the Lab
**Choice:** every value the Lab's Random (and so Styling's Wild) rolls has a lowest / highest the owner sets in the Lab (per pattern, plus general ones), and a pattern can be left out. They save to `src/play/patternRanges.json` on the dev server, so the live site uses them once committed.
**Why:** the owner asked to set them by hand; random looks were often too dense, too faint or ugly at the ends of a slider.
**Alternatives considered:** fixed ranges tuned by me (the owner wants to judge the look); per-recipe ranges (too many places).

## 2026-12-15 — Wild is the Lab's Random (randomLook); two-layer looks come back through it, not as controls
**Choice:** Variation → Wild makes its look as the Lab's Random does (labStore randomLook: any style, palettes, pattern, 6 in 10 a layer B over a mask), never from a preset. No Mix controls in the player's Styling. (First tried the same day: half the Wilds a preset's look or a made-up B over the Wild pattern; the owner: "still wrong, don't take presets, follow the Lab's randomizer".)
**Why:** the owner wants the richer looks of the old Styling, and asked for them in Wild. Mix has a dozen settings that made Styling too complex before; random results keep the panel simple, and the presets show what works.
**Alternatives considered:** a Layer 2 module with all Mix settings (the complexity the simple Styling removed); only preset looks (fewer new results); only random layers (many ugly ones).

## 2026-12-15 — Pearl shows its own controls instead of the light sliders
**Choice:** with Pearl on, Surface shows Pearl's colors and light; Pearl also draws Pattern and Texture.
**Why:** Pearl is a matcap: Roughness, Metal and Clarity can't show on it (Jade Thistle's metal 0.78 / glass 0.58 never did). Its four colors are what make that look.

## 2026-12-15 — Plant Texture is its own relief layer, with a light default
**Choice:** a separate relief on Natural parts (scene/surfaceTexture.ts), seven ready types with Depth and Size, independent of the Pattern; a part with none set gets a light default by part.
**Why:** the owner found every plant smooth. The Pattern's Bumps already exist but are hidden behind "Shows as" and tie relief to the colour pattern; a separate layer is one click and keeps the player's Pattern. A default makes old and new flowers less glassy without touching saved files.
**Alternatives considered:** exposing more of the 40 old patterns (many are colour, not surface; old shader per pattern); baking textures (memory); hair / wax / dew (new work, later if wanted).

## 2026-12-15 — Remains stay until Clean; 15 % rot
**Choice:** all remains stay until Clean, whatever ended the plant; 15 % of plants (by id) rot over ROT_DAYS.
**Why:** owner: leaves vanishing by themselves felt random; Clean is the player's tool for it. A few rotting keeps the soil-return idea.

## 2026-12-15 — Select lives in Clear and picks anything
**Choice:** Select moved from Build to Clear (first in the row). It picks plants growing, withered or still seeds, objects and vines, and its one action is Delete.
**Why:** owner: "Select doesn't work; add a Select to Clear so the player can pick anything and delete it". Picking was there to take things away, and it only reached growing plants.
**Alternatives considered:** keeping Select in Build too (two places for one tool); a separate "delete" brush (Clear's Brush already erases by dragging).

## 2026-12-15 — Painted plant: a GPU film simulation laid over the plant's own materials
**Choice:** the paint is a wet / dry film simulated in an atlas texture (after the analysis of justpainting.wtf's Godot shaders: state in µm, land → run → dry, stochastic rounding), shown by one extra shader patch on the plant's existing Natural materials, on a separate owner page `#paint` that reuses the Builder's panel sections and store.
**Why:** a patch on the real materials follows every vertex bend (leaf pose, bloom, wind); a second shell mesh would not. A separate page keeps the Builder untouched, and reusing its sections means no copy to drift apart. Colours mix linearly by volume: Mixbox (what the game uses) is CC BY-NC, so it is left out. "Tone" mode (0.5 grey = the surface as it is) lets paint work on any plant without choosing colours.
**Alternatives considered:** a whole copy of the project (two codebases to keep in step); a Lab Layers style (the owner asked for the plant debug screen only; can follow); 2D painted textures baked once (no wet gloss, drying or runs).

## 2026-12-14 — One ink: #78808e (on trial)
The owner asked to try every dark blue-grey as #78808e, picked and unpicked words alike; a picked word still differs by being pressed
in. Arrows take the plant numbers' grey. Every left-aligned word in an editor column stands on the body's content edge.

## 2026-12-14 — On a phone the editor keeps its pieces
The phone editor's sheet was one white sheet with titles and options alike, so its levels were unclear (owner). Now the frame
draws its pieces as on a big screen (tab on body, necks of at least 16 px), clipped to the scrolling sheet and joined to the frame
where they come near it. On a phone all light is about half as wide. Small bubbles on the frame (Walk, "?", Hide) keep more than SLOT apart so they stay their own.
A neck onto a wall always has the menu's 44 px feet, however narrow its bubble.

## 2026-12-14 — The big plant stands in the middle, not on a foot line
The owner wants every plant in Construct's row in the very middle of the page, however big or small. Its outline through a whole turn is centered on the page both ways; its size is what fits evenly above and below. Arrows are the owner's two drawings (`Arrow.tsx`), never the ◀ ▶ characters.

## 2026-12-14 — Topiary is gone, also from saved gardens

- Owner: remove it. The code went too, not only the button: shapes left in saved gardens would otherwise go on cutting plants with no tool to move or delete them. Replaces the three Topiary entries of 2026-12-12.
- After Save the player sees the plant in the Gallery instead of landing in the Garden (replaces the choice of 2026-12-11).

## 2026-12-14 — Small screens have a layout of their own; the cover waits for nothing

- **Small screens** (≤ 900 px wide or ≤ 500 px high) are laid out anew at full size instead of shrinking the desktop: shrunk to 23 % the editor could not be read. Same frame, bubbles and words; on larger screens nothing changes. New panels need a place in the last part of `haze.css` too.
- **Hide / Panels** is only on small screens. In the garden the bar stays, so one can still plant with the whole view.
- **The cover word starts first**, the flowers are prepared after it; nothing may be put before the word again.

## 2026-12-15 — Least memory, fastest: what was chosen

**Choice:** same pictures with less work: depth before color in the editor, garden textures sent before drawing and only when changed, shaders made ahead that really match, fewer states for Replay, the glass picture of the editor at half size, parts built of pieces no finer than a pixel at the closest view.
**Why:** measured: the time went into surfaces nobody sees, and into the page waiting for the card, not into the number of plants or the simulation alone.
**Alternatives considered:** lower resolution, fewer petals or detail by distance (not wanted: visible); one canvas kept for all screens (memory, one 3D screen at a time); depth first in the row too (some flowers slower); shaders without `discard` (no gain).
**Cost:** what is seen through glass in the editor is a little softer, as in the row already.

## 2026-12-14 — The repository is called phytopia

**Choice:** `MiniRunRun/CTC_MiniGame` is now `MiniRunRun/phytopia`; the site is at https://minirunrun.github.io/phytopia/. The folders on the owner's computer keep their names.
**Why:** owner.
**Cost:** the old site address answers 404 (GitHub forwards the repository's address, not the Pages one).

## 2026-12-14 — Freezes: what was done from the owner's performance list, and what not

- **Pictures come after the screen.** Replaces "load it completely, then show it" for small pictures only; the plant itself is still waited for. Gallery → Plants no longer waits for every living plant.
- **One plant ahead in the row, not all:** memory. **Presets' pictures and outlines baked into a file** rather than made by every visitor; the cost is `npm run bake` after changes.
- **First drawing in steps:** the card finishes a shader only when it is drawn with; compileAsync alone doesn't help there. Done on a target of the same kind as the screen's (4 samples, RGBA8), or the card makes it twice.
- **Not done:** lower resolution of the main view (tried before and taken back: blurred); Saved Plants closed at first (it changes the page, and its pictures are there at once now); fewer than 10 sides for an outline (kept outlines make it needless).

## 2026-12-14 — The owner's fonts go online

**Choice:** Michaux Light (cover, names) and Focal Medium (small type) are in the repository and on the website.
**Why:** visitors saw a substitute; the owner confirmed holding a license for both. Replaces "Trial fonts stay out of the repository" (2026-12-13). The files are still the foundries' test versions: put the licensed ones in their place when they are at hand.
**Alternatives considered:** a free font that looks similar (the cover's strokes are drawn for Michaux).

## 2026-12-14 — Everything sticks to the frame

**Choice:** cards, plants and popups are joined to the white frame by the thin neck (16 – 18 px) or run into it with a round corner; in the Gallery the frame's glow lies under them. Words stand 0.5rem (`--m`) from the edge, the white line is 14 px (`BAND`).
**Why:** owner: nothing may float, no cuts, no right angles.
**Alternatives considered:** one value for both (the line got too thin); popups as free boxes.

## 2026-12-14 — One plant page for the row and the Gallery

**Choice:** Construct shows one large plant, its name in one piece across the middle; Gallery → Plants opens the same page. "Saved Plants" replaces Classification in the editor; Home stands in every menu.
**Why:** owner: one page for both.
**Alternatives considered:** the row of three; a page of its own in the Gallery.

## 2026-12-14 — Examples cannot be planted online

**Choice:** the ready-made flowers are examples: they have to be changed first. New flower starts in the interface's colors. Four old ones were replaced by the owner's new ones, also for returning players who had not changed them.
**Why:** players should make their own.
**Alternatives considered:** giving the new ones beside the old (the owner wants the old gone).

## 2026-12-14 — Gardens wither and grow by care and time

**Choice:** the chance to wither follows care (`witherChance`); a few minutes away already bring new seedlings; Slow / Normal / Fast is one choice for all gardens; each garden keeps one Gallery picture, renewed on leaving.
**Why:** owner: more withering without care, something new on every return.
**Alternatives considered:** a speed per garden; a new picture on every visit.

## 2026-12-14 — Lighter drawing without less detail

**Choice:** the haze is painted in a worker; garden petals lose only points nobody can see (`scene/lean.ts`); every flower has its slight motion. Cameras of plant views are used again, because three keeps a glass picture for each one.
**Why:** speed and memory, with the look unchanged.
**Alternatives considered:** level of detail by distance (the owner wants the detail kept).

## 2026-12-14 — The cover withers in the interface's colors

**Choice:** one shared value swaps straw and brown for gray white and a pale bluish gray while the title is open. The cover has its own copy of its plant.
**Why:** owner: only there; the garden keeps natural colors.
**Alternatives considered:** materials of their own for the cover (more shaders).

## 2026-12-14 — The flower row keeps real glass, with a smaller picture behind it

**Choice:** plants without glass are left out of the picture three makes for glass, and that picture has half the screen's width and height.
**Why:** the same look (compared pixel by pixel) at about the cost of no glass.
**Alternatives considered:** the garden's lighter glass (`liteGlass`: cheaper still, but it no longer bends what is behind); hiding the neighbours.

## 2026-12-14 — While Grow plays, plants take turns reading their conditions

**Choice:** conditions are read in turns and neighbour maps once per garden day, only during Grow / Replay.
**Why:** tiny changes in every step had every plant laid out again in every picture, which was most of the slowness.
**Alternatives considered:** simpler petals or fewer plants (the owner wants full detail); calculating first and replaying (a long wait before anything grows).

## 2026-12-14 — Screens are built unseen, then shown

**Choice:** one curtain in `PlayApp` (`hold.ts`); each 3D screen reports through `SceneReady`, with a time limit. Grow has its own short preparation.
**Why:** building plants and shaders stops the page for seconds; done during the entrance motion it looks stuck (owner).
**Alternatives considered:** keeping all screens mounted (too much graphics memory); loading everything at the start (a long first wait).

## 2026-12-13 — The parametric pattern replaces Looks and fixed patterns for players
- **Choice:** Styling offers Variation and one pattern with sliders; Looks and the old patterns leave the panel but stay in the code. A part's main color is always the pattern's first color. How busy a pattern gets has one shared limit.
- **Why:** owner's yes after the trial page. Saved flowers must keep their look; plants that don't show their Styling yet need a color that fits; each slider alone can be fine and all together noise.
- **Alternatives considered:** keeping Looks beside it (two ways to do the same); converting old flowers (they would change); only shorter sliders (combinations still get too busy).

## 2026-12-13 — Patterns come from one parametric field (on trial)
- **Choice:** four generators in one shader (`scene/field.ts`); their result drives several surface properties at once. Every setting is a uniform. Old patterns and Looks stay in the code.
- **Why:** owner: presets feel premade. What makes results differ is distortion, layers and what the pattern drives, not more pattern names; uniforms let sliders move without recompiling.
- **Alternatives considered:** more presets; sliders on each of the old patterns (most have their own shader, so nothing combines); replacing them at once (saved flowers would change).

## 2026-12-13 — Hollows have a white floor and a blue shade
- **Choice:** floor as white as the paper, shade rgb(146, 163, 200), a faint line of it all round; Gallery → Plants keeps its grey one.
- **Why:** picked by the owner from three versions side by side.
- **Alternatives considered:** pale grey floor with a grey-blue shade; the same, deeper (the first version).

## 2026-12-13 — Buttons are hollows, panels glow
- **Choice:** in Haze a button that stands alone is always pressed in with a printed word; only surfaces (panels, groups, the frame) have the outer glow.
- **Why:** owner's request. It also separates what can be pressed from what carries it.
- **Alternatives considered:** the hollow for panels too (nothing would stand out from the haze any more).

## 2026-12-13 — Gardens live on in real hours while the player is away
- **Choice:** no simulation runs meanwhile; on return the missed hours are worked out at once (`garden/away.ts`), with chances taken from the plants' ids. Replaces "the garden waits at its day" for the time away; with the player there it still grows only on Grow.
- **Why:** owner: once the player leaves, the garden grows by itself, slowly, so next time they see other flowers. A static site has no server to run it on.
- **Alternatives considered:** playing the garden's own days for the time away (a Grow holds at full flower, and stepping weeks is slow); keeping the saved garden frozen and growing a copy (two gardens per picture).

## 2026-12-13 — A garden flower takes a third of the Grow to open
- **Choice:** garden timing stretches `open` to 0.55 × (leafy growth + flowering) days instead of the family's real 1 – 3 days; per-petal phases replace the spring.
- **Why:** owner: "too fast, too careless". In real days an opening is gone in three frames.
- **Alternatives considered:** slowing the whole Grow (minutes of waiting); slowing time only while flowers open (plants of different families don't flower together).

## 2026-12-13 — Mixed relief only on Gallery → Plants, made by a screen pass
- **Choice:** the raised / pressed mix of the owner's RELIEF tool is on the Plants page only: a canvas for the white shape, a shader pass over the picture of all plants.
- **Why:** the owner wants it there and nowhere else. The plants move, so their relief must be made every frame; one pass for all costs little and leaves the materials alone.
- **Alternatives considered:** the original tool for every picture (too slow for moving plants); the relief on all pages (built, taken back by the owner).

## 2026-12-13 — A picture keeps its garden; opening one never loses the one that stands
**Choice:** the Gallery stores the whole garden (the same data as the garden's own save, about 0.1 – 0.2 MB) beside each picture. Opening one first keeps the garden that stands, unless the Gallery has it already.
**Why:** the owner wants players to go back to gardens they planted; there is only one garden at a time, so opening must not delete anything.
**Alternatives considered:** asking "replace?" (one more question, and a wrong yes loses the garden); several gardens side by side (a new screen).

## 2026-12-13 — The Plants page shows this browser's plants until there is a server
**Choice:** Gallery → Plants lists the plants in this browser's Construct row, packed by outline, not in a grid.
**Why:** the site is static (GitHub Pages); plants of other people need a server and some way to keep bad content out. The owner's reference is flowers laid side by side.
**Alternatives considered:** a grid with numbers (built first, owner: no grid); made-up plants by "other people" (not honest).

## 2026-12-13 — What is picked is pressed into the white, everywhere
**Choice:** one look for "picked" in Haze: a hollow computed as a height map and lit (`relief.ts`, a small picture per button size), its word printed into the paper. CARE · PLANT · BUILD · CLEAR: the printed word only. Its numbers are on #motion.
**Why:** the owner's wish: one material, and real relief as in their RELIEF tool, not shadows.
**Alternatives considered:** CSS inset shadows (built twice: read as a gradient, or had a hard edge); the dark slate bubble; a white glowing word (it floats).

## 2026-12-13 — Plants page: living plants with fewer triangles, only there
**Choice:** all plants turn live in one WebGL view; points closer than about a pixel are merged on a copy.
**Why:** some plants have over five million triangles; 15 of them ran at 2 – 11 fps. On this page each is about 300 px, so the loss can't be seen. The garden and the editor keep every petal as it is.
**Alternatives considered:** still pictures (the owner wants them to turn); turning only under the mouse; films of a turn (hundreds of MB).

## 2026-12-13 — Garden stems of a kind as one instanced mesh
**Choice:** stems with the same tubes are one plain mesh over an instanced geometry; each plant's values come from small textures. All stems are drawn after the ground's shadows.
**Why:** fewer draws (342 → 46 in the owner's garden), and the stems no longer change color with the camera. It saves only about 5 % of the frame: what costs is the number of petals' triangles, not the draws.
**Alternatives considered:** three's InstancedMesh (its shader switch changes how every look layer works); coarser petals (would help most, needs the owner's OK).

## 2026-12-13 — The cover's strokes are drawn by hand, per font
**Choice:** every letter of the title has its strokes as short lists of points; each spot of the word gets the moment the pen first touches it, stored in a small texture.
**Why:** the owner wants the letters written stroke by stroke; a font file only has outlines, no order or direction.
**Alternatives considered:** thinning the letter shapes by program (no writing order, breaks at crossings); a wipe from left to right (not writing). A new title font needs its own points.

## 2026-12-13 — Plant limit: 200 grown plants; seeds and seedlings don't count
**Choice:** `MAX_PLANTS` = 200 counts only plants that grew up. Seeds waiting for Grow are free up to 300 together with the grown ones. Replaces the limit of 300 that counted everything (same day).
**Why:** the owner: what didn't grow must not use up the limit, or the player is stuck half way. Grown plants are what costs time: 200 run at about 25 fps, 300 at about 19 (table in PROGRESS.md).
**Alternatives considered:** 300 grown (too slow); no limit; a limit by each flower's weight (fairer, but a number the player can't predict); simpler plants far away (rolled back before: zooming must not change plants); lower resolution in full gardens (blurred).

## 2026-12-13 — The editor stands in the white frame too, with its own curves
**Choice:** one white frame in the garden, Construct and the editor. In the editor the columns stay titles on blocks joined by thin necks; the frame draws those shapes instead of closing the gaps. This replaces "the editor keeps no frame" below.
**Why:** the owner wants the editor to look like the garden, and to keep the curves of its left column.
**Alternatives considered:** the plain frame of the garden, every gap closed (tried the same day, the owner asked for the old form back); separate panels without a frame (what it replaces).

## 2026-12-13 — The flower editor keeps its sections' form, no frame
**Choice:** the garden and Construct stand in one closed white frame; the editor keeps tab-on-body sections joined by curved necks.
**Why:** the owner saw both a closed frame and joined boxes in the editor and asked to keep the original form.
**Alternatives considered:** the closed frame (one white area, the sections disappear); an outline around joined boxes (straight necks, not the owner's shape).

## 2026-12-13 — Owner's controls stay off the published site; Haze garden has one bar, one dial, one panel
**Choice:** the look switch and lab links render only when `import.meta.env.DEV`; the site is always Haze. The garden's tools are one bar (Care, Plant, Build), amounts are on one dial, everything else in one panel.
**Why:** the owner asked for both (sketch, 2026-12-13): players shouldn't see owner tools, and settings were scattered.
**Alternatives considered:** a hidden key to show the owner's controls on the site (the labs' addresses `#builder`, `#lab`, `#digital`, `#motion` still open there, so not needed); keeping the free-form console (its bubbles were kept, its shape not).

## 2026-12-13 — One cover: the word in the haze
**Choice:** the second title only; the first is deleted.
**Why:** the owner picked it.
**Alternatives considered:** keeping the first behind `?title=1` (unused code to keep working; git has it).

## 2026-12-13 — Brush color counts strokes, apart from what is in the soil
**Choice:** three extra grids remember how much was brushed; the overlay draws them, always. The real water and food keep drying and being used.
**Why:** the owner wants color by number of strokes that doesn't vanish; the real values fade when the garden grows.
**Alternatives considered:** showing the real values all the time (water's color would still be gone after one Grow); stopping the drying (changes how plants grow).

## 2026-12-13 — The garden's frame is one computed outline
**Choice:** one SVG path behind the panels, the union of a band along the edges and the panels' boxes, with rounded corners (`PanelFrame.tsx`); the panels draw no box.
**Why:** the owner wants all panels joined as a frame, and panels change size (tools, menu, plants); a computed outline follows them and has one glow with no seams.
**Alternatives considered:** necks between the panels like on the bar (long thin pipes across the empty stretches); a fixed drawn frame (breaks when a panel grows).

## 2026-12-13 — Gallery pictures live in the browser, without background
**Choice:** Save image draws the garden once more without sky and bed and keeps the PNG in IndexedDB; export happens from the Gallery (PNG, or ZIP for several).
**Why:** Owner's request. localStorage holds about 5 MB, one picture is about 1 MB. Several downloads at once would make the browser ask each time, so they leave as one ZIP, written in 40 lines instead of a new dependency.
**Alternatives considered:** Leaving the ground in (it counts as background); cutting the background out by color (frays grass and petals).

## 2026-12-13 — Slider values are uniforms; old materials are freed late
**Choice:** No number may be written into shader text or its cache key, only on / off switches. In the editor (`PartInfo.tune`) all slider effects are compiled in from the start. Geometry and materials that were replaced are freed about a second later.
**Why:** three.js deletes a program with its last material, and a new number in the text is a new program: each slider step compiled up to 44 programs and took seconds.
**Alternatives considered:** Updating only when the slider is let go (the owner wants to see the change live); everything compiled in for garden plants too (slower drawing of many plants for nothing).

## 2026-12-13 — Adjust and Try removed from the editor
**Choice:** The tile shows the family and how the plant takes its place in words; its response is still saved with the flower. No sliders.
**Why:** Owner: they do next to nothing visible.
**Alternatives considered:** Stronger effects in Try (the garden itself already shows them).

## 2026-12-13 — Trial fonts stay out of the repository
**Choice:** The title's fonts are loaded from `public/fonts/`, ignored by git.
**Why:** They are test fonts; pushing them would publish them. The chosen one needs a web license before the game is published.
**Alternatives considered:** Committing them (not allowed for trial fonts, as far as their name tells; the folder has no license text).

## 2026-12-13 — Haze is an appearance on top of Gloss; Glass removed; no bounce
**Choice:** Haze wears Gloss's classes, so layout and bubbles exist once; `haze.css` only changes surfaces and type. Everything is flat and solid with sharp edges, and type that is not picked is paler instead of blurred (this replaces the blurred type decided earlier the same day). The Glass look is gone. Nothing in the UI overshoots or squashes (`motion.ts` `NO_BOUNCE`).
**Why:** Owner's requests, after comparing: Haze should move and sit exactly like Gloss.
**Alternatives considered:** Haze with its own layout (drifted from Gloss); embossed relief bubbles made with the owner's RELIEF core (built, then dropped by the owner); gradients and glows of light (too vague for the owner).

## 2026-12-13 — Garden console: names first, then tools, then the panel
**Choice:** In Haze the tools sit in one free-form console showing only Build, Plant, Care and Clean; the rest opens step by step. Set views never lock the camera.
**Why:** Owner's request: less on screen at once.
**Alternatives considered:** All groups open at once (tried, too full); the old list of tools (kept in Flat and Gloss).

## 2026-12-13 — Second title: plants only where the mouse passes
**Choice:** A pool of seven ready-built copies of one plant takes turns along the mouse's trail. Leaving is drying plus a dissolve in the shader. 15 pictures a second.
**Why:** Owner wants growth only under the mouse and no shrinking. Building a plant while others grow would stutter.
**Alternatives considered:** Plants appearing on their own (earlier version); petals blowing away and the stem thinning out (read as scaling down).

## 2026-12-13 — Haze is the player site's look; motion stays
**Choice:** A fourth look, Haze, after three exhibition posters the owner sent, and the default for everyone (a new storage key, so an older saved choice doesn't hide it). The haze is the 3D scene's own background texture. Type shows state by focus: unpicked choices are blurred (a text shadow of see-through letters, so no filter cost), picked and hovered ones sharp. Other interaction motion is the same as before. The title is Phytopia, with three random plants of the player winding round the letters.
**Why:** Owner asked for the whole UI in that style and for the other dynamic effects to stay. Glass materials need something behind them, so a see-through canvas over a CSS background would turn them dark.
**Alternatives considered:** Replacing Flat / Glass / Gloss (kept: they cost nothing and can be compared); 3D extruded letters (flat type is closer to the posters and still hides what passes behind it).

## 2026-12-13 — No color presets; Looks shown as rendered pictures
**Choice:** No palettes or shuffle: one free color per part, typed or picked. Looks tiles are rendered on a real flower when first needed, not stored.
**Why:** Owner's request. Rendering them keeps the pictures true when a material changes.
**Alternatives considered:** Saved image files per Look (would go stale, and the owner's own recipes would have none).

## 2026-12-13 — Garden tools in four groups
**Choice:** Plant · Build · Care · Arrange, an accordion with one group open (`UI_ARCHITECTURE.md` §8.2).
**Why:** Owner picked this grouping; eleven flat tools mixed planting, environment and tidying.
**Alternatives considered:** All tools always listed under headings (too tall for a low screen).

## 2026-12-13 — Editing a flower leaves the planted ones as they are
**Choice:** Saving an edited flower in the Editor changes only what is sown from then on; plants already in the garden keep the look they were sown with. Replaces the first point of "Planted plants follow their flower" (2026-12-10); its other points stay. Species in the garden still changes every plant of the species it edits.
**Why:** Owner's answer when asked ("不变"). It is also how the game already works (sowing copies the flower's settings), so no code changes.
**Alternatives considered:** Updating every planted one on save (recommended by the agent, turned down).

## 2026-12-13 — Grass color belongs to the ground cell
**Choice:** Each cell of painted grass stores its own color; painting over replaces it outright. At a border each blade takes one of the two colors. Replaces "one color for all the grass" (2026-12-12).
**Why:** The owner wants to replace grass with any other color (blue, then red).
**Alternatives considered:** Easing the color like density (blue to red passes through muddy purple); grass patches as separate objects (more to store and sort, and the brush would no longer simply paint).

## 2026-12-13 — Clean takes remains only
**Choice:** The player's Clean brush is back (it was taken out on 2026-12-11), but it sweeps up only what withered plants left; it can't remove a growing plant.
**Why:** Remains now stay for good, so the player needs a way to tidy a spot; the owner agreed to bring Clean back. Remains lie between and under living plants, so a brush that also erased plants would cost flowers with every sweep.
**Alternatives considered:** The old erase brush as it was (takes growing plants too); only Clear all (empties the whole garden).

## 2026-12-13 — Remains stay on the ground and are not plants
**Choice:** A plant that withers in a Grow ends for good; its remains are drawn from its record (`isLitter`), stay until cleared, and don't count toward the 150. They are the plant's own leaves and stalks, dried on the CPU once per kind, all in one BatchedMesh. Replaces "No lasting remains" (2026-12-11) and the dry plants held standing.
**Why:** The owner asked for withered plants to be left lying on the ground, without taking a plant's place, and not as perfunctory shapes.
**Alternatives considered:** Keeping the living plant renderer for them (a full plant's cost for each dead one); ready-made leaf models (the same leaf under every flower); letting them rot over the days (days only pass during Grow, so they would be gone by the next one).

## 2026-12-13 — Attachment is a rule with a check, not a fix per flower
**Choice:** The rules that hold a plant together live in `src/plant/joints.ts`; the layout ends with a safety net (an organ off every stem gets a stalk); `npm run build` runs an attachment check on all families, presets and random flowers and fails when anything hangs in the air.
**Why:** The owner wants this never to happen again on any plant, also on forms that come later. It had many separate causes, so fixing the flower that showed it would leave the rest.
**Alternatives considered:** Fixing flowers one by one (the next form brings it back); forbidding the settings that cause it, e.g. Pieces on stems or a wide Layer gap (loses looks the owner uses); only the safety net (it can't see inside an organ: loose pieces, petals off their center).

## 2026-12-13 — The garden draws small plants larger; standing close is not crowding
**Choice:** gardenSize(spec) scales a plant where the garden draws it (up to 3 ×; big foliage 1.25 ×). Spacing, shade, roots and crowding keep the design's metres. Crowding starts at 0.9 × the spacing instead of 1.5.
**Why:** The owner found garden plants too small and too far apart. With the old crowding, planting closer gave fewer and smaller flowers: in a test stroke sunflowers went from 21 of 27 in flower to 12 of 60.
**Alternatives considered:** A smaller bed or a closer camera (the owner wants to see the whole 8 m bed); more than 150 plants (slower, more memory).

## 2026-12-12 — Blade detail follows the smooth outline and the family's vein plan
**Choice:** Everything that varies across a leaf (cup, ruffle, veins, fine relief) is measured against its outline without teeth; the Leaf look draws the same vein plan as the form (BladeForm.veinMode, two new plans: leaflets and succulents).
**Why:** Measured against the toothed width, every mesh row shifted at a tooth and the face folded into steps. One net-vein plan for all gave each small frond leaflet a whole leaf's veins, thinner than it could show.
**Alternatives considered:** More mesh rows (more triangles, steps only get smaller); turning veins off on those families (loses the midrib).

## 2026-12-12 — Relief never from dFdx(height)

**Choice:** Plant relief (petals, leaves, Wear) takes its slope along smooth coordinates through `RELIEF` in glsl.ts, with every detail faded by `aaKeep` before it reaches pixel size. Fine texture is bent noise with a few degrees of tilt, never repeated sines or hard thresholds.
**Why:** The owner saw jagged, dashed, scratch-like lines. The screen derivative of a height gives blocky 2 × 2 slopes and turns any jump into a dashed line, at every resolution.
**Alternatives considered:** More triangles or a higher pixel ratio (hides it at a constant cost, the owner ruled it out); removing the texture (blades looked like plastic); baked normal maps (one per shape, no per-copy variety).

## 2026-12-12 — P0 – P2 undone with the garden rollback

**Choice:** Garden and player UI return to 30cdaae; only the Construct plant work stays. This replaces the part of the entry below that kept P0 – P2.
**Why:** The owner asked for it twice while looking for a flicker. The flicker turned out to be a petal shader bug, fixed separately, so any of these features can come back from 3c71249, 0bf4497 and 4ddc67b if wanted.
**Alternatives considered:** Keeping P0 – P2 once the real cause was known (the owner's request was explicit; the undo is one commit and easy to reverse).

## 2026-12-12 — No level of detail in the garden; one mesh per part at every distance

**Choice:** The garden draws each part with the same mesh at every distance. Level of detail and the performance audit's render changes are rolled back; the gameplay and UI changes made after them stay.
**Why:** The owner wants zooming to feel like a magnifier over one picture: more detail, never new content. The levels changed shapes and dropped small pieces, and together with shared materials they made plants read each other's data (flicker).
**Alternatives considered:** Fixing the levels (tried the same day; the owner asked to go back); rolling back everything after the audit as well (would also remove requested features and bring back self-sowing).
**If it is tried again:** a material must not be drawn by two batches in a row with different plant textures, and a coarse mesh must keep every piece.

## 2026-12-12 — Stems are built from nodes (phase A)

**Choice:** The main stem is a chain of nodes from the plant's seed: organs sit on nodes, the stem turns a little at each (a damped random walk) and swells there; radius comes from a profile function on the tube, not a straight r0 → r1.
**Why:** The owner wants stems that grow like real plants: varied internodes, smooth turns, non-linear taper, swelling at joints, no sine waves or mechanical spirals. A profile function keeps the garden's ring shader and its template keys as they are (still 64 rings × 10 sides), so batching and draw calls don't change.
**Alternatives considered:** A separate tube per internode (joins would show, more geometry); noise along the whole stem (no nodes, reads as random wobble); a new Shape control for this phase (the forms come in phase B).

## 2026-12-12 — Tool groups; save only when changed; a cool grey bed for pale flowers

- The garden tools are grouped Plant / Tend / Arrange (owner's P2 list); Clear all is destructive and rare, so it sits
  in a More menu instead of the rail.
- Construct asks to save only when the spec or name differs from the saved flower (compared after `clean`), so
  browsing flowers never prompts.
- White and pale flowers vanished on the pure white bed. Fixed by small changes to existing light and colours, not a
  post effect (keeps the clean white art direction and the frame budget): a cool grey white top, a little less
  environment, a darker sky-light ground colour, lighter drawn shadows, and soft contact spots at plant feet. (The contact spots were
  removed later the same day at the owner's request: they looked like grey blotches under small plants.)
  Pending the owner's approval of the before/after screenshots; all values are constants at the top of the light
  section in `GardenView.tsx` (`BED_TOP`, `GARDEN_ENV`, `HEMI_GROUND`, `SHADOW_K`).

## 2026-12-12 — Select by click; plant info in states; a "leaves only" tier; stems stay unmerged

**Choice:**
- In Select, a click picks the one plant nearest the pointer on screen; a drag paints a selection; Shift adds or
  removes.
- Plant info shows the stage, the conditions in words and a reason, with no day counts.
- Care adds a tier between seedling and flower: stem, leaves and buds that never open.
- After Grow the buttons are Replay, Edit Garden and Save Image.
- Stems are not batched.

**Why:**
- Owner's playtest: clicks picked 2 or 13 plants, days still showed, and Reset read as "delete".
- Stems: their whole cost measured 0.4 ms of a 21 ms frame.

**Alternatives considered:**
- Raycasting the plants (batched copies are moved in the shader, so the hits would be wrong).
- Merging stems into per-template batches with a shared ring atlas (a lot of new shader work for ≤ 0.4 ms).

## 2026-12-12 — A Grow adds no plants; dead plants stay dead; per-copy data packed

**Choice:**
- Self-sowing is removed. The player's planting (where and how dense) is the composition; the conditions only
  decide how far each sown plant gets.
- Grow starts only plants standing now or still to come up. A plant that died before is never started again.
- Copies carry their per-copy data in two vec4 attributes (anchor + tint, and the four states). three's
  instanceColor is no longer used for plant parts.
- Plants whose conditions change take turns over frames (LOOK_QUEUE, 4 ms a frame) instead of all rebuilding at
  once.

**Why:**
- Owner's playtest: 63 → 152 plants after one Grow, and "Too many attributes (aPiece)" twice.
- Packing keeps every part well under WebGL's 16 slots, whatever Styling it has, without dropping the care tint.

**Alternatives considered:**
- A better slot count to decide when to drop the tint (still loses the tint on busy parts).
- Capping startGrowth at 150 (the dead would still come back).
- Lowering petal, leaf or stamen detail (the owner said not to).

## 2026-12-12 — Performance: per-plant data rides in the batch, not in materials

- Anything that differs from plant to plant (wind now, like the clock, dissolve and fade before) goes in the batch's
  per-plant row, never in a material uniform: a per-plant uniform splits the shared material, and the batch with it.
- Garden part specs are deduplicated by content (gardenParts.ts), since saved copies of one design are new objects.
- Small parts (centers, buds, fruit, seeds) cast no shadow in the garden.
- The DPR adapts to the frame time (1 to the cap, in 0.25 steps). No new UI; switches live in scene/perfFlags.ts so
  the probe can measure each one.

## 2026-12-12 — Buds: Auto by default, "oval" read as Auto, buds carry their own sepals

- Bud form is chosen by Auto unless the player picks one. The saved value "oval" was the default everywhere, not a
  choice, so it is read as Auto (no data files rewritten; players' saved round / pointed / drawn keep their look
  as Orb / Taper / Draw).
- Bud sepals are part of the bud mesh, laid on its outline, instead of a separate fixed ring of sepal blades.
- The opening of a flower comes from its bud form layered over the family's habit; an edited habit keeps its own
  order and pace.

## 2026-12-12 — Center care and tips share existing per-copy slots

- Care reaches the center packed over the head's openness in aBloom (open + 2 × vigor step), and each filament's seed
  rides in aRoot.w: WebGL has 16 vertex attributes and some Stylings already use nearly all, so new center data must
  not add slots.

## 2026-12-12 — Each flower brings out its own share of the center

- The center as designed is the most a flower can show: each flower's seed decides how many filaments come out and
  how far they grow (some flowers almost none). This holds for the finished plant too, not only while growing.

## 2026-12-12 — No center presets copying the reference photos

- The owner's photos show what the parts must be able to make; they are not shipped as presets. The center is
  built from body / arrangement / filament / tip (+ pistil), by family defaults or by the user in the Construct.

## 2026-12-12 — Flower centers are built from four choices, automatic per family

- A center = body + arrangement + filament path + tip (+ pistil), not a list of presets (docs/CENTER_RESEARCH.md).
  Every family gets its own automatically from its center type; an explicit `form` on the spec overrides it, so the
  Construct controls can come later without changing saves.

## 2026-12-12 — Garden blades switch mesh by size on screen

- Petals, leaves and sepals in the garden have three meshes (full, ½, ¼ detail), chosen per plant by how big its
  blades are on screen, not by a fixed distance, so it holds for every zoom and plant size. The blade form fades
  flat just before the coarsest mesh takes over, so the switch can't be seen.

## 2026-12-12 — Natural petal and leaf form is automatic per family, judged in clay

- The ruffle, pleats, recurve, twist, asymmetry and vein relief are set per plant family (and adjusted by petal
  shape / leaf shape), with no new controls: the owner asked for the default plants to match real references.
- Everything is in the shader (vertex displacement + analytic normals, finest detail as bump), seeded per blade,
  so it costs no extra draw calls and fades out with distance.
- Form is checked without colour first: `?clay` for the game, `form.html` for side-by-side families.

## 2026-12-12 — Shape colour comes from the garden's flowers, not a palette
- Shape materials are real garden materials (one reference each), and their colour is echoed from flowers in the
  garden rather than picked freely, so variety follows the flowers and never clutters. Replaces Matte / Chrome /
  Glass / Iridescent / Porous (old saves mapped).

## 2026-12-12 — Shape material is separate from shape type
- Any shape can wear any of the six materials; a material changes both the look and the shape's effect on care.
  Rocks default to Stone, the rest to Matte.

## 2026-12-12 — Each ground point is drawn by one material
- After the mound glitch: overlapping surfaces at the same depth (an unlit look plus a transparent shadow catcher) are
  avoided; the ground is split by height between the shadow-catching floor and the lit mound (heightMask).

## 2026-12-12 — Shape = garden elements in two groups (ground / built)
- Owner chose the research-backed plan: Rock, Pebble, Mound (ground) and Wall, Pillar, Arch, Frame (built), done in
  three phases (panel, environment effects, Mound terrain). Fill dropped in favour of Topiary. Minimal pale look, no
  realistic textures.

## 2026-12-12 — Care decides the special looks, never the player's colors
- Owner: a plain (poorly kept) plant still wears the colors set in Construct; only effects, patterns and special
  materials depend on care.

## 2026-12-12 — Topiary is for shrubs; a shrub is a branched or tree form
- Owner wants topiary only on shrubs. There is no shrub class, so the plant's architecture decides: "branched" and
  "tree" are shrubs, everything else is left alone.

## 2026-12-12 — Plants in a topiary shape don't crowd each other
- Owner chose to relax crowding there: shaped plants are planted tight on purpose, so crowding, shading by
  neighbours and shared water don't count against their care. Outside shapes the care rules are unchanged.

## 2026-12-12 — Topiary instead of Prune; shaping only changes space
- Prune had no real use in the one-cycle Grow. Owner: make it a topiary tool. Shapes are volumes on the ground;
  plants standing in one are cut to it organ by organ (layout clip), and set before Grow they also grow to fill it.
  Nothing else about the plant changes (species, colors, materials, Styling, care).

## 2026-12-12 — Grass is painted Ground Cover, not a default lawn (replaces the entry below)
- Owner: a lawn over everything weakens the minimal, futuristic, experimental look. The ground stays white; grass is
  painted with the Plant tool (Density, Height, a color), abstract and glassy rather than realistic. It answers sun,
  water and wind but has no life cycle and doesn't spread.

## 2026-12-12 — The bed is a lawn by default; paths are the white
- Owner asked for wild grass covering the bed completely. So the ground under the grass is green and only paths
  show the white ground (this replaces "white ground with paths as gaps between plants" while grass is on).
  Scene → Wild grass Off brings the plain white bed back.

## 2026-12-11 — Paths are negative space, not a material
- Owner: paths plan the garden's structure; keep the white ground, no stones or soil. So a path is only a layer
  that refuses plants; what you see is the gap. A faint grey shows it only while planning (Path / Plant tools).

## 2026-12-11 — One care quality, clear tiers
- Fate, size and Styling all follow care quality (comfort × tending) in steps: very poor → no germination or dry
  grass, poor → seedling, ordinary → plain flowers, good → partly styled, excellent → as designed. An untended plant
  in a spot that suits it sits at about 0.3, between seedling and plain flower, so care is what brings the design out.
  Supersedes the comfort-only fates of the entry below.

## 2026-12-11 — One growth cycle, fates by conditions
- Owner's spec: one growth cycle for the whole garden; no day-based life cycle, self-sowing, repeated flowering or
  ageing; outcomes from care (no germination, dying, stuck seedling, flowering); plants stop at their final state and
  bloomed ones don't wither; the garden stops when all are done. Replaces the later-cycle logic of Grow.
- Survival comes from comfort (conditions fit the plant's needs), the look from tending (organStyle), so a plant can
  survive plainly in a spot that suits it, and overdoing water kills seeds.
- "Holding" is done by moving sowDay on, like Prune and thirst already did, so every age-based part (stages, look,
  litter) needs no change.

## 2026-12-11 — Styling comes with care, organ by organ (no transformation)
- Owner's spec: plants grow plain until care brings out their design; good care → as designed, middling → partly
  (some petals / some flowers), poor → plain flowers. No transformation animation, fade or whole-plant reskin: an
  organ is styled or plain from the moment it forms, and later care only affects later organs.
- Done by drawing each part twice (styled copies / plain copies) rather than a shader blend, because Looks differ in
  material type (glass, toon, pearl …) and can't be mixed per copy in one material.
- Quality = comfort × tending, so care means doing the brushes, and too much (waterlogged) costs again. Replaces
  "Styling shows" (With sun / With life / Always).

## 2026-12-11 — Sun and water only by brush
- The garden's overall sun and water are fixed at 50; the player changes them only where they paint (Sun / Water
  brushes). Sun direction went with Sun (lighting stays at its default angle). Later the same day Wind went too:
  no Global panel at all; wind and its direction stay at the defaults, changed only by the Wind brush.

## 2026-12-11 — Growth cycles instead of time
- Owner's spec: growth driven by growth energy and an ecosystem cycle, not days / years / seasons. Removed: the Time
  panel, the garden timeline, speed, the span choice, Keep, the Clean tool, Seedling only / Show grown and
  Construct's preview timeline. Grow plays one cycle live (first to full bloom, then on from there), pauses, and
  offers Grow / Replay / Reset / Save image. Live, not pre-calculated, because the owner wants it played once.
- Replay uses the states recorded while growing (cheap: unchanged plant arrays are shared), so it shows exactly the
  same cycle. Reset = back to before the last Grow.
- Under the hood the garden still counts days (the simulation needs them); the player never sees them.

## 2026-12-11 — Reverted the garden to before today's afternoon session (cacf868)
- Owner: "go back to how it was before today's conversation with you". All code (src/) and GAME_DESIGN.md are as at
  cacf868 (12-11 01:27, "Big plants finished"): Let it grow, the Global panel, Fill, Time, seedlings when sown,
  Styling by life stage and sun. The 26 commits after it (0e21fc6 … 3dca0e5) stay in the history to bring back
  piece by piece; docs/TODAY_CHANGES_2026-12-11.md (not committed) compares the two. The decisions below this one,
  down to 2026-12-11 16:53, describe work that is now undone.

## 2026-12-11 — Grow stops at full bloom; the first Grow is gentle; slower speeds
- Owner: the healthy bloom was too hard to see: Fast was 30 days a second, pressures (weather, thirst, dark,
  competition, damage, age) were too prominent, and nothing paused at the complete form. The first Grow should give
  a good chance of seeing the designed plants in full bloom; pressure, competition, decay and death come later.
- Speeds Slow / Normal / Fast = 1 / 3 / 8 days a second; the garden opens at Normal (it was left at real time by the
  old timeline code, so Grow crawled until a speed was picked).
- Auto-pause: each new day of a Grow, if as many plants (not already in flower when it began) are in flower as on
  any day still to come, from each plant's own flowering window, it stops into Tend ("Day N · Full bloom").
- The first Grow of a garden: no weather, and "Plants can die" off for its length (put back after). From the second
  Grow on, everything counts. Undo round restores the count.
- Big plants (Palm, Banana, Bird of Paradise, Cycad, Tree Fern, Agave) join the default flowers (Your plants);
  returning players get them once each.

## 2026-12-11 — Weather unannounced and kept off the looks; smooth clock
- Owner: "these random events needn't be told to the user; it stutters now; go back to how smooth it grew a few
  days ago; I just want to press Grow and see the flowers come out."
- Weather is no longer shown (the bar shows only Day). It no longer sets the garden's `env` (which every plant's
  look reads, so each new day redrew the whole garden); it sets `weatherEnv`, read only by the ecosystem steps
  (stepGarden passes it as env to selfSow, soilStep, stressStep).
- The clock is smooth again (tick → advance(dt × speed), the day moves every frame as before); the ecosystem takes
  exact quarter-day steps at each quarter passed, so results still don't depend on speed or frame rate.

## 2026-12-11 — Decay comes last: no chance of death before a plant has flowered
- Owner: "after Grow, decay should come at the very end; why do they suddenly decay before blooming?" Cause: since
  seeds now grow from age 0 in Grow, young plants met weather (Cloudy days: sun −20–45) and neighbours' shade; the
  daily death chance (from damage) and the seedling ×1.3 damage killed some before their first flower.
- Now: before its first flower opens a plant has no death chance; it dies young only at full damage (about
  DAMAGE_DAYS = 10 days of the worst without a break). Damage no longer builds faster in seedlings (stress still
  does). A passing spell wilts and slows it; a garden set up badly still loses its young plants.

## 2026-12-11 — Garden reorganised: one clock, live Grow, seeds only in Plant
- Owner: no new features; tidy the existing mechanics into Construct → Plant → Grow → Tend → Grow…, one time system.
- runToBloom removed (no search for the best day, no going back in time): Grow plays time live on the store's own
  clock (tick → advance), which now steps whole quarter days, so Speed changes only playback. Weather is rolled per
  day through a day hook (gardenStore setDayHook) set by Rounds while growing; the player's env comes back in Tend.
- Sowing: no pre-aged plants (sowSeedlings / sownAge removed; reveal.ts only keeps the tray pictures). Brush, Area
  and Rows all roll sproutChance; a failed seed is kept as `dud` until its germination time, so Plant shows every
  seed placed. Seeds waiting to be sown (Spread) are drawn as seeds.
- Undo round restores plants, field, maps, kinds, day, env, heat and the weather spell.
- Feedback: Day, today's weather, and one line of causes (stress by worst cause, deaths since this Grow).
- Removed dead code: Outcome / Slice / forecast helpers, catchUp / gardenSettled (Let it grow), saveSource, card and
  forecast CSS. The dev Digital panel (GardenPanel) still uses the same store clock.

## 2026-12-11 — The Construct look comes from sun, water and feed, not life stage
- Owner: "去掉变身部分 — sun, water and feed decide whether the flower opens as it was constructed".
- Removed: the Styling share by life stage (seed 0 % … flower 100 % … dead 5 %), the poor-bloomer cap, and the
  Scene choice "Styling shows" (With sun / With life / Always; store fields bloomOnly, styleSun). Construct and the
  seedling pictures show the whole look.
- Now (GardenView): sun, water and feed each 0 – 1 (garden value + painted, less shade / roots, + brush care) out
  of 50; soaked ground (water > 90) counts against; the weakest decides, and the look comes out flower first
  (SUN_ORDER). Ordinary conditions = the whole Construct look. A dead plant is plain.
- Supersedes the 2026-12-10 "bloom only / stage 4" decisions.

## 2026-12-11 — Ordinary sun shows the Construct look; at most 40 dead stand
- Owner: "why do these flowers all look different from what I constructed — all dry grass". Cause: Styling "With
  sun" (the default) gave a share only for sun painted or above 50, so at the default Sun 50 every plant stayed
  plain (beige, desaturated) even in full bloom. Now the share is the light where the plant stands out of 50 (+ Sun
  care): ordinary sun = the whole look, shade or dull light = plainer.
- Owner's cap on dry plants: the 40 that died last stand dry; older ones fall over and lie as litter (cheap); both
  stay until Clean.

## 2026-12-11 — No numbers in the loop; the withered stay until cleaned
- Owner: remove the forecast bar and the round's numbers card ("too much unexplained data"); Grow is to see the
  garden in full bloom with some withered ones, then prune / clean; the withered are never taken away by themselves.
- Forecast.tsx removed; the Tend card removed (Select still shows a plant's state).
- Dead plants stay standing at their driest (GardenView holds their shown age at 44 % into the decline; gardenStore
  `isDryRemains`); pulled ones lie as litter. Both stay until Clean; remains no longer rot away (nutrients are still
  returned over ROT_DAYS). Watch performance in big neglected gardens: the dry plants are still drawn.

## 2026-12-11 — Dead and withering plants don't block sowing
- Owner: replanting where plants died should work; living plants keep the spacing rule (no two on one spot).
- `holdsGround` (seeds not yet up, standing plants) replaces "alive or not yet sown" for the spacing check and the
  plant cap in Plant brush, Area / Rows and self-sowing.

## 2026-12-11 — Grow jumps to full bloom
- Owner: plant and set up the system, Grow from all the conditions straight to full bloom, then clear weeds and so
  on and grow the next round. Grow steps (day / week / month / continuous) are gone; one press runs to the day
  most plants are newly in flower (Rounds `runToBloom`), still day by day with weather underneath.
- Plant now also has the system: Sun, Water, Feed, Wind brushes and the global sliders.
- The forecast follows: one "Preview full bloom" instead of +7 / +30 / +90 days.

## 2026-12-11 — Growth Forecast replaces the timeline
- Owner: preview 7 / 30 / 90 days under current conditions, jump between them without touching the real garden,
  time or history; forecasts are possible outcomes; only Grow advances the simulation.
- Done by running the real store forward from a kept copy of the garden (one 90-day run, states kept at 7 and 30)
  with its own copy of the weather, then putting the real state back exactly. No second simulator to keep in step.
  The autosave writes the real garden meanwhile; the scrubbable timeline (which could not rewind stress, damage or
  memory and skipped weather going forward) is gone.

## 2026-12-11 — Garden flow: Plant → Grow → Tend
- Owner: Construct → Plant → Grow → Tend → Grow…; Plant only sows, Grow only watches, Tend views and cares (and
  sows more), or skips care. Replaces Care / Grow / Observe. Same canvas, tools by phase, no new systems.
- Agreed details: Shape (and Vine) also in Plant; Fill removed; the global sliders only in Tend; Undo round kept.

## 2026-12-11 — Survival & Damage: health states and a chance of death
- Owner's P0.3: Healthy → Stressed → Damaged → Dead, plus Recovering; death from stress, duration, tolerance and
  chance (the log's "environment changes form but doesn't kill" was out of date: stress at 1 already killed, surely).
- Now stress (0 – 1) no longer kills by itself; `damage` (gardenStore, saved) builds while stress is past 0.6 and
  conditions are still bad, mends once fixed; death is a daily chance DIE_RISK × damage² (× 0.15 once fixed) ÷
  hardiness, certain at damage 1. `GardenPlant.died` keeps the cause that did the damage.
- Tuned so a 16-day drought from water 45 to 0 killed about a third and the rest recovered; 20 days killed all.

## 2026-12-11 — Weather as spells with strength, length and frequency
- Owner's P0.2: Heatwave, Drought, Heavy rain, Strong wind, Cloudy days, Gentle rain, each with random strength,
  duration and frequency; plants answer by their own tolerance.
- Spells (Rounds.tsx) replace the one-day events; they change the day's environment only, so every effect goes
  through the existing stress / memory / snap model and each kind's needs. New stress cause "Scorched", only while
  a heatwave is on (`gardenStore heat`), so ordinary sunny gardens don't change.
- Follow-up (same day): strong wind also strips leaves (`GardenPlant.stripped`, at most 70 %, 25 % a day in the
  worst wind, less on flexible plants); unlike snapped branches they grow back, 1.5 % a day while growing and a
  quarter of that once grown.

## 2026-12-11 — Turn-based ecosystem: Care, Grow, Observe
- Owner's pasted design: instead of everything running at once, a loop on one Garden canvas — Care (tools, time
  paused) → Grow (tools away, time runs a chosen step with weather) → Observe (time paused, summary) → Care.
- Time steps Next day / Next week (default) / Next month / Continuous; each round runs day by day in a fixed order
  (weather first, then gardenStore's day, then the view catches up), never a jump.
- Weather is chance only in Grow, as a day's change on top of the player's settings, restored after the round.
- Pages are Construct, Garden, Gallery (new: saved pictures in localStorage, newest first, ≤ 24).
- Replaces Let it grow and the Time panel (GrowRun.tsx removed); Observe keeps "Undo round" in place of Back to setup.

## 2026-12-11 — Reversible vs irreversible change
- Owner: grown branches, stem curvature, leaves formed, snapped branches and death stay; leaf posture, sway, petal
  opening, drought droop and passing color changes come and go.
- Irreversible: the grown form ratchets (gardenStore `GrewIn` h / v / l / t: the most height, count, leaf size and
  stem thickness reached under the remembered conditions; a poor spell later only slows new growth). Stem lean and
  branch direction come from the growth memory (eased only while growing, frozen after). Branches snapped by wind
  (`GardenPlant.broken`) and death (`cut`) are permanent.
- Reversible (today's conditions): petal opening, leaf droop and drought curl, head turning, bud drop, sway, wilt
  colour, Styling share.
- Same day, follow-up: crowding, soil nutrients and care brushes now feed the grown form too (`formUnder`), and the
  form grows toward what they allow at the memory's pace but never back: a crowd, poor soil or Shade / Drier only
  stop it gaining; thinning, feeding or caring let it gain again while it still grows. In GardenView a gain shows
  at once while the plant still grows; once grown, structure is the grown form only.

## 2026-12-11 — Growth memory; environment response is read, not designed
- Owner: appearance should come from environmental history, not today's conditions; grown stems shouldn't vanish
  when watering stops nor the structure flip when the wind turns. And Adjust (sun / water preference, wind bend,
  sun tracking) should be worked out, not set by hand; Try stays.
- `grewIn` per plant (gardenStore, saved): the sun, water and wind vector it grew under. Set to the conditions it
  came up in, then eased toward the current ones (time constant 30 % of its growing time) only until it flowers;
  frozen after. GardenView takes height, thickness, leaf and flower size, counts (vigor) and lean from it; flower
  opening, leaf droop and curl, head turning and bud drop follow today. Care brushes (care.ts) were already kept.
- Construct: Adjust is replaced by Traits, a read-only list (Best sun, Sun range, Best water, Water range, Wind
  bend, Sun tracking) from `derivedResponse`; the saved response is kept in step with the form.

## 2026-12-11 — Construct is the genotype, the Garden grows the phenotype
- Owner's research (phenotypic plasticity, phototropism, shade avoidance, turgor, thigmomorphogenesis) splits the
  Construct settings in two. Builds on the entry below (Lean out, care sets reach).
- Construct (genotype, kept): structure, leaf / petal / bud shape, petal number, symmetry and layers, arrangement,
  leaf pose template, color, pattern, material, Styling; crown Bunch hang.
- Garden (phenotype, removed from Construct, still in the Lab): height, stem thickness and bend, branches /
  bunches and bunch length, leaf count, size and angle, flower count and size, petal spread, bud count. The design's
  values stay as the species template (from its preset or the randomizer) that sun, water, wind, soil, crowding and
  care move it from.
- New environment effects (`lookOf`): shade avoidance (too little sun for the plant: up to +30 % height, −20 %
  thickness, fewer branches; sun lovers stretch most, shade plants hardly); steady wind (above 50: up to −15 %
  height, −12 % leaf size, +20 % stem thickness, less for flexible plants).
- Already in place: lean toward sun and downwind, water droop and size, sun flower size and opening, nutrients,
  bloom timing and lifespan by environment, roots by kind, wind seed carry.

## 2026-12-11 — Set up in Construct vs grown by care (phenotypic plasticity)
- Owner: what care can change after planting (like lean) should not be chosen freely in Construct but follow how
  well the plant is looked after; research which traits change and which are best set up first.
- Botany (phenotypic plasticity, reaction norms): genes fix a plant's form and its range; the place and care decide
  where in that range it lands.
  - Set up first (genetic, hardly changed by care): structure type (single, branched, spike, cluster, crown), leaf
    and petal shape, petal count, arrangement (phyllotaxis), inflorescence length and whether it hangs, colors and
    Styling, life timing.
  - Grown by care (plastic): lean and its direction (phototropism toward light, bent by wind), height (water,
    light), branch / leaf / flower / bud counts (light and water), leaf size (water), stem thickness (water; wind
    makes it sturdier, thigmomorphogenesis). Flower size is mostly genetic, a little plastic (sun).
- So: Lean and Lean direction are gone from Construct (Whole and the Stem form; still in the Lab) and plants stand
  upright by design (`care.ts upright`); in the garden they lean only toward the sun and downwind. Height, counts,
  leaf and flower size stay in Construct as what the plant can reach; `careLook` now always applies: untended about
  80 – 90 %, full sun and water 105 – 120 %, neglect down to 30 – 70 %; wind care thickens the stem.

## 2026-12-11 — Seedling only moves from Construct to the Garden
- Owner: in Construct the player should still see the plant; when planting they should not see it grown.
- Construct (editor, flower row, Classification tiles) always shows the grown plant and the full timeline. In the
  Garden, the Your plants tray shows seedlings and sown seeds come up as seedlings (germinate + 12 % of the
  vegetative time, stagger cut to 15 %), replacing "sown grown" while it is on.
- The switch moved to the garden's Scene panel ("Seeds come up"); gardenStore keeps a module flag set by reveal.ts,
  so the store does not import the player UI.

## 2026-12-10 — Big plants: a Crown structure and two leaf shapes, not a separate model
**Choice:** palms, bananas, bird of paradise, cycads and tree ferns are built by the same plant pipeline: a new
Structure **Crown** (`architecture.mode = "crown"`: every leaf in a crown at the trunk top, oldest outside and
drooping; flowers, buds and fruits on bunch stalks with `bunchLength` / `bunchHang`), and two new leaf shapes,
**Frond** (stalk + ~26 pairs of narrow leaflets in a V) and **Paddle** (stalk + broad oblong blade). Four new
families (Musaceae, Strelitziaceae, Cycadaceae, Cyatheaceae); the Palm became Arecaceae's preset. Six named starting
plants (`BIG_PLANTS` in taxonomy.ts) are always in Construct's Classification after the owner's presets.
**Why:** the task: "the player can start from a Palm and a Banana … change their form with the usual sliders, sow
them, they grow through their stages". A Structure + leaf shapes keep every slider, Growing State stage, Styling,
the garden's batching and the randomizer working for them for free; a hand-made model would not.
**Saved flowers unchanged:** every feature of the new families needs Crown or a Frond / Paddle leaf; changed
features of Arecaceae and Asparagaceae only widen ranges past the old slider ends; the needs adjustment compares with
the old small palm (`traitRef`). Checked: the owner's presets and 3 000 random old-style plants classify, get needs,
roots and response exactly as before. Spacing and roots change only for big crown plants (`bigCrown`).
**Light:** a frond is ≈ 670 triangles in the garden (20 leaflet pairs at garden detail), a palm ≈ 9 400 leaf
triangles, less than the avocado tree (≈ 23 000).
**Alternatives considered:** separate hand-built palm / banana meshes (no sliders, no growth stages); putting the
big leaves on the existing Rosette / Crown arrangement only (no bunches: bananas need a hanging bunch).

## 2026-12-11 — Styling comes with sun, flower first
**Choice:** in the garden a plant's Styling is brought out by sun (care, painted sun, garden Sun), part by part in a
fixed order (flower → stem), times the life-stage share. "Half-and-half" = styled flowers on a plain plant. Default;
"With life" and "Always" stay in the Scene panel.
**Why:** owner, 2026-12-11: sun should take a plain plant to its beautiful end state, with half-styled states between
(chosen over hybrid offspring and blending two Stylings).
**Alternatives considered:** all parts scaled together by sun (no half-and-half look); a random part order per plant
(breaks batching further).

## 2026-12-11 — Care is kept by the plant, pulses are transforms
**Choice:** brushing a plant stores care on the plant itself (no wear-off), and the look follows it in steps of 0.1.
The instant answer uses only the plant's group (scale, lean, twist) and a glow at its foot, so it runs every frame
without laying the plant out again; petals opening and colors come with the next care step.
**Why:** owner, 2026-12-11: Sun / Water / Wind felt one-sided; each should answer right away and shape the plant over
time. "Set up, then let it grow" (2026-12-10): care given stays, like the painted ground.
**Alternatives considered:** care that wears off (asks for constant upkeep); animating openness every frame (a full
layout per frame per plant, too slow).

## 2026-12-10 — Construct shows only the seedling
**Choice:** a view setting, not a change to the plant: specs and saving are untouched; every place outside the garden
shows `asSeedling(spec)`. On by default; "Show grown" turns it off for design work.
**Why:** owner, 2026-12-10: players should see only the seedling in Construct and find what it becomes by raising
it in their garden.
**Alternatives considered:** hiding the flower parts only (the stem height and leaves would still give it away);
removing the switch (the owner still needs to see the grown plant while designing).

## 2026-12-10 — Styling share by life stage
**Choice:** a stepped share per stage (the owner's table: 0, 5, 10, 30, 50, 100, 70, 20, 5 %), not a smooth curve:
each step is one shared material set per kind (batching) and one coat fade, instead of rebuilding every day.
Effects / drawn looks of a part's own appear from 50 %; below, the part is Natural with its own values scaled.
**Why:** owner, 2026-12-10: "do stage 4, Styling linked to the life cycle" (the professor's Austerity & Bloom).
**Alternatives considered:** a smooth share (rebuilds and breaks batching as it moves); scaling only saturation.

## 2026-12-10 — Effects become presets of parameters
**Choice:** the simple panel no longer picks effect shaders; Effects are presets over Light, Tone, Edge (and a
pattern for Video Synth), with two new parameters (Glitch, Heat light-map colors). The effect shaders stay for
Advanced and older flowers. The presets approach the old looks; they are not identical (no Soft Haze halo pass,
no Aura flat patches).
**Why:** last step of "Styling by parameters" (owner, 2026-12-10: "Yes, do Effects").

## 2026-12-10 — Drawing parameters replace the named global looks
**Choice:** the global setting is five parameters (steps, screen, size, outline, wobble) in one shader step
(drawing.ts) instead of choosing one of eight look shaders; the names are presets. Airbrush has no preset of its own
(its contour lines aren't a parameter yet); an old saved Airbrush loads Flat Paint.
**Why:** step 4 of "Styling by parameters" (owner, 2026-12-10: "Yes, do Drawing").
**Alternatives considered:** keeping look.ts's shaders and exposing their sliders (each look still a separate
recipe; no mixing, e.g. Pixels + Outline).

## 2026-12-10 — Edge parameters
**Choice:** per-part Edge fade, Outline and Grain (scene/edge.ts). Edge = min(facing the eye, distance from a
blade's rim by aAcross), so flat petals facing the camera still get a rim. The outline uses the part's color × 0.12.
**Why:** step 3 of "Styling by parameters" (owner, 2026-12-10: "Yes, do Edge"). Fading edges, grain and outlines
were locked inside Soft Haze, Frosted Grain and Ink.

## 2026-12-10 — Color parameters: Saturation, Contrast, Light map
**Choice:** three Color parameters on Natural: Saturation and Contrast change the part's color before lighting;
Light map (0 – 1) maps the lit brightness through shadow (main × 0.18) → main → second color (or a lighter main).
**Why:** step 2 of "Styling by parameters" (owner, 2026-12-10: "Yes, do Color"). Thermal's look is a gradient map;
as a parameter it works in any palette and mixes with the rest.

## 2026-12-10 — Styling by parameters, starting with Light
**Choice:** Styling is rebuilt around shared parameters, not effect names: 1 Light, 2 Color, 3 Pattern, 4 Edge
(per part), 5 Drawing (global). Effect names become presets that set the parameters. Done now: Light (seven
sliders + Start from), with a new `glow`.
**Why:** owner, 2026-12-10: "Styling is too messy; work back to shared parameters that reach the effects I have,
instead of repeating different styles like presets."
**Alternatives considered:** keeping surface chips with one slider each (the old way: one surface at a time).

## 2026-12-10 — Styling consolidated; Rendering global
**Choice:** the simple Styling panel is Color (with Color Distribution) and Surface (Material, Pattern, Effect).
Eight patterns become three families with the same three controls (Scale, Density, Intensity); Density is a new
threshold in the shared texture engine. Rendering is one setting for all plants (localStorage), applied in
PlantView to Natural parts only. Per-part looks from Advanced or Looks recipes are kept.
**Why:** owner, 2026-12-10, from the professor's review ("merge Styling that works the same way"; "Realistic,
Illustration, Print, Digital move to a global Rendering, not an overlay per plant"). The owner chose to do this
first ("I want to consolidate the current style first").
**Alternatives considered:** migrating saved flowers' per-part looks to Natural (would change the owner's flowers);
a Density per texture from each texture's own sliders (they differ; a threshold works for all).

## 2026-12-10 — Shapes can be hidden
**Choice:** a Shapes | Hidden view switch (store `hideShapes`, not saved). Hidden shapes aren't drawn, cast no
shadow and take no clicks; they still hold the vines, and show while the Shape tool is in hand.
**Why:** owner, 2026-12-10: "add a way to hide the shapes I drew": the vines should be able to make the picture
on their own.

## 2026-12-10 — Let it grow calculates ahead and plays keyframes
**Choice:** Let it grow advances the garden without drawing, takes 12 / 18 / 24 keyframes (season / year / 3 years)
once every plant has caught up, then plays them as a cross-fading time-lapse (0.55 s a frame) and ends on the live
garden. The camera is locked while frames are taken.
**Why:** owner, 2026-12-10: "Let it grow is very laggy, is there an alternative?" → "Calculate, then frames". Live,
every plant rebuilt as it grew (3–4 frames a second); the calculation alone is cheap.
**Alternatives considered:** only the final image (no growth seen); a lower-quality live run (still slow with many
plants); updating plants less often (choppy).

## 2026-12-10 — Water competition by root overlap
**Choice:** `waterTakenMap` (gardenStore): for each pair of standing plants closer than 0.6 × (roots A + roots B),
each takes 6 × overlap × the other's growth from the other's water; at most 30 a plant; whole numbers, cached per
day. The painted water itself is not used up.
**Why:** owner, 2026-12-10: "Resource Competition" (thinning and weeding give the others more) was missing its water
part once painted water became a lasting condition.
**Alternatives considered:** plants drinking the field again (makes watering a chore, against "set up, then let it
grow"); the full root reach (every plant in the owner's garden hit the cap).

## 2026-12-10 — Fixed views
**Choice:** five views: 3D (free), Top (polar 0, 10.5 m), Front (polar 1.2, 10 m), 45° (polar 0.95, azimuth 45°,
10.5 m), Low (polar 1.45, 6.5 m). Fixed views lock turning, not zoom.
**Why:** owner, 2026-12-10, from the professor's feedback ("Fixed Views: planting, irrigation and composition");
3D and Top only covered the first two.

## 2026-12-10 — Vines stop at full growth
**Choice:** a vine's shown day is capped at VINE_FULL (= 60 × 1.1 / 0.35 ≈ 189 days, past which vineLayout
changes nothing) and, while the garden plays, it is laid out every half garden day. Plant stress redraws only from
WILT_FROM, in steps of 0.1.
**Why:** owner, 2026-12-10: "still a bit laggy". During Let it grow 10 vines laid out every frame took it from 34 to
3 frames a second.

## 2026-12-10 — Garden glass without transmission
**Choice:** in the garden (inside the batch) a part's Glass is drawn see-through (opacity 1 − 0.55 × glass),
glossier (roughness × (1 − 0.5 × glass)) and with its reflections boosted, on a standard material, not with three's
transmission. The Builder and Lab keep real glass. Vines get the garden's detail caps (`garden/gardenParts.ts`).
**Why:** owner, 2026-12-10: "lighten the styled flowers". Transmission renders the whole scene again each frame.
**Alternatives considered:** dropping the Mix layers in the garden (would change the look the player made).

## 2026-12-10 — Garden triangle budgets
**Choice:** in the garden a part built of pieces gets at most 2 000 triangles (was 40 000): first simpler primitives,
then an even share of the pieces, each up to 1.8 × bigger so they cover the same; Fused parts melt on an 18 grid
(was 26). The Builder and Lab keep full detail.
**Why:** owner, 2026-12-10: "it has got laggy". The garden was GPU-bound: 41 million triangles, one small part of 462
pieces copied ~570 times. Now 15 million.
**Alternatives considered:** lower resolution (pixel ratio 1 saved only ~25 %); fewer shadow casters (little gain).

## 2026-12-10 — Set up, then let it grow
**Choice:** the garden is a system the player sets up and then lets grow, not a care game. A Grow bar (bottom centre,
`play/GrowRun.tsx`): pick A season / A year / 3 years, Let it grow (40 s, tools faded), it stops on the final image:
Save image, Grow on, Back to setup (restores plants, ground, stress, day as set up), Keep. Painted water lasts
(no drying, no drinking, no seeping; channels still carry it). The garden no longer grows while the player is away.
**Why:** owner, 2026-12-10: "the user sets up a system and lets the flowers grow freely, to see what the final image
looks like; isn't it too much like a game now?"
**Alternatives considered:** keeping the care tools as the main loop (rejected by the owner); removing stress and
death (kept: they are part of the system and shape the picture).

## 2026-12-10 — Root range and reproduction from the form
**Choice:** `plant/roots.ts`: roots = (0.2 + 0.45 × stem length + 4 × stem thickness) × the family's habit, 0.15 –
1.3 m; water and nutrients are read at the best of the foot and 8 points at 0.7 × roots (those × 0.85), and the plant
feeds over its roots. Spreading by family: wind (6 – 10 seeds, 1.5 – 6 × spacing, downwind with the wind), offsets
(1 – 3, beside it, closer than seed, come up more often), spores (8 – 12, far, only where water ≥ 55), dropped seed
(3 – 6, near); taller plants send seed further.
**Why:** owner, 2026-12-10: "做根系范围和繁殖方式" (the biological genes in the ecosystem design).

## 2026-12-10 — Local wind in steps
**Choice:** each plant's wind (strength and direction from the Wind brush) is rounded to steps of 10 and 30°.
**Why:** the sway is part of a plant's materials, so exact painted wind gave nearly every plant its own materials and
broke the garden batching (73 sets for 96 plants, ~1 340 draw calls a frame; owner: "it has got laggy").
**Alternatives considered:** the wind per copy in the batch (no steps; more work in the shader, later if needed).

## 2026-12-10 — Regular watering makes a steadier plant
**Choice:** a per-plant steadiness 0 – 1 (`steady` in the garden store, saved like stress), worked out in
`stressStep` every quarter day: water in its range (no Thirsty / Too wet) adds 1 per 10 days, a dry or waterlogged
spell takes 1 per 7 days. A steady plant gains stress at (1 − 0.5 × steady) of the pace and blooms nearer its best
(bloom quality + 0.35 × steady, at most 1), so care can lift a poor bloomer above 0.5 and give it its Styling. Global
irrigation counts as watering too. Checked: a plant watered 12 days then dry 5 ends at stress 0.24, a fresh one 0.35.
**Why:** owner, 2026-12-10: "做规律浇水长得更稳" (the professor's "regular watering → steadier").
**Alternatives considered:** steadier as less random form (genes are fixed per plant); faster growth (thirst already
slows it, so watering already speeds it back).

## 2026-12-10 — Thirst slows growth
A thirsty plant grows slower until its first flower opens: its age runs at 1 − 0.7 × thirst of its pace (30 % when
as dry as it gets), done every quarter day in `stressStep` by moving `sowDay` on, as Prune does. It works whether
"Plants can die" is on or off; once in flower thirst only stresses it (slowing then would just lengthen flowering).
The Select panel says "Thirsty, growing slowly". The timeline before today shows the slowed plant the new way.
**Why:** owner, 2026-12-10: "做缺水时长得慢" (the professor's "Too little water → grows slower").

## 2026-12-10 — Not every plant blooms its best

**Choice:** a bloom-quality gene (`genes.bloom` = hash ^ 0.4: 5 % below 0.3, 28 % below 0.6, 22 % above 0.9).
Short of 1 by `s`: flowers −45 % × s in size, −40 % × s as open, vigor −35 % × s (fewer flowers and buds), slightly
darker, and below 0.6 a light fade (wilt up to 0.18). Applied after the other genes (`bloomLook`), before pruning
and stress, so care can still make a poor bloomer worse but not better than its best.
Below 0.5 (about one plant in six, `POOR_BLOOM` in GardenView) it never gets its Styling: plain all its life, even
in bloom (owner, same day: "the poor ones shouldn't have the crazy textures").
**Why:** owner, 2026-12-10: "not every plant can bloom into its most beautiful form".

## 2026-12-10 — Wider individual variation, colour per plant

**Choice:** genes (from the plant id) widened: height ±0.38, flower ±0.3, vigor ±0.5, leaf / thick ±0.28, droop ±16°,
flowering pace ±0.35; new: life and decline ±0.25 (never before it has flowered; the store's `timingOf` so ends,
time-lapse and decline all use it), flower openness ±0.15, a lean of its own up to 9° in a random direction (added
to the sun / wind lean), whole-plant brightness ±0.16 and a warm / cool shift. Sown size 0.8 – 1.25 (was 0.9 – 1.1);
each leaf / flower's own size ±15 % and brightness ±0.09 (were ±10 %, ±0.06). Sowing uses each plant's own flowering
age. Colour goes through the per-copy instance colour, one number per copy (fraction = brightness, whole part =
warm / cool step; `scene/tint.ts`), so batching and the copy data stay as they were.
**Why:** owner, 2026-12-10: "more individual variation: growth speed, size, every parameter random; texture and
material parameters can vary too".
**Alternatives considered:** varying material settings (gloss, pattern, translucency) per plant: each plant would
need its own material and leave the shared batch (much slower with many plants); colour per copy gives most of the
look for none of that cost.

## 2026-12-10 — Blue-white sky, white bed slab

**Choice:** the garden's backdrop is a gradient (`#d9e8f6` low up to 35 % of the height, easing to `#86b6e4` at the
top (first `#eef4fa` / `#9fc7ec`: too pale, the owner could not see the bed); dark at night with the real sun); PhotoPost's plain backdrop follows the same curve (`backgroundTop`). The bed is
a white slab 8 × 8 m, 12 cm thick (pure white top, `#dfe5ed` sides, not tone mapped) with a soft blurred shadow under
it, offset a little; plant shadows still fall on the invisible plane on top. The clipping plane that hid roots under
the floor moved down below the slab (the slab hides what is just under the surface).
**Why:** owner, 2026-12-10: "so the player knows where they can plant".
**Changed:** the 2026-12-09 all-white world (white background, invisible floor). The camera starts farther back
(0, 5.4, 8.2; the 3D view after Top returns to 9.8 m) so the whole bed is in view.

## 2026-12-10 — Plants sown grown, growing in at once

**Choice:** a seed sown by hand is given the age of a plant in flower today (germinate + vegetative + bud), and it
grows in on screen from a seed over 4 s, slow in and slow out (`GardenPlant.born`, GardenView `targetDay`), as a
drawn vine does. The stagger (Spread) now spreads plants within their flowering (a dab and each seed up to 4 % of the
life cycle each, older only) instead of delaying them: a bed still opens unevenly, nothing waits as a bud. Not every
seed comes up still; self-sown seedlings still start as seedlings.
**Why:** owner, 2026-12-10: "after Plant it should grow out right away too".
**Changed:** the 2026-12-09 staggered start (up to 12 % + 12 % later) no longer applies to sowing by hand.

## 2026-12-10 — Vines grow as they are drawn

**Choice:** a vine stroke on a shape makes the vine at its third point (already grown, no grow-in) and extends it
with the stroke (`addVine(stroke, true)`, `extendVine`); while drawn it regrows at most every 90 ms (the newest
skeleton wins, a late one still shows if nothing newer came), afterwards only once things settle, as before.
Vines drawn the old way (with no pen held) still grow in over 4 s.
**Why:** owner, 2026-12-10: "see it while drawing, not after lifting the pen".
**Open:** the owner also asked about painting an area (covering a patch of a shape with vines); not built yet.

## 2026-12-10 — Vines strictly on surfaces

**Choice:** a vine stroke takes points only on shapes: off a shape the pen lifts (it used to fall back to the ground
plane, unbounded, so a stroke slipping off a tube jumped far away and the vine crossed the air to it). Moving onto
another shape (> 10 cm away) ends that vine and starts a new one there. The main stem drops gap points with no surface
under them and stops at an old jump through the air (gap > 30 cm whose middle is on nothing). Branches no longer hang
off edges: they turn down around the edge (45 / 90 / 135°) to stay on the surface, or end.
**Why:** owner, 2026-12-10: "a strand appears far away; I want it strictly on the surface".

## 2026-12-10 — Draw in the air and on surfaces, one mode

**Choice:** Draw has no separate air mode. A stroke starts on the ground or a shape; the pen then sits on a
see-through sheet facing the camera at the start's depth, unless a surface (shape or bed) is nearer under the
pointer, where it follows that surface. Dragging up rises into the air; over the ground or a shape it follows them;
in the Top view the sheet lies flat. Shift: surfaces only. The pen follows the window's pointer, so it keeps going
over the sky. Rise still arches the whole stroke.
**Why:** owner, 2026-12-10: "why only on the ground", then "why not one mode".
**Alternatives considered:** a separate Air mode (owner preferred one); Shift to lift (vertical mouse = height).

## 2026-12-10 — Drawn shapes (tubes), and vines keep their form

**Choice:** Shape → Draw (owner picked Tube only of Tube / Extrude / Lathe / Lift): drag on the ground or over a
shape; the stroke (the first surface under the pointer, a point every 4 cm, kept every 8 cm) becomes a smoothed tube
with round ends (`GardenProp.type "tube"`, `path`, `thick`). Thickness 1 – 40 cm; Rise 0 – 2 m lifts the middle into
an arch (sin along its length, ends stay where drawn). A green preview follows while drawing. Edit: move, Scale,
Thickness, Height, Turn, Delete, as other shapes. Vines climb it like any shape (host by its bounding sphere).
Vines: the skeleton now grows from the vine's own settings only. Sun / Water / wind no longer regrow it (that
re-laid every branch: owner, "the form changes when I use Sun and Water"). They set how far along it is (35 – 100 %),
how many leaves / flowers show (the same ones each time) and their size.
**Why:** owner, 2026-12-10: shapes were "not free"; vines jumped to a new form.

## 2026-12-10 — Formal and Cottage planting

**Choice:** for the owner's garden types (Formal, Wild, Cottage, Minimal, Clustered), two gaps closed in the Plant
brush. *Formal:* with Seeds = 1 the seed lands exactly under the pointer; Grid (Free / 0.5 m / 1 m) snaps it, with
grey grid lines on the ground; Mirror sows the same again across the bed's centre line (x = 0, drawn green), and a
mirrored pair is one decision (same flower, both come up or neither, same start, mirrored turn). *Cottage:*
Shift-click flowers in Your plants to mix them with the one in hand (dashed outline); each seed is one of them at
random; picking a flower normally clears the mix. Neighbours of another kind count 0.45 toward crowding
(`MIXED_CROWD`): at 0.55 m apart a bed of one kind is crowded (1.71, stressed), a mix of three is not (0.59).
**Why:** owner, 2026-12-10: Formal and Cottage were only partly possible (no exact placing; dense mixes died of
crowding).
**Alternatives considered:** a separate Row / Line tool (Grid + Exact covers it); a mixed-seed pick list in the brush
panel (Your plants is already where flowers are picked).

## 2026-12-10 — Survival built

**Choice:** as planned (entry below), with these details: stress lives in `state.stress` by plant id (not on the
plant, so small changes don't redraw it; GardenView reads it in steps of 0.05). Each cause is 0 – 1: sun / water from
how far outside what the plant bears (`rangeFit` 0.8 at the edge → 0 at 30 beyond; "Too dark" only below its best
sun), poor soil below 25, crowding above 0.8, wind past its tolerance. Total capped at 1.5; seedlings ×1.3; stress
rises total / 14 a day while total > 0.05, else falls 1 / 7 a day. At 1 its `cut` is set (decline). Look: wilt from
0.3 dries leaves, flowers, buds (wither ×0.75) and stem (×0.5), leaves droop up to +28° and shrink 20 %, flowers 30 %;
from 0.6 vigor drops up to 60 % (fewer flowers and buds). Select shows Healthy / Under stress / Wilting / Struggling /
Dying and the causes. Scene "Plants can die" (On; not saved, like "Styling shows"). Saved with the garden; the days
away (≤ 30, a day at a time) stress up to 0.6.
**Why:** owner, 2026-12-10.
**Known:** global settings count too: the owner's current garden (Sun 24, Water 0, Wind 83) would stress most kinds.

## 2026-12-10 — Plants can die from long bad conditions (planned)

**Choice:** a per-plant stress (0 – 1) from where it stands, every quarter day of played time: too dark (after
shading), too dry, too wet, poor soil, crowded, too windy, each against what the plant can bear. About 14 days of
steady bad conditions kill it; it recovers in about 7 once they are fixed. Wilting (lower leaves, yellowing) from
0.3, no new buds and early flower drop from 0.6, decline (`cut`) at 1, then litter and rot as usual. No marker; the
Select panel names the cause. A Scene switch "Plants can die", On by default. Days away stress at most to 0.6.
Plan in GAME_DESIGN §4; not built yet.
**Why:** owner, 2026-12-10, with the Ecosystem design §4 ("bad conditions for long: wilts and dies"). This replaces
2026-12-09's "the environment shapes plants and doesn't shorten lives" for local conditions.
**Alternatives considered:** 7 days (harsh) or 30 (only long neglect); a floating marker over plants in trouble;
the switch Off by default.

## 2026-12-10 — Prune cuts a plant back in time

**Choice:** a Prune tool (after Thin). A dab cuts back every standing plant under the brush that is at least
budding (age ≥ germinate + vegetative − bud) and not yet declining: its `sowDay` moves so its age becomes
germinate + 0.78 × vegetative (leafy, nearly full height, just before buds), so it regrows, buds, flowers again and
its end moves that much later. `pruned` counts cuts (max 3); GardenView makes it +15 % vigor and −5 % height per
cut (`prunedLook`). A cut also lets it drop seed again.
**Why:** the owner's Ecosystem design §7: care that keeps a bed flowering; deadheading is what gardeners do.
**Alternatives considered:** cutting off only spent flowers (the growth model draws flowers from the plant's age,
not a list to remove); cutting to half grown (looked like a seedling).
**Known:** moving `sowDay` rewrites the past: going back on the timeline shows the pruned plant as if sown later.

## 2026-12-10 — Variation per plant from its id

**Choice:** each garden plant has genes made from a hash of its id (`plant/environment.ts` `genesOf`; two hashes
summed, so most plants sit near the norm and a few stand out): height ±20 %, flower size ±16 %, vigor (how many
flowers, leaves, branches) ±35 %, leaf size and stem thickness ±12 %, leaf droop ±8°, and pace ±18 % on germinate,
vegetative and bud. GardenView multiplies them onto the look after sun / water / crowding / nutrients, and uses the
varied timing for the plant and its bloom styling. Life and decline don't change, so its end, litter and
self-sowing stay where the store puts them.
**Why:** the owner's Ecosystem design §6: plants of one kind differ in growth, size and form, and flower at
different times, so a sown bed doesn't look cloned.
**Alternatives considered:** genes stored with each plant (more save data, and nothing to gain until breeding);
varying growth speed over the whole life (every store rule that uses the life would need the per-plant timing).

## 2026-12-10 — Ground brushes switch to the Top view

**Choice:** picking Sun, Water, Feed or Wind eases the camera to Top (the same 700 ms move as the 3D | Top switch);
leaving them for another tool eases back to 3D. If the player picks a view themselves meanwhile, that choice stays
(`ViewSwitch` `auto`, remembers whether Top came from a brush).
**Why:** owner: these four paint the ground, which reads best from above.
**Alternatives considered:** stay in Top after leaving (the owner's plants are best seen in 3D).

## 2026-12-10 — Water spreads, plants drink it, channels guide it

**Choice:** a fifth field, `chan` (0 – 1, saved ×100). Every quarter day after drying, `spreadWater` moves the
watered part (above 0) between neighbouring cells, 40 small conservative steps: soil 0.6/day in all (a patch widens
~0.5 m in a week), plus 0.24 per step between two channel cells, so water poured into a channel runs along it about a
metre a day. Painted dryness (below 0) is the soil and doesn't move, but water can seep into it. Grown plants drink
1.2/day from watered ground at their foot (never below 0). Irrigate is a third mode of the Water brush, Channel (with
Rub out and Clear channels), not its own tool; a channel stroke is filled in between pointer events. The overlay draws
channels pale grey, blue where water is in them. The env brush panels now get the taller dock (right tools lifted).
**Why:** the owner's Ecosystem design §3 / §7; a reason to water carefully (it spreads and is used up) and a way to
water a long bed from one spot.
**Alternatives considered:** directional flow along the drawn stroke (needs a direction per cell; diffusion along
the groove reads the same at garden scale); Irrigate as its own toolbar tool (toolbar already long).

## 2026-12-10 — Vine merged into the Plant tool, brush snaps to shapes

**Choice:** the Vine tool is gone. With the Plant brush, when the pointer is over a shape the green brush glow lies
on the shape's surface (oriented to it, brush size; the ground ring hides), and a stroke that starts there becomes a
vine along it (the same stroke-to-vine as before; it may run on over the ground). A stroke that starts on the ground
sows as before. The Plant panel has a Seeds | Vines switch (the dock fits one): Vines shows the vine settings and
Plant / Edit vines (Edit vines: click a vine to pick it, then change, regrow, swap flower or delete; clicks don't
sow). The switch only shows once the garden has shapes or vines; opening Vines lifts the right-hand tools like a
side panel does, to make room. Shared brush glow moved to `garden/brushGlow.ts` with the `snap` flag.
**Why:** owner: "把 vine option 和 plant 合并, 如果有 object 的话笔刷自动吸附在那个 form 上, 像 Blender 然后自动 vine".
**Alternatives considered:** a vine-or-seed toggle on the brush (the owner asked for it to happen by itself);
both settings stacked (the dock is too short).

## 2026-12-10 — The garden's light comes from the Sun direction

**Choice:** with the real-time sun off (as now in the player garden), the key light — in the default and Cinema
lights — sits at the garden's Sun direction (`env.sunDir`) at its old height, instead of a fixed corner. One sun:
the drawn shadows, the plants' lean and the shading all point the same way, and turning the Sun direction dial
turns the shadows. With the real-time sun on, the light still follows the clock.
**Why:** owner chose this over a natural / manual light choice or dropping shading (2026-12-10).
**Alternatives considered:** a Light-panel switch between real-time and manual sun (later, if the real-time sun comes
back: it would turn `sunDir` with the clock); no shading.

## 2026-12-10 — Shading from taller neighbours

**Choice:** each standing plant's height = stem design length × size × how grown (`heightOf`). Its shadow is a
soft disc 0.6 × height away from the garden's Sun direction (`env.sunDir`), radius 0.55 × height (`shadowOf`). A
plant gets shade from every neighbour taller than 1.1 × itself whose shadow covers it, weighted by how far inside it
stands and how much the other towers over it, capped at 1 (`shadeMap`, whole days, steps of 0.05, cached like
crowding). Shade takes up to `SHADE_SUN` 55 off its local sun, so the existing sun response (sparse, fewer flowers)
does the rest. The Sun brush overlay adds the shadows in grey.
**Why:** the owner's Ecosystem design §3 / §5: layers in the garden, and a reason to thin a tall plant.
**Alternatives considered:** reading the rendered shadow map (GPU readback, follows the real-time clock light
rather than the garden's sun); ray tests against plant meshes (slow for 150 plants).
**Then:** the key light was fixed at one corner while the shade follows `env.sunDir`; fixed the same day (next entry).

## 2026-12-10 — Nutrients, decomposition and the Feed brush

**Choice:** a fourth 64×64 field, `nutr` (offset from 50, like sun / water). Each quarter day (`soilStep`) every
standing plant takes 0.35/day × how grown it is around its foot (reach 1.5 × spacing), and every piece of litter
gives back 26 × its size spread over its 60-day rot. Litter darkens, flattens and shrinks to nothing over those 60
days. Plants read the soil in steps of 5 (`nutrientLook`): poor soil −40 % flower size, −45 % flower count, a little
shorter and fewer leaves; rich soil up to +20 / +25 %. The Feed tool paints it (Fertilize / Deplete) and shows it on
the ground. Saved with the garden; old saves start at 50.
**Why:** the owner's Ecosystem design (§3, §5, §7, §8): what the player does with the dead (sweep or leave) should
show in how the next plants grow, so tidiness has a cost and neglect a gift.
**Alternatives considered:** per-plant nutrient stores (no picture on the ground, and nothing to paint); litter that
feeds the soil all at once when it dies (no reason to leave it lying).

## 2026-12-10 — Bloom look change is a coating from the flower down

**Choice:** replaces the pixel dither. The two views (old look frozen, new look) meet at a front that sweeps from the
top of the plant to the ground over 2.2 s (in-out cubic): above it the new look, below it the old one; the front
wobbles a little (two sines of the world x / z) and the incoming look carries a thin pearly film (cosine palette,
also a little glow on MeshStandard / Physical) along it. Height is the drawn point's world y (after
`project_vertex`, so stems built in the shader and copies are right), measured against the plant's real height:
PlantView writes its layout's top (stem tips, flowers, buds) into the fade object, and GardenView packs height (cm)
and progress into the one float the shaders get (`encodeFade`: ±(2 × cm + progress)).
**Why:** owner: the dither "flashes" and should be a metamorphosis starting at the flower, like a coating. Using the
stem's design length as the height made the first half of the change show nothing (a curved plant is half as tall).
**Alternatives considered:** the dissolve's `uDsTop` (the design stem length, wrong for curved / young plants);
measuring in the mesh's local space (wrong for shader-built stems and batched copies).
The flashing error the owner saw was `FadeContext is not defined` from a hot reload mid-edit, not in the code.

## 2026-12-10 — Bloom look change cross-fades with a pixel dither (replaced the same day, see the coating entry)

**Choice:** when a garden plant's look flips (plain ↔ Styling), its old view stays mounted (frozen on its last day,
own driver) beside the new one for 1.6 s with an in-out cubic ease. Each pixel shows one look: a screen-space hash
with complementary thresholds (`scene/fade.ts`): fade > 0 drops pixels below it, fade < 0 keeps only those below it.
Batched copies read the plant's fade from the 4th texel of its row in the plant texture (the spare .w); the meshes a
plant draws itself (stem, roots) get a uniform holding the plant's fade object. Shadows cross over too (the depth
materials are patched the same). The two views sit in one keyed list, so the leaving one is not rebuilt.
**Why:** owner asked for a fade after the instant switch. A dither needs no transparency sorting and the two looks
always cover the plant exactly, whatever their materials are; it also reads like the dusty dissolve the plants
already have when they die.
**Alternatives considered:** alpha blending (sorting problems with many see-through materials, and a see-through
plant mid-way); a blend inside every material shader (16 materials × their layers); reusing the death dissolve's
noise (top-down wave, not complementary).

## 2026-12-10 — Ecosystem design adopted; Styling only in bloom

**Choice:** the owner's "Digital Garden — Ecosystem System" replaces the "Care as the picture" plan in
`GAME_DESIGN.md`, with a status per item and a build order. First item built: in the garden a plant wears its
Construct Styling only while it blooms (from half-way through budding to the end of flowering, `bloomStyle.ts
inBloom`); the rest of its life every part is Realistic in its own Form colors with Mix off (`quietParts`, cached so
plants share batches). A store flag `bloomOnly` (default on, not saved) with a Scene panel switch In bloom / Always.
The seed warm-up compiles both looks.
**Why:** design §8 and the professor: the strong looks are a moment, the garden moves between austerity and bloom.
**Alternatives considered:** styling only the flowers (the plant's stem and leaves would stay loud); a cross-fade
between the looks (needs a blend in every material shader; later if the instant switch feels abrupt).

## 2026-12-10 — Care layer 2: self-sowing

**Choice:** when a plant that got through half its flowering dies, it drops 3–6 seeds within 3 × its spacing; each
comes up with the sowing chance (`sproutChance`, the water there) 5–30 days after. The new plants are marked `wild`;
the parent `sowed` (once only). Only played time sows (in `tick`, every quarter day), not timeline jumps, and only
plants that died within the last 30 days, so an older garden doesn't sow all its history at once. MAX_PLANTS and the
sowing spacing still apply. Clean removes seeds still to come up under the brush.
**Why:** the professor's untended half of the garden "went crazier"; self-sowing is how neglect spreads, and
cleaning (deadheading) is how a gardener keeps order.
**Alternatives considered:** a per-flower setting to turn it off (later, if wanted); offspring as a new species with
variations (later: would need spec mutation).

## 2026-12-10 — Care layer 2: dead plants leave litter until cleaned

**Choice:** a dead plant (after its decline, or pulled with Thin) leaves remains on the ground: 1–3 fallen stems, 2–6
dry leaves, 5 faded petals if it had flowered, in its own part colors dried toward straw browns. They stay until Clean
sweeps them (`GardenPlant.cleared`, on the quarter day). Thin now marks a plant `pulled` instead of deleting it. All
remains are one InstancedMesh of flat boxes (`garden/Litter.tsx`), rebuilt per quarter day.
**Why:** the professor: a tidy gardener's bed has no dead material, a looser one does, and you can tell whose garden
is whose. Plants still blow away as they die (the owner's "scatter" death); the remains are what is left on the ground.
**Alternatives considered:** keeping the dead plant model lying down (heavy: a full plant per corpse); remains that
rot away by themselves (would erase the difference neglect makes).

## 2026-12-10 — Care layer 2: seeds come up by chance, crowding, Thin

**Choice:** in the garden, each sown seed comes up with a chance set by the water where it lands (40 % at 50, 10–85 %);
the ones that don't are simply not added. Seeds may land at 35 % of the spacing (was 80 %). A plant's crowding (sum of
1 − d / reach over neighbours standing that day, reach 1.5 × spacing) weakens its look. A new **Thin** tool pulls the
most crowded plant under the brush per dab, and does nothing once the patch has room.
**Why:** the professor: most seeds sown straight in the ground don't sprout, and a good gardener thins so the rest
grow strong. Tying sprouting to water links it to layer 1; Thin gives care a visible reward.
**Alternatives considered:** a fixed 25 % chance (too harsh with 3 seeds a dab, and ignores watering); showing
seeds that failed (nothing to see yet); Thin choosing at random (crowding is what a gardener judges).
Side effect: beds sown densely before now count as crowded and look a little weaker.

## 2026-12-10 — Care as the picture: watered ground dries, a locked Top view

**Choice:** following the professor's critique, the garden should show how it was cared for. The plan, in layers, is
in `GAME_DESIGN.md` "Care as the picture". First step, built: the water a Water brush adds halves every 7 garden days
(also over the days away), while painted dryness and shade stay; and a **3D | Top** switch under the axes tile eases
the camera to straight above and locks turning there (zoom still works), then back to where it was.
**Why:** a stroke that waters forever is a setting, not care; fading water makes repeated care visible. The Top view is
where irrigation is planned and where planting can make pictures.
**Alternatives considered:** local water shortening a plant's life (no: since 2026-12-09 the environment shapes the
plants and doesn't shorten lives); drying while dragging the timeline (no: the field is today's ground, not a
history, so only played time and days away dry it); dry ground recovering too (no: dryness is like the soil).

## 2026-12-10 — No Motion in the player's Styling

**Choice:** the player's Styling has no Motion. It is gone from Advanced, from the Randomizer's Keep chips (now
Color · Material), and from recipe application (a Look no longer sets `animation`). AnimationSpec, the shaders and the
Builder / Lab controls stay, and a saved plant's animation still plays.
**Why:** owner chose "Remove it" after the second Styling review (point F).
**Alternatives considered:** keep Motion (the earlier choice); delete the animation data too (would break old saves
and the Lab).

## 2026-12-10 — Simple Styling keeps the player's choices apart from what is drawn
**Choice:** material.simple stores surface / rendering / texture choices; one read and one write function derive
the material fields from them. Effects are their own row; unsupported combinations are greyed with a note, never
silently converted. The shaders are unchanged.
**Why:** second review: switching looks lost Bumps / Holes, Pearl and effects overwrote other choices, Whole hid
differences, and Color and Texture both offered patterns.
**Alternatives considered:** splitting MaterialSpec.type into surface / rendering / effect types (a renderer and
save-format change, not needed for the player to see independent choices); rebuilding the effects as composable
layers (left for when a combined shader can match their look).

## 2026-12-10 — Player names describe the look, data ids stay
**Choice:** rename labels only (styleNames.ts, chip lists, starter names, a display map for owner looks named by
number); MaterialType / ColorBy values unchanged.
**Why:** owner found names confusing; changing ids would break old saves and recipes.
**Alternatives considered:** renaming the stored values with a migration (risky, no visible gain).

## 2026-12-10 — One texture engine and one color mapping
**Choice:** Pattern, Mask, Input and Color by Texture share `scene/texture.ts` (prefixed GLSL names per user); every
ramp goes through `colorMap` (shift, levels). New fields optional, defaults change nothing.
**Why:** three copies drifted (Sharp/Bleed only on Pattern); a fix or feature now lands everywhere, and Color by
Texture comes almost free. Memory stays about the same.
**Alternatives considered:** keep the copies (cheaper now, keeps drifting); one big shader per material (harder to
stack with the existing patches).

## 2026-12-10 — Styling in four modules over the existing materials
**Choice:** players style with Surface, Color, Rendering and Texture (play/SimpleStyle.tsx), plus Looks (recipes);
the full editor stays under Advanced. The modules only write the existing MaterialSpec / ColorSpec; no shader was
merged or removed.
**Why:** owner found Styling too complex. A review sorted the 16 materials by how they are drawn (surface, rendering,
effect, color mapping). The player-facing split helps at once. The suggested shader merges would bring risk with
nothing players can see, and were not render-tested.
**Alternatives considered:** grouping the 16 styles by mood (only reorganizes the menu); the full modular shader
refactor (later, if needed); removing Motion (kept at first; removed
the same day, see "No Motion in the player's Styling").

## 2026-12-10 — Planted plants follow their flower; response fixed per flower, as curves
**Choice:**
- *(Replaced 2026-12-13: editing a flower leaves the planted ones as they are.)*
  Garden plants keep pointing at their flower: editing a flower changes every plant of it. Duplicate is the way to
  keep an old version.
- The environment response is saved with the flower when it is made, from its family. It no longer follows form
  edits; Auto recomputes it once.
- Sun and water use an optimum plus a range (a bell), not a multiplier.
- Sun tracking comes from the family.
**Why:**
- Owner chose to keep the sync: it is simple, adds no data, and the garden is always drawn with the latest brush.
- A design review found that a leaf edit could turn a plant from sun-loving to shade-loving.
- Real plants have a best range: too much is as bad as too little.
- Petal size has nothing to do with phototropism.
**Alternatives considered:**
- Frozen copies per planted plant (bigger saves, edits don't reach the garden).
- Asking on save.
- Separate requirement / storage / tolerance / sensitivity sliders (too many for players).

## 2026-12-10 — Construct Styling: recipes first, Fine-tune for the rest
**Choice:** with a part picked, the right panel shows only the recipe tiles; the full color, material, mix and motion
settings open behind a Fine-tune button (closed by default). Material B is edited in place under Mix. A Classification
pick can be undone until the flower changes again.
**Why:** owner found Styling too technical for players. Recipes cover most looks; the settings stay one click away.
Undo instead of a confirm dialog, because the owner does not want confirm popups.
**Alternatives considered:** a reduced material list for players (loses looks); a confirm before Classification
(owner dislikes confirms).

---

## 2026-12-10 — Environment response comes from the plant's form, with an optional override
**Choice:** how strongly a plant reacts to sun, water and wind (plant/response.ts) is worked out from what the
player built. Sun and water come from the classifier's needs; wind bend comes from stem slenderness; sun tracking
comes from the flower. Construct shows it as words, and Adjust lets the player set any value; only set values are
saved, so the others keep following the form.
**Why:** players build forms, not physiology tables. Derived reactions look right without explaining them ("the
thin one bends most"), and the override keeps control for unusual ideas. Owner agreed 2026-12-10.
**Alternatives considered:** all manual (a burden, mostly left at default); all automatic with no override (too
little control for a drawing tool).

## 2026-12-10 — Drawn vines grow in by themselves; the timeline is optional
**Choice:** a vine you draw grows in over 4 s on its own. It is sown 60 days back, so on the timeline it is already
grown today. Its skeleton is built in a Web Worker.
**Why:** the owner wants to see the result as soon as they draw ("the timeline is for when it's wanted"), and a
stroke should not stall the garden.
**Alternatives considered:** sowing at today and leaving growth to the timeline (needs Play or a drag to see
anything).

## 2026-12-09 — White garden background; local Sun and Water brushes
**Choice:** the Botanical garden is always white (the real-time sun and night are off for now). Sun and Water
can also be painted locally: a 64×64 field added to the global values, so the sun makes plants lush or sparse
(more or fewer leaves, flowers and branches) and the water makes them tall and big or short and thin.
**Why:** owner, idea 1 of docs/GROWTH_TOOL_RESEARCH.md; a white background is the look the owner wants now.
**Alternatives considered:** idea 2, a drawn volume filled by space colonization, kept as the Shape tool
prototype.

## 2026-12-09 — Sun, Water and Wind shape the plants instead of deciding their life
**Choice:** the garden's Global Sun / Water / Wind become controls of how plants look, like a growing drawing tool
(owner: "more sunlight makes larger petals, more water makes the stems thicker"). The environment no longer
shortens a plant's life. Each slider is 0–100 with its own Reset; 50 = the plant exactly as designed in Construct.
- Sun: petal / flower and leaf size, how open flowers are, colour saturation. Stems bend toward the sun
  (phototropism) and flower heads turn to face it.
- Water: stem thickness, plant height, leaf fullness (upright vs drooping), growth speed.
- Wind: stems bend downwind, leaves sweep to the downwind side, sway amount.
- Wind has its own direction dial. The sun has its own direction dial too, dragged freely like the wind one (owner
  chose this over following the scene light), so it can differ from the shadows.
Every effect goes through per-plant numbers (layout / assembly, stem rings, the batch's per-plant shader row),
never through rebuilding part meshes, so the shared geometry and batching stay.
**Why:** with fixed tolerance ranges the global controls only made some plants decay earlier, and the plants all
looked the same.
**Alternatives considered:** the full "Control System" spec (docs/CONTROL_SYSTEM_RESEARCH.md); the owner wants
this simpler version first. Still open: changes show at once vs only grow into new growth (recommended), and
whether natural ageing stays (recommended).

## 2026-12-09 — Garden bed is an 8 × 8 m square with a 150-plant cap
**Choice:** the garden floor and the sowing area are a square, 4 m from the centre to each side (was a 5 m circle);
sowing stops at 150 plants (standing plus seeds still to come up), and the brush panel shows "Plants n / 150" and
"Garden full". Replaces the 2026-12-08 "no cap".
**Why:** owner: a bounded bed keeps memory down. Memory follows the plant count, not the area (the 5 m circle could
hold ~4,000 plants at the smallest spacing), so the cap is what bounds it; the square sets the bed's shape.
**Alternatives considered:** only a square (barely helps memory); only a cap on the round bed.

## 2026-12-08 — Player site type and spacing follow the owner's reference: 14 px text, 40 px blocks, 13 px gaps

**Choice:** The player site uses one text size (14 px), black text only, 40 px blocks and a 13 px margin and gap (`--m` in the editor). The owner confirmed 13 px over the earlier 0.5 rem (8 px).
**Why:** The owner's portfolio-page reference: one text size, with blocks spaced about a third of a block apart.
**Alternatives considered:** 0.5 rem (8 px) margins (the owner's earlier choice, replaced by this one).

## 2026-12-08 — Player site is English only, without grey notes

**Choice:** The player site shows no Chinese and no grey small notes. Player-only strings are written in English. The shared editors keep their bilingual labels for the owner tools, and the player site strips the Chinese while rendering (`useEnglishOnly`, a MutationObserver in PlayApp.tsx). Hints, `.zh` spans and read-outs are hidden with CSS.
**Why:** The owner asked for it. Rewriting every shared label would also change the owner tools, which stay bilingual.
**Alternatives considered:** A language flag passed into every shared control (many files to touch, and plain JSX text would still slip through).

## 2026-12-08 — Player site follows the owner's Figma flat look (replaces glossy pills and glass)

**Choice:** The whole player site (`src/play/play.css`) uses the visual language of the owner's Figma frame NewlyFormed 482:160:
- a white page and #f6f6f6 shapes;
- #d9d9d9 for whatever is picked, for secondary buttons (Randomizer) and for slider tracks;
- black 16 px medium labels;
- 37 px pill corners and 13–15 px panel corners;
- **no shadows or gloss anywhere.**

The flower editor matches the frame strictly, including the 164 px Styling column. Hover keeps only the tuned #motion springs (a slight swell plus a shade darker) and a press squish. The pointer light spot is gone. Green is no longer used for "picked".
**Why:** The owner asked for the design to be followed strictly, with every button's shadow removed and the untouched screens brought into the same visual language.
**Alternatives considered:** Keep the glossy pills outside the editor (rejected: two visual languages).

## 2026-12-08 — Reference looks are Layer Styles first; Aura is both

**Choice:** Aura 光晕 is a Style 风格 in Layers A / B and on every flower part (`scene/auraMaterial.ts`). The screen effect version (`scene/auraFx.ts`) stays too. Future looks from the owner's references start as a Layer Style.
**Why:** The owner has said several times that new looks belong in Layers, not only in the after-effects (后期). A Style can be layered, masked with Mix and sent to parts. A material can't paint the background, so the glow past the outline is a halo shell (like Dream's), added on top.
**Alternatives considered:** Screen effect only (the first Aura, rejected by the owner).

## 2026-12-08 — UI motion is tuned in the browser (#motion), saved to motion.json

**Choice:** Button motion numbers are CSS variables, saved in `src/play/motion.json` and tuned on the owner-only `#motion` page beside the real controls. In dev, Save writes the file.
**Why:** Pointer-following light and spring feel can't be judged in Figma, and numbers tuned there would have to be redone in code anyway. Tuning the real controls gives exactly what players see. Figma stays for screen flow, Rive for animated assets.
**Alternatives considered:** Figma Smart Animate / ProtoPie prototypes (no handoff, no pointer light); localStorage-only overrides (wouldn't reach the live site); Copy-JSON only (Copy is kept as a fallback).

## 2026-12-08 — Button hover is liquid glass, not an outer glow (superseded the same day by the flat Figma look)

**Choice:** Hovered pill buttons swell, lift, and get a light spot that follows the pointer; pressing squishes them like jelly. There is no outer glow ring.
**Why:** The owner asked for no outer glow and a liquid-glass style. Green stays for what is *picked* (flower parts, selected tools), not for hover.
**Alternatives considered:** The green glow ring (the previous version); real backdrop blur/refraction (no visible effect on the white page).

## 2026-12-08 — The title page shows on every visit

**Choice:** The player site always opens on the "Cyber Garden" title; returning players skip only the tips.
**Why:** The owner couldn't find the title page after the first visit. The title is the way into the site, and it costs only one click.
**Alternatives considered:** Skipping the title for returning players (the first skeleton did this).

## 2026-12-08 — Player site is the public page; owner tools move behind URL hashes

**Choice:** No hash = the player site (`src/play/`: Title → Construct → Botanical Garden). The owner tools are at `#builder` (Flower Builder, was the default page), `#lab` and `#digital`, and only the owner tools show the mode tabs.
- The player editor reuses the builder's store and editors: `Panel.tsx` now exports `PartForm`, `PartStyle`, `ArchitectureControls` and `PART_SECTIONS`.
- Part picking is a `PartPickContext` in `scene/Plant.tsx`: when it is present, a green glow overlay is drawn and pointer events are reported.
- The garden reuses `src/garden/`, with species editing (`editKind`), select, `kindMeta` (which flower a species came from) and `realSun`.

**Why:** The owner said players must never see the Lab or the Builder. Reusing the existing editors and garden gives a working skeleton fast (the owner asked for a skeleton first), and changes to the shared editors reach both pages.

**Alternatives considered:**
- A separate player build or a second HTML page. That means more setup, and the owner tools would drift apart from it.
- Copying the editors into `src/play/`. That duplicates a lot of code.

## 2026-12-08 — Player garden grows in real time, dark at night; perf work deferred

**Choice:**
- **Real time:** Garden speed is 1 day per real day. The timeline skips ahead, and the garden is saved in localStorage with the days away added on return.
- **Sun:** It follows the local clock on a simple 6:00–18:00 arc, and at night the background and lights go dark.
- **No limit:** `MAX_PLANTS` is now Infinity, and the kept history is 3000 plants.
- **Species edits** in the garden are kept in Construct when the player chooses "overwrite" or "save as new".

**Why:**
- These are the owner's answers (GARDEN_UX.md §8.7).
- The owner asked not to spend much effort on performance yet ("不用太耗费心力"). Instancing per species, LOD and cached growth are noted as the next performance step.

**Alternatives considered:**
- Sped-up garden time (the Digital Garden's 10 days/s).
- A real sun model with latitude and season. Too much for the skeleton.

## 2026-12-08 — Garden answers: species editing, no limits, real date and sun, intro as tips

**Choice:** The owner answered GARDEN_UX.md §8.4. The answers are recorded in §8.5.
- **Species / Color / Materials** edits one species already planted, and every plant of that species updates. This is today's sown "kind", edited in place. It is not a whole-garden change. The Select inspector may also change just the selected plants.
- **No limit** on constructed flowers or on garden plants.
- **Clean** is the erase brush.
- **Date and clock:** the real date and local time, and the sun's position follows the real time.
- **Intro:** the owner left it to me. I chose the title over a live 3D garden, then learn-by-doing tips, skipped on later visits, with "?" to replay.

**Why:**
- Species editing keeps each player's per-flower designs, and still allows a quick change to a whole bed.
- Tips shown where they are needed are read; a text page is skipped.

**Alternatives considered:**
- A whole-garden color / material override. It would overwrite every plant's design.
- A one-page text intro.

**Risk:** "No limit" needs performance work: shared geometry and instancing per species, LOD or impostors for distant plants, and cached growth stages. Today the cap is 40 (`MAX_PLANTS`).

**Still open (GARDEN_UX.md §8.6):**
- What the garden looks like at night.
- Whether growth uses sped-up garden days or real time, and which one the timeline shows.
- Whether a species edit syncs back to its Construct flower.

## 2026-12-08 — Player site: Title → Intro → Construct → Botanical Garden; Builder and Lab are owner-only

**Choice:** The owner's sketches (recorded in `docs/GARDEN_UX.md` §8) set the player flow:
1. Title "Cyber Garden"
2. Intro
3. Construct: a row of the player's flowers, any number of them. Editing one uses hover-to-glow part picking, a Form panel on the left and a Styling panel on the right, Name and Save, and a timeline of that plant's life.
4. Botanical Garden: date and clock, an XYZ view gizmo, and a Global Control for wind, sun and irrigation. Plant / Select / Clean tools on the left, Scene / Light / Filter on the right, and a timeline at the bottom.

Players never see today's Builder 造花工具 or the Lab 实验室; those are the owner's tools.
**Why:** Players should plant only flowers they made themselves, and the owner's tools have too many controls for players. This replaces the earlier "Garden as home" proposal in GARDEN_UX.md §2.2 / §5.
**Alternatives considered:** Garden as the home screen, with the Builder and Lab opened from a seed (GARDEN_UX.md §2.2).
**Still open:** These are only suggestions and need the owner's answer (GARDEN_UX.md §8.4):
- Merge Title and Intro, with learn-by-doing tips.
- Make the right "Species / Color / Materials" panel change only the selected plants.
- Let Clean mean the erase brush.

## 2026-12-08 — Airbrush chrome is a painted fake reflection
**Choice:** the Airbrush metal is the reflection vector (turned to world space) looking up a hand-painted world:
sky above a bright horizon line, a dark band and ground below, plus one glint, tinted by Dark / Light / part color.
**Why:** the owner wanted the metal of the airbrush poster. Real environment maps give photo chrome; the airbrush
chrome look is the stylized sky/horizon/ground split, and a level horizon keeps it reading as metal while orbiting.
**Alternatives considered:** Natural metalness with an HDR environment (photo look, not airbrush).

## 2026-12-08 — Airbrush look: contour lines from screen-space facing
**Choice:** a new drawn look (mode 8 in look.ts). The parallel colored outlines are bands of the pixel distance to the
silhouette, estimated as facing / fwidth(facing) (and the blade rim the same way), not extra geometry.
**Why:** the owner's airbrush poster: soft sprayed shading plus several colored lines tracing the outline. One pass in
the fragment shader works on every part and with Growing State, and the lines stay a fixed width on screen.
**Alternatives considered:** inverted-hull outlines (one mesh per line, wrong on thin blades); post-process edge
detection (whole-screen, can't color per part).

## 2026-12-08 — Dying leaves get eaten, not just browned
**Choice:** leaf blades die with patchy yellowing, spots, holes and bitten edges in the fragment shader (noise in the
flat blade's own space, cut with discard, also in the shadow), per copy, scaled by a Damage setting. The plain
wither color change is switched off for them.
**Why:** the owner's reference: a dying leaf is a patchwork of yellow and green with holes and bites, not a uniform
brown. Discarding pixels costs nothing extra in geometry and works with the pose.
**Alternatives considered:** cutting holes in the geometry (rebuild per leaf, breaks instancing).

## 2026-12-08 — Leaf pose in the vertex shader, per copy
**Choice:** leaves are built flat and posed per copy in the vertex shader (midrib walked in 12 steps + cross-section
fold / roll / wave + twist), varied by the instance index, with a family default pose (auto) like the flowering
habit. The old fixed −0.3 shear droop is gone.
**Why:** one mesh drawn in one call can still give every leaf its own pose. Stepping along the midrib keeps the
length and lets tips hook over. The young-leaf fold and drying work on the same flat blade, in order.
**Alternatives considered:** baking a few pose variants on the CPU (more draw calls, still repeats, and
unfold / wither would have to undo the bend).

## 2026-12-08 — Style Input reuses the mask's texture code

**Choice:** Input 输入 (`scene/texInput.ts`) builds its texture with the mask's own code. `mix.ts` now exports `textureGlsl(prefix)` and `textureSetup(prefix, …)`: the mask uses prefix "Mx", Input uses "Ti". The Input has its own texture picker, independent of the mask.
**Why:** The owner wants to pick textures for a style the same way as for the mask ("就像遮罩那样方便调整"), and the mask must stay unchanged. With one shared code path the same choice looks identical in both places, and B can carry a mask and an Input at once without name clashes.
**Alternatives considered:**
- Reading the mask's own texture: it is tied to B and to the mask's settings, and A has no mask.
- A new Color By option: it gives color only, and is per vertex on Natural, so the detail would blur.

## 2026-12-08 — Frosted Dream grain is in screen pixels

**Choice:** Frost's grain is hashed from `gl_FragCoord` (1–4 px cells), not from the surface position.
**Why:** The reference look is print / film grain at pixel scale. Grain pinned to the surface would be finer than a pixel on small parts and shimmer as the plant turns.
**Alternatives considered:** Object-space grain (attached, but it aliases). Screen grain from the PhotoPost pass (that covers the whole picture; Frost needs grain only on its own parts, and grain that also moves the gradient read).

## 2026-12-08 — Blender shaders are rebuilt by hand as Natural settings, not imported

**Choice:**
- The owner's Blender node examples are rebuilt inside Natural:
  - Roughness 粗糙度, Metal 金属, Glass 玻璃, IOR 折射率 and Dispersion 色散, on three's `MeshPhysicalMaterial`.
  - A new Hammered 锤纹 pattern: smooth Voronoi F1 ^ 2.5, the same node chain as in Blender.
  - Four Lab starters that copy the examples.
- Metal and glass parts get their own reflection boost: room light × (1 + 5 × max(metal, glass)).
- The Lab now has the same faint room environment as the Garden (0.15).

**Why:**
- Blender procedural nodes cannot be exported (`docs/BLENDER_SHADERS_RESEARCH.md`). Built in our system, they stay live, adjustable and work on generated plants.
- The scenes keep the room light faint so plain flowers stay soft, which made metal and glass flat and black. The boost fixes that for those parts only.
- The Lab had no environment at all, so metal and glass had nothing to reflect. It now also matches the Garden.

**Alternatives considered:**
- Baking textures in Blender (fixed images, needs UVs).
- MaterialX import (both sides support only part of the nodes).
- Raising the environment for every flower (changes the soft default look).

## 2026-12-08 — Randomize stays inside the family, checked by the classifier

**Choice:** Randomize jitters the numbers of the current family's preset and keeps the family's shape choices.
Each result must still classify as that family, or it is retried. The simple default scene is white, no ground,
no Photo Look.
**Why:** the owner said a random cactus must not turn into a daisy. Using the same classifier the Plant Type card
shows makes "same family" mean exactly what the card says.
**Alternatives considered:** fixed per-family ranges for every parameter (more tables to keep in sync with the
presets and the classifier).

## 2026-12-08 — Wear is on by default for plain Natural parts

**Choice:** plain Natural parts (no Pattern, no Image) get Wear 自然痕迹 at 60%, including old saves (a missing
`wear` counts as the default). One procedural mark drives color, roughness and relief together.
**Why:** the owner asked for "stage 2" on all flowers' default state: real-world traces instead of one flat color
and one roughness constant.
**Alternatives considered:** opt-in (the default flower would stay plastic); adding it on top of Patterns too (the
owner scoped it to the default state; it can be widened later).

## 2026-12-08 — Cinema light is a choice next to Soft, not a replacement

**Choice:** the "stage 3" light from the owner's video is Scene → Light → Cinema 电影光, with Darkness and Warm/cool
sliders. Soft 柔光 stays the default, so existing flowers and saves look the same until the owner switches.
**Why:**
- Cinema cuts the light from all around. That is the point of stage 3, but it also changes every saved flower and the white-world look.
- With a choice, the owner can compare and decide.
**Alternatives considered:** replacing the lights outright (simpler, but every existing flower would change at once).

## 2026-12-08 — Materials and textures go on the flower, not on the screen

**Choice:** looks the owner asks for are materials on the parts (Material → Style), edited in the Lab and sent to
parts. The Hydra glitch chain is therefore also a material style, "Hydra 故障纹理", drawn in each part's (across,
along) surface coordinates. The Glitch screen effect stays as an extra and is not the main path.
**Why:** the owner said so directly: "所有 material 和 texture 都是应用在花本身上的，不是后期 effect". A surface
texture sticks to the part as it moves, and it can differ per part and be mixed by layer A/B masks.
**Alternatives considered:** baking the screen effect into an image texture (Use on A/B). It still exists, but the
picture is fixed to one view and low resolution.

## 2026-12-08 — Glitch 故障画面: our own Hydra-style ops, not hydra-synth

**Choice:** the glitch look is a screen effect in our own GLSL (`scene/glitchFx.ts`), with a fixed chain of
Hydra-like steps and one slider group per step. It is not a live-coding box, and hydra-synth is not used. In the Lab,
the result becomes a texture through "Use on A / B" (the picture becomes the layer's Image color) or Save PNG.
**Why:** the owner asked for "more control to make my own textures":
- Sliders per stage give that without writing code.
- Our own code avoids hydra-synth's likely AGPL license and a second WebGL canvas.
- It keeps one pipeline: the Garden and the Lab share the effect and the editor.
**Alternatives considered:**
- A, hydra-synth on our canvas: exact Hydra, but license and a second canvas.
- A free-form node or code editor: more power, much more UI. The node editor was already dropped from the plan.

## 2026-12-08 — Lab motion is part of the experiment

**Choice:** The Lab has one Motion (the same AnimationSpec a flower part has) for both layers; it is saved in
recipes and Send copies it to the part along with Color + Material + Mix.
**Why:** the owner wanted animation in the Lab; Glitch / Dream only show their full character when moving. Treating
it like the rest of the experiment keeps "what you see in the Lab is what the flower gets".
**Alternatives considered:** a preview-only motion in the View box (would not reach the flower, so the flower would
look different from the Lab).

---

## 2026-12-08 — Pattern thumbnails: grey value, made on demand

**Choice:** The picker's pictures show each pattern's 0–1 value in grey (white = strong / where B shows), drawn on
demand on one offscreen renderer from the real GLSL, one per tick, cached per visit; a ▦ grid opens them.
**Why:** grey is what a mask and a Pattern's strength actually use, the same for all ~55 patterns; drawing from the
real shaders keeps pictures true without shipping image files; one per tick keeps the page responsive.
**Alternatives considered:** pre-made PNG files (go stale when a pattern changes); TSL textures in their own colors
(prettier, but not what a mask uses).

---

## 2026-12-08 — Recipe pictures from the tray canvas; built-in starters

**Choice:** Save stores a small JPEG of the tray (read from the canvas with `preserveDrawingBuffer`). Five built-in
starters plus B&W print sit above the saved recipes as picture tiles; starters without a picture show their ramps.
**Why:** step 5 of `docs/LAB_UI_RESEARCH.md` ("presets first", pictures over words). Reading the canvas from the
page avoids shared module state, which broke under Vite hot reload. 96 px JPEG keeps localStorage small.
**Alternatives considered:** rendering starter thumbnails offscreen at load (slow, many shaders); PNG (bigger).

---

## 2026-12-08 — Core vs More folds in the shared material editors

**Choice:** Each group keeps its few main controls visible; the rest go into a "More 更多" fold, closed by default,
remembered per kind of group (not per part), with a note in its title when anything inside is changed. Applies to
the Garden and the Lab (the owner agreed).
**Why:** step 4 of `docs/LAB_UI_RESEARCH.md` (Blender sub-panels, progressive disclosure). The note keeps the rule
"never hide a setting that is on". Remembering per kind means opening Pattern More once opens it for every part.
**Alternatives considered:** per-part memory (more clicks); tabs inside the editor (too many for a 300 px panel).

---

## 2026-12-08 — Lab: layer list + one editor, mask belongs to B

**Choice:** A and B are rows in a small layer stack (B on top, eye on B); only the selected layer's editor shows.
B's editor starts with Mask & Blend, then its material. No separate Mix section.
**Why:** step 3 of `docs/LAB_UI_RESEARCH.md`, after Substance Painter's layer stack: two full editors open at once
doubled the page, and the mask is what defines B, so it sits with B and comes first.
**Alternatives considered:** tabs A / B / Mix (hides that B is drawn over A, and splits B from its mask).

---

## 2026-12-08 — Lab: making at the top, output at the bottom, view on the canvas

**Choice:** Random / Swap / Reset in a sticky toolbar; Save / Send / Load in a sticky footer with one part menu
(Send can be undone once, Load asks first); Spin / Background / Mono effect in a View box over the 3D tray;
B&W print moved to a Recipes section as a starter.
**Why:** step 2 of `docs/LAB_UI_RESEARCH.md`: the most used actions were 3–6 screens down, and view settings were
mixed with material settings. One part menu replaces two identical rows of 6 buttons that were easy to confuse.
**Alternatives considered:** tabs for Make / Use (hides the output while experimenting); keeping two button rows.

---

## 2026-12-08 — Lab cleanup: show only what the Lab uses, never hide state

**Choice:** In the Lab, Leaf look 叶片质感 / Photo show only when the material already has them on (e.g. loaded
from the leaves), instead of always or never; Color By drops Piece (no pieces in the Lab) unless already set;
Layer B has a visible On/Off switch (and "off" in its section title); B and Mix start closed.
**Why:** The owner found the Lab too messy (`docs/LAB_UI_RESEARCH.md`, step 1). Hiding the leaf controls outright
would hide settings that still render; the B switch fixes "Apply B&W print" turning B off with no way to see it.
**Alternatives considered:** always hide leaf look in the Lab (hidden state); keep B always on after B&W print
(changes the preset's look).

---

## 2026-12-08 — Garden time can be scrubbed: dead plants are kept
**Choice:** plants are never deleted when they die, only hidden outside [sowing day, end]; the Time slider sets the
day directly (pauses; "After jump" decides whether it plays on). Going back clears declines that began later.
**Why:** the owner wants to jump to any time and then continue or not; keeping the plants makes going back exact
without storing snapshots.
**Alternatives considered:** snapshots of the garden per day (memory, and still wrong after edits).

## 2026-12-08 — Digital Garden is a white world
**Choice:** no soil or grass, white background, an invisible shadow-only floor; everything below the floor is
clipped away (seeds, roots).
**Why:** the owner's request; the plants are the picture. Without soil the underground parts would show.
**Alternatives considered:** a flat white floor mesh (shows an edge and a horizon line).

## 2026-12-08 — Digital Garden: environment sets lifespan, sowing snapshots the seed
**Choice:** the garden's sun / irrigation / wind scale each family's life by how well they fit its needs (product of
three fits, min 10 %); the stages keep the family's own days, so a short life cuts off flowering. Sowing snapshots
the seed (editing it later changes only what is sown next). Each plant is a full builder plant, max 40.
**Why:** the owner asked that the global settings change the lifespan of different families; keeping the stage
days means a bad garden shows as "dies young / never flowers", which reads clearly. Full plants keep the look the
owner designed.
**Alternatives considered:** stressed plants ageing faster (they would still flower, just rushed); cheap instanced
stand-ins for many plants (later, if gardens need more than 40).

## 2026-12-08 — Flowering habit changes the way to full bloom, not full bloom
**Choice:** each family's habit (habit.ts) only shapes the bud, the opening and the end; at full bloom every petal is
exactly where the owner designed it. No day / night opening rhythm for now.
**Why:** the owner designs the open flower in the builder; a habit that changed it would fight the design. With a
whole life in ~20 s of Play, a daily rhythm would flicker.
**Alternatives considered:** a permanent open pose per family (e.g. lily reflexed) on top of the design.

## 2026-12-08 — Fused whole flower grows by skinning, petals dissolve in place
**Choice:** the melted flower is melted once (fully open) and bent per frame in the vertex shader, every vertex
following its two nearest petals with soft weights (linear blend skinning, data in a float texture per head). In
scatter death its petals dissolve where they are instead of flying.
**Why:** re-melting per frame is too slow and pops; skinning keeps one smooth shape whose joins stretch. Melted
petals flying off would drag the shape apart.
**Alternatives considered:** pre-melting ~8 openness steps and switching (jumps between steps, 8× build time).

## 2026-12-07 — No dust particles in scatter death
**Choice:** removed the drifting dust (Dust.tsx); the dissolve itself (noise holes with pale edges) is the whole effect.
**Why:** the owner asked to take it out.
**Alternatives considered:** keep it behind a toggle (not wanted).

## 2026-12-07 — Dissolve dust is stateless points
**Choice:** the drifting dust is one `THREE.Points` whose grains are placed each change from the dissolve progress
(sampled sources + release times), not a simulated particle system.
**Why:** the decline is scrubbed with the Day slider as well as played; a stateless function of progress always
matches the dissolve exactly and costs nothing when idle.
**Alternatives considered:** a GPU/CPU particle simulation (needs state, breaks when scrubbing backwards).

## 2026-12-07 — Scatter death dissolves the plant in place (no retract)
**Choice:** in scatter death the plant no longer grows backwards into the soil; everything dissolves where it stands,
top first, with the same noise-discard shader as the petals and a matching shadow depth material.
**Why:** the owner wants the whole flower to dissolve with its petals, like Still's ink-wash fading, not shrink.
**Alternatives considered:** keep the retract and add dissolve on top (two motions at once read as busy).

## 2026-12-07 — Scatter flowers go at their fullest; dissolve in the shader
**Choice:** in scatter death a flower never wilts; its petals blow away at its fade day (or at the plant's death),
over ~3 s of Play, carried by the plant's own wind, and dissolve via a per-copy `aGone` (seed + amount) noise discard.
**Why:** the owner's reference (Still, after teamLab) shows petals leaving a flower at its fullest; our flowers had
already wilted before the decline, so nothing visible blew away. Dissolving in the shader costs nothing extra and
keeps each petal's holes stable while it flies (seeded, in rest-shape space).
**Alternatives considered:** dust particles (more geometry and state), shrinking only (the previous look, reads as
vanishing rather than dissolving).

## 2026-12-07 — Surface-mapped patterns use the existing (aAcross, aAlong), not real UVs
**Choice:** a per-pattern Map 贴法 switch; surface mode reads the aAcross / aAlong every geometry already has
(ensureAlong), with round parts passing the angle as cos/sin so the wrap has no seam. New surface patterns are
appended after the TSL ids (SURFACE_FIRST) in the same patternAt list.
**Why:** the reference's look comes from patterns that follow each shape; our 3D solid patterns can't do that.
Every part already has these coordinates, so no UV unwrapping is needed, and Mix masks keep working.
**Alternatives considered:** real UV unwrap of every geometry (big), triplanar projection (doesn't follow blades).

## 2026-12-07 — Mono black-and-white effect as a screen effect
**Choice:** Effect mode "mono" in Effects.tsx (one pass: grey, contrast, halation from two rings of taps, softness,
grain), its own `effect.mono` settings, and a one-click pattern set in the panel.
**Why:** the reference's glow and grain are photographic, i.e. screen-space; keeping it an effect lets any material
be used underneath. Own settings so it doesn't disturb Dream's.

## 2026-12-07 — "White world" recolors the environment, not the plant
**Choice:** `scene.world = "white"` turns ground, grass, backdrop, haze and background white (uniforms on the soil
and grass shaders, plain white backdrop in PhotoPost, weaker vignette); the plant's own materials are untouched.
**Why:** the owner wants an all-white world as a setting; keeping the plant colored makes it the only subject, like a
white photo studio. Done with uniforms so switching worlds doesn't rebuild the ground or grass.
**Alternatives considered:** only setting Background to white (soil and green grass would stay), whitening the plant too.

## 2026-12-07 — Grass ported from GrassSystemThreeJS, as tufts, on the plant's wind
**Choice:** our own `scene/grass.ts` using that repo's method (one instanced draw, circular-arc blades shaped in the
vertex shader), not its code or textures as-is. Blades grow in tufts in noise patches, never on the planted mound,
and use the plant's wind uniforms and clock.
**Why:** an even carpet of blades looks like a lawn shader; real ground near a garden flower is clumpy with bare soil.
Sharing the wind makes the whole scene move as one. Casting no grass shadow keeps ~85 fps.
**Alternatives considered:** running / copying the repo (it is a whole soil studio with PBR photo textures and
EffectComposer — we already have our own soil and post), card-based grass textures (look flat up close).

## 2026-12-07 — Photo look as our own two-pass post, only for realistic materials
**Choice:** a hand-written post chain in `PhotoPost.tsx`:
- the scene goes into a target with a depth texture;
- then an AO pass and a DOF + backdrop + haze + tone-map pass;
- it is on only when all parts are Natural / Pearl and no screen effect is on.

**Why:**
- Depth from the actual render includes our shader motion. three's GTAO / Bokeh passes re-render depth with override materials and would miss wind and bloom.
- Drawn looks, Dream and Glitch write final display colors, and tone mapping them again would change them.
- No new dependency.

**Alternatives considered:** @react-three/postprocessing (N8AO, DepthOfField): a new dependency, and it needs the same material caveat.

## 2026-12-07 — Realism defaults: wind and petal look on by default; IBL without downloads
**Choice:**
- Wind (30%) and the Petal look (60%) are on by default, also for saved plants that don't have the fields.
- Soft light comes from three's generated RoomEnvironment, not an HDRI file.
- Plants cast shadows but don't receive them.

**Why:**
- The owner's goal is a natural look; a frozen plant or a plastic petal reads as fake whatever the shape.
- An HDRI would be a download from a third-party CDN.
- Shadow maps ignore our vertex motion, so self-shadows would slide as the plant moves.

**Alternatives considered:** drei `<Environment preset>` (fetches HDRIs), N8AO / SSAO (new dependency).

## 2026-12-07 — Petal bloom bend in the shader, not a baked VAT; scatter death as growth run backwards
**Choice:**
- Petals bend procedurally in the vertex shader (`scene/bloom.ts`), driven by each petal's openness and wilt.
- Scatter death = the petals fly off (in `assemble.ts`, per petal), then the grower is evaluated at a day running backwards from `life`. One-off events stay as they were at `life`: cotyledons, seed, yellowed old leaves, flowers that already faded.
- Toon is one more drawn look in `look.ts`.

**Why:**
- A VAT baked from Blender (what Codrops "Still" does) only fits one fixed flower shape, and our players design their own petals.
- Running growth backwards gives a retracting stem, folding leaves and shrinking roots for every architecture without new layout code.

**Alternatives considered:**
- VAT for fixed presets (possible later if the owner provides a Blender pack).
- A reveal-front stem cut (Still's `uv.x > growth` discard); it needs a separate path per architecture.

## 2026-12-07 — Growing State v1: grow the designed plant, not a second model
**Choice:** the finished plant from the builder is the end state; the grower only answers "how far along is this
organ today" (size, open, wither) and layout.ts places the same organs at that state. Cotyledons are one generic
oval for every class; drying is a shader color change (yellow → brown) per copy, not new geometry; the camera
scales with the plant's height so a 1 cm seedling and a 1 m plant are both readable.
**Why:** every existing part, material and animation keeps working while growing, and the owner's design is never
changed by the growth settings.
**Alternatives considered:** per-class cotyledon shapes (later, if wanted); swapping in a separate seedling model.

## 2026-12-07 — Growing State: full life cycle, two time modes, per-class timing
**Choice (owner):** both an editor time slider (look at any moment) and real day-by-day growth in the garden; the
cycle starts at sowing (seed → germination) and goes through flowering, fruiting, wilting and death; each plant
class has its own cycle length; every part's growth settings are filled in automatically from the class and the
owner can adjust them. Method: per-organ birth time + Beta growth curve (docs/GROWTH_RESEARCH.md), calibrated with
the owner's time-lapse compilation (youtube QYMPB9Wkw6s, which shows a Day counter and temperature on screen).
**Why:** matches how real plants grow (organs one after another, each its own S-curve) and keeps today's designed
plant as the end state, so the builder is unchanged.
**Alternatives considered:** scaling the whole plant up (not realistic); a full L-system engine (our forms already
come from layout.ts parameters).

## 2026-12-07 — TSL Textures: copy MaterialX noise bit for bit, check against the live library
**Choice:** our GLSL uses the same hash (Bob Jenkins lookup3, 2/3/4 args), gradients, scales (0.6616 / 0.982) and
Worley metric (squared distance) as three's MaterialX nodes, and each texture is compared with the original rendered
live at default params (`compare.html` vs. the library's own page).
**Why:** with the same noise the formulas give the same picture, so the original pages are a ground truth; smaller
differences (sqrt vs squared, vec2 vs vec3 noise) changed looks a lot and were only visible side by side.
**Alternatives considered:** our own cheaper hash (fine-looking but different layouts, can't verify by eye).

## 2026-12-06 — TSL Textures as one-value patterns in our own GLSL
**Choice:** add the TSL Textures list as new `PatternType`s written in plain WebGL GLSL, each returning one 0–1 value,
inside the existing `patternAt()`; one catalog (`scene/patterns.ts`) feeds every menu; menus became a grouped dropdown.
**Why:** our materials are WebGL `onBeforeCompile` patches, not TSL / WebGPU node materials, so the library can't be
imported directly; one value per pattern plugs into everything that already exists (Pattern sliders, Mix masks, Lab).
**Alternatives considered:** switch to WebGPU + TSL (rewrites every material); bake textures to images (loses the 3D
"solid" look and Flow).

## 2026-12-06 — Leaf photos: straighten into the blade's own UV, compute maps in the browser
**Choice:** a leaf photo + two marks (base, tip) is resampled row by row (along the axis) and edge to edge (across)
into a rectangle that matches every blade's (aAcross, aAlong); color, height, normal and thickness maps are computed
from it in the browser; normal mapping uses a screen-derivative tangent frame (no tangent attribute).
**Why:** same idea as the owner's Owl lab reference (photo + hand marks → normal / depth / UV maps), and it fits any
leaf outline (generated, drawn, or taken from the photo) without UV unwrapping. No server or AI needed.
**Alternatives considered:** planar projection of the photo (breaks when the outline differs from the photo);
requiring uploaded PBR maps only (most players only have a photo — kept as an option).

## 2026-12-06 — Leaf realism: procedural maps, not scanned textures
**Choice:** implement the Habel 2007 ideas (vein/thickness map, two-sided front-gloss/back-diffuse, translucency
attenuated by thickness) as procedural shader code in `leafLook.ts`; on blades it replaces the flat Surface
translucency.
**Why:** every leaf shape is generated and can be drawn by the player, so scanned maps would not fit; sliders keep
it editable per family.
**Alternatives considered:** scanned leaf textures (don't fit drawn shapes); full subsurface scattering (too slow).

## 2026-12-06 — Trees are an architecture, palms a leaf arrangement

**Choice:** woody plants reuse the stem as the trunk: `architecture.mode = "tree"` adds forking limbs that carry
leaves, flowers and fruit; palms are a normal unbranched stem with leaf arrangement `crown`. Bark comes from the
existing surface patterns (Cracks / Scales), set by the family preset.
**Why:** the owner asked for tree families (樟科, 桑科, 棕榈科); this keeps one plant pipeline (same parts, layers,
materials) instead of a separate tree generator, and palms really are "a rosette on top of a trunk".
**Alternatives considered:** a recursive L-system tree (more realistic, much heavier, and a new set of controls);
a separate Trunk part (duplicates the stem).

## 2026-12-06 — Fruit is a full part; the husk belongs to it

**Choice:** `fruit` is a sixth PartName with the same five layers as the others; its husk (persistent calyx) is a
second mesh of the fruit part, from a cap (pepper) to a closed lantern (golden berry). Presets are per family only
(owner, same day: "我要的是不同的科，不是具体的植物"); the individual-plant presets were removed.
**Why:** most plants in the owner's list bear fruit, and harvest may become a garden mechanic; a full part gets
materials, Mix, Lab and animation for free. A cap and a lantern are the same organ, so one slider covers both.
**Alternatives considered:** fruit as an option of Sepals (mixes two organs); fruits replacing flowers (no plant
would show flowers and fruit at once, which peppers do).

## 2026-12-06 — Plant needs = two closest classes blended by similarity, then trait-adjusted

**Choice:** classify by weighted feature signatures (similarity % per class); needs = the top two classes mixed by
their similarity above the third-closest score; then shifted by continuous traits compared with those classes'
presets. All 10 classes are built now, with new shapes where needed.
**Why:** owner chose "按比例混合两类的需求". Subtracting the third score removes the similarity every class gets
from generic features, so a preset gives (almost) its own class's needs and an in-between plant gets about half
of each. Comparing traits with the presets means a preset needs no adjustment.
**Alternatives considered:** nearest class only (simpler, but jumps at boundaries); plain score ratio (a 100 %
preset still took ~30 % of a 40 % runner-up's needs).

## 2026-12-06 — Gradient direction is picked by dragging on a ball, in part space

**Choice:** Color → Spectrum stores a unit direction (`dir`) in the part's own space and draws a ball preview
with the same formula as the shader; the gradient spans the geometry's bounding sphere (passed as `bounds`).
**Why:** the owner found Along / Up / Facing buttons indirect; on a ball "across shape" and "facing" look the
same, so the preview is exact. Part space keeps every petal's gradient consistent with its own shape.
**Alternatives considered:** a 2D angle dial (can't point front/back); world-space direction (every petal would
get a different slice of the gradient).

## 2026-12-06 — Materials are fused by drawing a second masked material, edited in a Lab mode

**Choice:** `MixSpec` on every part: material B is a second full part material drawn on the same geometry after A
(renderOrder 1, depth ≤, polygon offset) and masked at the end of its fragment shader (`scene/mix.ts`). The Lab
is a second mode of the same app (`#lab`) with its own store, reusing the same material editors and pipeline,
and can send its result to any part.
**Why:** every existing style (including our own Dream / Glitch shaders) can be combined with every other without
writing N×N shader combinations; the mask uses the same 3D patterns as Material → Pattern, so it lines up on both
layers. Same app = the Lab and the Garden share the flower in memory (send / load is instant).
**Alternatives considered:** blending two styles inside one shader (needs every pair hand-merged); a separate
lab.html page (would need localStorage to pass recipes, and duplicate the app shell).

## 2026-12-06 — Drawn looks are materials, not screen effects

**Choice:** Halftone / Dither / Paint / Ink / Pixel / PS1 are `MaterialType` values. `applyLook()` (scene/look.ts)
redraws the final pixel color at the end of a Natural material's fragment shader, using gl_FragCoord for
screen-sized dots; Pixel / PS1 also snap vertices to a screen grid. Replaces the one-day-old StyleShader pass.
**Why:** the owner wants them as material choices, so each part can have its own look (e.g. ink stem, halftone
petals). Neighbour-pixel filters (Kuwahara, Sobel, real pixelation) aren't possible inside one material, so Paint
uses noisy shading bands + streaks and Ink uses facing / blade-rim outlines instead.
**Alternatives considered:** keep them as screen effects (rejected by the owner); per-part render targets
(much more code and cost).

## 2026-12-06 — Surface features live in one shader layer; screen styles share one pass

**Choice:** translucency, image, pattern, bump, holes and depth are one `applySurface()` patch
(`src/scene/surface.ts`) switched by #defines, on Natural (and tinted Pearl for images). Images are tiny canvas
textures with nearest filtering, wrapped by `aAcross`/`aAlong` or projected triplanar. Screen styles other than
Dream are one `StyleShader` pass with a `mode` uniform; PS1 vertex snap is a material patch added last.
**Why:** one place to add surface ideas; each combination compiles only what it uses. One style pass keeps the
composer simple and switching styles costs no rebuild.
**Alternatives considered:** a node/material editor (ruled out: no node UI); separate composers per style;
real 3D volume textures (the 6-step ray march gives the look far cheaper).

## 2026-11-06 — Per-part settings live in one record; drawn meshes come from a registry

**Choice:** `spec.parts[part] = { shape, build, color, material, animation }`. Drawing is driven by
`scene/parts.ts PART_MESHES` (one entry per mesh; stem covers receptacles, sepals cover buds) and one generic
`<PartMesh>` pipeline in Plant.tsx. The panel builds part sections from a list and edits via `setPart`.
**Why:** each per-part feature used to need edits in four records, seven hand-written memos and five panel
functions. Now a new layer (Growing State) or save/load is a one-place change.
**Alternatives considered:** keeping the flat records and only deduplicating Plant.tsx (less churn, but the spec
would still be split); putting the registry in `src/plant/` (it holds render info like roughness and halo, so it
sits in `src/scene/`).

## 2026-11-06 — Color is computed in the shader from geometry data (aAlong, aPiece)

**Choice:** One `ColorSpec` per part; builders write position data (`aAlong`, `aPiece`), and every material
computes the ramp color in its shader (injected into three's materials via `patchShader`, read directly by Dream).
"Part" keeps the baked Form colors so the default look is unchanged.
**Why:** Removes six separate gradient systems; changing ramp colors no longer rebuilds geometry (instant
sliders); drivers that need the camera (Facing) work for every style; Dream and Natural/Pearl share one color.
**Alternatives considered:** baking the ramp into vertex colors in JS (simpler, but Facing can't be baked and every
color change rebuilds geometry); a separate ramp per material style (what we had — duplicated settings).

---

## 2026-11-05 — One Build system (pieces / fused) for every part; old features become presets

**Choice:** `spec.builds[part] = { mode: smooth|pieces|fused, primitive, count, scale, width, thickness,
variation, tilt, align, colorBy, … }`, built by `build.ts` from the part's finished geometry. Abstract petals,
Blocks and Cubes are presets; fusion reuses the same pieces as ellipsoids. Petal-only abstract fields removed.
**Why:** They were the same operation (scatter on the surface → copy a primitive to each point) implemented three
times, and only some worked on some parts. One system gives every combination on every part and one place to fix.
**Alternatives considered:** keep separate modes with a shared helper (still three UIs and three specs); bending
fitted pieces like the old abstract petal (skipped for now — pieces are rigid).

---

## 2026-11-05 — Two box builds: Blocks (one gradient per part) vs Cubes (one gradient per box)

**Choice:** Keep the small-cube build as Blocks 积木; add Cubes 立方体 = few large, varied, tilted boxes, each
with its own 5-color palette gradient, built on finely segmented boxes (vertex colors).
**Why:** User said small cubes read as building blocks; their references show big boxes where the gradient lives
inside each box. Segmented boxes let vertex colors show several stops per face without a new shader, so every
material and animation keeps working.
**Alternatives considered:** a gradient shader per box (would replace the part's material choice).

---

## 2026-11-05 — Cube build works on finished geometry, one cube per grid cell

**Choice:** Cubes are made from each part's finished geometry (surface sampling + one cube per cell of the cube
size), not from per-part parametric code. Stored as `spec.cubes[part]`, separate from shape settings.
**Why:** One function covers every part (petals, leaves, stem tube, buds, centers, fused flowers) and always
follows the current shape, curvature and drawn outlines. Cell bucketing gives even tiling and merges the two faces
of thin blades. Staying in part space keeps materials and animation working unchanged.
**Alternatives considered:** instancing one cube mesh per cube (needs nested instancing per part copy); laying
cubes on each blade's (u, v) grid (only works for blades, not stem/center/buds).

---

## 2026-11-05 — Attached parts follow the stem via a per-copy anchor attribute

**Choice:** `assemble()` records each copy's attach point on the stem; the shader re-runs the stem's motion at
that point (sway offset + the stem's glitch band test) and moves the whole copy rigidly.
**Why:** Glitch tearing is per screen band, so a leaf must jump exactly when the stem's band at its attach point
jumps. Evaluating the stem's own formula at the anchor keeps them in sync with no CPU work per frame.
**Alternatives considered:** a scene-graph hierarchy with per-frame CPU matrices (can't reproduce screen-band
tearing, and costs per frame); using each vertex's own band (tears leaves apart instead of carrying them).

---

## 2026-11-05 — One motion per part, plus a whole-plant glitch

**Choice:** Replaced the mixable amount sliders with one `type` per part (+ amount, speed). Per-part glitch bands
are seeded per part; a separate `spec.plantAnimation.glitch` tears all parts with shared bands. Stem sway still
carries the other parts (otherwise they float off).
**Why:** User asked for a single effect per component and liked the glitch moving only the stem, while keeping
the glitch that moves everything together.
**Alternatives considered:** keeping mixable sliders (user rejected); a screen-space glitch post effect for
"whole plant" (would also tear the background — not what was shown).

---

## 2026-11-05 — Animation is its own per-part category, layered on any material

**Choice:** Each part has `Form / Material / Animation / Growing State`. Animation (`spec.animations[part]`) is a
set of mixable 0–1 amounts (sway, pulse, glitch, pattern) + speed, injected into whatever material the part uses
via `onBeforeCompile`. Materials became still images (their time input is driven by Animation → Pattern Motion).
Stem sway is applied to all parts by plant-space height.
**Why:** User asked to separate motion from material and to offer more than glitch. Injecting into three's shared
chunks means one animation system works for natural, pearl, dream and glitch. Amount sliders (instead of one
choice) let motions combine. Without the plant-wide stem sway, a swaying stem leaves its leaves floating.
**Alternatives considered:** one animation choice per part (simpler, but can't mix); animating instance
matrices on the CPU (costs per frame, can't do screen-space tearing).

---

## 2026-11-04 — Glitch is a per-part material, with screen-space patterns

**Choice:** Glitch is a 4th `MaterialType` (not a screen effect). Stripes, bands and blocks are computed from
gl_FragCoord (screen pixels); tearing shifts vertices per screen band in the vertex shader.
**Why:** The user asked for the image's components "as part of our material". Screen-space patterns match the
reference (a flat video frame) better than patterns stuck to the surface; moving vertices is the only way a
material can make the part itself tear, since it can't move pixels it doesn't own.
**Alternatives considered:** a post-processing Glitch effect (tears the whole frame incl. background — possible
later as an 08 Effect option); surface-space stripes (look like a striped texture, not a glitch).

---

## 2026-11-04 — Materials are chosen per part and stored apart from shapes

**Choice:** `spec.materials[part] = { type: natural|pearl|dream, pearl, dream }` for stem, leaves, petals, center,
sepals. Replaces the global `look` (which had pearl for everything and dream "petals only / all").
Stored in its own top-level group, not inside `spec.petals` etc.
**Why:** the user wants a material choice on every component. Keeping materials out of the part specs means
changing a material doesn't trigger geometry/layout rebuilds (those memo on the part specs).
**Alternatives considered:** a `material` field inside each part spec (simpler to read, but every color tweak
would rebuild the plant's geometry).

## 2026-11-04 — Two Dream versions: per-part shader and screen effect

**Choice:** Keep the screen effect (08) and add a Dream *material* (07 Look) as a custom ShaderMaterial using
three's shader chunks (so instancing works). Halo outside the outline = an enlarged transparent shell copy.
**Why:** user wanted both. A material can't paint outside its own pixels or blur across parts; the screen
effect can't give each part its own ramp. Together they cover both.
**Alternatives considered:** `onBeforeCompile` on MeshStandardMaterial (lighting not needed for this look);
three-custom-shader-material (new dependency for no gain here).

## 2026-11-04 — Dream effect = blur + gradient map with three.js EffectComposer

**Choice:** A screen pass chain (RenderPass → 6 Gaussian blur passes → one gradient-map shader that writes sRGB
straight to the screen). Mounted only when the effect is on; it takes over rendering via `useFrame(…, 1)`.
**Why:** the reference look comes from blurring the image and recoloring by brightness (halos appear where
blurred shapes fade into the background). EffectComposer ships with three, so no new dependency.
**Alternatives considered:** `@react-three/postprocessing` (nice API but a new dependency for two custom
shaders); doing it in the materials (can't blur across objects).

## 2026-11-04 — Stylized look = generated matcap; blobby shapes = SDF + MarchingCubes

**Choice:** The Pearl look uses `MeshMatcapMaterial` with a matcap painted on a canvas from a few color stops
(shadow → body → glow band → highlight → white core, plus rim). Fused petals are signed-distance pieces
(ball, ellipsoids, tapered stalks) combined with a polynomial smooth-min and meshed by three.js `MarchingCubes`
(its `field` is filled directly; each piece only touches grid cells in its own bounding box, for speed).
**Why:** the user asked for stylized, not realistic. A matcap *is* "painted light", costs nothing at runtime,
works with instancing, and every color is a slider. SDF smooth-min is the standard way to get melted joins
(like Blender metaballs) and MarchingCubes is built into three.js — no new dependency.
**Alternatives considered:** realistic PBR + AgX + AO (researched, the user rejected realism); a custom
fresnel/ramp shader (more control, world-fixed light; possible later); raymarching the SDF in a shader
(perfect smoothness but no shadows/instancing and heavy on the GPU); drei `<MarchingCubes>` balls only
(can't make tapered stalks).

## 2026-11-04 — Abstract petals reuse the petal ring; only the single-petal geometry changes

**Choice:** "Abstract" is a petal *style*. `buildPetalGeometry` returns a normalized primitive (fit into a
length × width × thickness box, grown along +X like a blade) instead of a blade; placement still comes from
`petalPlacements`, so instancing, spikes, clusters etc. work unchanged. Abstract layers are identical copies
offset by `layerGap` (like the Blender reference) instead of shrinking inner rings. Colors are vertex colors.
**Why:** one InstancedMesh per part stays, so it costs nothing extra; all existing sliders keep working.
**Alternatives considered:** a separate "abstract flower" generator (duplicates layout logic); a shader-based
gradient (not needed yet; vertex colors are enough for these smooth primitives).

## 2026-11-04 — Drawings become symmetric width profiles; pad shown only when "Drawn" is picked

**Choice:** A drawing is reduced to a half-width per row, mirrored around the pad's center line. Each shape
group gets a "Drawn 手绘" option; the pad only appears when it's selected.
**Why:** It reuses the existing blade/lathe builders, so drawn parts bend, curl and instance like presets.
Mirroring around the visible center line (not the drawing's own middle) lets players draw just one side.
Showing pads only on demand keeps the panel short (4 pads would be long).
**Trade-off:** asymmetric shapes, notches at the tip and holes can't be drawn. A true 2D outline
(triangulated polygon) could support them later, but bending it is harder.

## 2026-11-04 — Instanced rendering for repeated parts (milestone 3)

**Choice:** Every repeated part type (petals, sepals, leaves, buds, receptacles, each flower-center part) is drawn
as one `InstancedMesh`. Florets/stamens inside a center are "stamped" from a unit template into one geometry.
**Why:** Spike/cluster plants reached ~3,400 separate meshes (one draw call each). Instancing brings that to ~10.
Stamping made center rebuilds 2–3× faster than creating and merging hundreds of small geometries.
**Note:** frame rate can't be measured in Claude's preview browser (even a blank page runs at ~2 FPS there), so
the numbers in ARCHITECTURE.md are build times, not FPS.

## 2026-11-04 — Petals, leaves, sepals as width-profile grids

**Choice:** Blade shapes are a half-width function `w(v)` sampled onto a row×column grid (`src/plant/blade.ts`).
**Why:** A grid can bend smoothly along and across the blade; `ShapeGeometry` only has outline vertices.

## 2026-11-04 — Deploy with GitHub Actions, relative base path

**Choice:** `.github/workflows/deploy.yml` builds and deploys to Pages; `vite.config.ts` uses `base: "./"`.
**Why:** A Vite app must be built before Pages can serve it. A relative base works under the
`/CTC_MiniGame/` sub-path and locally without changes.
**Alternatives considered:** committing `dist/` to a `gh-pages` branch (manual, easy to forget).

## 2026-11-04 — No node editor in the game; slider panel instead

**Choice:** Players edit flowers with a slider panel (one section per part) beside a live 3D preview.
**Why:** The user said the Blender node look was only to help *them* picture the plan, not a player UI.
**Effect:** React Flow removed from the stack; node graphs are only used in diagrams explaining the design.

## 2026-11-04 — Tech for the 3D flower builder (approved by user, built in milestone 1)

**Choice:** Vite + React + TypeScript, three.js via React Three Fiber, zustand for state. (React Flow was in the
first draft; removed, see entry above.) Details in `ARCHITECTURE.md`.
**Why:** The user wants everything in 3D. R3F lets the 3D view share one React app and state with the slider panel.
**Alternatives considered:** Babylon.js, plain three.js + Tweakpane.
**Note:** this replaces the earlier "no build step" decision once approved. GitHub Pages will then be deployed by a
GitHub Actions workflow that runs the Vite build.

## 2026-11-04 — Free drawing = 2D outline turned into a bent 3D surface

**Choice:** Players draw a flat outline; sliders bend/cup/spread it into 3D. No free 3D sculpting.
**Why:** Drawing in 3D is hard for players and heavy to build. Real petals and leaves are thin curved sheets, so a
2D outline plus bending looks right and stays simple.

---

## 2026-11-04 — Plain HTML/CSS/JS, no build step

**Choice:** The game is plain static files served directly by GitHub Pages.
**Why:** Simplest setup. Nothing to install, nothing to build, and GitHub Pages can host it as-is.
Any agent can run it with one command.
**Alternatives considered:** Vite/React, Phaser via npm. Can be added later if the game needs it —
if so, record it here and update the run/publish steps in `AGENTS.md`.

## 2026-11-04 — Agent-readable docs in the repo

**Choice:** `AGENTS.md` + `docs/PROGRESS.md` + `docs/DECISIONS.md` + `docs/GAME_DESIGN.md`.
**Why:** The user asked that any future agent understands the project without access to past
conversations or agent memory. All context lives in the repo.

## 2026-12-09 — Player site hover is flat

Hover on the player site is a flat white highlight: a sliding white pill inside groups of choices, a white lift on
single controls. There is no glow, gloss or shadow. The owner rejected the pointer-following glow as not flat enough.

## 2026-12-09 — Plants have no roots; Construct has no shadows

The owner asked to remove roots from plants everywhere (`ROOTS = false` in plant/layout.ts) and to drop all shadows
on the Construct page (flower list and editor).

## 2026-12-09 — One corner radius on the player site

All corners use `--r: 13px`, the same as the 13 px gap. Exceptions are circles and hairline ticks and knobs.

## 2026-12-09 — One look across the player site

The Construct editor's look is the player site's look. Its tokens live on `.pl-app`, and every screen uses the shared
`TickTimeline` and the XYZ tile. Tool groups read like the editor's Parts grid: light-grey labels, picked in #d9d9d9.

## 2026-12-09 — Scatter is the default death

Plants die by scatter (飘散, petals blow away, then the plant dissolves) unless set otherwise. On the player site it is
always scatter.

## 2026-12-09 — No hover enlarging on the player site

Hover only lights a control up (white); nothing grows on hover. Pressing keeps its squish.

## 2026-12-09 — Glass is a switchable look, not a replacement

The owner asked to "try" liquid / Figma glass on the whole interface. It is added as a second look (Flat / Glass, on
#motion or `?look=glass`), built only by overriding surface tokens and adding backdrop blur and rims, so the flat
look stays untouched and either can win after the owner compares them.

## 2026-12-09 — Hover highlight is instant

The owner asked for no delay and nothing outside the area, but then to keep the slide and not pop. So the pill
still slides between items, but fast (0.18 s) and on a curve with no overshoot, so it never bounces past the group.
A fresh pill fades in (0.12 s) in place, and it is clamped inside its group.


## 2026-12-09 — Saved presets reach the player automatically; labs linked from the player

The owner wants every flower preset and material preset they save to appear on the player page directly, and to
move freely between the player page and the labs.

- In dev, every Builder "My presets" save or delete writes src/play/presets.json, and every Lab recipe save or delete
  writes src/play/recipes.json (vite dev-save routes). Existing ones are sent once if the file is empty.
- The player merges them with this browser's live lists, the same name once each. Presets come first in
  Classification, then classification.json; the one-per-family fallback shows only when there are none. Recipes go
  in Styling after the built-in starters.
- Committing the files puts them on the built site; the "→ Player classification / defaults" buttons stay for
  choosing specific sets.
- Lab links (Builder · Lab · Digital · Motion) sit above the look switch on Construct and Garden, and in the editor's ☰
  menu. So the owner tools are now reachable by players too; they were already reachable by URL hash.

## 2026-12-09 — The Builder's Publish button commits and pushes

The owner wanted one obvious way to put presets on the player page. The dev-only "⬆ Publish all to the player page"
writes starters / classification / presets / recipes JSON and then commits only those four files and pushes them
from the dev server. This is the one place the site itself runs git. It never touches other files, and it only
exists under `vite` dev (the built site has no such endpoint).
