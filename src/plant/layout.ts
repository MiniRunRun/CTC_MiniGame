// Plant layout (整体结构): decides WHERE everything goes for each architecture mode.
// Output = one merged geometry for all stem tubes + lists of placements for flowers, buds and leaves.
// The meshes for a single flower/bud/leaf are built elsewhere and reused at every placement.
import * as THREE from "three";
import { packTint } from "../scene/tint";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { joinedTubes, offTubes, supportOrgans } from "./joints";
import type { PlantLook, PlantShapes, StemSpec } from "./spec";
import { stemCurve, stemRadius, taperedTube } from "./stem";
import { nodeSpacing, stemProfile, stemWalk, upperNodes, type StemNode } from "./stemAxis";
import { hash01, sowDepth, type Grower } from "./growth";
import { bigCrown } from "./taxonomy";

const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const DEG = Math.PI / 180;

export interface Placement {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  /** Flowers only: 1 = fully open, lower = more closed (younger flowers at the top of a spike). */
  openness: number;
  /** Growing State: 0 fresh → 1 dry and brown (scene draws it as a per-copy color change). */
  wither?: number;
  /** Flowers only, garden: the plant's care (vigor, 0.45 – 1.6; 1 = as designed): how much of its center it brings
   *  out (scene/centerGrow.ts). */
  vigor?: number;
  /** Growing State, flowers only: petal size 1 → 0 as they wilt and drop. */
  petals?: number;
  /** Growing State, flowers only (scatter death): 0 → 1 as the petals blow away. */
  blow?: number;
  /** Growing State, leaves only: 0 folded and curled (young) → 1 open (scene/unfold.ts). */
  unfold?: number;
  /** Growing State: brightness shift of this copy (−0.06 – 0.06), so no two leaves / flowers look identical. */
  tint?: number;
  /** Growing State: stable id of this organ (per-petal timing in assemble.ts). */
  seed?: number;
  /** A vine that leaves (vineLayout.ts): how far this organ has dissolved where it stands, 0 – 1 (scene/dissolve.ts). */
  gone?: number;
  /** Growing State: day the organ started to form (garden Styling by care: styled or plain from then on). */
  born?: number;
}

/**
 * One stem tube (main stem, pedicel, branch, limb, twig) as a recipe: its center line, radius base → tip, how many
 * rings and sides, and how pointed the tip is. The garden draws the tubes in the shader from these (scene/stemRings.ts)
 * without building them; `stemGeometry` builds them only when something reads it.
 */
export interface StemTube {
  curve: THREE.Curve<THREE.Vector3>;
  r0: number;
  r1: number;
  segments: number;
  radial: number;
  pinch: number;
  /** Radius along it (0 – 1) in place of the straight r0 → r1: the main stem's nodes and taper (plant/stemAxis.ts). */
  radius?: (u: number) => number;
}
export const tube = (curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, segments = 64, radial = 10, pinch = 0, radius?: (u: number) => number): StemTube => ({ curve, r0, r1, segments, radial, pinch, radius });

/** Built stems, per layout (so freeing a layout never builds its stem just to free it). */
const BUILT = new WeakMap<PlantLayout, { stem: THREE.BufferGeometry | null }>();
/** Frees a layout's stem (if it was ever built) and roots. Safe to call more than once. */
export function disposeLayout(layout: PlantLayout) {
  BUILT.get(layout)?.stem?.dispose();
  layout.rootGeometry?.dispose();
}

/** The first `end` (0 – 1) of a curve, as a curve of its own (a stem cut back). */
class CurvePart extends THREE.Curve<THREE.Vector3> {
  constructor(private base: THREE.Curve<THREE.Vector3>, private end: number) { super(); }
  getPoint(t: number, out = new THREE.Vector3()) { return this.base.getPoint(t * this.end, out); }
}
/**
 * Topiary 造型修剪 (2026-12-12, garden/topiary.ts): the layout cut to a shape. `keep(point, stem)` says whether a point
 * (plant space) stays. Each stem piece is cut where it first leaves the shape (dropped if it starts outside); leaves,
 * flowers, buds and fruits outside it go, and so does whatever stood on a piece that was cut away (a branch whose
 * foot is gone, a flower whose stalk is gone), or it would hang in the air. Only space changes: every kept organ is as it was.
 */
export function clipLayout(l: PlantLayout, keep: (p: THREE.Vector3, stem: boolean) => boolean, leafLength = 0): PlantLayout {
  const N = 24, p = new THREE.Vector3();
  const cut: StemTube[] = [];
  for (const t of l.stemTubes) {
    let last = -1;
    for (let i = 0; i <= N; i++) {
      t.curve.getPoint(i / N, p);
      if (!keep(p, true)) break;
      last = i;
    }
    if (last <= 0) { if (t === l.stemTubes[0]) break; continue; } // no main stem left: nothing to stand on
    if (last === N) { cut.push(t); continue; }
    const end = last / N;
    const rad = t.radius;
    cut.push({ ...t, radius: rad && ((u: number) => rad(u * end)), curve: new CurvePart(t.curve, end), r1: t.r0 + (t.r1 - t.r0) * end, segments: Math.max(4, Math.round(t.segments * end)) });
  }
  const near = 0.0005;
  const tubes = joinedTubes(cut, near);
  const whole = tubes.length === l.stemTubes.length && tubes.every((t, i) => t === l.stemTubes[i]); // nothing was cut off
  const inside = (x: Placement) => keep(x.position, false) && (whole || offTubes(x.position, tubes) <= near);
  // a leaf stays only if its middle is inside too (a blade runs along its own +x, blade.ts), so outlines come out
  // cleaner (its tip would strip big-leaved plants bare)
  const tip = new THREE.Vector3();
  const leafIn = (x: Placement) => inside(x) && (leafLength <= 0 || keep(tip.set(0.5 * leafLength * x.scale, 0, 0).applyQuaternion(x.quaternion).add(x.position), false));
  return makeLayout(
    tubes,
    { flowers: l.flowers.filter(inside), buds: l.buds.filter(inside), leaves: l.leaves.filter(leafIn), fruits: l.fruits.filter(inside), cotyledons: l.cotyledons, seeds: l.seeds },
    l.rootGeometry, l.stemWither, l.dissolve, l.growing,
  );
}

/** Stem tubes as one mesh. */
export function tubesGeometry(tubes: StemTube[]): THREE.BufferGeometry {
  const geos = tubes.map((t) => taperedTube(t.curve, t.r0, t.r1, t.segments, t.radial, t.pinch, t.radius));
  // no tubes (a vine whose shape was taken away): an empty stem, not a crash (2026-12-10)
  const out = geos.length ? mergeGeometries(geos) : new THREE.BufferGeometry();
  geos.forEach((t) => t.dispose());
  return out;
}

/** A layout from its tubes and placements; the stem is built only when read (and freed by disposeLayout). */
export function makeLayout(
  tubes: StemTube[],
  parts: Pick<PlantLayout, "flowers" | "buds" | "leaves" | "fruits" | "cotyledons" | "seeds">,
  rootGeometry: THREE.BufferGeometry | null,
  stemWither: number,
  dissolve: number,
  growing: boolean,
): PlantLayout {
  const built: { stem: THREE.BufferGeometry | null } = { stem: null };
  const layout: PlantLayout = {
    get stemGeometry() {
      if (!built.stem) {
        built.stem = tubesGeometry(tubes);
      }
      return built.stem;
    },
    stemTubes: tubes,
    ...parts,
    rootGeometry,
    stemWither,
    dissolve,
    growing,
  };
  BUILT.set(layout, built);
  return layout;
}

export interface PlantLayout {
  /** All stem tubes merged into one geometry: built the first time it is read. */
  readonly stemGeometry: THREE.BufferGeometry;
  stemTubes: StemTube[];
  flowers: Placement[];
  buds: Placement[];
  leaves: Placement[];
  fruits: Placement[];
  /** Growing State only (empty otherwise): the two seed leaves and the seed in the soil. */
  cotyledons: Placement[];
  seeds: Placement[];
  /** Growing State only: tap root + side roots below the seed (null when not growing). */
  rootGeometry: THREE.BufferGeometry | null;
  /** Growing State: whole-plant wither for the stem and roots (0 – 1). */
  stemWither: number;
  /** The dissolve runs along the stem, root first; organs go by their own `gone` (a vine that leaves). */
  dissolveAlong?: boolean;
  /** Scatter death: 0 → 1 as the whole plant dissolves (Grower.dissolve), 0 otherwise. */
  dissolve: number;
  /** True when laid out for a growing day (assemble.ts then staggers each petal). */
  growing: boolean;
}

/** What layout reads from a stem: the designed curve, or the growing one remapped so stem fractions stay attached. */
type Path = Pick<THREE.Curve<THREE.Vector3>, "getPointAt" | "getTangentAt">;

/**
 * The stem on a growing day: the hypocotyl climbing from the seed (below ground) to the surface, then the stem above
 * ground at its grown length, the top bent over in a hook until it straightens after emergence. `toArc` turns a
 * final stem fraction into a fraction of this curve, so leaves and branches stay at their own node as it grows.
 */
function grownStem(stem: StemSpec, g: Grower, nodes: number[], seed: number): { curve: THREE.CatmullRomCurve3; toArc: (f: number) => number } {
  const L = stem.length, depth = sowDepth(L);
  const under = Math.max(1e-4, depth * g.underground);
  const above = g.underground >= 1 ? L * g.stemLength : 0;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(0, -depth + (under * i) / 6, 0));
  if (above > 1e-4) {
    // each node keeps its own turn as the stem grows: the walk is laid on where each node is today
    const now = nodes.map((f) => Math.min(1, g.stemAt(f) / Math.max(1e-6, g.stemLength)));
    const grown = stemCurve({ ...stem, length: above, lean: Math.min(85, stem.lean + g.droop * 50) }, stemWalk(stem.shape, now, seed));
    for (let i = 1; i <= 30; i++) pts.push(grown.getPointAt(i / 30));
  }
  // Circumnutation (茎尖回旋): the young top of a growing stem circles slowly (Darwin; Bastien & Meroz 2016), more the
  // faster it is growing; still once the stem is done. Real loops take ~2 hours, far too fast to show at time-lapse
  // speed (it would whirl), so it is drawn as a slow sway: ~8 loops over the whole life (≈ one per 2.5 s of Play).
  if (above > 1e-4 && g.stemLength < 0.999) {
    const young = Math.min(above * 0.6, L * 0.2);
    const amp = young * 0.12 * THREE.MathUtils.clamp((1 - g.stemLength) * 3, 0, 1);
    const phase = (g.day / Math.max(1, (g.timing.life + g.timing.decline) / 8)) * Math.PI * 2;
    const swing = new THREE.Vector3(Math.cos(phase), 0, Math.sin(phase));
    let a = 0;
    for (let i = 7; i < pts.length; i++) {
      a += pts[i].distanceTo(pts[i - 1]);
      const k = THREE.MathUtils.smoothstep(a, above - young, above);
      pts[i].addScaledVector(swing, amp * k * k);
    }
  }
  // Arc length along the polyline, then bend the top over by the hook angle (integrated, so lengths stay).
  const arc = [0];
  for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = arc[arc.length - 1];
  const hookLen = Math.min(total * 0.6, Math.max(0.006, depth * 0.6));
  const theta = g.hook * Math.PI * 0.85;
  const out = [pts[0].clone()];
  const seg = new THREE.Vector3();
  for (let i = 1; i < pts.length; i++) {
    const mid = (arc[i] + arc[i - 1]) / 2;
    const k = THREE.MathUtils.smoothstep(mid, total - hookLen, total);
    seg.subVectors(pts[i], pts[i - 1]).applyAxisAngle(Z, -theta * k);
    out.push(out[i - 1].clone().add(seg));
  }
  const toArc = (f: number) => {
    const h = g.stemLength > 1e-6 ? g.stemAt(f) / g.stemLength : 1;
    // `total` is the curve's real length: a spiral or bowed stem is longer than its height. With the height here its
    // flower sat part of the way down (a spiral's by a quarter) and a bare end stuck out above it.
    return Math.min(1, (under + Math.max(0, total - under) * h) / Math.max(total, 1e-6));
  };
  return { curve: new THREE.CatmullRomCurve3(out), toArc };
}

const FULL = { size: 1, open: 1, petals: 1, wither: 0, tint: 0, seed: 0, blow: 0, born: 0 as number | undefined };

/** Rotation that turns +Y into the stem direction `tangent`, then spins by `azimuth` around it. */
function frameAt(tangent: THREE.Vector3, azimuth: number): THREE.Quaternion {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, tangent);
  return q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, azimuth));
}

/** Direction leaving the stem at `angle` (radians) away from its tangent, on the side given by `azimuth`. */
function sideDirection(tangent: THREE.Vector3, azimuth: number, angle: number): THREE.Vector3 {
  const out = X.clone().applyQuaternion(frameAt(tangent, azimuth));
  return tangent.clone().multiplyScalar(Math.cos(angle)).addScaledVector(out, Math.sin(angle)).normalize();
}

function pointing(dir: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromUnitVectors(UP, dir);
}

/** The garden environment (plant/environment.ts lookOf): a taller or shorter, thicker or thinner stem, leaning toward
 *  the sun and downwind (added to its designed lean), leaves hanging lower when dry. */
function shapedBy(spec: PlantShapes, look: PlantLook): PlantShapes {
  const s = spec.stem;
  const a = s.leanDirection * DEG, b = look.leanDir * DEG;
  const x = Math.sin(s.lean * DEG) * Math.cos(a) + Math.sin(look.lean * DEG) * Math.cos(b);
  const z = Math.sin(s.lean * DEG) * Math.sin(a) + Math.sin(look.lean * DEG) * Math.sin(b);
  const lean = Math.min(75, Math.asin(Math.min(1, Math.hypot(x, z))) / DEG);
  return {
    ...spec,
    stem: { ...s, length: s.length * look.height, thickness: s.thickness * look.thick, branches: Math.max(1, Math.round(s.branches * look.vigor)), lean, leanDirection: (Math.atan2(z, x) / DEG + 360) % 360 },
    leaves: { ...spec.leaves, angle: Math.max(10, Math.min(120, spec.leaves.angle + look.leafDroop)), count: Math.round(spec.leaves.count * look.vigor) },
    sepals: { ...spec.sepals, budCount: Math.round(spec.sepals.budCount * look.vigor) },
    architecture: { ...spec.architecture, flowers: Math.max(1, Math.round(spec.architecture.flowers * look.vigor)) },
  };
}

const sunAxis = new THREE.Vector3(), headDir = new THREE.Vector3(), turn = new THREE.Quaternion();
/** Flower and leaf sizes, how open flowers are, and flower heads turned toward the sun (more while young). */
function reshape(look: PlantLook, flowers: Placement[], buds: Placement[], leaves: Placement[]) {
  const sa = look.sunDir * DEG;
  sunAxis.set(Math.cos(sa), 1, Math.sin(sa)).normalize(); // the sun ~45° up
  for (const f of flowers) {
    f.scale *= look.flower;
    f.openness *= look.open;
    f.vigor = look.vigor; // care: how much of its center it brings out (scene/centerGrow.ts)
    const w = look.face * (1 - (f.wither ?? 0));
    if (w > 0.001) {
      headDir.copy(UP).applyQuaternion(f.quaternion);
      const to = headDir.clone().lerp(sunAxis, w).normalize();
      f.quaternion = turn.setFromUnitVectors(headDir, to).clone().multiply(f.quaternion);
    }
  }
  for (const b of buds) b.scale *= look.flower;
  for (const l of leaves) l.scale *= look.leaf;
}

/** Where everything goes. With a Grower (Growing State), the plant on that day; without, the finished plant. */
export function layoutPlant(spec0: PlantShapes, g?: Grower, look?: PlantLook): PlantLayout {
  const spec = look ? shapedBy(spec0, look) : spec0;
  const { stem, architecture: arch } = spec;
  const L = stem.length;
  const leafSpec = spec.leaves;
  // Nodes 节 (2026-12-12, plant/stemAxis.ts): leaves sit on nodes spaced like a real shoot's (short internodes at the
  // base), branches and buds come out of nodes too, and a few bare nodes go on up to the top. The stem turns a
  // little at each node and swells a little there.
  const seed = look?.seed ?? 7;
  const big = bigCrown(spec);
  const leafy = !big && leafSpec.count > 0 && arch.mode !== "tree" && leafSpec.arrangement !== "rosette" && leafSpec.arrangement !== "crown";
  const perNode = leafSpec.arrangement === "alternate" ? 1 : leafSpec.arrangement === "opposite" ? 2 : 3;
  const leafNodeCount = Math.ceil(leafSpec.count / perNode);
  const leafT = leafy ? nodeSpacing(leafNodeCount, 0.08, arch.mode === "spike" ? 0.4 : 0.6, seed) : [];
  const branchT = arch.mode === "branched" ? Array.from({ length: Math.round(stem.branches) }, (_, i) => 0.45 + 0.4 * ((i + 0.5) / Math.round(stem.branches))) : [];
  const budT = arch.mode === "single" || arch.mode === "branched" ? Array.from({ length: spec.sepals.budCount }, (_, j) => 0.75 - 0.07 * j) : [];
  const stemNodes: StemNode[] = [
    ...leafT.map((at) => ({ at, swell: 0.6 })),
    ...branchT.map((at) => ({ at, swell: 1 })),
    ...budT.map((at) => ({ at, swell: 0.45 })),
  ];
  const lastLeaf = leafT.length ? leafT[leafT.length - 1] : 0.05;
  const step = leafT.length > 1 ? leafT[leafT.length - 1] - leafT[leafT.length - 2] : 0.1;
  for (const at of upperNodes(lastLeaf, step, seed)) stemNodes.push({ at, swell: 0.3 });
  const walkNodes = [...new Set(stemNodes.map((n) => n.at))].sort((a, b) => a - b);
  const raw = g ? grownStem(stem, g, walkNodes, seed) : { curve: stemCurve(stem, stemWalk(stem.shape, walkNodes, seed)), toArc: (f: number) => f };
  const main: Path = g
    ? {
        getPointAt: (f: number, o?: THREE.Vector3) => raw.curve.getPointAt(raw.toArc(f), o),
        getTangentAt: (f: number, o?: THREE.Vector3) => raw.curve.getTangentAt(raw.toArc(f), o),
      }
    : raw.curve;
  const thick = g ? g.thickness : 1;
  // A growing stem ends in a pointed tip (the shoot apex), not a cut tube; it fills out as the stem finishes.
  const pinch = g ? THREE.MathUtils.clamp((1 - g.stemLength) * 4, 0, 1) : 0;
  // Crown plants (palms, bananas) have a near-columnar trunk / pseudostem: it tapers far less than a flower stem.
  const topR = big ? stem.thickness * 0.72 : stemRadius(stem, 1);
  // its radius: tapering fuller than a straight line, a collar at the soil, swelling at the nodes and under the flower
  const profile = stemProfile(stemRadius(stem, 0) * thick, topR * thick, stemNodes.map((n) => ({ at: raw.toArc(n.at), swell: n.swell })), arch.mode !== "none" && pinch === 0);
  const tubes: StemTube[] = [tube(raw.curve, stemRadius(stem, 0) * thick, topR * thick, 64, big ? 12 : 10, pinch, profile)];
  // Per-organ variation while growing (no two organs alike, VegetationGeneratorThreeJS / Codrops "Still"): each organ
  // gets a stable seed → a few days earlier or later, ±10% size, a slight brightness shift. The finished plant
  // (no grower) stays exactly as designed.
  const tm = g?.timing;
  const vary = <T extends { size: number }>(o: T, seed: number) => ({ ...o, size: o.size * (1 + (hash01(seed, 2) - 0.5) * 0.3), tint: (hash01(seed, 3) - 0.5) * 0.18, seed });
  const flowerAt = (rank: number) => {
    if (!g || !tm) return FULL;
    const seed = 11 + rank * 977;
    return vary(g.flower(rank, (hash01(seed, 1) - 0.5) * 0.15 * (tm.flowering + tm.bloom)), seed);
  };
  const budAt = (rank: number) => {
    if (!g || !tm) return FULL;
    const seed = 23 + rank * 613;
    return vary(g.bud(rank, (hash01(seed, 1) - 0.5) * 0.3 * tm.bud), seed);
  };
  const fruitAt = (rank: number) => {
    if (!g || !tm) return FULL;
    const seed = 37 + rank * 431;
    return vary(g.fruit(rank, (hash01(seed, 1) - 0.5) * 0.2 * tm.fruit), seed);
  };
  const cotyledons: Placement[] = [];
  const seeds: Placement[] = [];
  const flowers: Placement[] = [];
  const buds: Placement[] = [];
  const leaves: Placement[] = [];
  const fruits: Placement[] = [];

  /** A stretch of the main stem itself (a curve drawn through a few of its points leaves a bent stem by centimeters,
   *  and the leaves on it stood beside the trunk). */
  const stretch = (a: number, b: number): Path => ({
    getPointAt: (u: number, o?: THREE.Vector3) => main.getPointAt(a + (b - a) * u, o),
    getTangentAt: (u: number, o?: THREE.Vector3) => main.getTangentAt(a + (b - a) * u, o),
  });
  const pedicelRadius = stem.thickness * 0.3;
  /** Tree limbs (branches and twigs, tree mode only): leaves and fruits are spread over them. */
  const limbs: Path[] = [];
  const limbClock: { born: number; span: number; shed?: number }[] = []; // tree, parallel to limbs: when each starts, how long it grows

  /** Short stalk from `from` along `dir`; returns its end point. Slightly arched upward. */
  const pedicel = (from: THREE.Vector3, dir: THREE.Vector3, length: number): THREE.Vector3 => {
    const end = from.clone().addScaledVector(dir, length);
    const mid = from.clone().addScaledVector(dir, length * 0.5).addScaledVector(UP, length * 0.08);
    tubes.push(tube(new THREE.QuadraticBezierCurve3(from.clone(), mid, end), pedicelRadius, pedicelRadius * 0.8, 8, 6));
    return end;
  };

  const tip = main.getPointAt(1);
  const tipDir = main.getTangentAt(1).normalize();

  /** Buds on stalks below the top of the main stem (single / branched). Stalks are long enough that
   *  the bud sticks out past the main flower's petals instead of hiding inside them. */
  const budsBelowTop = (count: number) => {
    const stalk = spec.petals.size * 1.2 + L * 0.05;
    for (let j = 0; j < count; j++) {
      const b = budAt(count > 1 ? j / (count - 1) : 0);
      if (b.size <= 0) continue;
      const t = budT[j] ?? 0.75 - 0.07 * j;
      const p = main.getPointAt(t);
      const d = sideDirection(main.getTangentAt(t).normalize(), j * GOLDEN_ANGLE + 1, 40 * DEG);
      const end = pedicel(p, d, stalk * Math.max(0.3, b.size));
      buds.push({ position: end, quaternion: pointing(d), scale: (1 - 0.08 * j) * b.size, openness: 0, wither: b.wither, tint: b.tint, seed: b.seed, born: b.born });
    }
  };

  if (arch.mode === "none") {
    // Flowerless (ferns): no flowers, no buds.
  } else if (arch.mode === "single") {
    const fl = flowerAt(0);
    if (fl.size > 0) flowers.push({ position: tip, quaternion: pointing(tipDir), scale: fl.size, openness: fl.open, petals: fl.petals, blow: fl.blow, wither: fl.wither, tint: fl.tint, seed: fl.seed, born: fl.born });
    budsBelowTop(spec.sepals.budCount);
  } else if (arch.mode === "branched") {
    const fl0 = flowerAt(0);
    if (fl0.size > 0) flowers.push({ position: tip, quaternion: pointing(tipDir), scale: fl0.size, openness: fl0.open, petals: fl0.petals, blow: fl0.blow, wither: fl0.wither, tint: fl0.tint, seed: fl0.seed, born: fl0.born });
    const n = Math.round(stem.branches);
    for (let i = 0; i < n; i++) {
      const t = branchT[i];
      const gb = g ? g.branch(t) : 1;
      if (gb < 0.02) continue;
      const p = main.getPointAt(t);
      // A young branch leaves the stem close to it and swings out to its angle as it grows (dL-systems: angles grow too).
      const d = sideDirection(main.getTangentAt(t).normalize(), i * GOLDEN_ANGLE + 0.6, (12 + 28 * gb) * DEG);
      const len = L * (0.45 - 0.25 * ((t - 0.45) / 0.4)) * gb; // lower branches are longer
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const s = k / 8;
        // Branch heads outward, then curves back up toward the light.
        pts.push(p.clone().addScaledVector(d, len * s).addScaledVector(UP, len * 0.35 * s * s));
      }
      const branch = new THREE.CatmullRomCurve3(pts);
      const r0 = stemRadius(stem, t) * 0.7;
      tubes.push(tube(branch, r0, r0 * 0.55, 32, 8));
      const fl = flowerAt((i + 1) / (n + 1));
      if (fl.size > 0) {
        flowers.push({
          position: branch.getPointAt(1),
          quaternion: pointing(branch.getTangentAt(1).normalize()),
          scale: 0.8 * fl.size,
          openness: fl.open,
          petals: fl.petals, blow: fl.blow,
          wither: fl.wither, tint: fl.tint, seed: fl.seed, born: fl.born,
        });
      }
    }
    budsBelowTop(spec.sepals.budCount);
  } else if (arch.mode === "tree") {
    // Tree 树: the stem is the trunk. Branching = limbs leaving the upper trunk at 50°, curving up; each limb forks
    // into two twigs. Flowers sit at the twig tips and the trunk top; leaves and fruits spread over all limbs.
    const n = Math.round(stem.branches);
    const twigTips: { p: THREE.Vector3; d: THREE.Vector3 }[] = [];
    const curved = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rise: number) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const u = k / 8;
        pts.push(from.clone().addScaledVector(dir, len * u).addScaledVector(UP, len * rise * u * u));
      }
      return new THREE.CatmullRomCurve3(pts);
    };
    for (let i = 0; i < n; i++) {
      const t = 0.5 + 0.42 * ((i + 0.5) / n);
      const gb = g ? g.branch(t) : 1;
      if (gb < 0.02) continue;
      const p = main.getPointAt(t);
      const d = sideDirection(main.getTangentAt(t).normalize(), i * GOLDEN_ANGLE + 0.6, (15 + 35 * gb) * DEG);
      const len = L * (0.5 - 0.2 * ((t - 0.5) / 0.42)) * gb;
      const limb = curved(p, d, len, 0.3);
      const r0 = stemRadius(stem, t) * 0.6 * (g ? 0.4 + 0.6 * gb : 1);
      tubes.push(tube(limb, r0, r0 * 0.45, 32, 8, g ? 1 - gb : 0));
      limbs.push(limb);
      // Each limb grows on its own clock (VegetationGeneratorThreeJS hierarchy): its leaves appear as its tip passes.
      const born = g ? g.bornAt(t) : 0;
      const span = tm ? tm.internode * 4 : 0;
      limbClock.push({ born, span });
      // Fork: two twigs from 60 % along the limb, spread to both sides — they only start once the limb is long.
      const tg = g ? THREE.MathUtils.clamp((gb - 0.55) / 0.45, 0, 1) : 1;
      if (tg < 0.02) continue;
      for (const side of [-1, 1]) {
        const q = limb.getPointAt(0.6);
        const td = sideDirection(limb.getTangentAt(0.6).normalize(), side * 1.6 + i, (10 + 25 * tg) * DEG);
        const twig = curved(q, td, len * 0.55 * tg, 0.25);
        tubes.push(tube(twig, r0 * 0.5, r0 * 0.2, 16, 6, g ? 1 - tg : 0));
        limbs.push(twig);
        limbClock.push({ born: born + span * 0.6, span: span * 0.6 });
        twigTips.push({ p: twig.getPointAt(1), d: twig.getTangentAt(1).normalize() });
      }
    }
    limbs.push(stretch(0.75, 1)); // trunk top
    limbClock.push({ born: g ? g.bornAt(0.75) : 0, span: g ? g.bornAt(1) - g.bornAt(0.75) : 0 });
    if (g) {
      // A sapling carries leaves up its young trunk and sheds them once the limbs take over (self-pruning).
      limbs.push(stretch(0.12, 0.75));
      limbClock.push({ born: g.bornAt(0.12), span: g.bornAt(0.75) - g.bornAt(0.12), shed: g.branch(0.6) });
    }
    const heads = [{ p: tip, d: tipDir }, ...twigTips];
    heads.forEach((h, k) => {
      const fl = flowerAt(heads.length > 1 ? k / (heads.length - 1) : 0);
      if (fl.size > 0) flowers.push({ position: h.p, quaternion: pointing(h.d), scale: 0.6 * fl.size, openness: fl.open, petals: fl.petals, blow: fl.blow, wither: fl.wither, tint: fl.tint, seed: fl.seed, born: fl.born });
    });
  } else if (arch.mode === "crown") {
    // Crown 叶冠 (big foliage plants): bunch stalks (inflorescences) leave the top of the trunk between the leaves,
    // one per Branches, turning by the golden angle. Hang 0 = the stalk rises above the leaves (bird of paradise),
    // 1 = it arches out and hangs straight down (banana). Flowers sit along the outer part of each stalk, older ones
    // nearer its base; buds finish the stalk (the banana's big hanging bud); fruits are added below, also on the stalks.
    const nb = Math.max(1, Math.round(stem.branches));
    const per = Math.max(1, Math.ceil(arch.flowers / nb));
    const hang = THREE.MathUtils.clamp(arch.bunchHang ?? 0.8, 0, 1);
    const len0 = arch.bunchLength ?? Math.max(0.15, L * 0.25 + spec.leaves.size * 0.55);
    const budScale = Math.max(1, (spec.leaves.size * 0.045) / Math.max(0.003, spec.petals.size * 0.15)); // a bud you can see next to big leaves
    const nBuds = spec.sepals.budCount;
    for (let b = 0; b < nb; b++) {
      // the stalk shows up with its first flower bud and reaches full length as that flower opens
      const first = flowerAt(b / Math.max(1, nb));
      const grow = g ? THREE.MathUtils.clamp(first.size * 1.6, 0, 1) : 1;
      if (grow < 0.02) continue;
      const len = len0 * (1 + (1 - hang) * 0.4) * grow;
      const from = main.getPointAt(0.985);
      const out = sideDirection(tipDir, b * GOLDEN_ANGLE + 0.9, (20 + 55 * hang) * DEG);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        // out along `out`, then gravity: rising stalks lift, hanging ones curve over and down
        pts.push(from.clone().addScaledVector(out, len * u * (1 - 0.35 * hang * u)).addScaledVector(UP, len * u * u * (0.25 - 1.15 * hang)));
      }
      const stalk = new THREE.CatmullRomCurve3(pts);
      const r0 = Math.max(pedicelRadius, stem.thickness * 0.14);
      tubes.push(tube(stalk, r0, r0 * 0.6, 24, 7, g ? 1 - grow : 0));
      limbs.push(stalk);
      // flowers: one bunch's share, along its outer part (a single flower sits at the tip)
      const count = Math.min(per, Math.round(arch.flowers) - b * per);
      for (let i = 0; i < count; i++) {
        const s = count === 1 ? 1 : (i + 0.5) / count;
        const fl = flowerAt((b + s) / nb);
        if (fl.size <= 0) continue;
        const t = count === 1 ? 1 : 0.4 + 0.55 * s;
        const tan = stalk.getTangentAt(t).normalize();
        // a lone flower turns to face out sideways at the tip (bird of paradise); flowers along a stalk face out
        const side = sideDirection(tan, i * GOLDEN_ANGLE + b, count === 1 ? 80 * DEG : 60 * DEG);
        const end = count === 1 ? stalk.getPointAt(1) : pedicel(stalk.getPointAt(t), side, L * 0.02 + spec.petals.size * 0.3);
        flowers.push({ position: end, quaternion: pointing(count === 1 ? side.lerp(out, 0.3).normalize() : side), scale: (count === 1 ? 1 : 0.6) * fl.size, openness: fl.open, petals: fl.petals, blow: fl.blow, wither: fl.wither, tint: fl.tint, seed: fl.seed, born: fl.born });
      }
      // buds: this bunch's share, at the stalk's end
      for (let j = b; j < nBuds; j += nb) {
        const bd = budAt(nBuds > 1 ? j / (nBuds - 1) : 0);
        if (bd.size <= 0) continue;
        const k = Math.floor(j / nb);
        const t = 1 - 0.04 * k;
        buds.push({ position: stalk.getPointAt(t), quaternion: pointing(stalk.getTangentAt(t).normalize()), scale: budScale * (1 - 0.15 * k) * bd.size, openness: 0, wither: bd.wither, tint: bd.tint, seed: bd.seed, born: bd.born });
      }
    }
  } else if (arch.mode === "spike") {
    // Many small flowers on short stalks up the top half of the stem; younger (smaller, more closed) toward the top.
    const n = Math.round(arch.flowers);
    const t0 = 0.45;
    const t1 = 0.95;
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n;
      const t = t0 + (t1 - t0) * s;
      const fl = flowerAt(s); // bottom flowers open first
      if (g && fl.size <= 0) continue;
      const p = main.getPointAt(t);
      const d = sideDirection(main.getTangentAt(t).normalize(), i * GOLDEN_ANGLE, 55 * DEG);
      const end = pedicel(p, d, L * 0.035);
      flowers.push({ position: end, quaternion: pointing(d), scale: 0.5 * (1 - 0.45 * s) * fl.size, openness: g ? fl.open : 1 - 0.5 * s, petals: fl.petals, blow: fl.blow, wither: fl.wither, tint: fl.tint, seed: fl.seed, born: fl.born });
    }
    // Buds finish the spike at the very top.
    const nb = spec.sepals.budCount;
    for (let j = 0; j < nb; j++) {
      const t = 0.955 + 0.04 * ((j + 0.5) / nb);
      const b = budAt(nb > 1 ? j / (nb - 1) : 0);
      if (b.size <= 0) continue;
      const p = main.getPointAt(t);
      const d = sideDirection(main.getTangentAt(t).normalize(), (n + j) * GOLDEN_ANGLE, 35 * DEG);
      const end = pedicel(p, d, L * 0.02);
      buds.push({ position: end, quaternion: pointing(d), scale: 0.6 * b.size, openness: 0, wither: b.wither, tint: b.tint, seed: b.seed, born: b.born });
    }
  } else {
    // Cluster (umbel): equal stalks fan out from the stem tip, so the flowers form a dome.
    const n = Math.round(arch.flowers);
    const maxAngle = 75 * DEG;
    const stalk = L * 0.13;
    for (let i = 0; i < n; i++) {
      const polar = maxAngle * Math.sqrt((i + 0.5) / n);
      const fl = flowerAt(1 - Math.sqrt((i + 0.5) / n)); // umbels open from the outside in
      if (fl.size <= 0) continue;
      const d = sideDirection(tipDir, i * GOLDEN_ANGLE, polar);
      const end = pedicel(tip, d, stalk);
      flowers.push({ position: end, quaternion: pointing(d), scale: 0.4 * fl.size, openness: fl.open, petals: fl.petals, blow: fl.blow, wither: fl.wither, tint: fl.tint, seed: fl.seed, born: fl.born });
    }
    // Buds sit on shorter stalks inside the dome.
    const nb = spec.sepals.budCount;
    for (let j = 0; j < nb; j++) {
      const b = budAt(nb > 1 ? j / (nb - 1) : 0);
      if (b.size <= 0) continue;
      const d = sideDirection(tipDir, j * GOLDEN_ANGLE + 2, maxAngle * 0.5);
      const end = pedicel(tip, d, stalk * 0.7);
      buds.push({ position: end, quaternion: pointing(d), scale: 0.6 * b.size, openness: 0, wither: b.wither, tint: b.tint, seed: b.seed, born: b.born });
    }
  }

  // Fruits 果实: on short stalks along the middle of the stem (below the flowers of a spike; just under a crown of
  // leaves; over the limbs of a tree), turning by the golden angle; Hang tips each one from pointing out along its
  // stalk to hanging straight down. Flowerless plants have none.
  const fruit = spec.fruit;
  if (arch.mode !== "none" && fruit.count > 0) {
    const n = Math.round(fruit.count);
    const crown = spec.leaves.arrangement === "crown";
    const [f0, f1] = crown ? [0.8, 0.93] : arch.mode === "spike" ? [0.22, 0.45] : [0.3, 0.82];
    const down = new THREE.Vector3(0, -1, 0);
    // Crown plants: fruits hang in rings ("hands") on the bunch stalks, below the flowers; Hang 0 points them up
    // (bananas), 0.5 straight out from the stalk, 1 down (dates, coconuts).
    if (arch.mode === "crown" && limbs.length > 0) {
      const up = new THREE.Vector3(0, 1, 0);
      const perStalk = Math.ceil(n / limbs.length);
      for (let i = 0; i < n; i++) {
        const fs = fruitAt(n > 1 ? i / (n - 1) : 0);
        if (fs.size <= 0) continue;
        const curve = limbs[i % limbs.length];
        const k = Math.floor(i / limbs.length);
        const t = 0.3 + 0.55 * (perStalk > 1 ? k / (perStalk - 1) : 0.5);
        const d = sideDirection(curve.getTangentAt(t).normalize(), i * GOLDEN_ANGLE + 0.3, 75 * DEG);
        const end = curve.getPointAt(t).addScaledVector(d, stem.thickness * 0.15);
        const h = fruit.hang;
        const dir = h < 0.5 ? d.clone().lerp(up, (0.5 - h) * 2) : d.clone().lerp(down, (h - 0.5) * 2);
        fruits.push({ position: end, quaternion: pointing(dir.normalize()), scale: (1 - 0.15 * (k / Math.max(1, perStalk - 1))) * fs.size, openness: 0, wither: fs.wither, tint: fs.tint, seed: fs.seed, born: fs.born });
      }
    }
    for (let i = 0; i < n && arch.mode !== "crown"; i++) {
      const fs = fruitAt(n > 1 ? i / (n - 1) : 0);
      if (fs.size <= 0) continue;
      const onLimb = arch.mode === "tree" && !crown && limbs.length > 1;
      const curve = onLimb ? limbs[i % (limbs.length - 1)] : main; // tree: every limb but the trunk top
      const t = onLimb ? 0.45 + 0.5 * ((i * 0.618) % 1) : n === 1 ? (f0 + f1) / 2 : f0 + (f1 - f0) * (i / (n - 1));
      const p = curve.getPointAt(t);
      const d = sideDirection(curve.getTangentAt(t).normalize(), i * GOLDEN_ANGLE + 0.3, 55 * DEG);
      const end = pedicel(p, d, fruit.size * 0.25 + stem.thickness * 2);
      const dir = d.clone().lerp(down, fruit.hang).normalize();
      fruits.push({ position: end, quaternion: pointing(dir), scale: (1 - 0.15 * (i / Math.max(1, n - 1))) * fs.size, openness: 0, wither: fs.wither, tint: fs.tint, seed: fs.seed, born: fs.born });
    }
  }

  /** A leaf born on `born` (day): its size, its angle unfolding from the stem, drooping as the plant dies. */
  const leafAt = (born: number, seed: number) => {
    if (!g || !tm) return { size: 1, angle: leafSpec.angle, wither: 0, unfold: 1, tint: 0, seed: 0, born: 0 };
    const b = born + (hash01(seed + 5000, 1) - 0.5) * 0.3 * tm.leaf;
    const s = g.leaf(b);
    const a = 5 + (leafSpec.angle - 5) * s.unfold + (hash01(seed + 5000, 4) - 0.5) * 12 * s.unfold;
    return vary({ size: s.size, angle: a + (150 - a) * g.droop * 0.6, wither: s.wither, unfold: s.unfold, born: b }, seed + 5000);
  };
  if (g) {
    // Seed in the soil, and the two seed leaves (cotyledons) on top of the hypocotyl: shut inside the hook, then open.
    const depth = sowDepth(L);
    if (g.seed > 0) seeds.push({ position: new THREE.Vector3(0, -depth, 0), quaternion: new THREE.Quaternion(), scale: g.seed, openness: 0 });
    const c = g.cotyledons;
    if (c.size > 0) {
      const p = main.getPointAt(g.cotNode);
      const tangent = main.getTangentAt(g.cotNode).normalize();
      const a = 3 + 67 * c.open;
      const angle = a + (150 - a) * g.droop * 0.6;
      for (const az of [0, Math.PI]) {
        const q = frameAt(tangent, az).multiply(new THREE.Quaternion().setFromAxisAngle(Z, (90 - angle) * DEG));
        cotyledons.push({ position: p, quaternion: q, scale: c.size, openness: 0, wither: c.wither, unfold: c.open });
      }
    }
  }
  // Owner, 2026-12-09: plants have no roots anywhere (growRoots stays for reference, not drawn).
  const rootGeometry: THREE.BufferGeometry | null = ROOTS && g && g.root > 0.002 ? growRoots(L, stem.thickness, g) : null;
  const done = (): PlantLayout => {
    if (look) reshape(look, flowers, buds, leaves);
    // Wilting (garden stress): everything dries toward brown by look.wilt, on top of its own age
    // the whole plant's own colour (individual variation): brightness and a warm / cool step on every part
  if (look && (look.tint || look.hue)) for (const list of [flowers, buds, leaves, fruits]) for (const pl of list) pl.tint = packTint((pl.tint ?? 0) + (look.tint ?? 0), look.hue ?? 0);
  const W = look?.wilt ?? 0;
    if (W > 0) for (const list of [flowers, buds, leaves, fruits]) for (const pl of list) pl.wither = Math.max(pl.wither ?? 0, W * 0.75);
    for (const t of supportOrgans(tubes, [...flowers, ...buds, ...leaves, ...fruits], pedicelRadius)) tubes.push(t);
    return makeLayout(tubes, { flowers, buds, leaves, fruits, cotyledons, seeds }, rootGeometry, Math.max(g ? g.wither : 0, W * 0.5), g?.dissolve ?? 0, !!g);
  };

  if (big) {
    // Crown 叶冠 (palms, bananas, bird of paradise, cycads): every leaf from the top of the trunk. Alternate = a flat
    // fan in one plane, turning 180° (bird of paradise, traveller's palm); any other arrangement spirals by the golden
    // angle (palms, bananas). The oldest leaves are outside, lowest and droop past Angle; the newest stand up in the
    // middle (the spear leaf). The leaf stalks are part of the leaf (frond / paddle shapes), so they all start here.
    // Also a flowerless crown of fronds (tree fern).
    const p = main.getPointAt(0.995);
    const tangent = main.getTangentAt(0.995).normalize();
    const n = leafSpec.count;
    const fan = leafSpec.arrangement === "alternate";
    for (let i = 0; i < n; i++) {
      const s = n === 1 ? 0 : i / (n - 1); // 0 oldest, outside → 1 newest, inside
      const lf = leafAt(g ? g.bornAt(0.05 + 0.9 * s) : 0, i);
      if (lf.size <= 0) continue;
      const angle = Math.min(150, lf.angle * (1 - 0.7 * s) + 28 * (1 - s) * (1 - s));
      const az = fan ? (i % 2) * Math.PI + (hash01(i + 70, 1) - 0.5) * 0.35 : i * GOLDEN_ANGLE;
      const q = frameAt(tangent, az).multiply(new THREE.Quaternion().setFromAxisAngle(Z, (90 - angle) * DEG));
      leaves.push({ position: p, quaternion: q, scale: (1 - 0.3 * s * s) * lf.size, openness: 0, wither: lf.wither, tint: lf.tint, seed: lf.seed, born: lf.born, unfold: lf.unfold });
    }
    // Skirt 枯叶裙 (2026-12-11): a grown palm or tree fern keeps its old fronds a while: dead, brown, hanging straight
    // down round the trunk under the crown. They come once the oldest frond is full grown (so not on a young plant).
    if ((leafSpec.shape === "frond" || leafSpec.shape === "fern") && L > 0.8 && !fan) {
      const old = leafAt(g ? g.bornAt(0) : 0, 900);
      const newest = leafAt(g ? g.bornAt(0.95) : 0, 901); // the whole crown grown: a mature plant
      if (old.size >= 0.95 && newest.size >= 0.9) {
        const at = main.getPointAt(0.975), tan = main.getTangentAt(0.975).normalize();
        const k = Math.min(6, Math.max(3, Math.round(n * 0.35)));
        for (let j = 0; j < k; j++) {
          const droop = 162 + hash01(j + 910, 2) * 14; // nearly straight down, a little ragged
          const q = frameAt(tan, j * GOLDEN_ANGLE + 0.7).multiply(new THREE.Quaternion().setFromAxisAngle(Z, (90 - droop) * DEG));
          leaves.push({ position: at, quaternion: q, scale: (0.7 + 0.15 * hash01(j + 920, 3)) * old.size, openness: 0, wither: 0.92, tint: old.tint, seed: 900 + j, unfold: 1 });
        }
      }
    }
    return done();
  }
  if (leafSpec.arrangement === "rosette" || leafSpec.arrangement === "crown") {
    // Rosette 莲座: every leaf at the base; Crown 顶生叶冠: every leaf at the top of the stem (palms). Both spiral out
    // by the golden angle. Outer (first) leaves are the largest and open at Angle; inner leaves are smaller and more
    // upright, like a succulent rosette, a fern or a palm crown.
    const at = leafSpec.arrangement === "crown" ? 0.995 : 0.01;
    const p = main.getPointAt(at);
    const tangent = main.getTangentAt(at).normalize();
    const n = leafSpec.count;
    for (let i = 0; i < n; i++) {
      const s = n === 1 ? 0 : i / (n - 1); // 0 outer → 1 inner
      const lf = leafAt(g ? g.bornAt(0.08 + 0.6 * s) : 0, i); // outer leaves are the oldest
      if (lf.size <= 0) continue;
      const angle = lf.angle * (1 - 0.55 * s);
      const tiltR = (90 - angle) * DEG;
      const q = frameAt(tangent, i * GOLDEN_ANGLE).multiply(new THREE.Quaternion().setFromAxisAngle(Z, tiltR));
      leaves.push({ position: p, quaternion: q, scale: (1 - 0.45 * s) * lf.size, openness: 0, wither: lf.wither, tint: lf.tint, seed: lf.seed, born: lf.born, unfold: lf.unfold });
    }
    return done();
  }
  if (arch.mode === "tree" && limbs.length > 0) {
    // Tree: leaves spread over every limb (outer part), facing outward at Angle; Arrangement is not used.
    for (let j = 0; j < leafSpec.count; j++) {
      const curve = limbs[j % limbs.length];
      const t = 0.3 + 0.7 * ((j * 0.618034) % 1);
      const clock = limbClock[j % limbs.length];
      const lf0 = leafAt(clock ? clock.born + clock.span * t * 0.8 : 0, 500 + j);
      const shed = THREE.MathUtils.clamp(((clock?.shed ?? 0) - 0.5) / 0.5, 0, 1);
      const lf = shed > 0 ? { ...lf0, size: lf0.size * (1 - shed), wither: Math.max(lf0.wither, shed) } : lf0;
      if (lf.size <= 0) continue;
      const tilt = (90 - lf.angle) * DEG;
      const q = frameAt(curve.getTangentAt(t).normalize(), j * GOLDEN_ANGLE).multiply(new THREE.Quaternion().setFromAxisAngle(Z, tilt));
      leaves.push({ position: curve.getPointAt(t), quaternion: q, scale: (0.85 + 0.15 * ((j * 0.37) % 1)) * lf.size, openness: 0, wither: lf.wither, tint: lf.tint, seed: lf.seed, born: lf.born, unfold: lf.unfold });
    }
    return done();
  }
  // Leaves on the lower main stem. alternate = 1 per node (turning 180°), opposite = 2 (pairs turn 90°),
  // whorled = 3 per node (turning 60°). Upper leaves are a bit smaller.
  const nodeTurn = leafSpec.arrangement === "alternate" ? Math.PI : leafSpec.arrangement === "opposite" ? Math.PI / 2 : Math.PI / 3;
  const nodes = leafNodeCount;
  let placed = 0;
  // Growing: the first true leaves of a seedling are small; the plant's leaves get bigger node by node (heteroblasty).
  const firstLeaves = (u: number) => (g ? 0.55 + 0.45 * THREE.MathUtils.smoothstep(u, 0, 0.4) : 1);
  for (let k = 0; k < nodes; k++) {
    const t = leafT[k];
    const p = main.getPointAt(t);
    const tangent = main.getTangentAt(t).normalize();
    const lf = leafAt(g ? g.bornAt(t) : 0, 1000 + k); // a leaf is born with its node
    for (let j = 0; j < perNode && placed < leafSpec.count; j++, placed++) {
      if (lf.size <= 0) continue;
      const az = k * nodeTurn + (j * 2 * Math.PI) / perNode;
      // Leaf geometry grows along +X; turn it to face outward at `az`, then lift it by `tilt`.
      const q = frameAt(tangent, az).multiply(new THREE.Quaternion().setFromAxisAngle(Z, (90 - lf.angle) * DEG));
      leaves.push({ position: p, quaternion: q, scale: (1 - 0.3 * (k / Math.max(1, nodes))) * firstLeaves(k / Math.max(1, nodes - 1)) * lf.size, openness: 0, wither: lf.wither, tint: lf.tint, seed: lf.seed, born: lf.born, unfold: lf.unfold });
    }
  }
  return done();
}

/** Roots are switched off (owner, 2026-12-09). */
const ROOTS = false;

/** Tap root straight down from the seed, side roots once it is long enough (Growing State). */
function growRoots(L: number, thickness: number, g: Grower): THREE.BufferGeometry {
  const depth = sowDepth(L);
  const R = Math.max(0.04, L * 0.25);
  const top = new THREE.Vector3(0, -depth, 0);
  const len = Math.max(1e-4, R * g.root);
  const r0 = Math.max(0.0008, thickness * 0.3 * (0.4 + 0.6 * g.thickness));
  const pts = [0, 0.33, 0.66, 1].map((u, i) => top.clone().add(new THREE.Vector3(Math.sin(i * 2.1) * len * 0.06, -len * u, Math.cos(i * 1.7) * len * 0.05)));
  const tap = new THREE.CatmullRomCurve3(pts);
  const tubes = [taperedTube(tap, r0, r0 * 0.15)];
  const side = THREE.MathUtils.clamp((g.root - 0.3) / 0.7, 0, 1);
  if (side > 0.02) {
    for (let i = 0; i < 6; i++) {
      const u = 0.2 + 0.12 * i;
      if (u > g.root) break;
      const from = tap.getPointAt(u);
      const az = i * GOLDEN_ANGLE;
      const sl = R * 0.35 * side * (1 - 0.5 * (i / 6));
      const dir = new THREE.Vector3(Math.cos(az), -0.7, Math.sin(az)).normalize();
      const mid = from.clone().addScaledVector(dir, sl * 0.5).add(new THREE.Vector3(0, sl * 0.12, 0));
      tubes.push(taperedTube(new THREE.QuadraticBezierCurve3(from, mid, from.clone().addScaledVector(dir, sl)), r0 * 0.4, r0 * 0.08));
    }
  }
  const out = mergeGeometries(tubes);
  tubes.forEach((t) => t.dispose());
  return out;
}
