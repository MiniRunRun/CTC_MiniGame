# Blender shaders → three.js (our game): what is possible

Written 2026-12-08. Status: research done. Section 4, steps 1–3 were built on 2026-12-08: Metal / Glass / Roughness, the Hammered pattern and 4 Lab starters. A reflective floor is not built. The owner showed four Blender node setups:
1. A glossy grey ball with a reflection on the floor.
2. Voronoi → Power → Bump → Glossy, a hammered metal ball.
3. Glass Dispersion, a glass monkey with rainbow edges.
4. Noise → Bump → Glass, a wavy glass cube.

The owner asked whether Blender shaders can be moved into three.js, or into any other usable form.

## 一句话结论（中文摘要）

- **没有一键把 Blender 节点搬进 three.js 的办法。** Blender 的节点只在 Blender 里运行。导出 glTF 时，只有 Principled BSDF 的基础参数和接在上面的图片能带出来；Noise、Voronoi、Bump 这类程序节点都会丢失。
- 有三条可行的路：
  1. **烘焙成贴图。** 在 Blender 里用 Cycles 把颜色、法线、粗糙度烘焙成图片，再导进来。和 Blender 里看到的最像，但贴图是固定的，也需要模型的 UV。
  2. **MaterialX。** Blender 能导出一部分节点，three.js 也有 MaterialXLoader。但两边都只支持一部分节点，目前还不能可靠地用。
  3. **按节点逐个翻译成我们自己的 shader。** 我们最推荐这条。Blender 的大部分节点在我们代码里都有对应的东西，而且图案是活的、能调，和现在的 Pattern、Mix、Lab 是同一套系统。
- 你给的 4 张图，三张靠我们现有的 Pattern、凹凸，加上 three.js 自带的玻璃和金属属性，就能做出来。缺的是 Natural 材质里的「金属 Metal」和「玻璃 Glass」两个开关，以及一个平滑的 Voronoi 图案（锤纹）。第一张主要靠光滑表面加地面倒影。

## 1. Ways to move a Blender material

| Way | How | Good | Bad | Fit for us |
|---|---|---|---|---|
| **A. glTF export as is** | Export the model as .glb | One click | Only Principled BSDF values and image textures connected to it survive; procedural nodes (Noise, Voronoi, Bump, Math, ColorRamp) are dropped | Poor: our flowers are generated in code, not imported models |
| **B. Bake to textures** | Cycles → Bake: base color, normal (tangent space), roughness, AO. Then use the images | Closest to Blender's look | Fixed pictures, need UVs, size/resolution limits, nothing to tweak live | Only for imported models, or to make a tileable texture that we then wrap with Color → Image |
| **C. MaterialX** | Blender (4.x) can write shader nodes as MaterialX (via Hydra / USD). three.js has `MaterialXLoader` (we have it in r187) | Real node graph, open standard | Both sides support only part of the nodes; Blender's procedural nodes were the gap; three's loader is partial (Needle Engine has a fuller one) | Not yet: too many missing pieces for Voronoi / Bump / Glass |
| **D. Rebuild the node graph in code** | Translate node by node into GLSL (our patch system) or TSL | Live, adjustable, tiny (no textures), runs on generated plants, joins Pattern / Mix / Lab | Manual work per kind of node (but each node is done once) | **Recommended** |
| **E. three-shader-graph** | Browser tool with a Blender-like node editor that exports GLSL | Quick way to prototype a graph | Early stage, limited nodes, you rebuild the graph by hand anyway | Maybe for experiments only |

The official three.js `Transpiler` only goes GLSL → TSL, not Blender → anything.

## 2. Blender node → what we already have

| Blender node | three.js / our code |
|---|---|
| Noise Texture (scale, detail, distortion) | `noise3` / `sfFbm` in `scene/glsl.ts`; Pattern "noise"; three r187 also has `mx_noise_float` / `mx_fractal_noise_float` (MaterialX noise in TSL) |
| Voronoi Texture F1 / Smooth F1, distance | `sfCells` (F1/F2) in `glsl.ts`; Pattern "cells" / "voronoi". **Missing: Smooth F1** (rounded cells, the hammered look) |
| Math (Power, Multiply…) | one line of GLSL |
| ColorRamp | `rampN` / Color ramp (5 stops) |
| Bump (strength, distance) | our derivative bump (`FRAG_BUMP` in `surface.ts`, `wear.ts`): the same method Blender's Bump node uses |
| Principled / Glossy BSDF | `MeshStandardMaterial` (roughness, metalness); Natural uses it, but **has no Metalness control** |
| Glass BSDF (IOR, roughness) | `MeshPhysicalMaterial`: `transmission`, `ior`, `roughness`, `thickness` |
| Glass dispersion | `MeshPhysicalMaterial.dispersion` (in our three r187) |
| Mix Shader + Fac | our Mix layer B with a mask (`scene/mix.ts`) |
| Texture Coordinate / Mapping | part space (3D, no seams) or surface (across × along) |

Note on dispersion units: Blender's Glass "Dispersion" and three's `dispersion` (from glTF `KHR_materials_dispersion`, based on 20 / Abbe number) are not the same number. It has to be matched by eye.

## 3. The four examples in our game

1. **Glossy grey ball with a reflection**
   - A very smooth surface, a clearcoat, and an environment to reflect.
   - The reflection on the floor needs a mirror floor (drei's `MeshReflectorMaterial`) or screen-space reflections. It is the same "wet ground" step we left out of Cinema light.
   - The soft background is our PhotoPost depth of field. Black and white is Mono.
2. **Voronoi Smooth F1 → Power 2.5 → Bump 0.2 → Glossy (roughness 0.4)**, a hammered metal
   - A new "smooth cells" pattern, raised to a power, used as Bump.
   - Natural with Metalness 1 and Roughness 0.4.
   - Needs: Smooth F1 in `glsl.ts`, and a Metal control.
3. **Glass Dispersion (IOR 1.45, roughness 0.1)**
   - `MeshPhysicalMaterial` with transmission 1, ior 1.45, roughness 0.1, some dispersion and thickness.
   - Needs: a Glass control in Natural.
   - Glass looks best with an environment and a background to bend; our white world gives it little to show.
4. **Noise (scale 3, distortion 0.6) → Bump 0.05 → Glass**
   - Glass as above, plus Pattern "noise" with Bump at 5% and no color.
   - Our Pattern bump already works on Physical materials.

## 4. Recommended plan (if the owner wants it)

1. **Natural → Surface 质感:**
   - Add **Metal 金属** (metalness).
   - Add **Glass 玻璃**: transmission with IOR, Thickness and Dispersion 色散. This switches the part to `MeshPhysicalMaterial`, which already happens for iridescence and sheen.
2. **Pattern:** add **Smooth cells 平滑细胞** (Voronoi Smooth F1) and a **Power 锐度** for the pattern height. Bump alone can then be "relief only, no color".
3. **Lab starters** that copy the examples:
   - "Hammered metal 锤纹金属"
   - "Glass 玻璃"
   - "Wavy glass 波纹玻璃"
   - "Glossy ball 光滑球"
4. Later, if wanted: a reflective floor, for the ball's reflection and the wet ground in Cinema light.

**Cost:**
- Glass needs three's transmission pass, about one extra render of the scene. It is fine for one flower, but heavy with 40 Digital Garden plants.
- Metal and Bump are cheap.

## Sources

- [Blender manual: glTF 2.0 add-on](https://docs.blender.org/manual/en/dev/addons/scene_gltf2.html)
- [Blender manual: Import & Export of Node Shaders](https://docs.blender.org/manual/en/4.1/addons/import_export/node_shaders_info.html): only Principled BSDF values and textures linked to it are exported
- [three.js forum: Importing procedural materials from Blender](https://discourse.threejs.org/t/importing-procedural-materials-from-blender/33816)
- [three.js forum: Shader from BlenderKit is appearing white](https://discourse.threejs.org/t/shader-from-blenderkit-is-appearing-white-in-three-js-any-ideas/57849)
- [Blender: MaterialX export from shader nodes #112864](https://projects.blender.org/blender/blender/issues/112864) and [Exporting procedural texture nodes as USD](https://devtalk.blender.org/t/exporting-procedural-texture-nodes-as-usd/31513)
- [three.js MaterialXLoader](https://threejs.org/docs/pages/MaterialXLoader.html), [three.js forum: Thoughts on MaterialX support](https://discourse.threejs.org/t/thoughts-on-materialx-support/89517), [Needle Engine MaterialX](https://engine.needle.tools/docs/how-to-guides/export/materialx)
- [KHR_materials_dispersion](https://github.com/KhronosGroup/gltf/blob/main/extensions/2.0/Khronos/KHR_materials_dispersion/)
- [three-shader-graph](https://github.com/simonefranza/three-shader-graph)
- [three.js TSL](https://threejs.org/docs/TSL.html) and [Transpiler](https://threejs.org/docs/pages/Transpiler.html) (GLSL → TSL only)
- [Codrops: Blender to Three.js and back, 10 tips](https://tympanus.net/codrops/?p=117907)
