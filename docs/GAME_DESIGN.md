# Game Design

The single source of truth for what the game is. Update it whenever the user changes the idea.
How it is built technically lives in [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Concept
- **Game:** a *Digital Garden* minigame. Players design their own 3D flowers and (later) plant them in a garden.
- **What "CTC" stands for:** _not yet recorded, ask the user._
- **First feature to build:** the **Flower Building Tool** (花朵建造工具), described below.

## Flower Building Tool

The player builds one flower plant. Every part has preset shapes **and** can be freely drawn by the
player (自由绘画). Every part has sliders. Everything is shown live in **3D**.

**UI style:** a **side panel of sliders**, one collapsible section per part (Stem, Leaves, Petals, Center,
Sepals & Buds, Architecture), next to a big live 3D preview the player can rotate and zoom.
**No node editor in the game.** The user likes Blender-style node diagrams only for *picturing the plan*
(how the parts feed into the plant). It is not a player-facing UI.

### Parts and controls

The user listed six botanical parts: Stem 茎, Leaves 叶, Sepals 萼片, Petals 花瓣, Stamen 雄蕊, Pistil 雌蕊.
Stamen and pistil are grouped together as "Flower Center".

| # | Part | Controls |
|---|------|----------|
| 00 | **Plant Type / 植物种类** | 10 class presets · live card: closest class % + runner-up, needs (sun / water min–opt–max, wind), abilities, why (see `PLANT_TAXONOMY.md`) |
| 01 | **Stem / 茎** | Shape: straight 直线 / curved 弯曲 / spiral 螺旋 · Length 长度 · Thickness 粗细 · Branching 分枝数量 · Direction 生长方向 |
| 02 | **Leaves / 叶** | Shape: heart 心形 / oval 椭圆 / slender 细长 / serrated 锯齿 / succulent 肉质厚叶 / compound 羽状复叶 / *drawn* · Number 数量 · Size 大小 · Arrangement: alternate 互生 / opposite 对生 / whorled 轮生 / rosette 莲座 / crown 顶生叶冠 · Angle 生长角度 · Pose 叶子姿态: auto per family or Flat / Natural / Arch / Droop / Hook / Folded / Twisted / Crescent / Wavy, sliders arch · droop · tip curl · side bend · fold · twist · edge roll · edge wave · uneven halves · each leaf different · Eaten when dying 枯死时虫洞 (holes and bitten edges as leaves die, which also yellow in patches and spot) |
| 03 | **Petals / 花瓣** | Shape: round 圆形 / pointed 尖形 / wavy 波浪形 / *drawn* · Number 数量 (0 = none 无花瓣, 1 = spathe 佛焰苞) · Symmetry: radial / bilateral 两侧对称 · Layers: single 单层 / multi 多层 · Curvature 弯曲程度 · Spread 张开角度 |
| 04 | **Flower Center / 花心** (stamen 雄蕊 + pistil 雌蕊) | Type: disc 圆盘形 / column 柱状 / stamen cluster 花蕊群 · Size 直径 · Height 突出程度 · Density 花蕊密度 · Color 中心颜色 |
| 05 | **Sepals & Buds / 萼片与花蕾** | Sepal count 萼片数量 · Sepal shape 萼片形状 (*drawable*) · Bud Form 花苞形态 (Auto + 12 forms, *drawable*) · Size · Count · Wrap · Variation · Advanced (Elongation, Inflation, Twist, Fold, Ribbing, Sepal Length/Spread, Droop, Surface Detail) |
| 06 | **Fruit / 果实** | Number · Shape: round 圆果 / pepper 辣椒形 / long 长条 · Size · Width · Curve · Hang 下垂 · Color · Husk 宿萼 (cap 果蒂 → lantern 灯笼) · Husk color |

### Flower Architecture / 整体结构

After the parts, the player picks how the whole plant is organized:

1. **Single Flower** 单茎单花: one stem, one flower on top.
2. **Branched Flower** 分枝多花: the stem forks; each branch ends in a flower.
3. **Flower Spike** 穗状花序: many flowers along one tall stem (e.g. lavender).
4. **Flower Cluster** 聚集式花序: many short stalks from one point forming a dome (e.g. hydrangea / umbel).
5. **None** 无花: flowerless (ferns).
6. **Tree** 树: the stem is a trunk; limbs fork into twigs and carry the leaves, flowers and fruit.
7. **Crown** 叶冠 (2026-12-10): big foliage plants. The stem is a trunk or pseudostem; every leaf grows in a crown
   at its top (Alternate = a flat fan, as in the bird of paradise; any other arrangement spirals, as in palms and
   bananas). The oldest leaves are outside and droop, the newest stand up in the middle. Flowers, buds and fruits sit
   on **bunches** (Branches = how many) that leave the crown: Bunch length, and Bunch hang from rising above the
   leaves (bird of paradise) to hanging straight down (banana). Fruit Hang on a bunch: 0 points up (bananas), 0.5
   out, 1 down (dates).

**Big plants** (2026-12-10). Two leaf shapes for them: **Frond** (a palm / cycad leaf: a bare stalk, then many long
narrow leaflets in a V) and **Paddle** (a banana / bird-of-paradise leaf: a long stalk, then a broad oblong blade).
Height reaches 4 m, leaves 1.8 m, stem thickness 0.2 m. Construct's Classification drawer always offers six
starting plants after the owner's presets: **Palm**, **Banana**, **Bird of Paradise**, **Cycad**, **Tree Fern**
(a crown of fronds, no flowers) and **Agave** (a big rosette with a tall spike). Each reads as its own family
(Arecaceae, Musaceae, Strelitziaceae, Cycadaceae, Cyatheaceae, Asparagaceae) with that family's life timing
(a banana flowers in ~9 months; palms, cycads and tree ferns take years), needs, roots and way of spreading
(banana and bird of paradise sucker beside themselves, tree ferns spread spores). In the garden they get room for
their crown: spacing up to 1.6 m (since 2026-12-13) and roots up to 1.8 m, by leaf length.
(2026-12-11) A third leaf shape, **Fern** (a tree-fern frond, twice cut and lacy), is the Tree Fern's. A grown palm
or tree fern wears a **skirt** of 3–6 dead brown fronds hanging under its crown. The cycad's cone stands on a short
stalk above the frond bases.

### Extra controls added beyond the user's list (milestone 2)

These were not in the user's list. They were added because the 3D needs them; remove if the user objects.
- Stem structure (2026-12-12): every stem is a chain of nodes and internodes from the plant's own seed. Leaves, branches and buds sit on nodes, the stem turns a little at each node and swells there, and it tapers fuller than a straight line. No control for it.
- Stem: **Bend 弯曲度** (how strong the curve/spiral is), **Lean 倾斜 + Direction 生长方向** (tilt and its compass
  direction; together they are "growth direction"), **Color**.
- Petals: **Size 大小**, **Color** (fades lighter toward the base). Layers is a 1–4 slider (1 = single, 2+ = multi).
- Petals: **Layering 层次 Natural / Stacked 叠放** (when Layers > 1). Stacked = identical rings moved up/down by
  Layer Gap, like the user's Blender Geometry Nodes reference.
- **Every part section (01–05) has four categories** (user request, 2026-11-05):
  **Form 形态** (shape, size, count, color — the original sliders) · **Material 材质** · **Animation 动画** ·
  **Growing State 生长状态**: the timing that part follows (stem: germination / internodes / leafy growth / life;
  leaves: leaf growth; petals: bud / open / bloom / spread; sepals: bud; fruit: fruit growth). Shared with
  section **00b Growth 生长**: Finished 成株 / Growing 生长中, a Day slider (sowing → death, with the stage name),
  Play / Sow again (fixed time-lapse camera framed on the finished plant), Whole life in (seconds for sowing → death, same for every plant class), See-through soil (seed and roots visible), Timing (auto from the plant
  class, or edited; "Back to auto"). The plant grows like a real one: seed → root → hooked hypocotyl breaks the soil
  → two seed leaves open → nodes and leaves from the bottom up → buds → flowers in order (spike bottom-first,
  umbel outside-in) → petals wilt and drop → fruits swell → leaves yellow from the bottom → the plant dries brown
  and droops (docs/GROWTH_RESEARCH.md). Petals bend as they grow: cupped and hooked shut in the bud, rippling open,
  curling and crinkling as they wilt. **Flowering habit 开花习性** (auto per plant family, editable): which petals
  open first (roses outer ring first, lilies together), how the bud is shaped (cupped, hooked, twisted), orchids turning
  upside down as they open, a long cup stage (rose, tulip), tips flicking back (lily), petals falling or drying on.
  Full bloom stays exactly as designed. **Flower center 花心** (automatic per family): a body, filaments
  standing in an arrangement (ring, rings, spiral, ball, dome, one side, clusters, hanging, fountain), each running its
  own path (straight, curved, recurved, hooked, drooping, twisted, coiled, wispy) to a tip (bead, oval, droplet,
  teardrop, capsule, needle, two lobes, bell, disc, bud), and a pistil — e.g. a lily's six arching anthers, sage's
  hooked stamens to one side, grasses' dangling anthers. In the Construct (Center → Form) the player can switch to building their own from the same parts; Auto goes back to the family's. The center grows with the flower: gathered and short in the bud, spreading as it opens, each filament swaying on its own, drooping as it wilts. Not every flower brings out its whole center: each shows its own share and length, some almost none. Good care brings out more and longer filaments. Filaments can fork, feather or join in a web; layers add a corona, an ovary, nectaries and several styles; tips swell last and can have their own surface (glass, pearl, velvet…). **Natural form 自然形态** (automatic per plant family, no controls): every
  petal, sepal and leaf is a little uneven like a real one — margins ruffle in three scales (big waves, smaller waves
  on them, the finest only in the shading), a centre channel and soft pleats, a gradual recurve (lily), a slight
  twist, rims rolling back (rose) or up (grass leaves), one side a bit wider, the surface puckered between veins (pinnate leaves), ribbed (grasses, lilies) or
  corrugated (banana). Each blade has its own seed, so no two match. Buds are smooth and tight; the ruffle and
  recurve come in as the flower opens, and a leaf's form grows as it unfolds. The shading deepens the relief further (a normal
  map of the same shape), so it reads from a distance without changing any outline. **Death 死亡方式**: Wither 枯萎 (above) or Scatter 飘散 (after Codrops "Still": each
  flower stays at its fullest, then its petals let go a few at a time, lift, and are carried off by the plant's wind
  while they dissolve from the edges; then the rest of the plant dissolves where it stands, from the top down to the
  ground, shadow included).
- **Form → Build 构成** (every part; Stem's also covers receptacles, Sepals' covers buds):
  **Smooth 平滑 / Pieces 拼块 / Fused 融合** (restructure phase 2, see docs/WORKFLOW_PLAN.md).
  Every build grows: a fused whole flower opens from a closed bud, droops and dissolves petal by petal like the
  separate petals do (its petals stay melted together, so in Scatter death they dissolve in place instead of flying).
  In the garden an opened flower keeps its petals: growth stops on its last picture, so none blow away there.
  Nothing hangs in the air, whatever the settings: a stem in pieces keeps a thin stem inside, pieces that don't meet
  are joined by thin rods, and set-apart petal layers sit on one axis. Holds for every plant form, also new ones.
  - Pieces: the part is rebuilt from primitives (Cube, Sphere, Gem, Cone, Torus, Capsule) placed along its surface.
    Count 数量 (1 = one piece fitted to the whole part), Size 大小, Variation 大小变化, Tilt 倾斜, Width, Thickness,
    Align 排列 (Follow 顺着走势 / Grid 网格).
  - Fused: the same pieces as ellipsoids melted into one smooth shape (Blend 融合度, Detail 精度). Petals can also
    fuse the **Whole Flower 整朵花** (all petals + a stalk to each + a center ball; Stalk Length / Width).
  - **Preset 预设** buttons fill in the former separate features (build + matching Color By): **Abstract 抽象**
    (1 squashed sphere per part, Color by Up repeated 2× — the old abstract petals), **Blocks 积木** (many small
    cubes, Color by Along), **Cubes 立方体** (few big tilted boxes, Color by Piece, from the user's cube refs).
- **Material → Color 颜色** (top of every Material category; restructure phase 3): ONE ramp (2–5 colors, + / −
  Color, ramp presets Cubes / Dream / Blender) and **Color By 颜色依据**: Part 部件色 (the Form colors as built —
  default, natural look) / Along 沿长度 (base → tip) / Up 上下 (underside → top) / Facing 朝向 (center → edge) /
  Noise 噪声 / Piece 每块 (each piece its own gradient, Spread 每块渐变; needs Build = Pieces/Fused). Repeat 重复
  makes stripes. Every style uses it: Natural, Pearl (with Part Colors on), Dream; Glitch keeps its own greys.
- **Material Style 风格** (still images, no motion): each part
  picks its own **Natural 自然 / Pearl 珍珠 / Dream 梦境 / Glitch 故障** with its own settings.
  - Pearl: stylized "painted light" (Highlight, Glow, Body, Shadow colors, Highlight Size, Softness, Rim,
    Light Angle, Part Colors on/off) with a preview ball.
  - Dream: the part's Color ramp as a glowing, melting gradient (Color "Part" = center → edge), with Fringe,
    Flow (static wobble), Edge Fade and a Halo glow shell (not on the stem).
  - Glitch: broken-video look from the user's glitch reference image — flat grey levels, vertical stripes,
    neon green/cyan accents in bands and blocks, grain (Dark/Mid/Light, Accent 1/2, Levels, Stripes,
    Stripe Width, Block Height, Accents, Grain). Looks closest to the reference with
    08 Scene background ≈ #a4a4a4 and Ground hidden.
- **Animation 动画** (works with every material): each part picks **one** Motion 动态 that moves only that part
  (user request) — None 静止 / Sway 摇摆 (bends from where the part attaches) / Pulse 呼吸 (grows/shrinks; on the stem a bulge travels up) / Glitch 故障 (this part's
  own screen bands jump sideways, + Glitch Bands height) / Pattern 图案流动 (Dream bands flow / Glitch blocks
  re-roll; only offered for Dream & Glitch materials). Then Amount 强度 and Speed 速度. Still by default.
  **Parts stay connected (user request):** whatever the stem does (Sway, Glitch), everything attached to it —
  leaves, buds, flower heads (receptacle, sepals, petals, center) — moves by the same amount at its attach point.
- **07 Whole Plant Animation 整体动画 · 风**:
  - **Wind 风** is on by default (30%), so a plant is never frozen. Gusts run through the plant: the stem leans downwind and springs back, and every leaf, petal and sepal flaps and twists on its base.
  - Wind has three settings: strength, Wind Speed 风速 and Wind Direction 风向.
  - Glitch 整体故障 tears every part together along shared bands (Bands height, Speed), on top of each part's own motion.
- **08 Scene 场景**:
  - **Photo Look 照片感** (on by default) makes the plant read like a macro photo: depth of field focused where the camera looks, soft darkening where parts crowd together, haze into the distance, lens vignette and film grain. It only works when every part uses a Natural or Pearl material and no screen effect is on.
  - **Backdrop 背景**: Garden 花园虚化 (soft out-of-focus greenery with bokeh, turning with the view) or Plain 纯色 (the Background color).
  - With realistic materials the ground is real soil (procedural, never repeating): gentle bumps, a low mound of loose
    soil around the stem, small crumbs with dark gaps, sand grains, moss cushions, damp darker soil near the stem,
    and the plant's real shadow on it. With the photo look it is wide and fades into the backdrop.
  - Grass: tufts of grass in patches on that soil, leaving bare earth around the flower; they sway with the same
    wind as the plant.
  - **Grass 草坪** Show / Hide and Amount; **Grass Form 草的形态** (Tufts / Lawn / Meadow / Broad, Height, Width,
    Curl, Tip pointed → round) and **Grass Material 草的材质** (Root / Tip colors, Dry, Gloss, Glow).
  - **World 世界**: Natural 自然 or White 全白 — ground, grass, backdrop and haze all white, only the plant in color.
  - Background color, Ground show/hide.
- **09 Effect 后期效果**: None / **Dream 梦境** — blur + 5-color gradient map (Blur, Contrast, Offset, Repeat,
  Fringe, Grain). From the user's blurred, pink-haloed reference image.
  **Mono 黑白照片** — black-and-white photo (Contrast, Brightness, Halation 白光晕, Soft 柔焦, Grain) and a button
  "Apply pattern set 一键黑白图案" (surface patterns on every part, white print on dark, black background). From the
  user's black-and-white patterned-plants reference.
- **Color By → Spectrum 光谱**: drag a handle on a ball painted with the ramp to set the gradient's direction
  (Flip, Front/Back, X/Y/Z shortcuts; Follow Across shape 按形状 / Facing 按朝向).
- **Mix 融合** (Material category of every part): a second material B laid over the part by a mask (Noise /
  Cells / Spots / Scales / Cracks / Marble / Wood / Along / Up) with Scale, Balance, Softness, Invert, Flow and Blend
  Cut 切分 / Mix 渐变 / Add 叠光 / Multiply 正片叠底. "Edit in Lab" opens the part in the Lab.
- **Lab 实验室** (tab at the top, `#lab`): experiment with A + B + Mix on four specimens (petal, leaf, ball, bud);
  Random, Swap, Save / Load recipes, Send to flower part, Load from flower part. Effect None / Mono 黑白照片 (+ its
  sliders) and "Apply B&W print 一键黑白图案". Masks have Map 贴法 Solid / Surface like patterns.
- **Drawn looks 画风** (Material Style options per part): **Halftone 网点** (CMYK dots on paper), **Dither 抖动**
  (ordered dots between Ink and Paper), **Paint 绘画** (shading bands with brush edges + streaks), **Ink 水墨**
  (outline + flat wash on paper), **Toon 木刻卡通** (woodblock cel shading: 2–4 flat light bands with rough cut
  edges, cool shadows, ink outline; Bands, Outline, Highlight, Ink), **Pixel 像素** (flat facets on a pixel grid, Levels), **PS1** (wobbly vertices,
  15-bit color), **Airbrush 喷枪** (airbrushed chrome that mirrors a painted sky and ground with a bright
  horizon line and a glint — Metal 金属 — over soft spray shading Dark → color → Light with grain, a glow at the edges, and optional
  colored contour lines (0–4, off by default) running parallel to the outline; Metal, Lines, per-line colors, Line width, Gap, Glow). Settings: Size, Levels, Outline, Paper, Ink; the Natural settings below still apply.
- **Surface 表面** (Natural material, from the texture research): Translucency 透光, Iridescence 虹彩, Sheen 绒面
  (+ color), and Pattern 图案 None + 47 patterns in a grouped dropdown with ◀ ▶ (Basic / Nature / Animal / Stone & Material / Geometric / Light; the original 7 plus 40 after TSL Textures, list in `src/scene/patterns.ts`; also the Lab / Mix masks) with Scale
  密度, Color, Amount, Bump 凹凸, Holes 镂空, Depth 体积深度, Fade 褪色, Glow 发光, Flow 流动. Plus Map 贴法 (Solid 3D 实体 / Surface 沿表面: the pattern follows each blade and wraps round stems), Sharp 锐利, Bleed 扎染渗边, and a Surface 沿表面 group: Stripes, Bands, Dots, Triangles, Ikat Zigzag, Checker. **Color By → Image 图片**: upload a picture, Pixels 4–128, Mapping Wrap 包裹 / Project 三向投影.
- **Petal Look 花瓣质感** (Natural material on petals, on by default at 60%): fine soft veins fanning out from the base, bending and forking toward the tip,
  thinner paler rim, light glowing through from behind, a soft velvety sheen, a shaded base.
- **Leaf 叶片** (Natural material on leaves / petals / sepals, after Habel 2007; the vein plan follows the family: net, along the blade, across, one midrib per leaflet on fronds, almost none on succulents): Veins 叶脉, Vein Pairs 侧脉对数,
  Gloss 正面蜡质光泽, Pale Back 背面浅色哑光, Thickness 厚度 (thinner = more light through from behind), Variation 每片色差.
- **Photo 照片贴图** (under Leaf, from the owner's Owl-lab reference): upload a real leaf photo, drag base 叶柄 / tip 叶尖
  marks, Background Cut, Veins lighter/darker, optional own Normal / Height maps, optional Back 背面 photo; Relief 凹凸,
  Displacement 置换; "Use photo outline → Form" sets the part's Drawn shape from the photo.
- A **Reset 重置** button.
- Milestone 3: **Color** for leaves and sepals/buds; **Flowers 花朵数量** (3–30) for Spike and Cluster.
  Stem **Branching 分枝数量** (1–6) only has an effect in the Branched architecture.
- Sepal shapes chosen: pointed 尖形 / round 圆形 / narrow 细长. Bud forms (2026-12-12, plant/budForm.ts): Auto (default, from the
  family and the petals) · Orb · Spindle · Taper · Spiral · Pleated · Balloon · Scaled · Droplet · Capped · Sheath · Crown · Draw.
  Each bud folds its petals a real way (valvate, imbricate, contorted, plicate, contortiplicate, involute, operculum)
  and its flower opens that way (unfold, untwist, unpleat, split, peel, unroll, lift, uncap, reflex).
  (The user listed "sepal shape" and "bud shape" without options; these are our picks.)

### Free drawing / 自由绘画

Players draw flat 2D outlines (petal, leaf, sepal, bud profile) in a small drawing pad inside that part's panel section.
How it works for the player (built in milestone 4): pick **Drawn 手绘 ✎** in a shape group → a pad appears with a
starter shape → draw an outline (base at the bottom, tip at the top; one side is enough, it is mirrored) → the 3D
updates when the stroke ends. Strokes add up until **Clear 清除**. Picking a preset switches back; the drawing is kept.
The app turns the outline into a 3D shape by bending and cupping it with the sliders. Players do **not**
sculpt in full 3D; that is too hard for players and too heavy for a minigame (see `DECISIONS.md`).

## Player flow / 玩家流程 (owner's sketches, 2026-12-08)

Full screens, notes and open questions: `docs/GARDEN_UX.md` §8. Players see only this flow. The Flower Building Tool above and the Lab are the **owner's tools** (making presets and material recipes) and are not in the player's site.

1. **Title** "Phytopia" (2026-12-13): three of the player's plants, random on every visit, grow round the letters.
2. **Intro:** how things work.
3. **Construct 造花:**
   - A row of the player's flowers; the player can make many.
   - Editing one flower:
     - Click a part to select it. Hovering a part does nothing (2026-12-13: it was slow).
     - The XYZ tile (editor and garden): click a dot and the view turns there; the dot becomes a circle with its letter glowing in it.
     - Left panel: **Form 形态**. Right panel: **Styling 风格材质**.
     - Since 2026-12-13 Styling starts with Variation and one parametric Pattern (noise, wave, cells, veins) that can drive color, bumps, shine, metal, glow and holes at once; Looks and the eight fixed patterns below are no longer offered.
     - Styling, consolidated (2026-12-10, the professor's review): Looks (rendered pictures), then **Color** (one free color per part, no palettes since 2026-12-13,
       **Color Distribution**: Solid or Gradient with a direction: Base to tip, Bottom to top, Center to rim,
       Blotchy; **Tone**: Saturation, Contrast, Light map) and **Surface** (**Light** sliders: Roughness, Metal, Clarity, Light through, Edge glow, Color
       shift, Glow, freely mixed; **Edge** sliders: Edge fade, Outline, Grain, Glitch; **Effects** (Soft Haze, Frosted Grain, Aura,
       Thermal, Glitch, Video Synth) are Start from buttons that set Light / Tone / Edge values, not shaders; Matte … Pearl are only "Start from" buttons that set them; **Pattern**: Organic = Spots · Dots · Cells, Linear =
       Stripes · Veins · Wood, Noise = Marble · Blotches, each with Scale · Density · Intensity; Effect).
       How a pattern is applied (Bumps, Glow, Holes, Contours) is in Advanced.
     - **Drawing** is one setting for every plant, in the Construct and in the garden's Scene panel
       (`scene/renderStyle.ts`, `scene/drawing.ts`), not per plant, by parameters: Tone steps (0 = smooth),
       Screen (None · Dots · Grain · Pixels) + Screen size, Outline, Wobble. Realistic, Flat Paint, Woodcut, Ink,
       Halftone, Grain Print, Pixel Art, Retro 3D are "Start from" buttons that set them. Parts with their own shader (Pearl,
       Effects) or a look set in Advanced keep it.
     - **Name your plant** at the top, **Save the plant** at the bottom.
     - A timeline to drag through the plant's growth and death.
4. **Botanical Garden 植物园** (sowing):
   - Top: title, date and clock.
   - Top corners: an XYZ axis to change the view, and a **Global Control** for wind 风, sun 阳光 and irrigation 灌溉.
   - Left: **Plant** (a panel previewing the built flowers to sow), **Select** and **Clean**.
   - Right: **Scene / Light / Filter**, and the **Species / Color / Materials** panel.
     - The player picks a species already planted and changes its color or materials.
     - Every plant of that species in the garden updates. It is not a whole-garden change.
     - The Select inspector can also change just the selected plants.
   - **Clean** = sweeps up the remains of withered plants (since 2026-12-13; not growing plants).
   - **No limit** on how many flowers a player constructs or how many plants the garden holds. This needs performance work (`GARDEN_UX.md` §8.5).
   - Date and clock are the player's **real date and local time**. The sun's position follows the real time; it is not set by hand. **At night the garden really goes dark.**
   - **Growth runs in real time**; the player drags the timeline to skip ahead. The garden is saved, and the days away are added on return.
   - Editing a flower in the Editor does not change the ones already planted, only what is sown afterwards (owner, 2026-12-13).
   - After editing a species in the garden, the player chooses: **overwrite the flower it came from**, or **save it as a new flower** in Construct.
   - Built as a skeleton (2026-12-08, `src/play/`): the public page (no URL hash) is the player site; the owner tools moved to `#builder`, `#lab` and `#digital`. What is still missing: `GARDEN_UX.md` §8.7.
   - **Intro:** no text page.
     - The title sits over a live 3D garden.
     - Then a short step-by-step guide on the first visit to Construct, the editor and the garden (7 steps: pick, sow, brush, care, grow, look around, save).
     - The tips are skipped on later visits; a "?" button shows them again. The title shows on every visit.
   - Bottom: a timeline.

## Digital Garden / 数字花园 (players)

The Garden 花园 page is the owner's tool for making presets (My presets 我的预设). The **Digital Garden** page is the
drawing tool players use to make their own garden. It is a white world: no soil or grass, only the plants and
their soft shadows, on a white bed. Since 2026-12-10 the bed is a white slab 8 × 8 m, 12 cm thick, with a soft
shadow under it, on a blue-to-white sky, so the player sees where they can plant; the camera starts far enough back
to see all of it.
- **Seeds 种子:** a preset per plant family, plus the owner's saved presets.
- **Advanced 高级设置:** fine-tune the seed's shape; these values decide which family the plant is classified as.
- **Brush 画笔:** pick a range (brush size) and paint on the soil to sow (or erase); seeds per dab
  (6 in 0.5 m to start with). Plants stand up to 3 × larger than in Construct, small ones most (2026-12-13). Sown plants
  grow in at once, from seed to flowering in about 4 s (2026-12-10); Spread staggers when each one opens.
  - *Formal planting* (2026-12-10): Seeds = 1 puts the seed exactly under the pointer; Grid (Free / 0.5 m / 1 m)
    snaps it, with grid lines on the ground; Mirror sows the same again across the centre line.
  - *Cottage planting* (2026-12-10): Shift-click more flowers in Your plants to mix them; each seed is one of them
    at random. Different kinds crowd each other less (0.45) than one kind does.
- **Shapes 形体 and vines 藤蔓:** Place spheres, boxes, rings … or **Draw** a tube: drag from the ground or a shape;
  dragging up goes into the air, over a surface it follows it (Shift: surfaces only); Thickness, Rise (arch). The
  Plant brush on a shape draws a vine, which grows as it is drawn and stays strictly on the shapes (a jump to
  another shape starts a new vine; branches wrap round edges). Sun and Water change how far along and how full a
  vine is, never its form.
- **Global environment 全局环境:** sun 阳光, irrigation 灌溉, wind 风 for the whole garden. Each family has its own
  needs, so the same garden makes some families live long and others die young (before flowering if it is bad
  enough). Plants already growing react when the settings change.
- **Time:** two parts. **Play 播放时间:** the garden grows on its own clock (play / pause / speed). **Jump 跳到某一天:**
  drag to any day (back or forward) and choose whether it plays on from there or stays. A list shows each family's
  life there.

## Growth cycles / 生长循环 (owner, 2026-12-11; replaces "Set up, then let it grow")

**While away (owner, 2026-12-13):** with the player in the garden it grows only on Grow. Once they leave, it goes on slowly in real hours: seedlings flower after 1 – 1.5 days, flowers wither after some days and drop seed, some seedlings differ from their parent. The player comes back to other flowers (`garden/away.ts`).

The garden grows by growth cycles, not by days, years or seasons: no timeline, no time controls, no speed, no span to
pick. The flow is **Construct → Plant → Grow → Intervene → Grow → … → Save**.
- **Construct** shows the finished, fully grown plant (no Seedling only, Show grown or preview timeline). Save Your
  Preset goes straight to the Garden with that plant in hand (Plant tool picked).
- **Plant** sows seeds. Nearly all come up (90 – 100 %); each seed's spot is marked on the ground (dark soil, a pale
  seed) until it sprouts (`garden/Seeds.tsx`).
- **Grow** (`play/GrowRun.tsx`) runs one cycle, played live once (5 – 10 s, slow in, slow out), then pauses and the
  tools come back. The first cycle goes until every plant is in full bloom, so the player sees the plant they
  designed. Later cycles carry on from there under the conditions as they are now: until the newest plants bloom,
  or, once all have bloomed, a stretch of about a third of a typical life, in which plants seed themselves, crowd,
  age and fade. How each grows (pace, size, form) comes from its kind, sun, water, soil, wind, room and neighbours.
- **Conditions:** only by brush (Sun, Water, Feed, Wind); no Global panel. Overall sun, water and wind stay at the defaults (50, as designed).
- **One growth cycle (2026-12-11, replaces the cycles below):** Grow starts every seed at once; each grows as far as
  the conditions where it stands allow — never comes up, withers (small, half grown or after it flowered, and
  leaves its remains on the ground, see Remains), stays a seedling, or flowers and sets fruit — and stops there. How many
  wither depends on care (2026-12-14, `witherChance`): about half of the untended ones, few of the well cared-for. No self-sowing, repeated flowering or ageing. When all
  are done the garden stops on its final picture; new seeds start at the next Grow.
- **Topiary (2026-12-12):** shrubs only (branched / tree forms): shape them into a sphere, cube, cone, arch or any drawn closed outline (letters,
  figures); move, resize and turn shapes. Set before Grow, plants grow to fill the shape; after, they are cut to it.
  Only their space changes; care still decides how full they get.
- **Ground cover (2026-12-12):** Plant → Grass paints grass (Density, Height up to 1.2 m, any color; painting over grass replaces it,
  Color all recolors everything). Thin glassy blades;
  wetter taller, drier shorter and paler, sun brighter, the wind leans and sways them. No life cycle or spreading;
  none on paths. The ground is white unless painted.
- **Path (2026-12-11):** draw paths and open space freehand (Width; Draw / Erase; Clear paths). Nothing is sown or
  grows on a path, plants there are cleared, and plants within about 1.2 m lean away (up to 60°). The ground stays white: the path is the
  gap between the plants (a faint grey shows it while Path or Plant is in hand).
- **Intervene** between cycles with the garden tools (Thin, Clean, Topiary, Path, Sun, Water, Feed, Wind, Shape, more seeds).
- **Shape tool (2026-12-12, phase 1)**: garden elements, not plain solids. Ground: **Rock** (irregular faceted stone,
  each its own; One or Group of 3 = a main stone and two smaller on an uneven triangle) and **Pebble** (a brush with
  Density; nothing grows on a thick bed). Built: **Wall**, **Pillar**, **Arch** (posts and a half ring, walk-through),
  **Frame** (Grid trellis or Tower obelisk); first in the list, **Draw** (drag to draw a tube, also up into the air). Hold and drag with Wall draws one wall that bends along the
  line; with Grid, Pillar or Arch it builds a row (a trellis fence, a colonnade, a tunnel of arches).
  **Material (2026-12-12)**: one system for every shape, real garden materials — Plaster, Stone, Bronze, Glaze,
  Frosted glass, Coral, Terrazzo. **Echo**: a shape can take its colour from a flower planted in the garden, muted by
  its material, so shapes answer the flowers instead of adding colours; Terrazzo's chips gather all the garden's
  flower colours. Material also matters for care: frosted glass lets light through, stone warms and keeps the soil
  moist, bronze and glaze bounce sun onto their sunny side, coral soaks up and gives back water. Shapes weather
  with time from the day they are set (about 40 garden days to fully weather), and where depends on the place: moss
  in damp shade on stone and coral, verdigris on wet bronze, water stains on plaster, lichen on sunny stone, crazing on
  glaze, grime on glass. Glaze looks fired: deeper where it ran down, a bare clay foot, a fine crackle;
  Terrazzo has angular chips in three sizes, the big ones in the garden's flower colours. All white / pale grey, minimal. Vines climb any of them.
  Fill is removed (Topiary does that job). **Phase 2 (2026-12-12)**: shapes change the ground around them, so where
  you set them matters for care: solid shapes shade the side away from the sun (−40 sun at most, open frames less);
  a rock is warmer on its sunny side (+12) and keeps its foot moist (+10 water); pebbles keep the soil moist under
  and beside them (+10); walls and rocks calm the wind in their lee (−75 % right behind, back over 4 × their height).
  Seen in the Sun / Water / Wind overlays and as a line in the Shape panel.
  **Phase 3 (2026-12-12): Mound** — a brush that raises soft domes of ground (Height up to 1.2 m, Size) or lowers
  them back (Lower, Flatten all). Plants, shapes, vines on shapes, grass, pebbles, litter and the overlays stand on
  it; the mound is drawn as shaded white relief. Its top is drier (up to −20 water) and windier, its foot wetter,
  the slope facing the sun warmer (up to +30 sun), the far side cooler, and the air behind it calmer. Restore point before this rework: git tag `before-shape-phase1`.
- **Styling by care:** the Construct design is the full potential. Plants grow plain; each new flower, leaf, bud or
  fruit comes out styled, partly styled (some petals) or plain by how well the plant was growing when it began to
  form (comfort × tending with Sun, Water, Feed). Grown organs keep their look; each plant keeps its own history, so
  the same seed differs from bed to bed. No transformation, fade or reskin.
- **Care tiers (2026-12-11):** one care quality (comfort × tending) sets each plant's fate, size and Styling: very
  poor → never comes up or withers and falls; poor → stays a seedling; ordinary → plain flowers; good → partly
  styled (some petals); excellent → as designed, taller and with more, bigger flowers.
- After a cycle: **Grow**, **Replay** (the cycle again from the frames recorded while it grew, not grown twice),
  **Reset** (the garden as before that Grow) and **Save** (PNG without background, into the Gallery, from where pictures are exported and the garden can be opened again). The result is kept by default (no Keep).
- Defaults: Plants can die = Off (conditions change the look, structure and growth rate first); Styling shows =
  Always (the designed colours, materials and patterns stay recognisable). Natural ageing stays, with a longer mature
  time (× 1.6) and a shorter decay (× 0.35).
- **Remains (2026-12-13):** a plant that withers in a Grow falls: its own leaves and stalk, dried and curled, stay on the
  ground. They are not plants: they take no place in the 200 (only grown plants count; seeds and seedlings don't), and plants can be sown over them. The **Clean**
  brush sweeps them up and never touches growing plants.
- The garden doesn't grow while the player is away, or on its own.

## Digital Garden — Ecosystem System / 生态系统 (owner's design, 2026-12-10)

Replaces the "Care as the picture" plan (written the same day from the professor's critique). Status per item at
the end of each section: **built**, **partly**, or **not yet**.

### 1. Core concept
Caretaking as a medium for visual expression. Players make a unique garden by caring for plants, not by directly
controlling the plants' final form.

User Behavior → Environmental Changes → Biological Response → Visual Outcome

### 2. Genetic system / 植物基因
Construct stays. The player designs a **plant variety**, not a fixed plant model. The player controls the visual
genes; the system derives the biological ones from the plant's structure.

| Visual genetics | Biological genetics |
| --- | --- |
| Leaf form | Light needs |
| Stem form | Water needs |
| Flower structure | Growth speed |
| Color and texture | Root range |
| Branching | Environmental tolerance |
| | Reproduction |

Status: light and water needs and tolerance are **built** (`needsInfo`, `plant/response.ts`, from the form). Growth
speed is **partly**: it varies per plant (genes: flowering pace, life) but not yet from the form. Root range and
reproduction are **built** 2026-12-10 (`plant/roots.ts`, from the family and the stem): roots 0.15 – 1.3 m (cactus
and grasses wide, bulbs and orchids small); a plant senses water and soil at the best spot its roots reach and feeds
over them. It spreads by wind-blown seed (daisies, grasses, orchids' dust seed: far, downwind), offsets beside it
(bulbs, succulents, aroids: a clump), spores (ferns: far, only on wet ground) or seed dropped nearby (the rest).
Select shows both.

### 3. Environmental system / 环境系统
Every area of the ground has its own, changing environment. Plants respond to it and also change it.

| Property | Mechanism | Status |
| --- | --- | --- |
| Water | spreads, evaporates, is absorbed by plants | **changed** 2026-12-10 (set up, then let it grow): painted water is a lasting condition; it runs along channels only. Drying, seeping and drinking were removed (they made watering a chore) |
| Sunlight | blocked by taller and denser plants | **done** (`shadeMap`, see 5): taller neighbours' shadows take up to 55 sun; the key light follows the Sun direction |
| Nutrients | used up by plants, returned by decomposition | **done** (`field.nutr`, `soilStep`): a grown plant takes 0.35/day at its foot; its litter gives ~26 back over the rot; poor soil = fewer, smaller flowers, a little shorter (`nutrientLook`) |
| Space | plants compete for it as they grow | **built** (crowding, `crowdMap`) |

### 4. Biological system / 生物系统
Each plant is an independent agent that develops from its own traits and the conditions where it stands.

| Change | Plant response | Status |
| --- | --- | --- |
| Light direction | grows toward it | **built** (`lookOf` lean / face) |
| Too little water | grows slower, leaves shrink | **built** 2026-12-10: until its first flower opens a thirsty plant grows slower, down to 30 % of its pace when as dry as it gets (`stressStep`, `THIRST_SLOW`), with or without "Plants can die"; Select says "Thirsty, growing slowly"; leaves shrink with the look |
| Too few nutrients | smaller, fewer flowers | **built** (`nutrientLook`) |
| Too little space | growth held back | **built** (`crowdLook`) |
| Good conditions | grows, flowers, reproduces | **built** |
| Regular watering | steadier plant | **built** 2026-12-10: water kept in its range builds a steadiness 0 – 1 over 10 days (lost over 7 days of dry or waterlogged ground); a steady plant gains stress half as fast and blooms nearer its best (bloom + 0.35, which can lift a poor bloomer to its Styling); Select says "Watered regularly, blooms better" |
| Bad conditions for long | wilts and dies | **built** 2026-12-10 (below: `stressOf`, `stressStep`, `stressedLook`) |

**Stress and death (2026-12-10, built as planned).**
- *Stress* 压力, 0 – 1 per plant, kept with the plant. Every quarter day of played time (like the water) it looks at
  where the plant stands: sun after shading, water after drying and drinking, soil nutrients, crowding (and wind if
  chosen). Each one outside what the plant can bear (its needs from its form, `needsInfo` / `plant/response.ts`)
  adds stress; all of them fine lets it fall again. Seedlings feel it a little more.
- *Pace*: from healthy to dead in about **D days** of steady bad conditions, back to healthy in about half that once
  they are put right. Several problems at once add up.
- *What it looks like*, so the player can act before it is too late:
  - from 0.3: wilting — leaves hang lower, colours fade toward yellow-brown (the dry tint already used by decline);
  - from 0.6: it stops making new buds, open flowers drop early;
  - at 1: its decline starts (the existing `cut`), it dries, dies, falls as litter and rots back into the soil.
- *What saves it*: whatever fixes the cause — Water, Feed, Thin the neighbours, Prune the tall plant shading it, a
  Channel to a dry corner.
- *Telling the player*: the Select panel shows the plant's state and the cause (Thirsty, Too wet, Too shady,
  Hungry, Crowded, Windswept); optionally a small marker over plants in trouble.
- *A switch*: Scene panel "Plants can die" On / Off, so a demo garden can stay safe.
- Played time only: dragging the timeline doesn't stress anyone; the days away do (like the water drying), capped
  so a long absence wilts a neglected garden but doesn't wipe it out.
- Owner's choices (2026-12-10): **D = 14 days** (recovery ~7); causes: too dark (with shade), too dry, **too
  wet**, poor soil, crowding, **too windy**; **wilting only**, no marker (the Select panel says why); the switch
  **starts On**. Proposed default for the days away: stress from them stops at 0.6 (a neglected garden comes back
  wilted, not dead).

### 5. Ecological system / 生态关系
Plants affect each other.

| Mechanism | Function | Status |
| --- | --- | --- |
| Competition | for water, nutrients and space | **built** (crowding, shading, soil used at their foot; water shared where roots overlap, `waterTakenMap`, 2026-12-10: each grown neighbour takes up to 6 of a plant's water, 30 at most; thinning gives it back) |
| Shading | tall plants shade others | **done** (`shadeMap`): a plant's shadow falls away from the garden's Sun direction, about as long as it is tall; a shorter plant in it loses up to 55 sun and grows sparse; the Sun brush shows the shadows in grey |
| Reproduction | mature plants make seed | **built** (self-sowing, `selfSow`) |
| Seed dispersal | seeds spread and form new communities | **built** (3 × spacing, by chance) |
| Decomposition | dead plants break down and feed the soil | **done**: litter darkens, flattens and shrinks away over 60 days (`ROT_DAYS`), feeding the soil as it goes; Clean takes it away before it can |

### 6. Chance system / 随机性
Chance is shaped by the environment, not pure randomness.
- Seeds don't always sprout. **Built** (`sproutChance`, from the water).
- Plants of one kind differ in growth speed, size and form. **Built**, widened 2026-12-10 (`genesOf` from the plant's id: height ±38 %, flower size ±30 %, flower / leaf count ±50 %, leaf size and stem thickness ±28 %, leaf droop ±16°, flower openness ±15 %, a lean of its own up to 9°; size 0.8 – 1.25 and turn at sowing; each leaf and flower ±15 %).
- Flowering time, life and number of flowers vary. **Built** (`variedTiming`: the days before flowering ×0.65 – 1.35, life and decline ×0.75 – 1.25, never dying before it flowers; the store uses each plant's own timing, `timingOf`).
- Colour varies per plant. **Built** 2026-12-10: brightness ±16 % and a warm / cool shift through the per-copy colour (`scene/tint.ts`); material settings (gloss, pattern) stay per kind, so plants still batch.
- Not every plant blooms its best. **Built** 2026-12-10 (`genes.bloom`, `bloomLook`): about a quarter fall clearly short (smaller, fewer, half-open flowers), one in twenty is poor; below 0.5 (one in six) it never gets its Styling.
- Where seeds land is uncertain. **Built**.
- A plant may not survive. **Built** (stress, see 4).

### 7. Caretaking system / 用户操作
The ecosystem underneath is complex; the player's tools stay simple. Players control the conditions for growth, not
the result.

| Tool | Function | Status |
| --- | --- | --- |
| Sow | sow seeds | **built** (Plant) |
| Water | add water | **built** |
| Light | change the light | **built** (Sun brush, More sun / Shade) |
| Fertilize | add nutrients | **done**: Feed tool (Fertilize / Deplete brush, ground shows rich dark loam / poor pale sand while in hand) |
| Prune | cut plants back | **done**: Prune tool; a plant in bud, flower or going over is cut back to a leafy plant just before budding, regrows, flowers again and lives that much longer; each cut +15 % bushier, −5 % height; 3 cuts a plant |
| Weed | remove plants, less competition | **built** (Thin) |
| Sweep | clear dead plants | **built** (Clean) |
| Irrigate | guide the water's flow | **done**: Water brush → Channel draws grooves (Rub out removes them); water runs along them about a metre a day; shown pale grey, blue where water is in them |

Also built: fixed views **3D · Top · Front · 45° · Low** (2026-12-10). 3D turns freely; Top looks straight down
for planning water and planting (the ground brushes go there on their own); Front, 45° and Low are set angles for
composing the picture, the same every time (Let it grow → Save). Fixed views don't turn; zoom still works.
Below them, when the garden has shapes: **Shapes | Hidden** (2026-12-10). Hidden takes the placed shapes out of
the picture (and their shadows), leaving the vines grown on them as if on nothing; the Shape tool still shows them
while in hand. A view setting, not saved.

### Plant by Brush / Area / Rows (2026-12-11, `garden/plantPlan.ts`)
The Plant tool's panel: "Plant by: Brush / Area / Rows" and, for Area and Rows, "Spacing: Tight / Even / Wide"
(× 0.8 / 1.2 / 1.8 of the plant's own spacing).
- **Area**: draw round a patch of ground (a green outline, dots where plants will go); on release it is filled in
  staggered rows with a little jitter.
- **Rows**: drag a rectangle; it is planted in straight, evenly spaced rows along its long side. With a mix, each
  row takes the next plant.
- Both plant grown plants and every one comes up (unlike seeds from the brush); the garden cap still applies.

### Care with Sun, Water and Wind / 照料 (2026-12-11, `garden/care.ts`)
Brushing a plant with Sun, Water or Wind answers right away and also shapes it for good. Care is what the plant
received, kept with it (saved with the garden); Shade / Drier take Sun / Water care back.

| Tool | Right away (pulse, slow in / slow out) | Over its life (care, in steps of 0.1) |
| --- | --- | --- |
| Sun | turns toward the sun and swells a little in a warm glow (2.4 s); petals open, colors brighten | flowers up to 1.3× bigger and opened wider, more of them, warmer and brighter color, heads and stem toward the sun, better bloom (poor bloomers can be brought round) |
| Water | stands up straight and stretches in a cool glow (1.8 s); leaves lift and spread | bigger plant: taller, thicker, leaves up to 1.28×, more branches, leaves and buds |
| Wind | a gust: sways downwind and twists about its stem, springing back | stem bent downwind for good (up to 26°); its seed is carried further that way |

About a dozen dabs right over a plant give the full effect. Each 0.1 step lays the plant out again.

**Sun brings out the Styling (2026-12-11, Scene panel "Styling shows: With sun", the default):** a plant starts
plain (no texture, effects or gradients) and the sun it gets brings its Construct Styling out, part by part: petals
first (sun 0–0.35), then center (0.1–0.45), sepals and buds (0.2–0.55), fruit (0.3–0.65), leaves (0.45–0.85), stem
last (0.6–1), each part easing in. Half sun gives a half-and-half plant: fully styled flowers on plain leaves and stem.
Sun = Sun-brush care + sun painted where it stands (÷60) + the garden's Sun above 50 (÷80), in steps of 0.1, still
times the life-stage share. Each step is a look change, so the new look coats the plant from the flower down.
The global Drawing (All plants) comes with a part's Styling too: a part below 50 % of it is drawn plain
(`MaterialSpec.plain`), so sunless plants are plain, not Pixel Art.

### 8. Life cycle and visual system / 生命周期与视觉
**Seedling only (2026-12-10) was removed on 2026-12-11:** Construct shows the finished plant (see Growth cycles).

| State | Visual behaviour |
| --- | --- |
| Seed | tiny, hidden |
| Germination | simple, restrained |
| Growth | structure gradually richer |
| Budding | about to open |
| Bloom | strong color, gradients, complex texture |
| Wilt | color fades, structure shrinks |
| Dead | dead form stays (**built**: litter until Clean) |
| Decomposition | slowly disappears back into the ground (done, 60 days) |

The current maximalist styling is concentrated in **Bloom**, for a contrast between austerity and bloom (the
professor: "very mundane until all of a sudden it's this beautiful burst of color").
**Built (2026-12-10, `garden/bloomStyle.ts`):** in the garden a plant is plain all its life (every part Realistic,
in its own Form colors, no Mix B) and wears its Construct Styling only from half-way through budding to the end of
flowering. **Then by stage (2026-12-10, stage 4, `styleShare` / `styledParts`):** the plant shows a share of its
Styling: Seed 0 %, Germinating 5 %, Seedling 10 %, Leafy growth 30 %, Budding 50 %, Flowering 100 %, Fruiting
70 %, Declining 20 %, Dead 5 %. The share scales pattern, glow, edge, light map, shine and metal; saturation goes
down to 55 %; gradients pull toward the main color; an effect or drawn look of its own shows from 50 %, Mix B from
70 %. A poor bloomer gets at most 30 %. Scene panel: "Styling shows: With life / Always". The Construct timeline
previews the same share (the finished plant, timeline at the right end, shows all of it). The change is a coating that spreads from the flower down over 2.2 s, slow in and slow
out: above a slightly wavy front the new look, below it the old one, with a thin pearly film along the front
(`scene/fade.ts`; owner: "从花开始蜕变 … 动态覆膜的感觉", not pixel grain).

### 9. Emergence / 涌现
Players start from the same seeds, ground and tools; different ways of caring slowly make different gardens. The
garden's order, density, color, plant distribution and overall composition should come from the ecosystem and the
player's behaviour together, not from a preset visual style.

### Open (2026-12-10)
- Simplify Construct (the owner to choose what stays).
- A quieter, more austere look outside bloom (partly: plain until budding; poor bloomers plain for life).
- Vines: paint an area of a shape (offered, not chosen). Drawn tubes: the air sheet sits at the start's depth.

### Build order (proposed 2026-12-10)
1. Bloom-only styling (8). 2. Nutrients + decomposition + Fertilize (3, 5, 8). 3. Shading (3, 5). 4. Water spreading
and absorption + Irrigate (3, 7). 5. Variation per plant (6). 6. Prune (7). 7. Death from long bad conditions (4, 6),
after the owner decides. All seven built 2026-12-10.

## Later (not designed yet)
- Saving / sharing a garden, saving/sharing flowers, colors per part, animation (wind, blooming).
