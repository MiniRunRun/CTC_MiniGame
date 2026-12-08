# Mask textures as an input 遮罩纹理作为输入 (research)

The owner wants this: the textures in the Lab's **Mask 遮罩** (Spots, Cells, Marble, Clouds, Zebra… about 50 of them) should become an **input** that styles can use, not only a pair of scissors that decides where layer B shows. The mask itself stays exactly as it is.

## 1. What we have now

- `scene/mix.ts` computes **one number per pixel, `t` (0–1)** from the mask settings: pattern, scale, Map (solid / surface), TSL sliders and Flow.
- That number is only used to cut B: smoothstep around Balance, then Cut / Mix / Add / Multiply.
- No style can read `t`, and layer A never computes it at all.

So the texture is already there. Nothing else is allowed to look at it.

## 2. How other tools use a texture as an input

Every node or layer tool treats a grey texture as **a number per pixel that can be plugged into anything**. The same few patterns come back again and again:

| Pattern | What it does | Where it comes from |
|---|---|---|
| **Lookup 查色** | `t` picks a color on a ramp | Blender Color Ramp (Factor = the index), TouchDesigner Lookup TOP, Substance Gradient Map |
| **Remap 重映射** | `t` is stretched into a range first (from / to, invert, steps) so it fits what it drives | Blender Map Range, TouchDesigner Remap / Level |
| **Modulate 调制** | `t × amount` is added to a parameter, like a synth **mod matrix**: source → target → amount (can be ±) | Synth mod matrices (HALion, Trilian, Mercury-8), Blender: texture → any socket |
| **Warp 扭曲** | the slope of `t` pushes *where* another pattern is read, which bends it | TouchDesigner Displace TOP, Substance Warp / Mosaic ("warp driver map") |
| **Height 高度** | `t` becomes bumps (lighting) or moves vertices | Blender Bump / Displacement, our Pattern → Bump |
| **Contour 等高线** | thin lines where `t` crosses fixed levels (a topographic map of the texture) | Heat → Rings (`fwidth`), isoline shaders |
| **Steps 分阶** | `t` cut into N flat levels | Toon / posterize, Substance Quantize |
| **Delay 延迟** | `t` shifts the *time* of a motion, so the animation moves through the texture like a wave | Motion design ("stagger by texture"), TouchDesigner time offset maps |

## 3. What each style could take from `t`

Each style has one **main input**: the value it is "really" drawing. Letting `t` replace or add to that value gives the most visible, most "native" result.

| Style | Main input `t` can drive | Other good targets |
|---|---|---|
| Natural 自然 | ramp position (color) | roughness, metal, glass, bump, glow |
| Pearl 珍珠 | ramp position / tint | highlight size, light angle (the highlight shifts across the texture) |
| Dream 梦境 | its gradient driver | flow warp, edge fade |
| Glitch 故障 | which grey level | where stripes and accents appear |
| Hydra | warp source | row slide amount |
| Frost 磨砂 | ramp position | grain amount, edge glow, fleck density |
| Heat 热感 | **heat value** (the texture becomes a heat map) | warp, rings |
| Halftone 网点 | **dot size** (classic print) | grid angle per region |
| Dither 抖动 | tone | cell size |
| Paint 油画 | tone | **brush direction from the slope of `t`** (strokes follow the texture) |
| Ink 墨线 | shading bands | **contour lines of `t` drawn as ink** |
| Toon 卡通 | band index | band edge position |
| Pixel 像素 | color | pixel size per region |
| PS1 | color | vertex jitter amount |

Motion (Animation → Pattern) can use **Delay** for every style: each motion runs late where `t` is high, so the movement visibly spreads through the spots / cells / marble.

## 4. Proposed design

Same idea as a synth mod matrix, kept small:

**Input 输入** (per layer, A and B, under the Material):
- **Source 来源**: Mask texture 遮罩纹理. This is the same `t` as the mask, so it lines up exactly. A second texture could come later.
- **Use as 用作**: Color 颜色 · Main input 主输入 (the style's own, from the table above) · Warp 扭曲 · Height 起伏 · Lines 等高线 · Steps 分阶 · Delay 动画延迟.
- **Amount 强度**: −1 to 1.
- **Range 范围**: from / to, which is Map Range.
- **Invert 反转**.

**Code plan:**
1. Move the "compute `t`" part of `mix.ts` into a shared GLSL function (`maskValue()`). The mask keeps calling it and behaves exactly as now. Layer A can now call it too.
2. Each style gets one `#ifdef TEX_IN` hook at its main input, plus a few shared hooks (color, warp of the pattern coordinates, bump, contour, delay on `uTime`).
3. UI: one compact **Input 输入** block. Random can pick it too, which gives many more combinations.

**Suggested order:**
1. Shared function + **Color** + **Main input** for Heat, Halftone and Natural. These three show the idea most clearly.
2. Lines, Warp and Delay, which work for every style.
3. The remaining styles' main inputs, one by one, the way the motions were tuned.

## Sources

- Blender Color Ramp node (Factor input = index into the ramp): https://docs.blender.org/manual/id/4.1/render/shader_nodes/converter/color_ramp.html
- Map Range before a ramp: https://blenderartists.org/t/remapping-values-for-color-ramp/1262710
- TouchDesigner Displace TOP (second image as warp map): https://docs.derivative.ca/Displace_TOP
- TouchDesigner Lookup TOP (recolor through a ramp by luminance): https://docs.derivative.ca/Lookup_TOP
- TouchDesigner Remap TOP: https://docs.derivative.ca/Remap_TOP
- Substance 3D Designer Mosaic (warp driver map): https://helpx.adobe.com/substance-3d-designer/substance-compositing-graphs/nodes-reference-for-substance-compositing-graphs/node-library/filters/effects/mosaic.html
- Mod matrix structure (source → amount → destination): https://docs.cherryaudio.com/cherry-audio/instruments/mercury-8/mod-matrix, https://support.spectrasonics.net/manual/Trilian/1.5/en/topic/mod-matrix-zoom
