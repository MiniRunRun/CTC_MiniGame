// Turns the plant layout into one list of transforms (Matrix4) per part type.
// The scene draws each part type as a single InstancedMesh, so a plant with 30 flowers × 96 petals
// is still ~10 draw calls. Pure logic: no React.
import * as THREE from "three";
import type { PlantShapes } from "./spec";
import type { PlantLayout, Placement } from "./layout";
import { petalPlacements } from "./petal";
import { ring, type RingPlacement } from "./blade";
import { hash01 } from "./growth";
import { flowerJoints, petalInner } from "./joints";
import { DEFAULT_HABIT, type FlowerHabit } from "./habit";

export interface Assembly {
  petals: THREE.Matrix4[];
  sepals: THREE.Matrix4[]; // under flowers and hugging buds
  receptacles: THREE.Matrix4[];
  /** What carries petals the receptacle doesn't reach: a disc per layer and the axis between them (joints.ts). */
  joints: THREE.Matrix4[];
  heads: THREE.Matrix4[]; // one per flower; used for every flower-center part
  buds: THREE.Matrix4[];
  leaves: THREE.Matrix4[];
  fruits: THREE.Matrix4[];
  /** Growing State only: the two seed leaves, and the seed in the soil. */
  cotyledons: THREE.Matrix4[];
  seeds: THREE.Matrix4[];
  /**
   * Where each copy is attached to the stem (plant space), parallel to the lists above. Animation uses it so
   * parts move together with the stem at that point (scene/animation.ts). Flower parts use the flower's point.
   */
  anchors: Record<AnchoredList, THREE.Vector3[]>;
  /** Growing State: 0 fresh → 1 dry, parallel to the lists above (all 0 for a finished plant). */
  wither: Record<AnchoredList, number[]>;
  /** Growing State, leaves and cotyledons: 0 folded young leaf → 1 open (scene/unfold.ts). 1 elsewhere. */
  unfold: Record<AnchoredList, number[]>;
  /** Growing State, petals: each petal's own openness (0 closed – 1.08 overshoot) for bending it (scene/bloom.ts);
   *  heads: the flower's openness, which grows its center (scene/centerGrow.ts). 1 elsewhere. */
  bloom: Record<AnchoredList, number[]>;
  /** Growing State: per-copy brightness shift (−0.06 – 0.06), 0 for a finished plant. */
  tint: Record<AnchoredList, number[]>;
  /**
   * Scatter death, petals: how far each blown petal has dissolved, packed as seed + gone (integer part = a per-petal
   * seed 0 – 996 for its own noise, fraction = 0 whole → 1 gone; scene/dissolve.ts). 0 elsewhere.
   */
  gone: Record<AnchoredList, number[]>;
  /**
   * Growing State with a fused whole flower (scene/fusedRig.ts): per flower head, per petal, how that petal has moved
   * from where the melted shape has it — a 3×4 matrix (3 rows) and (gone, 0, 0, 0): 16 floats per petal, rows of
   * `petals` petals per head. Null otherwise.
   */
  fused: { petals: number; data: Float32Array } | null;
  /**
   * Garden Styling by care (2026-12-11): per copy, whether it wears the designed Styling (true) or the plain look,
   * parallel to the lists above. Null when every copy is styled (no `styled` option).
   */
  styled: Record<AnchoredList, boolean[]> | null;
}

/** The wind the petals are carried by (spec.plantAnimation): strength 0 – 1 and the direction it blows toward. */
export interface PetalWind {
  amount: number;
  dir: number; // radians, plant space: (cos, 0, sin)
}

export type AnchoredList = "petals" | "sepals" | "receptacles" | "joints" | "heads" | "buds" | "leaves" | "fruits" | "cotyledons" | "seeds";

const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

function placementMatrix(p: Placement): THREE.Matrix4 {
  return new THREE.Matrix4().compose(p.position, p.quaternion, new THREE.Vector3(p.scale, p.scale, p.scale));
}

/** Local matrix of one blade in a ring: turn around the axis, move out to the radius, tilt up, scale. */
export function ringMatrix(r: RingPlacement): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeRotationAxis(Y, r.angle)
    .multiply(new THREE.Matrix4().makeTranslation(r.radius, r.height, 0))
    .multiply(new THREE.Matrix4().makeRotationAxis(Z, r.tilt))
    .multiply(new THREE.Matrix4().makeScale(r.scale, r.scale, r.scale));
}

const _q = new THREE.Quaternion(), _axis = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), _r = new THREE.Quaternion();
const _out = new THREE.Vector3(), _side = new THREE.Vector3(), _q2 = new THREE.Quaternion();

/**
 * A petal `t` (0 → 1) of the way through its flight (after Codrops "Still" / teamLab "Flowers and People"):
 *   let go   it lifts and fans out from the flower's middle (eased, like a breath)
 *   carried  the wind takes it downwind, faster as it goes, rising and sinking with gusts, swinging side to side
 *            like a falling leaf and tumbling slowly; with no wind it still drifts off and sinks a little
 *   gone     it dissolves from the rim inward while it drifts (dissolve.ts) and shrinks a bit at the very end.
 * `center` = the flower's middle, `wind` = direction (unit) and strength, `a` / `b` = this petal's own random.
 */
function flyPetal(m: THREE.Matrix4, t: number, far: number, center: THREE.Vector3, wind: THREE.Vector3, strength: number, a: number, b: number): THREE.Matrix4 {
  m.decompose(_t, _r, _s);
  _out.copy(_t).sub(center).setY(0);
  if (_out.lengthSq() < 1e-10) _out.set(Math.cos(b * 6.28), 0, Math.sin(b * 6.28));
  _out.normalize();
  _side.set(-wind.z, 0, wind.x);
  const go = 1 - Math.pow(1 - THREE.MathUtils.smoothstep(t, 0, 0.35), 2); // let go: eased lift and fan
  const carry = Math.pow(THREE.MathUtils.smoothstep(t, 0.08, 1), 1.5); // carried, speeding up
  const reach = far * (0.35 + 1.3 * strength) * (0.65 + 0.7 * a);
  _t.addScaledVector(_out, far * 0.1 * go * (0.7 + 0.6 * b))
    .addScaledVector(Y, far * (0.05 * go * (0.6 + 0.8 * b) + 0.1 * Math.sin(t * Math.PI) * strength * b - 0.2 * carry * (1 - 0.6 * strength)))
    .addScaledVector(wind, reach * carry)
    .addScaledVector(_side, far * 0.07 * Math.sin(t * 9 + b * 6.28) * carry);
  // Tumble about its own random axis, plus a rock about the wind direction (the falling-leaf swing).
  _axis.set(a - 0.5, 0.6, b - 0.5).normalize();
  _q.setFromAxisAngle(_axis, carry * (2 + 3 * a) * Math.PI);
  _q2.setFromAxisAngle(wind, Math.sin(t * 9 + b * 6.28) * 0.6 * carry);
  _q.premultiply(_q2).multiply(_r);
  _s.multiplyScalar(1 - 0.4 * THREE.MathUtils.smoothstep(t, 0.75, 1));
  return m.compose(_t, _q, _s);
}

/** Writes `m` (rows 0–2) and the extra value into `data` at petal slot `at` (16 floats). */
function writeRig(data: Float32Array, at: number, m: THREE.Matrix4, gone: number) {
  const e = m.elements; // column-major
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[at + r * 4 + c] = e[c * 4 + r];
  data[at + 12] = gone;
  data[at + 13] = data[at + 14] = data[at + 15] = 0;
}

export interface AssembleOptions {
  /** The petals are drawn as one melted shape per flower (Build → Fused, whole flower). */
  fusedFlower?: boolean;
  /** Growing State: how each flower opens and ends (habit.ts). */
  habit?: FlowerHabit;
  /**
   * Garden Styling by care: how much of its Styling an organ came out with, from its stable id and the day it began
   * to form: 1 all of it, 0 none, between = some of its petals (a flower) or a chance (a leaf, bud, fruit).
   */
  styled?: (seed: number, born: number) => number;
  /** Buds (plant/budForm.ts): how much the buds of the plant differ, and how far they nod over. */
  bud?: { variation: number; droop: number };
}

const X = new THREE.Vector3(1, 0, 0);

/**
 * When petal `i` of `n` (in `layers` rings of `perRing`) starts opening, 0 first → 1 last, for the habit's order.
 * `h` = this petal's own random.
 */
function petalLag(order: FlowerHabit["order"], i: number, n: number, perRing: number, layers: number, h: number): number {
  const layer = Math.floor(i / Math.max(1, perRing));
  const ringPos = (i % Math.max(1, perRing)) / Math.max(1, perRing);
  // Several rings: by ring (outer ring = layer 0), a little spread inside each ring. One ring: around it.
  const byRing = layers > 1 ? (layer + ringPos * 0.6) / (layers - 0.4) : ringPos;
  switch (order) {
    case "together": return h * 0.3;
    case "outer": return byRing;
    case "inner": return layers > 1 ? 1 - byRing : 1 - ringPos;
    case "spiral": return n > 1 ? i / (n - 1) : 0;
    default: return h;
  }
}

const ease = (x: number) => THREE.MathUtils.smoothstep(x, 0, 1);

/** A copy's own seed, 1 – 997, packed as the integer part of `gone` (its fraction is how far it has dissolved): the
 *  blade's natural form (scene/bladeForm.ts) and its dissolve crumbs vary with it, the same every frame. */
const copySeed = (seed: number, k: number) => 1 + Math.floor(hash01(seed, k) * 996);

export function assemble(spec: PlantShapes, layout: PlantLayout, petalWind: PetalWind = { amount: 0.3, dir: 0.7 }, opts: AssembleOptions = {}): Assembly {
  const fusedFlower = !!opts.fusedFlower;
  const habit = opts.habit ?? DEFAULT_HABIT;
  const lists = (): Record<AnchoredList, never[]> => ({ petals: [], sepals: [], receptacles: [], joints: [], heads: [], buds: [], leaves: [], fruits: [], cotyledons: [], seeds: [] });
  const anchors: Assembly["anchors"] = lists();
  const wither: Assembly["wither"] = lists();
  const unfold: Assembly["unfold"] = lists();
  const tint: Assembly["tint"] = lists();
  const bloom: Assembly["bloom"] = lists();
  const gone: Assembly["gone"] = lists();
  const styledOf = opts.styled;
  const flags: Assembly["styled"] = styledOf ? lists() : null;
  const out: Assembly = { ...lists(), anchors, wither, unfold, bloom, tint, gone, fused: null, styled: flags };
  /** The flag the next add() records (styledOf only). */
  let flag = true;
  /** An organ that is one piece (leaf, bud, fruit, a flower's head): styled, plain, or by chance between. */
  const whole = (seed = 0, born = 0) => { if (!styledOf) return true; const k = styledOf(seed, born); return k >= 1 || (k > 0 && hash01(seed, 7) < k); };
  /** Add one copy to a list: its matrix, where it is attached, how withered / unfolded / open it is, its tint. */
  const add = (list: AnchoredList, m: THREE.Matrix4, at: THREE.Vector3, w = 0, u = 1, c = 0, b = 1, g = 0) => {
    out[list].push(m);
    anchors[list].push(at);
    wither[list].push(w);
    unfold[list].push(u);
    tint[list].push(c);
    bloom[list].push(b);
    gone[list].push(g);
    if (flags) flags[list].push(flag);
  };
  // Scatter death: petals let go a few at a time, lift and fan out, then the plant's wind carries them off while they
  // dissolve (Codrops "Still", teamLab "Flowers and People").
  const flyFar = Math.max(spec.stem.length * 0.9, spec.petals.size * 10);
  const windDir = new THREE.Vector3(Math.cos(petalWind.dir), 0, Math.sin(petalWind.dir));
  const windAmt = THREE.MathUtils.clamp(petalWind.amount, 0, 1);
  const inner = petalInner(spec);
  // Sepals sit just outside/below the petals, opening a bit further than the outer petal ring.
  const sepalRing = (spread: number) => ring(spec.sepals.count, spread, inner * 0.7, { offset: 0.5, height: -0.002 });
  const joints = flowerJoints(spec, spec.petals.count + spec.sepals.count > 0
    ? [...petalPlacements(spec.petals, inner, 1), ...sepalRing(90)]
    : [{ radius: inner, height: 0 }]); // a bare flower center
  const receptacle = new THREE.Matrix4().makeScale(1, 0.7, 1);

  // Flowers at the same openness share the same ring layout; cache it.
  const cache = new Map<number, { petals: THREE.Matrix4[]; sepals: THREE.Matrix4[] }>();
  const ringsFor = (openness: number) => {
    let r = cache.get(openness);
    if (!r) {
      const sepalSpread = Math.min(150, 10 + (spec.petals.spread - 10) * openness + 25);
      r = {
        petals: petalPlacements(spec.petals, inner, openness).map(ringMatrix),
        sepals: sepalRing(sepalSpread).map(ringMatrix),
      };
      cache.set(openness, r);
    }
    return r;
  };

  // growing flowers: a few cached ring layouts, blended, so a slow opening never moves in steps
  const ringAt = (list: "petals" | "sepals", o: number, i: number): THREE.Matrix4 => {
    const x = o * 32, n = Math.floor(x + 1e-6), f = x - n, a = ringsFor(n / 32)[list][i];
    if (f < 1e-3) return a;
    const b = ringsFor((n + 1) / 32)[list][i].elements, m = a.clone();
    for (let e = 0; e < 16; e++) m.elements[e] += (b[e] - m.elements[e]) * f;
    return m;
  };
  // Fused flower rig: each petal's move = its current ring matrix × the inverse of the open one the shape was melted at.
  const rigOn = fusedFlower && layout.growing;
  const restInv = rigOn ? ringsFor(1).petals.map((m) => m.clone().invert()) : [];
  const rigN = restInv.length;
  if (rigOn) out.fused = { petals: rigN, data: new Float32Array(Math.max(1, layout.flowers.length * rigN * 16)) };
  const rigM = new THREE.Matrix4();
  const perRing = Math.max(1, spec.petals.count);
  const layers = spec.petals.stack ? spec.petals.layers : Math.max(1, spec.petals.layers);
  for (const [fi, f] of layout.flowers.entries()) {
    const m = placementMatrix(f);
    // Habit: some flowers turn about their axis while they open (orchids end up upside down).
    if (layout.growing && habit.turn !== 0 && f.openness < 1)
      m.multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(habit.turn) * (1 - THREE.MathUtils.smoothstep(f.openness, 0, 1))));
    const r = ringsFor(layout.growing ? 1 : f.openness); // finished plant: exact, as designed
    // the green leaves under the flower fold back ahead of the petals
    const sepals = layout.growing ? r.sepals.map((_, i) => ringAt("sepals", f.openness < 1 ? ease(f.openness * 1.25) : f.openness, i)) : r.sepals;
    const w = f.wither ?? 0;
    const c = f.tint ?? 0;
    // Styling by care: the flower's level when its bud formed. Its head, cup and sepals are styled from any of it;
    // its petals each by chance at that level (all at 1, none at 0), so a half-cared-for flower is half styled.
    const level = styledOf ? styledOf(f.seed ?? 0, f.born ?? 0) : 1;
    const petalOn = (i: number) => level >= 1 || (level > 0 && hash01(f.seed ?? 0, 130 + i) < level);
    const own = 0.999 * Math.min(1, f.gone ?? 0); // dissolving where it stands
    flag = level > 0;
    // the center grows with the flower, and each flower's own seed says how much of it ever comes out (centerGrow.ts)
    // packed: the openness, plus 2 × the care step (vigor / 0.2) when the garden set one
    const careStep = f.vigor !== undefined ? Math.max(1, Math.min(9, Math.round(f.vigor / 0.2))) : 0;
    add("heads", m, f.position, w, 1, c, Math.min(1, f.openness) * 0.999 + 2 * careStep, copySeed(f.seed ?? fi * 7919 + 13, 90) + own);
    add("receptacles", m.clone().multiply(receptacle), f.position, w, 1, c, 1, own);
    for (const j of joints) add("joints", m.clone().multiply(j), f.position, w, 1, c, 1, own);
    if (layout.growing) {
      // Every petal on its own (Codrops "Still", Tian: per part, not per vertex): it opens a little earlier or later,
      // and wilts on its own day — spreading outward and shrinking as it drops — so a flower never moves in unison.
      const seed = f.seed ?? 0;
      // Habit: petals that don't fall stay on and dry (their withering still shows).
      const drop = (1 - (f.petals ?? 1)) * habit.drop;
      const blow = f.blow ?? 0;
      const n = r.petals.length;
      const s = habit.stagger;
      r.petals.forEach((_, i) => {
        const h = hash01(seed, 10 + i), h2 = hash01(seed, 40 + i), h3 = hash01(seed, 70 + i);
        const di = THREE.MathUtils.clamp((drop - h2 * 0.45) / 0.55, 0, 1);
        // Habit order: a later petal starts later and catches up, so all are open at full bloom.
        const lag = petalLag(habit.order, i, n, perRing, layers, h);
        const oi = THREE.MathUtils.clamp(f.openness * (1 + s) - lag * s + (h - 0.5) * 0.06 * Math.min(1, f.openness * 4), 0, 1.08);
        // Its foot leans out with a slow start and a slow end, a little after its edges let go (bloom.ts); habit cup
        // stage: later still, so the flower stands as a cup for a while.
        const from = 0.06 + 0.3 * habit.cupHold;
        const spread = oi < 1 ? ease((oi - from) / (1 - from)) : oi;
        let p = ringAt("petals", Math.min(1.35, spread + di * 0.45), i);
        // The petal goes on getting longer while it opens.
        if (oi < 1) p = p.clone().multiply(new THREE.Matrix4().makeScale(0.78 + 0.22 * ease(oi / 0.85), 1, 1));
        // Habit twist: in the bud each petal is rolled about its length (pinwheel), unrolling as it opens.
        if (habit.twist > 0 && oi < 1) p = p.clone().multiply(new THREE.Matrix4().makeRotationAxis(X, habit.twist * 1.2 * (1 - THREE.MathUtils.smoothstep(oi, 0, 1))));
        const k = 1 - di;
        if (out.fused && i < rigN) {
          // Melted petals can't fly off: a blown one dissolves where it is, a dropping one shrinks and droops.
          const ti = THREE.MathUtils.clamp((blow - h3 * 0.55) / 0.45, 0, 1);
          const kk = Math.max(k, 0.02);
          rigM.copy(p).multiply(new THREE.Matrix4().makeScale(kk, kk, kk)).multiply(restInv[i]);
          writeRig(out.fused.data, (fi * rigN + i) * 16, rigM, di >= 0.99 ? 1 : THREE.MathUtils.smoothstep(ti, 0.05, 0.95));
        }
        if (di >= 0.99) return; // fallen
        let pm = m.clone().multiply(p).multiply(new THREE.Matrix4().makeScale(k, k, k));
        // A few at a time: each petal lets go at its own moment and flies for 45 % of the blow-away time.
        const ti = THREE.MathUtils.clamp((blow - h3 * 0.55) / 0.45, 0, 1); // this petal's flight, 0 → 1
        let g = 0;
        if (ti > 0) {
          if (ti >= 0.99) return; // gone
          pm = flyPetal(pm, ti, flyFar, f.position, windDir, windAmt, h3, h);
          g = 0.999 * THREE.MathUtils.smoothstep(ti, 0.35, 0.97);
        }
        if (own > g) g = 0.999 * THREE.MathUtils.clamp(own * 1.5 - h3 * 0.5, 0, 1); // a vine's flower: petal by petal, in place
        g += copySeed(seed, 10 + i); // its own shape (scene/bladeForm.ts) and crumbs (dissolve.ts)
        flag = petalOn(i);
        add("petals", pm, f.position, Math.max(w, di * 0.8), 1, c + (h2 - 0.5) * 0.05, ti > 0 ? 1 + 0.06 * Math.sin(ti * 20 + h * 6) : oi, g);
      });
    } else {
      r.petals.forEach((p, i) => { flag = petalOn(i); add("petals", m.clone().multiply(p), f.position, w, 1, 0, 1, copySeed(f.seed ?? fi * 7919 + 13, 10 + i)); });
    }
    flag = level > 0;
    sepals.forEach((s, i) => add("sepals", m.clone().multiply(s), f.position, w * 0.6, 1, c, 1, copySeed(f.seed ?? fi * 7919 + 13, 60 + i) + own));
  }

  // Buds carry their own sepals, laid on their outline (plant/bud.ts). Each bud its own size, lean, turn and nod,
  // stable from its seed (owner, 2026-12-12: buds on one plant differ naturally).
  const bv = opts.bud?.variation ?? 0.5, droop = opts.bud?.droop ?? 0;
  layout.buds.forEach((b, bi) => {
    const m = placementMatrix(b);
    const h = (k: number) => { const x = Math.sin(((b.seed ?? bi * 7919 + 13) + k * 17.31) * 12.9898) * 43758.5453; return x - Math.floor(x); };
    const sc = 1 + bv * 0.45 * (h(1) - 0.5);
    m.multiply(new THREE.Matrix4().makeRotationY(h(2) * Math.PI * 2))
      .multiply(new THREE.Matrix4().makeRotationX(droop * (1.25 + 0.4 * bv * (h(3) - 0.5)) + bv * 0.4 * (h(4) - 0.5)))
      .multiply(new THREE.Matrix4().makeRotationZ(bv * 0.3 * (h(5) - 0.5)))
      .multiply(new THREE.Matrix4().makeScale(sc, sc * (1 + bv * 0.2 * (h(6) - 0.5)), sc));
    flag = whole(b.seed, b.born);
    add("buds", m, b.position, b.wither, 1, b.tint);
  });

  for (const [li, l] of layout.leaves.entries()) { flag = whole(l.seed, l.born); add("leaves", placementMatrix(l), l.position, l.wither, l.unfold, l.tint, 1, copySeed(l.seed ?? li * 104729 + 7, 3) + 0.999 * Math.min(1, l.gone ?? 0)); }
  for (const f of layout.fruits) { flag = whole(f.seed, f.born); add("fruits", placementMatrix(f), f.position, f.wither, 1, f.tint); }
  flag = false; // the seed leaves and the seed come before any care
  for (const c of layout.cotyledons) add("cotyledons", placementMatrix(c), c.position, c.wither, c.unfold);
  for (const s of layout.seeds) add("seeds", placementMatrix(s), s.position, 0);
  return out;
}
