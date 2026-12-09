# Instancing research: drawing the garden with far less geometry

Owner, 2026-12-09: "use instances that reference geometry all the time so reduce the memory, research on this 帮我找到能够不用这么多geometry的方式".

## 1. What the garden costs today (measured)

Measured in my own tab on the owner's player garden (310 plants, 27 kinds, dev server). Geometry upload, draw calls
and the scene graph were counted with hooks on WebGL2 and three.js. Nothing was saved.

| Measure | Value |
|---|---|
| Draw calls per frame (main + shadow passes) | **1,936** (1,535 of them instanced) |
| Average copies per instanced draw | **4.6** |
| Live GPU buffers | 6,173 |
| Geometry memory on the GPU | **886 MB** |
| JS heap | 1.6 GB |
| Unique geometries in the scene / meshes | 599 / 999 |
| Vertices in the scene | 12.3 million |
| Frame rate with everything shown, paused | ~15 fps |

Where the memory goes:

- **Pieces-built stems: ~84% of all vertices.**
  - 29 geometries of **356,844 vertices** each (≈10.3 M of the 12.3 M vertices). Each one is a plant's stem built
    with Form → Build = Pieces and Color by Piece.
  - Every piece is a copy of an 8×8×8-subdivided cube (486 vertices), and the stem has ~730 pieces. All of them are
    written out into one merged geometry, per plant.
  - Each geometry has position, normal and color buffers of 8.1 MB each (116 buffers > 4 MB, 590 MB in all).
  - The stem is "live": it is rebuilt every time that plant grows (plant/build.ts `writePieces`).
- **Petals, leaves, centers, fruit: one copy per plant.**
  - Within one plant, petals and leaves are already instanced: one `InstancedMesh` per part (Plant.tsx `Instances`).
  - Across plants there is no sharing. 30 plants of the same flower build 30 identical petal geometries, 30 sets of
    materials and 30 InstancedMeshes of ~5 copies each. That is why there are ~2,000 draws of only 4.6 copies.
  - Two reasons the copies are never shared:
    - `PlantView` builds its geometry in `useMemo` inside each plant.
    - The garden's `gardenParts` (detail cap) makes a fresh `parts` object per plant.
- **The same flower is stored as several kinds.**
  - The 27 kinds are really 9 flowers. Flower "2" alone is 6 kinds, because a kind is made per seed object and the
    same flower picked again becomes a new kind.
  - Anything shared per kind is therefore split six ways.

## 2. The idea: build once, reference many times

This is the same principle as Houdini's packed primitives, which store one copy of the geometry for all instances
and only place references at points ([SideFX: packed primitives](https://www.sidefx.com/docs/houdini/model/packed.html),
[SideFX: Copy to Points](https://www.sidefx.com/docs/houdini/copy/copytopoints.html)), and the same as game
vegetation: one shared mesh, drawn with hardware instancing, with per-copy data in instance attributes and the motion
in the vertex shader ([GPU Gems 3 ch. 6, GPU-generated wind for trees](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees),
[instanced procedural foliage](https://jysandy.github.io/posts/procedural-trees),
[three.js procedural instanced forest](https://discourse.threejs.org/t/procedural-instanced-forest-high-performance-real-trees/88610)).

three.js gives two tools:

- **`InstancedMesh`**: one geometry and one material, N copies in one draw call, with per-copy matrices and any
  per-copy attributes (`InstancedBufferAttribute`). It is the best choice for a single geometry and many copies.
- **`BatchedMesh`**: several different geometries share one material and one draw call (multi-draw). Each copy has
  its own matrix and can be culled on its own; there is a slower fallback without `WEBGL_multi_draw`. It suits many
  different shapes, but is slower than InstancedMesh for very many copies of one shape
  ([three.js docs: BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html),
  [InstancedMesh vs BatchedMesh](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221)).

Our parts already read their per-copy state from instance attributes (`aWither`, `aUnfold`, `aBloom`, `aGone`,
`anchor`), and sway, bloom, wither and dissolve already run in the vertex shader. So the move to cross-plant
instancing is mostly in the data layout, not in new shaders.

## 3. Options, biggest win for the effort first

### A. Pieces as instances of one primitive (memory: −80% or more)

- **Change:** draw a Pieces part as an `InstancedMesh` of the one cached primitive (`build.ts template()`, already
  shared), with one matrix per piece, instead of merging ~730 copies of a 486-vertex cube into one 357k-vertex
  geometry.
- **Per-piece data:** what `writePieces` bakes per vertex today (color, along, piece start, across) becomes per-copy
  attributes. Per corner they come from the piece plus its local position, which the shader can rebuild from the
  primitive's own coordinates.
- **Gain:**
  - A stem goes from 357k vertices × 3 buffers (25 MB) to 486 vertices plus 730 matrices (~50 KB).
  - The garden would drop from ~886 MB to roughly 150 MB of geometry.
  - Growing would only rewrite matrices, not rebuild a mesh, so time-lapse redraws of such plants get much cheaper.
- **Work:** medium.
  - It touches build.ts (return pieces + template instead of merged geometry) and Plant.tsx (an instanced path for
    Pieces).
  - It needs a vertex-shader path for the per-corner data, and a quick check that Color by Piece and the ramps look
    the same.
  - It works in the Builder too.

### B. One shared geometry per kind and part (memory and build time: ÷ plants per kind)

- **Change:** cache the built geometry and materials of a part by kind spec + part (+ fused detail), outside the
  plant, with a reference count. Every plant of that kind uses the same `BufferGeometry` and `Material`, and
  `useDisposeOnChange` only frees it when the last plant lets go.
- **Two small fixes come with it:**
  - Memoize `gardenParts` per kind (not per plant), so the cache key is the same object.
  - Reuse an existing kind when the same flower is sown again (match by flower id / spec content), so 27 kinds
    become 9.
- **Gain:** petals, leaves, centers, fruit, sepals and buds are built once per kind instead of once per plant. Sowing
  a plant of a kind already in the garden builds almost nothing.
- **Work:** small to medium.
- **Limit:** stems and roots still differ per plant age; see D.

### C. One InstancedMesh per kind and part across the whole garden (draw calls: ~1,900 → ~100)

- **Change:** with B in place, go one step further.
  - Instead of each plant owning an InstancedMesh of ~5 petals, the garden keeps one InstancedMesh per kind × part.
  - It holds every petal of every plant of that kind (matrix = plant transform × petal transform). Per-copy
    attributes as today, plus the plant's clock and lean.
  - The garden's growth scheduler (GardenView, `GrowthScheduler`) writes each plant's slice of the instance buffers
    when it updates that plant.
- **Gain:** draw calls fall from ~1,900 to (kinds × parts × passes), about 100–150 for the owner's garden.
- **Work:** large.
  - The plant's sway, breeze lean and clock would come from instance attributes rather than the group transforms
    they use now.
  - It changes how GardenPlantView is put together: it stops rendering meshes and only writes instance data.
  - The Builder keeps PlantView as it is.

### D. Stems that grow in the vertex shader (no per-frame rebuilds)

- **Change:** the stem is a tube along a curve, and growing changes its length, lean and thickness. Build the
  stem once per kind at full size, and let the shader cut it to the grown length (`along > grown` collapsed) and
  bend it by uniforms or instance attributes (age, lean). Roots work the same way.
- **Gain:** combined with B, no stem rebuilds at all while time passes; the time-lapse would only update numbers.
- **Work:** medium to large, since stem bending today comes from layout.ts on the CPU.

### E. Less detail where it can't be seen

- **Fused detail:** the garden already caps Fused at 26.
- **Pieces stems:** the "fine" 8×8×8 cube (486 vertices) is only needed for Color by Piece gradients. With A this
  matters much less.
- **Distance:** a cheaper look for far-away plants (level of detail), or not drawing plants outside the view, which
  BatchedMesh would do per copy.

## Status (2026-12-09)

- **B is done** (d5f1914): one kind per flower and shared part geometry. At day 1950, geometry went from
  736 MB to 162 MB.
- **A is done**: Pieces stems and roots are drawn as instances. 162 MB → 106 MB.
- **E, part of it, is done**: a garden triangle budget for Pieces parts, and Color by Piece per pixel. Flower 6's
  fruit went from 708k to 49k triangles a plant, and the frame from 59 ms to 30 ms.
- Measured: draw calls cost the CPU about 6–18 ms of a 30–64 ms frame; the rest is GPU work. So C is worth doing
  only after the GPU side is lighter.
- **C is done**: garden-wide batching (scene/gardenBatch.ts, scene/batchPatch.ts). Draw calls 1,326 → 346, CPU
  8.3 → 2.4 ms, frame 18.4 → 11.6 ms on the owner's 82-plant garden.
- D is open. Measured 2026-12-09: the owner's garden has only Smooth stems. Their tube is ~17 % of a plant's
  growth update (0.35 of ~2.1 ms); most of the rest is React re-rendering the plant (see PROGRESS.md).
- Growth without re-rendering is done (PlantDriver, Plant.tsx): a plant update went from 2.1 to 0.26 ms, so the
  stem tube is now its biggest share.
- **D is done** for Smooth stems in the garden (scene/stemRings.ts): a shared template plus a per-plant ring texture.
  Stem memory is 5× smaller, and a time-lapse frame went from ~9.7 to ~7 ms. Pieces / Fused stems are still built.

## 4. Suggested order

1. **B with the kind dedupe** (small, safe): fewer kinds, shared petal/leaf geometry and materials. It also speeds up
   sowing.
2. **A, Pieces as instances**: removes most of the 886 MB.
3. Measure again with the same hooks; then decide on **C** (draw calls) and **D** (growth in the shader) based on what
   is left.

How to measure (in a test tab, never writing the owner's storage):

- Wrap `WebGL2RenderingContext.prototype` `createBuffer` / `bufferData` / `deleteBuffer` / `draw*` for buffer bytes
  and draw calls.
- Find the scene through a temporary `Object3D.prototype.updateMatrixWorld` hook and count unique geometries and
  their vertex counts.
