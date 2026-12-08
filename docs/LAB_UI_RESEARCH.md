# Lab 实验室 panel — UI research and reorganization proposal

Written 2026-12-08. Status: **steps 1–5 built (2026-12-08), except mask thumbnails in the picker (step 5).** The owner said the Lab page (`#lab`) is "太乱了"
(too messy). This doc lists what makes it messy (measured in the browser), what good material tools do, and a new
structure with a small step-by-step plan. Once the owner picks options, record them in `docs/DECISIONS.md`.

## 一句话结论（中文摘要）

实验室现在是"把花园里一个部件的全部材质面板复制两遍(A、B)，再加融合和一个什么都放的'实验'区"。默认 3663 px 高
(约 4.8 屏)，给 A 加图案、B 换成 Natural 后 5246 px(约 6.8 屏)。最常用的操作(随机、收藏、用到花上)在最底部。
建议改成 **"顶部工具条(配方/随机) → 图层列表(B 在 A 之上，点哪层编辑哪层) → 只显示所选层的编辑器 → 底部'使用'(保存/用到花上)"**，
预览设置(背景/旋转/黑白)挪到 3D 画面角落。分 5 小步做，每步都能单独上线。

---

## 1. What is on the page now (in order)

Code: `src/lab/LabPanel.tsx` (layout), `src/lab/labStore.ts` (state), `src/lab/LabView.tsx` (3D tray), shared
editors `src/ui/MaterialEditors.tsx`, `src/ui/PatternPicker.tsx`, `src/ui/controls.tsx`.

All four sections are `<details open>`, so everything is expanded on load.

**Header:** mode tabs (Garden / Lab / Digital Garden), "Material Lab 材质实验室".

**01 A · Base 底层** — `ColorEditor` + `MaterialEditor` (same as a flower part):
1. Color By 颜色依据: 8 buttons (Part, Along, Up, Facing, Noise, Piece, Image, Spectrum) → 2 rows.
   - Part → hint "Uses the Form colors" (the Lab has no Form).
   - Piece → hint "needs Form → Build = Pieces" (always shown in the Lab: build is fixed to `smooth`).
   - Image → upload, Pixels, Mapping. Spectrum → ball, Flip/Front/X/Y/Z, Follow.
   - Any ramp driver → ramp strip, 2–5 color pickers, + / − Color, 5 ramp presets, Repeat (+ Spread for Piece).
2. Style 风格: 11 buttons (Natural … PS1) → 3 rows.
3. Per style:
   - Drawn looks (Halftone … PS1): hint, Size, Levels/Bands, Outline, Paper, Ink — **then all of Natural below too**.
   - Natural / drawn looks: Translucency, Iridescence, Sheen (+ Sheen Color), hint;
     **Leaf 叶片质感** (Veins, Vein Pairs, Gloss, Pale Back, Thickness, Variation, hint);
     **Photo 照片贴图** (Front upload, hint …); **Pattern 图案** (picker 1/54; when set: Scale, Color or TSL sliders,
     Map, Sharp, Bleed, Amount, Bump, Holes, Depth, Fade, Glow, Flow, hint).
   - Pearl: preview ball, 4 colors, Highlight Size, Softness, Rim, Light Angle, Part Colors.
   - Dream: hint, Fringe, Flow, Edge Fade, Halo (+ color, opacity).
   - Glitch: preview strip, 5 colors, 6 sliders.

**02 B · Layer 叠加层** — the exact same two editors again (no Dream halo).

**03 Mix 融合** — hint; Mask 遮罩 (picker 1/55); Map (solid patterns); Scale or TSL sliders; Balance A↔B;
Blend (Cut / Mix / Add / Multiply); Softness (not Cut); Invert; Flow (patterns).

**04 Experiment 实验** — Random (Everything / Styles / Mask); Edit (Swap A↔B / Reset / Spin); Background color;
Effect (None / Mono) + Mono sliders; Black & white (Apply B&W print); Save (name + Save) + recipe list
(name, "natural + pearl · cells", Load, ✕); Send to flower (6 part buttons); Load from flower (6 part buttons).

### Measured in the browser (panel 300 px wide, window 768 px tall)

| State | Panel height | Screens | A | B | Mix | Experiment |
|---|---|---|---|---|---|---|
| Default (A Natural, B Pearl, cells mask) | 3663 px | 4.8 | 1235 px, 8 sliders | 973 px | 522 px | 764 px |
| A + pattern, B → Natural + pattern | 5246 px | 6.8 | 1921 px, 18 sliders | 1869 px, 18 sliders | 522 px | 764 px |

Mix starts ~2340 px down; Random / Save / Send start ~2900 px down (worse case: ~4500 px).

## 2. What makes it feel messy

1. **Too long, and the main actions are last.** Random, Save and Send to flower — what you use every few seconds
   in an experiment — sit 4–6 screens down. The fun loop (randomize → look → keep) needs constant scrolling.
2. **A and B are full copies of the Garden part editor**, ~23 controls each, both open at once. You can't see A and B
   side by side anyway, so two copies only double the length.
3. **Controls that don't apply to the Lab still show.**
   - Leaf look 叶片质感 (6 sliders) and Photo 照片贴图 show on A *and* B because `MaterialEditor` defaults
     `blade = true`; the Lab specimens are a petal, a leaf, a ball and a bud.
   - Color By "Part" talks about Form colors; "Piece" always shows the "needs Build = Pieces" warning (Lab has no Form).
   - Drawn looks (Halftone …) show their own controls *and* all of Natural's under them, with no divider saying so.
4. **No hierarchy inside a section.** Within the Natural style the order is base sliders → Leaf → Photo → Pattern;
   Pattern (the most visible thing) is last and opens 13 more sliders inline. Hints sit between controls (4 in A).
5. **"Experiment" is a junk drawer** of three different kinds of thing:
   - *making* (Random, Swap, Reset, B&W print preset),
   - *viewing* (Spin, Background, Effect + Mono sliders — these change the tray, not the material),
   - *output* (Save / recipes, Send to flower, Load from flower).
6. **The flow base → layer → mix is not visible.** B and Mix are two separate sections, but they are one layer
   (B's material + where B shows + how it blends). Mask, the thing that defines B, comes after all of B's material.
7. **Hidden state that breaks the model:** "Apply B&W print" sets `mix.on = false` (B turned off), but there is no
   on/off switch for B in the panel. B and Mix still show and can be edited with no visible effect until Load,
   Load from flower or Reset turns it back on (Random keeps it off).
8. **Look-alike, risky buttons.** "Send to flower" and "Load from flower" are two identical rows of 6 part buttons.
   Send overwrites that part's Color + Material + Mix with no confirm or undo; Load overwrites the experiment
   (PROGRESS 2026-12-06 notes an experiment lost this way during testing).
9. **Bilingual labels on every control and every option button** roughly double the text. In a 300 px panel this
   makes Color By wrap to 2 rows, Style to 3, the part buttons to 2 rows twice.
10. **Visual weight is upside down.** Row labels inside `.presets` (Random 随机, Save 收藏, Leaf 叶片质感, Front 正面)
    render larger than the section titles (`04 Experiment`), so the eye can't find the structure.
11. **Same names, different meanings:** three "Flow 流动" (pattern, Dream, mask), two "Softness", two "Map 贴法",
    two "Scale 密度" — only the scroll position tells you which one you are moving.
12. **Recipes are text only** ("natural + pearl · cells"); nothing shows what they look like.

## 3. How good tools organize this

- **Substance 3D Painter — layer stack + properties.** Layers are compact rows in a stack (top = drawn last), each
  with an eye toggle, a thumbnail, a blend mode and opacity on the row, and a mask attached *to that layer*.
  Clicking a row shows only that layer's properties in one panel below. Smart materials / presets live in a
  separate shelf you drag from. → One editor at a time; the mask belongs to the layer; blend mode on the row.
- **Substance Designer / Blender material panels.** Blender's Principled BSDF groups inputs into collapsible
  sub-panels (Subsurface, Specular, Transmission, Coat, Sheen, Emission) that start closed; only Base Color,
  Metallic, Roughness are always visible. Panels with an on/off checkbox in their header (Sheen, Coat) show the
  feature exists without showing its sliders. → Core first, extras behind a header with a toggle.
- **Figma right panel.** Short, always-same-order sections (Layer, Fill, Stroke, Effects, Export). A section with
  nothing in it is just a header with "+". The panel only shows properties for the selection. Labels are tiny or
  icons; values carry the weight. Export (the output) is the last, separate section. → Empty = header only;
  output separate; few words.
- **Node-less material mixers** (e.g. Quixel Mixer, Substance Painter fill layers, Unreal Material Layers,
  game character "dye" editors). The common shape is: preset / smart-material library at the top, a short layer
  list (base + 1–3 layers, each = material + mask + blend), a randomize/"variation" button, and a big preview.
  Masks are picked from thumbnails, not from a text dropdown. → Presets and randomize first; mask as a picture.
- **Progressive disclosure (NN/g and others).** Show the few controls most people need; put the rest one click away
  ("More", "Advanced"); show a control only when it applies (contextual disclosure); keep at most ~2 levels of
  nesting, or people get lost. Defaults should already look good, so you only open what you want to change.
- **Tabs vs accordions.** Tabs suit separate, parallel views you don't need at the same time and that are about the
  same size; accordions suit a sequence where you want to see the headers as a map. Many tabs in a 300 px panel
  wrap and hide state; deep accordions become a long scroll again. Common answer in these tools: a selection list
  (master) + one detail panel, with collapsible groups inside the detail.

## 4. Principles for the Lab

1. **Do the loop at the top:** presets, random, swap, undo always visible (sticky). Output (save/send) always
   reachable (sticky footer). Scrolling is only for fine-tuning.
2. **One layer's editor at a time.** A and B are rows in a layer list; selecting a row shows its editor.
3. **B is one thing:** B's material + its mask + its blend live together, mask first ("where", then "what").
4. **Show only what applies to the Lab and to the chosen style.** Hide flower-part-only controls.
5. **Core vs More:** each group shows 2–4 core controls; the rest under "More 更多" (closed by default, remembers).
6. **Separate making, viewing and output.** View settings go to the 3D canvas, not the material panel.
7. **No hidden state:** if B can be off, show its eye toggle.
8. **Pictures over words** where there are many choices: style chips, mask thumbnails, recipe thumbnails.
9. **Fewer words:** section titles bilingual; control labels Chinese first, English small/dim or in a tooltip;
   option buttons one language (owner to choose).

## 5. Proposed structure

```
┌ Mode tabs · Material Lab 材质实验室 ──────────────────┐
│ STICKY TOOLBAR                                          │
│  [🎲 随机 ▾ (全部 / 风格 / 遮罩)] [⇅ 交换] [↶ 撤销] [重置] │
├ 配方 Recipes (closed after first visit) ───────────────┤
│  thumbnail grid: built-in starters (Default, B&W print …)│
│  + my saved recipes (Load on click, ✕ on hover)          │
├ 图层 Layers ────────────────────────────────────────────┤
│  ▣ B 叠加层  [👁] Pearl · cells · Cut      ← selected    │
│  ▣ A 底层         Natural · ramp ▬▬▬                      │
├ Selected layer editor (only one) ───────────────────────┤
│  if B:  遮罩 Mask (thumbnail picker, Scale, Balance,     │
│                    Invert) · 融合 Blend (Cut/Mix/…,       │
│                    Softness) · More: Map, Flow           │
│  A and B: 颜色 Color (driver + ramp; More: Repeat …)     │
│           风格 Style (chips; style's 3–4 core sliders;   │
│                        More: the rest)                   │
│           图案 Pattern (header + toggle; opens when on)  │
│           质感 Surface (Translucency/Iridescence/Sheen;  │
│                        closed)                           │
├ STICKY FOOTER  使用 Use ────────────────────────────────┤
│  [名字____] [保存]   用到 [Petals 花瓣 ▾] [发送] (+ undo) │
│  从花上读取 ▸ (small link → part menu, with confirm)      │
└──────────────────────────────────────────────────────────┘
3D canvas corner (overlay): 旋转 ⟳ · 背景 ● · 效果 None/Mono ▾ (Mono sliders in a popover)
```

Details:
- **Layers, not tabs.** Two rows (A, B) is a stack, not tabs: it shows order (B over A), the summary of both, and
  B's eye toggle. It also leaves room for a third layer later. Swap moves rows.
- **Inside the editor: collapsible groups, one level only.** Color and Style open by default; Pattern opens when its
  toggle is on; Surface closed. Each group's "More" is closed and remembered (localStorage), not nested further.
- **Hide in the Lab:** Leaf look and Photo (pass `blade={false}`, or show only if the owner wants them on the leaf
  specimen), Color By Part/Piece (or relabel Part as "Specimen colors 原色" without the Form hint).
- **Drawn looks:** label the Natural block under them "Base shading 底层光影 (Natural)" and close it by default.
- **Rename duplicates:** Mask Flow → "Mask drift 遮罩流动", Mix Softness → "Edge softness 边缘柔和", etc.
- **Presets first:** "Apply B&W print" becomes a starter recipe tile, not a button in a drawer.
- **Output safety:** Send shows "已发送到花瓣 · 撤销"; Load from flower asks if the current experiment isn't saved.

### Before → after outline

| Before | After |
|---|---|
| 01 A · Base (open, ~23 controls) | Layers: row "A 底层" (summary); its editor only when selected |
| 02 B · Layer (open, ~23 controls) | Layers: row "B 叠加层" with eye toggle; editor when selected |
| 03 Mix (separate section) | Part of B's editor, at the top: Mask → Blend |
| Color By 8 buttons + ramp + presets | 颜色: driver select + ramp strip; presets/Repeat under More |
| Style 11 buttons, all style sliders | 风格: chips/dropdown; 3–4 core sliders; More |
| Leaf look + Photo (in Lab) | hidden in the Lab |
| Pattern (13 sliders inline, at the end) | 图案 group with on/off; core: picker, Scale, Color, Amount; More: the rest |
| 04 Experiment: Random / Swap / Reset / Spin | Sticky toolbar: Random ▾, Swap, Undo, Reset |
| 04: Background / Effect / Mono | Overlay on the 3D canvas |
| 04: B&W print button | Starter recipe tile |
| 04: Save + text list | Recipes grid (thumbnails) near the top; Save in the footer |
| 04: Send to flower / Load from flower rows | Footer: part menu + Send (with undo); Load behind a confirm |

Expected height: toolbar + layers + one editor with defaults ≈ 1–1.5 screens instead of 4.8–6.8.

## 6. Step-by-step plan (each step ships on its own)

1. **Quick cleanup (small, low risk).** In the Lab: `blade={false}` (hide Leaf look + Photo); hide or relabel
   Color By Part/Piece; fix the B&W-print hidden state (show B's on/off, or keep B on); make `.presets` row labels
   smaller than section titles; start B and Mix closed. *Check:* panel height, no console errors.
2. **Split "Experiment".** Move Random / Swap / Reset into a sticky toolbar at the top; Save / Send / Load into a
   sticky footer (Send with undo, Load with confirm); Background / Spin / Effect into a canvas overlay.
3. **Layer list + one editor.** Replace sections 01–03 with two layer rows (A, B with eye toggle) and one editor
   for the selected row; B's editor starts with Mask and Blend (today's `MaskControls`).
4. **Core vs More in the shared editors.** Group `ColorEditor` / `MaterialEditor` / `PatternControls` into core +
   "More 更多". This also shortens the Garden panel — **ask the owner** before changing the Garden.
5. **Pictures.** Recipe thumbnails (snapshot of the tray canvas on Save), mask thumbnails in the picker, built-in
   starter recipes (Default, B&W print, …).

Open questions for the owner:
- Labels: Chinese-first with English small, or keep both full? Option buttons in one language?
- Should Leaf look / Photo stay available in the Lab (e.g. only on the leaf specimen)?
- Apply "Core vs More" to the Garden panel too (step 4)?
