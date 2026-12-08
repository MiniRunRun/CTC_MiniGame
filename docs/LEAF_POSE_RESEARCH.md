# Leaf pose research / 叶子姿态（弯曲幅度）研究

The owner's request: "叶子幅度调整, 真实的叶子不是直来直去的". Two references came with it:
- a sheet of 30 cartoon leaves in different poses;
- a pencil study of curled, twisted leaves with damaged edges.

Status: steps 1–4 of §6 were built on 2026-12-08 (`plant/leafPose.ts`, `scene/leafPose.ts`, `ui/LeafPoseControls.tsx`).
Steps 5–6 (petiole, sepals / petals, damage) are still open.

## 1. What the references show

The same outline looks completely different depending on how the blade is posed in 3D. Seven moves explain almost
every leaf on the two sheets:

| Move | 中文 | What it looks like | In the references |
|---|---|---|---|
| **Arch** | 拱起 | the midrib rises from the stalk, then droops toward the tip, like a bow | most of sheet 1 rows 2–4 |
| **Tip curl** | 叶尖卷/勾 | only the last ~30 % bends sharply, up (hook) or down/back (curl) | sheet 1 row 1 #1, row 4 #2, row 6 #2 |
| **Fold** | 对折 | the two halves rise around the midrib into a V; seen from the side only one half shows, or a "butterfly" | sheet 1 row 1 #5, row 3 #5, row 5 #1 |
| **Twist** | 扭转 | the blade turns along its length, so part of the back face (the darker green) shows | sheet 1, about half the leaves; sheet 2 the S-shaped ones |
| **Side bend** | 侧弯 | the midrib curves sideways in the leaf's own plane: a crescent | sheet 2, the crescents |
| **Edge roll / wave** | 卷边 / 波浪边 | the margins roll under or ripple | sheet 2 (ragged, wavy), sheet 1 a few |
| **Asymmetry** | 两侧不同 | one half folds or curls more than the other | many on sheet 1 |

Two more points:
- **No two leaves are posed alike.** That, more than any single move, is what makes a plant look alive.
- The **stalk (petiole) curves too**, and the blade meets it at an angle.

Sheet 2 also shows ragged edges and insect holes. That is surface damage, not pose, and it is listed separately in §5.

## 2. What the code does now (why leaves look straight)

The relevant code is `plant/blade.ts` `buildBlade` and `plant/leaf.ts`. Six things are wrong:

- **The bend isn't a real bend.** It is `y += curvature · 0.6 · L · v²`, which shifts points up or down without
  rotating them.
  - The leaf gets longer as it bends.
  - It can never curl past about 45°.
  - It can't arch up and then down.
- **Leaves always droop the same way.** `CURVATURE` is fixed at −0.3 for every leaf, every family and every plant.
- **The cup is a symmetric shallow spoon** (`cup · u²`). Leaves have no V-fold. The only fold is the young-leaf
  fold in `scene/unfold.ts`, and it opens fully as the leaf grows.
- **Several moves don't exist at all:** twist, side bend, tip hook, edge roll, edge wave and per-side differences.
  (Petals have `ripple`; leaves don't.)
- **Every leaf on the plant is the same mesh.** All leaves are one instanced geometry. The only per-leaf variation
  is the attachment angle (±6°) and the colour tint.
- **The stalk isn't modelled.** The blade starts right at the stem.

## 3. How others do it

- **SpeedTree**, the standard tool for game and film vegetation, gives leaf meshes these controls:
  - **Fold**: the two sides fold lengthwise.
  - **Curl**: bend around the width axis.
  - **Twist**: rotate about the length axis, more toward the edges.
  - **Gravity**, plus a **variance per side**, so the two halves react differently.
  - Its docs note that these need enough vertices to show.
  - Sources: [Leaf mesh generator](https://docs.unity.com/en-us/speedtree-modeler/10/leaf-mesh-generator-properties),
    [Batched leaf generator](https://docs.unity3d.com/speedtree-modeler/manual/batched-leaf-generator-properties.html),
    [Frond generator](https://docs.unity3d.com/speedtree-modeler/manual/frond-generator-properties.html).
- **PlantGeom.jl** (plant science) builds a leaf in two steps:
  - a midrib curve that carries the blade;
  - separate maps for twist (torsion), edge roll, and a wave that lifts one margin while lowering the other.
  - Source: [procedural geometry](https://vezy.github.io/PlantGeom.jl/dev/geometry/procedural_geometry).
- **Maize leaf models** describe a leaf with four things:
  - midrib curvature;
  - width along the leaf;
  - margin undulation;
  - twist along the midrib.

  They point out that one simple arc can't make an S-shape. Source: [core.ac.uk paper](https://core.ac.uk/download/216318745.pdf).
- **Disney Research** (foliage from 3D scans) splits a leaf into a midrib, two silhouettes and a cross-section, each a
  curve. Source: [Editable Parametric Dense Foliage](https://la.disneyresearch.com/wp-content/uploads/Editable-Parametric-Dense-Foliage-from-3D-Capture-Paper.pdf).
- **Physics:** folds and wavy edges come from uneven growth and drying. The midvein controls how a drying leaf folds,
  and folding comes with wavy edges. So withering leaves should fold and curl more.
  Source: [Midveins regulate the shape formation of drying leaves](https://arxiv.org/html/2507.01813v1).

All of them agree on one model: **a midrib curve, plus a cross-section (fold / roll), plus twist along the length,
plus an edge wave.** They also all add variation per leaf.

## 4. Proposal

### 4.1 The pose model (per leaf, in the leaf's own space)

Start from the flat blade as it is now: length along X, width along Z, front face +Y.

1. **Cross-section first.** Rotate each half up around the midrib by **fold**, with a separate amount per side
   (asymmetry). Then roll the margins by **edge roll** (the outer ~25 % rolls more). Then add the **edge wave**: a sine
   along the length, its amplitude rising toward the margin, opposite on the two sides.
2. **Midrib curve.** Walk the midrib in about 12 steps. Each step turns by a curvature κ(v):
   - κ(v) = arch at the base, changing sign mid-leaf so it rises and then droops;
   - plus **tip curl** (up or down), switched on smoothly after about 65 % of the length;
   - plus **side bend** in the blade's own plane.

   Because each step turns instead of shifting, the length is kept, and the leaf can curl over itself like the hooks
   on sheet 1.
3. **Twist.** Turn the cross-section about the midrib by **twist** · v, so the back face shows toward the tip.

Each vertex is placed at the midrib point for its v, plus its cross-section offset turned into that point's frame.
Its normal turns with the same frame, so lighting stays right.

### 4.2 Every leaf different

The deformation runs in the **vertex shader, per instance**, like `unfold.ts` and `bloom.ts` already do. Each leaf
gets a seed, `aLeafSeed`. The shader scales each pose value by **variation** (for example arch ±40 %, twist sign
random, tip curl ±50 %, one side folded more).

So one mesh, still drawn in one draw call, gives a different pose for every leaf. That is the "no two alike" from §1.

The order matters:
- The young-leaf fold (`unfold`) is applied first, on the flat blade.
- Then the pose.
- Then wither. Withering raises the fold and the tip curl, and the leaf droops: a dry leaf curls up, as in the
  physics paper.

The CPU side of `buildBlade` stays flat for leaves. Only the existing `cup` stays, and the old `y = κ·v²` drop goes.
Leaves need about 48 rows to show a tip hook; serrated and drawn leaves already have more.

### 4.3 Controls (Leaves → Shape)

**Pose 姿态 presets**, one click each, then fine-tune:

| Preset | Arch | Tip curl | Fold | Twist | Side bend | Wave |
|---|---|---|---|---|---|---|
| Flat 平展 | 0 | 0 | 0 | 0 | 0 | 0 |
| Arch 拱形 | 0.6 | −0.2 | 0.1 | 0 | 0 | 0 |
| Droop 下垂 | −0.5 | −0.4 | 0.15 | 0 | 0 | 0 |
| Hook 勾尖 | 0.3 | 0.9 | 0.1 | 0 | 0 | 0 |
| Folded 对折 | 0.2 | 0 | 0.8 | 0 | 0 | 0 |
| Twisted 扭转 | 0.3 | −0.2 | 0.2 | 0.7 | 0.1 | 0 |
| Crescent 弯月 | 0.1 | 0 | 0.2 | 0.2 | 0.7 | 0 |
| Wavy 波浪 | 0.2 | 0 | 0.1 | 0 | 0 | 0.6 |

**Sliders:** Arch 拱起, Tip curl 叶尖卷曲, Fold 对折, Twist 扭转, Side bend 侧弯, Edge roll 卷边, Edge wave 波浪边
(amount + count), **Variation 每片差异**, and Petiole curve 叶柄弯曲.

**Per family:** each family gets its own default pose, the way flowering habit works (`habit.ts`). For example:
- lily / grass: long arch, side bend;
- rose / pepper: slight droop, light fold;
- succulent: little bend;
- palm: strong droop;
- fern: arch plus tip curl.

Missing values = the family's own, so old saves load unchanged.

### 4.4 Cost

About 12 midrib steps per vertex, only on leaf meshes, adds roughly 1 % of frame time at 60 leaves × ~1.5 k
vertices. It is skipped when the pose is Flat and variation is 0.

## 5. Not pose, but in the references (later)

Sheet 2 shows **ragged edges and insect holes**. These would fit the existing pattern holes / alpha cut on the leaf
material ("Damage 虫洞/破边", per leaf, growing with age). That is separate work.

## 6. Steps

1. Pose shader `scene/leafPose.ts`: fold per side, roll, wave, the 12-step midrib with arch + tip curl + side bend,
   twist, and normals. Remove the CPU `κ·v²` drop for leaves.
2. Per-leaf seed + variation. Order: unfold → pose → wither, with wither adding curl.
3. `LeafSpec.pose` (optional) + panel: presets + sliders.
4. Family default poses (taxonomy / habit-style table).
5. Optional: petiole curve; the same pose model for sepals and petals (petals already have curvature / ripple).
6. Later: Damage (ragged edges, holes).
