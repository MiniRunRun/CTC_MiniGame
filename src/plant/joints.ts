// Joints 连接 (owner, 2026-12-13: "从源头找问题并且杜绝类似的问题"): nothing on a plant may hang in the air, whatever the
// design. Parts used to be placed at the right spot but nothing said something had to be there to hold them: a stem
// built from 3 pieces left its leaves in mid-air, petal layers set apart had nothing between them, and so on. The
// rules live here, with the pieces that keep them, and src/dev/attachCheck.ts checks them on every build:
//
//   stem      built as Pieces / Fused: a thin smooth core runs inside it (coreTubes), so every organ meets a stem
//   flower    petals that start further out than the receptacle reaches, or in layers set apart: a disc under each
//             layer and an axis through them (flowerJoints), as in flowers that really do bloom in tiers
//   organs    built as Pieces / Fused: a thin link wherever a piece is clear of the others or of the organ's base
//             (linkPieces, used by build.ts)
//   topiary   what is cut off the plant goes with everything that stood on it (layout.ts clipLayout → onTubes)
import * as THREE from "three";
import type { StemTube } from "./layout";
import type { PlantShapes } from "./spec";

/** Core thickness, as a share of the stem's own. */
export const CORE = 0.6;
/** The stem's tubes as its inner core. */
export function coreTubes(tubes: StemTube[]): StemTube[] {
  return tubes.map((t) => ({ ...t, r0: t.r0 * CORE, r1: t.r1 * CORE, radius: t.radius && ((u: number) => t.radius!(u) * CORE) }));
}

/** Receptacle 花托 under each flower: as thick as the stem, but never much bigger than the flower (a thick tree
 *  trunk must not put huge knobs under tiny flowers). */
export function receptacleRadius(s: Pick<PlantShapes, "stem" | "petals" | "center">): number {
  const flower = (s.petals.count > 0 ? s.petals.size * 0.35 : s.center.size * 0.6) + 0.003;
  return Math.min(s.stem.thickness * 0.9, flower);
}
/** How far from the flower's axis its petals start. */
export const petalInner = (s: Pick<PlantShapes, "center">) => s.center.size * 0.35;

/**
 * What holds a flower's blades (petals, sepals), worked out from where they really start (`blades`: each one's
 * distance from the axis and its height on it, as the rings place them), so any arrangement is held, also ones added
 * later: a flat disc under each group of heights the receptacle doesn't reach, and the axis they sit on. In flower
 * space; each matrix scales a sphere of the receptacle's radius. Empty when the receptacle reaches them all.
 */
export function flowerJoints(s: Pick<PlantShapes, "stem" | "petals" | "center">, blades: { radius: number; height: number }[]): THREE.Matrix4[] {
  const out: THREE.Matrix4[] = [];
  if (blades.length === 0) return out;
  const rec = receptacleRadius(s);
  const add = (y: number, r: number, h: number) => out.push(new THREE.Matrix4().makeScale(r / rec, h / rec, r / rec).setPosition(0, y, 0));
  const sorted = [...blades].sort((a, b) => a.height - b.height);
  let top = 0, bottom = 0;
  for (let i = 0; i < sorted.length; ) {
    // blades at (nearly) one height share a disc
    const lo = sorted[i].height;
    let hi = lo, r = 0;
    for (; i < sorted.length && sorted[i].height - hi <= Math.max(0.004, rec * 0.5); i++) { hi = sorted[i].height; r = Math.max(r, sorted[i].radius); }
    if (r <= rec * 0.95 && hi <= rec * 0.45 && lo >= -rec * 0.45) continue; // the receptacle is already there
    add((lo + hi) / 2, Math.max(r * 1.1, rec * 0.6), Math.max(Math.min(r * 0.22, rec * 0.7), (hi - lo) * 0.75, 0.0008));
    top = Math.max(top, (lo + hi) / 2);
    bottom = Math.min(bottom, (lo + hi) / 2);
  }
  if (top - bottom > rec * 0.4) add((top + bottom) / 2, Math.max(0.0012, rec * 0.45), ((top - bottom) / 2) * 1.06);
  return out;
}

/** How far the moving surface (Animation → Pattern, scene/naturalMotion.ts) may push, for a part `size` long whose
 *  thinnest radius is `thin`: sized by the length alone it was wider than a tall plant's branches and squeezed them
 *  into flat, twisted bands. */
export const ripplePush = (size: number, thin = Infinity) => Math.min(Math.max(size, 0.01) * 0.006, thin * 0.2);
/** The stem's thinnest radius: a tree's twig tips, otherwise branch ends and flower stalks (plant/layout.ts). */
export const thinnestStem = (s: Pick<PlantShapes, "stem" | "architecture">) => s.stem.thickness * (s.architecture.mode === "tree" ? 0.03 : 0.2);

// ---- pieces ---------------------------------------------------------------------------------------------------

/** A piece as linkPieces sees it. */
export interface Grip { center: THREE.Vector3; quat: THREE.Quaternion; dims: THREE.Vector3 }
export interface Link { a: THREE.Vector3; b: THREE.Vector3; r: number }
/** Gaps up to this share of the pieces' size still read as one mosaic; wider ones are linked. */
export const MOSAIC_GAP = 0.35;

const _d = new THREE.Vector3(), _q = new THREE.Quaternion();
/** How far a piece reaches from its center toward `to` (as an ellipsoid; a ring only has its rim). */
function reachOf(p: Grip, to: THREE.Vector3): number {
  _d.copy(to).sub(p.center);
  const len = _d.length();
  if (len < 1e-9) return 0;
  _d.divideScalar(len).applyQuaternion(_q.copy(p.quat).invert());
  return 0.5 / Math.max(1e-9, Math.hypot(_d.x / p.dims.x, _d.y / p.dims.y, _d.z / p.dims.z));
}
const _l = new THREE.Vector3();
/** Where a link takes hold of a piece: its center, or the nearest point of a ring's rim (its center is a hole). */
function hold(p: Grip, to: THREE.Vector3, ring: boolean): THREE.Vector3 {
  if (!ring) return p.center.clone();
  _l.copy(to).sub(p.center).applyQuaternion(_q.copy(p.quat).invert());
  _l.set(_l.x / p.dims.x, 0, _l.z / p.dims.z);
  if (_l.lengthSq() < 1e-12) _l.set(1, 0, 0);
  _l.setLength(0.37); // the rim's middle line: 1 / (2 × 1.35), build.ts torus
  return new THREE.Vector3(_l.x * p.dims.x, 0, _l.z * p.dims.z).applyQuaternion(p.quat).add(p.center);
}
/**
 * Puts a piece back on the surface it was made from when it doesn't touch it (`on` = points of that surface): a piece
 * sits at the middle of its slot, which for a thin, bent or twisted part can be empty space beside it.
 */
export function settle(p: Grip, on: THREE.Vector3[], ring = false) {
  let best = Infinity, at: THREE.Vector3 | null = null;
  for (const s of on) {
    const d = ring ? hold(p, s, true).distanceTo(s) - Math.min(p.dims.x, p.dims.z) * 0.13 : p.center.distanceTo(s) - 0.85 * reachOf(p, s);
    if (d < best) { best = d; at = s; }
  }
  if (!at || best <= 0) return;
  if (ring) { p.center.add(at).sub(hold(p, at, true)); return; }
  const d = p.center.distanceTo(at);
  p.center.lerp(at, 1 - (0.7 * reachOf(p, at)) / d);
}
const sizeOf = (p: Grip) => (p.dims.x + p.dims.y + p.dims.z) / 3;

/** The empty space between two pieces, and between a piece and the organ's base (the origin). */
export function gapBetween(a: Grip, b: Grip): number {
  return a.center.distanceTo(b.center) - reachOf(a, b.center) - reachOf(b, a.center);
}
const ORIGIN = new THREE.Vector3();
export const gapToBase = (a: Grip): number => a.center.length() - reachOf(a, ORIGIN);
/** The widest gap left alone. */
export const allowedGap = (a: Grip, b: Grip = a) => ((sizeOf(a) + sizeOf(b)) / 2) * MOSAIC_GAP;

/**
 * Links that make the pieces of one organ hold together and to its base (the origin, where it sits on the plant):
 * the shortest tree through all of them from the base, with a link wherever two neighbours in it don't meet. `loose`
 * = the share of their size a gap may have (0 for pieces that are melted into one).
 */
export function linkPieces(pieces: Grip[], span: number, ring = false, loose = MOSAIC_GAP): Link[] {
  const n = pieces.length;
  if (n === 0) return [];
  const group = new Int32Array(n + 1).map((_, i) => i); // n = the base
  const find = (i: number) => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
  let ends: number[] = []; // pairs
  let gaps: number[] = [];
  let first = 0;
  pieces.forEach((p, i) => { if (gapToBase(p) < gapToBase(pieces[first])) first = i; });
  ends.push(n, first);
  gaps.push(Math.max(0, gapToBase(pieces[first])));

  const out: Link[] = [];
  const join = (i: number, j: number, gap: number) => {
    const a = find(i), b = find(j);
    if (a === b) return;
    group[a] = b;
    const p = pieces[j], q = i < n ? pieces[i] : null;
    if (gap <= (allowedGap(p, q ?? p) / MOSAIC_GAP) * (q ? loose : loose / 2)) return; // the base is where the eye looks first
    const r = THREE.MathUtils.clamp((q ? Math.min(sizeOf(p), sizeOf(q)) : sizeOf(p)) * 0.1, span * 0.004, span * 0.014);
    const from = q ? hold(q, p.center, ring) : ORIGIN.clone();
    out.push({ a: from, b: hold(p, from, ring), r });
  };
  const joinAll = () => {
    for (const e of gaps.map((_, k) => k).sort((x, y) => gaps[x] - gaps[y])) join(ends[e * 2], ends[e * 2 + 1], gaps[e]);
    ends = [];
    gaps = [];
  };
  // Neighbours only: a part can have thousands of pieces. Cells start at the usual spacing between them and double
  // until all hang together; a crowded cell offers only some of its pieces, so the work stays in step with n.
  let cell = span * 4;
  if (n > 200) {
    const some = Array.from({ length: 13 }, (_, k) => pieces[Math.floor((k * n) / 13)]).map((p) => {
      let d = Infinity;
      for (const q of pieces) if (q !== p) d = Math.min(d, p.center.distanceToSquared(q.center));
      return Math.sqrt(d);
    });
    cell = Math.max(span / 400, some.sort((x, y) => x - y)[6] * 1.5);
  }
  const most = n > 200 ? 8 : 200;
  for (let groups = 2; groups > 1 && cell <= span * 4; cell *= 2) {
    const grid = new Map<string, number[]>();
    const at = pieces.map((p) => [Math.floor(p.center.x / cell), Math.floor(p.center.y / cell), Math.floor(p.center.z / cell)]);
    at.forEach((c, i) => { const k = c.join(), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); });
    for (const [k, l] of grid) if (l.length > most) grid.set(k, Array.from({ length: most }, (_, q) => l[Math.floor((q * l.length) / most)]));
    at.forEach(([x, y, z], i) => {
      const own = find(i);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
        for (const o of grid.get(`${x + dx},${y + dy},${z + dz}`) ?? []) {
          if (o === i || find(o) === own) continue;
          ends.push(i, o);
          gaps.push(Math.max(0, gapBetween(pieces[i], pieces[o])));
        }
    });
    joinAll();
    groups = new Set(pieces.map((_, i) => find(i))).size;
  }
  // groups with nothing around them in reach of the grid: each to the nearest piece of another
  for (let i = 0; i < n; i++) {
    if (find(i) === find(n)) continue;
    const own = find(i);
    let best = Infinity, from = -1, to = -1;
    for (let a = 0; a < n; a++) {
      if (find(a) !== own) continue;
      for (let b = 0; b < n; b++) if (find(b) === find(n)) { const d = pieces[a].center.distanceToSquared(pieces[b].center); if (d < best) { best = d; from = b; to = a; } }
    }
    if (from >= 0) join(from, to, Math.max(0, gapBetween(pieces[from], pieces[to])));
  }
  return out;
}

// ---- tubes ----------------------------------------------------------------------------------------------------

/** How far `p` is from the nearest of `tubes` beyond its surface (0 = on or in it), sampled along each. */
export function offTubes(p: THREE.Vector3, tubes: StemTube[], samples = 96): number {
  let best = Infinity;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), line = new THREE.Line3(), c = new THREE.Vector3();
  for (const t of tubes) {
    if (best <= 0) break;
    t.curve.getPointAt(0, a);
    for (let i = 1; i <= samples; i++) {
      t.curve.getPointAt(i / samples, b);
      const k = line.set(a, b).closestPointToPointParameter(p, true);
      const u = (i - 1 + k) / samples;
      best = Math.min(best, line.at(k, c).distanceTo(p) - (t.radius ? t.radius(u) : t.r0 + (t.r1 - t.r0) * u));
      a.copy(b);
    }
  }
  return Math.max(0, best);
}
/**
 * The last word on a plant's layout, whatever its form (also forms added later): an organ that doesn't touch any stem
 * gets a stalk of its own from the nearest point of one. Every form we have places its organs on its stems, so this
 * normally adds nothing. `radius` = the stalk's thickness.
 */
export function supportOrgans(tubes: StemTube[], organs: { position: THREE.Vector3; scale: number }[], radius: number): StemTube[] {
  if (tubes.length === 0) return [];
  // Runs on every growing frame, so cheap first: most organs sit at the end of a stalk. Only the others are measured
  // against whole tubes, and a tube's points are worked out when first asked for.
  const radiusAt = (t: StemTube, u: number) => (t.radius ? t.radius(u) : t.r0 + (t.r1 - t.r0) * u);
  const tips = tubes.map((t) => ({ p: t.curve.getPoint(1), r: radiusAt(t, 1) + 0.001 }));
  const cache: THREE.Vector3[][] = [], boxes: THREE.Box3[] = [];
  const line = (k: number) => {
    if (cache[k]) return cache[k];
    const t = tubes[k], n = Math.max(8, t.segments), pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) pts.push(t.curve.getPointAt(i / n));
    boxes[k] = new THREE.Box3().setFromPoints(pts).expandByScalar(Math.max(radiusAt(t, 0), radiusAt(t, 0.5), radiusAt(t, 1)) + 0.001);
    return (cache[k] = pts);
  };
  const added: StemTube[] = [];
  const near = new THREE.Vector3(), seg = new THREE.Vector3(), rel = new THREE.Vector3();
  for (const o of organs) {
    if (o.scale < 1e-3 || tips.some((t) => t.p.distanceTo(o.position) <= t.r)) continue;
    let off = Infinity;
    for (let k = 0; k < tubes.length && off > 0; k++) { // the main stem first: it carries the leaves
      const pts = line(k), n = pts.length - 1;
      if (boxes[k].distanceToPoint(o.position) >= off) continue; // another one is nearer
      for (let i = n; i > 0 && off > 0; i--) {
        seg.subVectors(pts[i], pts[i - 1]);
        rel.subVectors(o.position, pts[i - 1]);
        const u = THREE.MathUtils.clamp(rel.dot(seg) / (seg.lengthSq() || 1), 0, 1);
        const d = rel.addScaledVector(seg, -u).length() - radiusAt(tubes[k], (i - 1 + u) / n) - 0.001;
        if (d < off) { off = d; near.copy(pts[i - 1]).addScaledVector(seg, u); }
      }
    }
    if (off <= 0 || off === Infinity) continue;
    const mid = near.clone().lerp(o.position, 0.5);
    mid.y -= near.distanceTo(o.position) * 0.06;
    added.push({ curve: new THREE.QuadraticBezierCurve3(near.clone(), mid, o.position.clone()), r0: radius, r1: radius * 0.8, segments: 8, radial: 6, pinch: 0 });
  }
  return added;
}
/** The tubes still joined to the first one (the main stem), directly or through others: `near` = how close counts. */
export function joinedTubes(tubes: StemTube[], near: number): StemTube[] {
  if (tubes.length === 0) return [];
  const kept = [tubes[0]];
  let rest = tubes.slice(1);
  const p = new THREE.Vector3();
  for (let moved = true; moved && rest.length; ) {
    moved = false;
    rest = rest.filter((t) => {
      if (offTubes(t.curve.getPointAt(0, p), kept) > near) return true;
      kept.push(t);
      moved = true;
      return false;
    });
  }
  return tubes.filter((t) => kept.includes(t));
}
