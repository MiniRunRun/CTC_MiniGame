// Turns the plant layout into one list of transforms (Matrix4) per part type.
// The scene draws each part type as a single InstancedMesh, so a plant with 30 flowers × 96 petals
// is still ~10 draw calls. Pure logic: no React.
import * as THREE from "three";
import type { PlantShapes } from "./spec";
import type { PlantLayout, Placement } from "./layout";
import { petalPlacements } from "./petal";
import { ring, type RingPlacement } from "./blade";
import { hash01 } from "./growth";

export interface Assembly {
  petals: THREE.Matrix4[];
  sepals: THREE.Matrix4[]; // under flowers and hugging buds
  receptacles: THREE.Matrix4[];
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
  /** Growing State, petals: each petal's own openness (0 closed – 1.08 overshoot) for bending it (scene/bloom.ts). 1 elsewhere. */
  bloom: Record<AnchoredList, number[]>;
  /** Growing State: per-copy brightness shift (−0.06 – 0.06), 0 for a finished plant. */
  tint: Record<AnchoredList, number[]>;
}

export type AnchoredList = "petals" | "sepals" | "receptacles" | "heads" | "buds" | "leaves" | "fruits" | "cotyledons" | "seeds";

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

const WIND = new THREE.Vector3(1, 0.15, 0.35).normalize();
const _q = new THREE.Quaternion(), _axis = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), _r = new THREE.Quaternion();

/** A petal `t` (0 → 1) of the way through its flight: carried downwind, lifted, spiralling, tumbling, then shrinking
 *  out of sight. `a`, `b` = this petal's random numbers. */
function flyPetal(m: THREE.Matrix4, t: number, far: number, a: number, b: number): THREE.Matrix4 {
  m.decompose(_t, _r, _s);
  const ang = b * Math.PI * 2 + t * 5;
  _t.addScaledVector(WIND, far * (0.6 + 0.6 * a) * t * t)
    .add(new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)).multiplyScalar(far * 0.12 * t))
    .addScaledVector(new THREE.Vector3(0, 1, 0), far * 0.3 * Math.sin(t * Math.PI) * (0.5 + b));
  _axis.set(a - 0.5, 0.6, b - 0.5).normalize();
  _q.setFromAxisAngle(_axis, t * (3 + 4 * a) * Math.PI).multiply(_r);
  _s.multiplyScalar(1 - THREE.MathUtils.smoothstep(t, 0.55, 1));
  return m.compose(_t, _q, _s);
}

export function assemble(spec: PlantShapes, layout: PlantLayout): Assembly {
  const lists = (): Record<AnchoredList, never[]> => ({ petals: [], sepals: [], receptacles: [], heads: [], buds: [], leaves: [], fruits: [], cotyledons: [], seeds: [] });
  const anchors: Assembly["anchors"] = lists();
  const wither: Assembly["wither"] = lists();
  const unfold: Assembly["unfold"] = lists();
  const tint: Assembly["tint"] = lists();
  const bloom: Assembly["bloom"] = lists();
  const out: Assembly = { ...lists(), anchors, wither, unfold, bloom, tint };
  /** Add one copy to a list: its matrix, where it is attached, how withered / unfolded / open it is, its tint. */
  const add = (list: AnchoredList, m: THREE.Matrix4, at: THREE.Vector3, w = 0, u = 1, c = 0, b = 1) => {
    out[list].push(m);
    anchors[list].push(at);
    wither[list].push(w);
    unfold[list].push(u);
    tint[list].push(c);
    bloom[list].push(b);
  };
  // Scatter death: petals fly off downwind, a little up first, spiralling and tumbling (Codrops "Still").
  const flyFar = Math.max(spec.stem.length * 0.9, spec.petals.size * 10);
  const inner = spec.center.size * 0.35;
  const receptacle = new THREE.Matrix4().makeScale(1, 0.7, 1);

  // Flowers at the same openness share the same ring layout; cache it.
  const cache = new Map<number, { petals: THREE.Matrix4[]; sepals: THREE.Matrix4[] }>();
  const ringsFor = (openness: number) => {
    let r = cache.get(openness);
    if (!r) {
      // Sepals sit just outside/below the petals, opening a bit further than the outer petal ring.
      const sepalSpread = Math.min(150, 10 + (spec.petals.spread - 10) * openness + 25);
      r = {
        petals: petalPlacements(spec.petals, inner, openness).map(ringMatrix),
        sepals: ring(spec.sepals.count, sepalSpread, inner * 0.7, { offset: 0.5, height: -0.002 }).map(ringMatrix),
      };
      cache.set(openness, r);
    }
    return r;
  };

  const ring32 = (o: number) => ringsFor(Math.round(o * 32) / 32); // growing flowers: a few cached ring layouts
  for (const f of layout.flowers) {
    const m = placementMatrix(f);
    const r = layout.growing ? ring32(f.openness) : ringsFor(f.openness); // finished plant: exact, as designed
    const w = f.wither ?? 0;
    const c = f.tint ?? 0;
    add("heads", m, f.position, w, 1, c);
    add("receptacles", m.clone().multiply(receptacle), f.position, w, 1, c);
    if (layout.growing) {
      // Every petal on its own (Codrops "Still", Tian: per part, not per vertex): it opens a little earlier or later,
      // and wilts on its own day — spreading outward and shrinking as it drops — so a flower never moves in unison.
      const seed = f.seed ?? 0;
      const drop = 1 - (f.petals ?? 1);
      const blow = f.blow ?? 0;
      r.petals.forEach((_, i) => {
        const h = hash01(seed, 10 + i), h2 = hash01(seed, 40 + i), h3 = hash01(seed, 70 + i);
        const di = THREE.MathUtils.clamp((drop - h2 * 0.45) / 0.55, 0, 1);
        if (di >= 0.99) return; // fallen
        const oi = THREE.MathUtils.clamp(f.openness + (h - 0.5) * 0.25 * Math.min(1, f.openness * 4), 0, 1.08);
        const p = ring32(Math.min(1.35, oi + di * 0.45)).petals[i];
        const k = 1 - di;
        let pm = m.clone().multiply(p).multiply(new THREE.Matrix4().makeScale(k, k, k));
        const ti = THREE.MathUtils.clamp((blow - h3 * 0.5) / 0.5, 0, 1); // this petal's flight, 0 → 1
        if (ti > 0) {
          if (ti >= 0.99) return; // gone
          pm = flyPetal(pm, ti, flyFar, h3, h);
        }
        add("petals", pm, f.position, Math.max(w, di * 0.8), 1, c + (h2 - 0.5) * 0.05, ti > 0 ? 1 + 0.06 * Math.sin(ti * 20 + h * 6) : oi);
      });
    } else {
      for (const p of r.petals) add("petals", m.clone().multiply(p), f.position, w);
    }
    for (const s of r.sepals) add("sepals", m.clone().multiply(s), f.position, w * 0.6, 1, c);
  }

  // Bud sepals hug the bud: a nearly upright ring.
  const hug = ring(spec.sepals.count, 18, 0.002).map(ringMatrix);
  for (const b of layout.buds) {
    const m = placementMatrix(b);
    add("buds", m, b.position, b.wither, 1, b.tint);
    for (const s of hug) add("sepals", m.clone().multiply(s), b.position, b.wither, 1, b.tint);
  }

  for (const l of layout.leaves) add("leaves", placementMatrix(l), l.position, l.wither, l.unfold, l.tint);
  for (const f of layout.fruits) add("fruits", placementMatrix(f), f.position, f.wither, 1, f.tint);
  for (const c of layout.cotyledons) add("cotyledons", placementMatrix(c), c.position, c.wither, c.unfold);
  for (const s of layout.seeds) add("seeds", placementMatrix(s), s.position, 0);
  return out;
}
