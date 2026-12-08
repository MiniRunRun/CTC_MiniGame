# Glitch look — reference analysis and design for our own glitch shader

Written 2026-12-08. Status: **research / proposal, nothing built yet.** The owner shared 6 glitch reference images
(pasted in chat, not stored in the repo) and asked how they are made, what they have in common, and how to build a
glitch shader of our own that gets this look. Once the owner picks options, record them in `docs/DECISIONS.md`.

## 一句话结论（中文摘要）

这 6 张图不是"RGB 错位 + 随机抖动"那种常见故障效果(three.js GlitchPass 那种)，而是同一套**"坏掉的视频压缩帧"
配方**：一张柔和的原图 → **大块矩形错位**(画面被切成两三块，各自偏移) → **横向拖拽/拉伸**(一行像素被拉成长条) →
**宏块**(8–32 px 的阶梯边) → **分档 + 渐变映射到 3–5 个平色**(一个浅底色 + 1–2 个鲜艳强调色，强调色出现在明暗交界，
是因为色带的顺序，不是描边) → **1 px 竖条纹**(只在某些色档/某些块上) → **有序抖动 / 颗粒**。
几乎没有 RGB 分离、没有 CRT 弯曲、没有横向扫描线。

我们现在的 Glitch 材质只做到了后半段(分档 + 条纹 + 强调色 + 颗粒)，缺了前半段"从画面别处取像素"的部分
(错位、拖拽、宏块)。前半段在单个材质里做不到(一个像素看不到别的像素)，所以建议：**做一个"Glitch 故障画面"屏幕效果**
(和现有的 Dream / Mono 后期效果同一套 EffectComposer)，按上面的顺序分两步着色；再把材质版的配色部分和它统一。
分 5 步做，第 1 步就能得到这 6 张图的大部分样子。

---

## 1. The six references, one by one

Colors are estimated by eye (hex is approximate).

| # | Palette (approx.) | What you see |
|---|---|---|
| 1 | light grey `#dcdcdc`, mint `#3ee8a8`, indigo `#6a4fd8` | Soft blobs stretched **horizontally** into long bars; screen cut into **left / right halves** with different offsets and bar heights; mint always sits **between** grey and indigo (a halo); dense **1 px vertical lines** inside colored areas; fine grain on the grey. |
| 2 | slate `#5f6680`, olive grey `#8a8c74`, yellow `#e8ec88`, white, blue `#2f5fe0` | Diagonal soft streaks **posterized to ~5 flat tones**; screen cut into **top / bottom bands** shifted against each other; blue only at the edge of one tone; the whole image has a **fine vertical stripe** texture. |
| 3 | lilac `#e8b4f8`, green `#22d466`, teal `#6fe0d0`, grey `#e0e0e0` | Big flat lilac areas; green/teal at the transitions; **staircase edges from square blocks** (macroblocks, ~16 px); vertical lines on the light areas; grain. |
| 4 | hot pink `#ff3d8a`, pale pink `#ffd0e4`, dark plum `#4a2a5a` | A marbled swirl underneath; **2×4 grid of big rectangles**, each from a different offset; **rows copied/smeared sideways**; coarse **pixel blocks**; a fine dot texture. |
| 5 | white, cyan `#66e0ff`, grey dots | Mostly white; curved cyan bands that **jump sideways in steps** (horizontal band displacement); transitions are **ordered-dither dots**, not smooth. |
| 6 | light grey `#e4e4e4`, dark grey `#5a5a5a`, blue `#6aa0f0` | Horizontal streaks; screen split at the middle (x) and at several heights (y) into blocks with different content; vertical lines; grain; blue at grey/white edges. |

## 2. What they have in common (the recipe)

1. **A soft, low-detail source.** Smooth gradients and big shapes (a blurred photo, a soft 3D render, a marbled
   swirl). The detail in the final image comes from the glitch steps, not from the source.
2. **Big rectangle displacement.** The frame is cut into 2–8 large rectangles (halves, quarters, bands) with hard
   seams; each shows the source from a different offset (or a different moment). Seams are perfectly straight.
3. **Horizontal drag / stretch.** Inside some bands, pixels are dragged sideways: a column's color is repeated for a
   long run, so shapes become long horizontal bars (1, 4, 6), or whole bands step sideways (5).
4. **Macroblocks.** Square blocks (≈8–32 px) of one color, giving staircase edges (3, 4) — the look of a video codec
   that lost data.
5. **Posterize + gradient map to a tiny palette.** 3–5 flat colors: one light neutral background, one dark or
   saturated main color, one or two neon accents. The accent appears **between** two levels because the ramp is
   ordered *background → accent → main color*: any soft transition must pass through the accent, so it shows up as a
   halo/outline for free. No edge detection is needed.
6. **1 px vertical stripes as a texture.** Alternating thin columns, in screen pixels, only on some levels or some
   blocks (1, 2, 3, 6). It reads as "digital", and it is what makes the flat areas feel like a screen.
7. **Dither and grain.** Ordered (Bayer) dither dots on transitions (5), fine noise on flat areas (1, 3, 6).
8. **What is *missing*:** no RGB channel split / chromatic aberration, no CRT curve or vignette, no horizontal
   scanlines, no brightness-sorted runs (so it is not pixel sorting). This is why the stock glitch passes don't
   match: three.js `GlitchPass` (DigitalGlitch shader) and pmndrs `GlitchEffect` are built around random
   displacement + RGB split.

**How they were probably made** (an inference from the look, not confirmed): a soft photo / render pushed
through a datamosh or codec-corruption tool, or a node chain (e.g. TouchDesigner / After Effects) doing
displacement + stretch, then a gradient map with a small neon palette, then a stripe/dither overlay.

## 3. Where our current Glitch stands

`src/scene/glitchMaterial.ts` (Glitch material) already does steps 5–7 in a simple way: light → a few grey levels,
vertical stripes on the brightest level and random bands, neon accents on level edges and random blocks, grain.
Tearing (bands jumping sideways) is a vertex effect in `scene/animation.ts`.

What it cannot do: steps 2–4 (displacement, drag, macroblocks) need **other pixels of the image**. A material's
fragment shader only knows its own pixel, so these must happen **after** the scene is drawn, on the frame as a
texture — a screen effect. We already have that machinery: `src/scene/Effects.tsx` (three.js EffectComposer, Dream
and Mono modes), used by the Garden's Effect section and the Lab's View box.

## 4. Proposed design: "Glitch 故障画面" screen effect

A new `EffectSpec.mode = "glitch"` in `Effects.tsx`. Two shader passes after `RenderPass`:

**Pass A — Displace (where to read from).** For each output pixel, compute a source UV:
- `tq = floor(time * fps) / fps` — stepped time (8–15 fps feels like a broken codec); everything below holds for a
  step, then re-rolls.
- **Rectangles:** cut the screen into a few rectangles with `hash(tq, level)` (e.g. split x once at a random point,
  y into 2–6 random bands). Each rectangle gets an offset `(hash − 0.5) × shift` with probability `blocks`.
- **Drag:** in rectangles picked with probability `drag`, freeze x past an anchor:
  `x' = anchor + (x − anchor) × stretch` (stretch 0.01–0.2) → long horizontal bars.
- **Band steps:** thin bands (height from `bandSize`) get an extra sideways step (ref 5).
- **Macroblocks:** in tiles picked with probability `blocky`, snap the UV to the tile center (`floor(uv/B)*B + B/2`).
- Optional later: **feedback** (datamosh). Keep the last output in a second render target and read it, warped,
  instead of the live scene in some blocks (ping-pong targets; a shader can't read the target it writes).

**Pass B — Color (what it looks like).**
- `v = luminance(scene(uv'))` → `v = (v − 0.5) × contrast + 0.5 + offset`.
- **Dither:** `v += (bayer4(px) − 0.5) × dither / levels` → dotted transitions (ref 5).
- **Posterize + gradient map:** `col = ramp[floor(v × levels)]`, ramp of 3–6 colors in the order
  background → accent → main (the halo comes from this order).
- **Stripes:** `col = mix(col, stripeColor, stripes × step(0.5, fract(px.x / width)))`, only on chosen levels
  (`stripeLevels`, e.g. all but the background) and in rectangles picked by hash — in CSS pixels (× devicePixelRatio).
- **Grain:** `col += (hash(px, tq) − 0.5) × grain`.

**Settings** (Core vs More, like the panels): Look preset · Palette (3–6 colors + level count) · Blocks · Drag ·
Speed — then More: shift size, band size, macroblock size / amount, stripes (width, on which levels), dither,
grain, contrast / offset, seed.

**Presets from the references:** "Indigo mint" (1), "Olive slate" (2), "Lilac green" (3), "Hot pink" (4),
"Cyan white" (5), "Grey blue" (6) — each a palette + typical amounts (e.g. 1: drag high, blocks 2 columns, stripes
on colored levels; 5: band steps + dither, no stripes on white).

**Glitch only on some parts (later).** A screen effect covers the whole frame. To glitch only the parts that use
the Glitch material, draw those parts into a mask (an extra render of just them in white, or the alpha channel)
and blend the glitched frame in only where the mask is set — blocks can still drag the part's colors outside its
outline, which matches the references.

**Keep the material.** The Glitch *material* stays for a per-part look without a screen effect; step 4 below
gives it the same color stage (palette order, Bayer dither, stripes on chosen levels) so both look like one family.

## 5. Step-by-step plan

1. **Screen effect v1** (`Effects.tsx`, `EffectSpec`): passes A (rectangles, drag, band steps, macroblocks) and B
   (contrast, dither, gradient map, stripes, grain), stepped time. Offer it in the Lab View box and the Garden
   Effect section. *Check:* side by side with the 6 references.
2. **Presets + panel:** the 6 looks above as one-click presets, Core vs More settings.
3. **Motion:** "bursts" (calm for a while, then a few frames of strong glitch), per-rectangle timers so blocks
   recover at different times.
4. **Material match:** move the color stage into shared GLSL used by both the screen effect and `glitchMaterial.ts`.
5. **Optional:** feedback datamosh (ping-pong targets) for melting trails; per-part mask so only Glitch parts break.

Open questions for the owner:
- Screen effect for the whole frame first (closest to the references), or only on Glitch parts from the start?
- Which reference should be the default look?
- Should Garden flowers get it too, or only the Lab at first?

## Sources

- [Codrops — Breaking the Frame: Building a Real-Time Datamosh Effect with Three.js](https://tympanus.net/codrops/2026/09/02/breaking-the-frame-building-a-real-time-datamosh-effect-with-three-js/)
  (warp previous frame + residual, feedback loop, keyframes)
- [Shaders.com — Datamosh component](https://shaders.com/docs/components/datamosh) (block size, drift, churn: blocks re-roll on their own clock)
- [Modrinth — Datamosh shader](https://modrinth.com/shader/datamosh) (8×8 macroblocks with their own motion, per-block quantization)
- [Godot forum — Datamosh shader tutorial, passing textures between frames](https://forum.godotengine.org/t/free-tutorial-datamosh-shader-part-1-how-to-pass-textures-between-frames-sample-the-previous-frame-and-multiple-shaders-per-compositor-effect/144716)
- [three.js forum — Basic feedback and buffer implementation with GLSL](https://discourse.threejs.org/t/basic-feedback-and-buffer-implementation-with-glsl-shaders/409) (ping-pong render targets)
- [three.js docs — GlitchPass](https://threejs.org/docs/pages/GlitchPass.html), [DigitalGlitch](https://threejs.org/docs/pages/module-DigitalGlitch.html)
- [pmndrs postprocessing — GlitchEffect](https://pmndrs.github.io/postprocessing/public/docs/class/src/effects/GlitchEffect.js~GlitchEffect.html)
- [Alan Zucconi — GPU sorting](https://www.alanzucconi.com/2017/12/13/gpu-sorting-1/) (why pixel sorting needs many passes; not needed for this look)
