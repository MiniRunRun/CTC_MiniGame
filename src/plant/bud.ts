// Bud geometry 花苞 (owner, 2026-12-12; forms and Auto in budForm.ts). One mesh per plant, base at the origin,
// growing +Y, made of the parts a real bud has:
//   pedicel 花梗 (a short stub below the origin) · receptacle 花托 (the swelling it sits on) · folded petals (the
//   body: a parametric surface whose outline is the form's, cut by the petals' seams and folded the family's way)
//   · sepals 萼片 that follow the body's own outline (laid on its surface, tips leaning out by Sepal Spread, so they
//   neither float nor pass through it) · bracts / scales for the armoured forms (artichoke, protea) · a cap for the
//   operculum (eucalyptus) · one rolled sheet for the sheath (calla).
// Folding (aestivation) on the body, from the petal seams round the bud (n = petal count):
//   valvate      grooves where the petals meet edge to edge, a midrib ridge on each (lily, balloon flower)
//   imbricate    each petal overlaps the next: a step at every seam (rose, peony)
//   contorted    the same steps, wound into a spiral (morning glory)
//   plicate      sharp pleats, two per petal (datura), contortiplicate = pleats wound into a spiral
//   involute     one sheet rolled round itself (calla)
// The bud is plain: green at the base, the petal colour only where the tips show — the flower's Styling and Care
// look appear on the petals as they open. Per-bud size, lean, turn and nod come from each bud's seed (assemble.ts).
import * as THREE from "three";
import type { CenterSpec, PetalSpec, SepalSpec } from "./spec";
import type { ClassId } from "./taxonomy";
import { budSpecOf, type BudSpec } from "./budForm";
import { profileAt } from "./profile";
import { sepalWidth } from "./sepal";

const TAU = Math.PI * 2;
const GOLD = Math.PI * (3 - Math.sqrt(5));
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fract = (x: number) => x - Math.floor(x);

/** Outline: radius at height v (0 base → 1 tip), relative to the widest radius. */
function outline(b: BudSpec, v: number, drawn: number[]): number {
  const s = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x)));
  switch (b.form) {
    case "orb": return Math.pow(s(v), 0.62) * (1 - 0.08 * sstep(0.75, 1, v));
    case "spindle": return Math.pow(s(Math.pow(v, 0.92)), 1.05);
    case "taper": return Math.pow(s(Math.pow(v, 0.6)), 0.95);
    case "spiral": return Math.pow(s(Math.pow(v, 0.72)), 1.25);
    case "pleated": return (0.32 + 0.68 * sstep(0.02, 0.62, v)) * Math.pow(1 - sstep(0.62, 1, v), 0.75) * Math.pow(sstep(0, 0.08, v), 0.4);
    case "balloon": return Math.pow(s(v), 0.42);
    case "scaled": return Math.pow(s(Math.pow(v, 0.85)), 0.6);
    case "droplet": return (0.2 + 0.8 * sstep(0.1, 0.68, v)) * Math.pow(1 - sstep(0.7, 1, v), 0.62) * Math.pow(sstep(0, 0.06, v), 0.4);
    case "capped": {
      if (v < 0.56) return 0.5 + 0.5 * Math.pow(sstep(0, 0.56, v), 0.7) - 0.07 * Math.exp(-Math.pow((v - 0.53) / 0.018, 2));
      const c = (v - 0.56) / 0.44;
      return (1.04 - 0.04 * sstep(0, 0.12, c)) * Math.pow(Math.max(0, Math.cos(c * Math.PI / 2)), 0.75 + 0.5 * c);
    }
    case "sheath": return Math.pow(s(Math.pow(v, 0.7)), 1.1);
    case "crown": return Math.pow(s(Math.pow(v, 0.8)), 0.65);
    case "drawn": return b.ratio * profileAt(drawn, v);
  }
}

interface Shape { R: number; H: number; y0: number; spec: BudSpec; drawn: number[]; seed: number }

/** The body's surface radius at (v, θ): outline × the folding round the seams × ribs and fine surface. */
function bodyRadius(S: Shape, v: number, th: number): { r: number; crease: number } {
  const b = S.spec;
  // the petals rise out of the receptacle, not from a point: the base keeps its width until it meets it
  const base = S.R * Math.max(outline(b, v, S.drawn), (b.form === "sheath" ? 0.18 : 0.3) * Math.pow(1 - sstep(0, 0.2, v), 1.5));
  if (b.form === "capped") {
    const rib = v < 0.55 ? 1 + b.ribbing * 0.03 * Math.cos(th * 4 * b.lobes) * sstep(0.1, 0.4, v) : 1;
    return { r: base * rib, crease: v < 0.56 && v > 0.5 ? 0.6 : 1 };
  }
  const env = sstep(0.04, 0.32, v) * (1 - 0.35 * sstep(0.9, 1, v));
  const n = b.lobes;
  const wind = b.twist * Math.PI * 0.9 * Math.pow(v, 1.4); // seams wind round toward the tip
  const ph = ((th - wind) * n) / TAU;
  const fr = fract(ph);
  const mid = Math.sin(Math.PI * fr); // 0 on a seam, 1 mid-petal
  let m = 1 + b.inflation * 0.11 * (Math.pow(mid, 0.6) - 0.55) * env;
  let crease = 1;
  switch (b.aestivation) {
    case "valvate": {
      const g = Math.pow(1 - mid, 5);
      m *= 1 - b.fold * 0.13 * g * env;
      m *= 1 + b.fold * 0.03 * Math.pow(mid, 10) * env;
      crease = 1 - 0.5 * g * b.fold;
      break;
    }
    case "imbricate":
    case "contorted": {
      // the edge of each petal lies over the next: a ledge at the seam, smoothed just enough not to tear
      const lap = fr < 0.92 ? fr / 0.92 : 1 - (fr - 0.92) / 0.08;
      m *= 1 + b.fold * 0.09 * (lap - 0.5) * env;
      crease = 1 - 0.45 * b.fold * (fr > 0.92 ? 1 : Math.pow(1 - fr, 12));
      break;
    }
    case "plicate":
    case "contortiplicate": {
      const f2 = fract(ph * 2);
      const tri = Math.abs(f2 * 2 - 1); // 1 on a fold, 0 between
      m *= 1 + b.fold * 0.12 * (tri - 0.5) * env;
      crease = 1 - 0.45 * b.fold * Math.pow(1 - tri, 3);
      break;
    }
    default:
      break;
  }
  m *= 1 + b.ribbing * 0.022 * Math.cos((th - wind) * n * 4) * env;
  m *= 1 + b.surface * 0.03 * Math.sin(th * 7 + v * 13 + S.seed) * Math.sin(v * 23 - th * 3 + S.seed * 1.7) * env;
  return { r: base * m, crease };
}

/** The receptacle's radius at height y (it sits round the body's base). */
function receptacleRadius(S: Shape, y: number): number {
  const t = (y + 0.07 * S.H) / (0.19 * S.H);
  if (t <= 0 || t >= 1) return 0;
  return S.R * (S.spec.form === "sheath" ? 0.2 : 0.36) * Math.pow(Math.sin(Math.PI * t), 0.7);
}

class Mesh {
  pos: number[] = []; col: number[] = []; uv: number[] = []; idx: number[] = [];
  /** A grid of nu × nv quads; at(i, j) gives the vertex at column i (0 … nu), row j (0 … nv). Faces as LatheGeometry. */
  grid(nu: number, nv: number, at: (i: number, j: number) => { p: THREE.Vector3; c: THREE.Color }, flip = false) {
    const start = this.pos.length / 3;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const { p, c } = at(i, j);
        this.pos.push(p.x, p.y, p.z);
        this.col.push(c.r, c.g, c.b);
        this.uv.push(i / nu, j / nv);
      }
    const n = nv + 1;
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = start + i * n + j, b2 = a + n, c = b2 + 1, d = a + 1;
        if (flip) this.idx.push(a, d, b2, c, b2, d);
        else this.idx.push(a, b2, d, c, d, b2);
      }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

const P = (r: number, y: number, th: number) => new THREE.Vector3(r * Math.sin(th), y, r * Math.cos(th));

/** A closed bud for the plant: base at the origin, growing +Y (see the file's head). */
export function buildBudGeometry(sepals: SepalSpec, petals: PetalSpec, center: CenterSpec, classId?: ClassId): THREE.BufferGeometry {
  const b = budSpecOf(sepals, petals, center, classId);
  const d = Math.min(1, Math.max(0.15, sepals.detail ?? 1));
  const R = petals.size * 0.15 * b.size;
  const H = R * b.ratio * b.elongation;
  const S: Shape = { R, H, y0: 0, spec: b, drawn: sepals.drawnBud, seed: (petals.count * 7.13 + petals.size * 91.7 + b.lobes) % 6.28 };
  const green = new THREE.Color(sepals.color);
  const petal = new THREE.Color(petals.color);
  const dark = green.clone().multiplyScalar(0.7);
  const M = new Mesh();
  const c = new THREE.Color();
  const show = (v: number) => (b.show <= 0 ? 0 : sstep(1 - b.show - 0.12, 1 - b.show + 0.3, v));

  // pedicel and receptacle (one lathe)
  {
    const nu = Math.max(8, Math.round(16 * d)), nv = 10;
    const yBot = -0.22 * H, yTop = 0.1 * H;
    M.grid(nu, nv, (i, j) => {
      const y = yBot + (yTop - yBot) * (j / nv);
      const r = Math.max(R * 0.15 * (1 + 0.5 * sstep(-0.12 * H, 0, y)), receptacleRadius(S, y) * (j === nv ? 0 : 1));
      return { p: P(j === nv ? 0 : r, y, (i / nu) * TAU), c: c.copy(green).multiplyScalar(0.85) };
    });
  }

  if (b.form === "sheath") buildSheath(M, S, d, green, petal, show);
  else {
    // the folded petals
    const nu = b.lobes * Math.max(4, Math.round((b.aestivation === "plicate" || b.aestivation === "contortiplicate" ? 14 : 10) * d));
    const nv = Math.max(10, Math.round(40 * d));
    const capCol = green.clone().lerp(new THREE.Color("#d8d0a0"), 0.35);
    M.grid(nu, nv, (i, j) => {
      const v = j / nv, th = (i / nu) * TAU;
      const { r, crease } = bodyRadius(S, v, th);
      let p = P(r, v * H, th);
      // a nodding droplet's tip and every bud's slight lean (not on the axis: the asymmetry of a real bud)
      p.x += R * 0.06 * Math.sin(S.seed) * v * v;
      if (b.form === "capped") c.copy(v > 0.555 ? capCol : green);
      else c.copy(green).lerp(petal, show(v));
      c.multiplyScalar(0.72 + 0.28 * crease);
      if (j === nv) p = new THREE.Vector3(R * 0.06 * Math.sin(S.seed), H, 0);
      return { p, c };
    });
    if (b.form === "scaled") buildScales(M, S, d, green, petal);
    else if (b.form === "crown") buildBracts(M, S, d, green, petal);
    else if (sepals.count > 0 && b.sepalLength > 0.02) buildSepals(M, S, d, sepals, green, dark);
  }
  const g = M.geometry();
  g.userData.bud = b.form;
  return g;
}

/** A point just outside the body (or the receptacle, near the base) at (v, θ), lifted out by `off`. */
function onBody(S: Shape, v: number, th: number, off: number): THREE.Vector3 {
  const y = v * S.H;
  const r = Math.max(bodyRadius(S, Math.max(0, Math.min(1, v)), th).r, receptacleRadius(S, y));
  return P(r + off, y, th);
}

function buildSepals(M: Mesh, S: Shape, d: number, sp: SepalSpec, green: THREE.Color, dark: THREE.Color) {
  const b = S.spec, n = sp.count;
  let wmax = 1e-4;
  for (let k = 0; k <= 20; k++) wmax = Math.max(wmax, sepalWidth(sp.shape, k / 20, sp.drawnSepal));
  const nt = Math.max(5, Math.round(12 * d)), na = Math.max(3, Math.round(6 * d));
  const L = Math.min(1, b.sepalLength * (0.75 + 0.5 * b.wrap));
  const c = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const phi = (k / n) * TAU + 0.15 * Math.sin(k * 2.3 + S.seed);
    const len = L * (0.9 + 0.2 * Math.sin(k * 1.7 + S.seed * 2));
    const half = (Math.PI / n) * (0.5 + 0.8 * b.wrap);
    for (const side of [0, 1]) {
      M.grid(na, nt, (i, j) => {
        const t = j / nt, a = (i / na) * 2 - 1;
        const w = Math.max(0.02, sepalWidth(sp.shape, Math.min(0.999, t), sp.drawnSepal) / wmax);
        const th = phi + a * half * w;
        const lean = b.sepalSpread * (1 - 0.6 * b.wrap) * t * t * S.R * 0.9;
        const thick = side ? -0.012 * S.R * (1 - t) : 0;
        const p = onBody(S, len * t * 1.02, th, 0.03 * S.R + lean + thick - 0.015 * S.R * a * a);
        return { p, c: c.copy(dark).lerp(green, 0.4 + 0.6 * t) };
      }, side === 1);
    }
  }
}

/** Artichoke: overlapping round scales in a phyllotactic spiral over the whole bud. */
function buildScales(M: Mesh, S: Shape, d: number, green: THREE.Color, petal: THREE.Color) {
  const b = S.spec, c = new THREE.Color();
  const count = Math.round(16 + 34 * d * (0.5 + 0.5 * b.wrap));
  const tipCol = green.clone().lerp(petal, 0.35).multiplyScalar(0.8);
  for (let s = 0; s < count; s++) {
    const vc = 0.06 + 0.86 * Math.pow(s / count, 0.85);
    const thc = s * GOLD;
    const dv = 0.26 * (1 - 0.35 * vc), half = 0.62 * (1 - 0.3 * vc);
    for (const side of [0, 1])
      M.grid(4, 4, (i, j) => {
        const t = j / 4, a = (i / 4) * 2 - 1;
        const w = Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4)));
        const lift = (0.1 + 0.3 * b.sepalSpread) * t * t * S.R;
        const p = onBody(S, vc - dv * 0.55 + t * dv, thc + a * half * Math.max(0.05, w), 0.025 * S.R + lift - 0.025 * S.R * a * a - (side ? 0.01 * S.R : 0));
        return { p, c: c.copy(green).lerp(tipCol, t * t).multiplyScalar(0.85 + 0.15 * (1 - Math.abs(a))) };
      }, side === 1);
  }
}

/** Protea: rows of pointed bracts, the outer short and flaring, the inner long and meeting over the top. */
function buildBracts(M: Mesh, S: Shape, d: number, green: THREE.Color, petal: THREE.Color) {
  const b = S.spec, c = new THREE.Color();
  const rows = 3, nt = Math.max(5, Math.round(9 * d));
  const tip = green.clone().lerp(petal, 0.5);
  for (let r = rows - 1; r >= 0; r--) {
    // r = 0 the outermost row
    const m = b.lobes + 3 + r;
    const v0 = 0.02 + 0.08 * (rows - 1 - r), len = [0.45, 0.72, 1.02][r] * (0.7 + 0.3 * b.sepalLength);
    const flare = b.sepalSpread * [1.0, 0.5, 0.08][r];
    for (let k = 0; k < m; k++) {
      const phi = ((k + 0.5 * r) / m) * TAU + 0.1 * Math.sin(k * 3.1 + r);
      const half = (TAU / m) * 0.62;
      for (const side of [0, 1])
        M.grid(4, nt, (i, j) => {
          const t = j / nt, a = (i / 4) * 2 - 1;
          const w = Math.pow(1 - t, 0.85) * Math.pow(Math.min(1, t * 6 + 0.35), 0.5);
          const off = (0.03 + 0.03 * (rows - 1 - r)) * S.R + flare * t * t * S.R * 1.2 - 0.02 * S.R * a * a - (side ? 0.012 * S.R : 0);
          const p = onBody(S, v0 + len * t, phi + a * half * Math.max(0.03, w), off);
          return { p, c: c.copy(green).lerp(tip, t * (0.5 + 0.2 * r)).multiplyScalar(0.8 + 0.2 * (1 - Math.abs(a))) };
        }, side === 1);
    }
  }
}

/** Calla: one sheet rolled round itself, its free edge spiralling up to the pointed tip. */
function buildSheath(M: Mesh, S: Shape, d: number, green: THREE.Color, petal: THREE.Color, show: (v: number) => number) {
  const b = S.spec, c = new THREE.Color();
  const span = TAU * 1.3;
  const nu = Math.max(12, Math.round(40 * d)), nv = Math.max(10, Math.round(36 * d));
  const at = (a: number, v: number, inner: boolean) => {
    const lim = span * (1 - 0.55 * sstep(0.55, 1, v));
    const th = a * lim + b.twist * 1.4 * v * v;
    const k = 0.8 + 0.2 * (a * lim) / span;
    const r = S.R * outline(b, v, S.drawn) * k * (inner ? 0.95 : 1) * (1 + b.surface * 0.02 * Math.sin(v * 19 + th * 5));
    return P(r, v * S.H, th);
  };
  const col = (v: number, a: number) => c.copy(green).lerp(petal, show(v)).multiplyScalar(0.8 + 0.2 * a);
  M.grid(nu, nv, (i, j) => ({ p: at(i / nu, j / nv, false), c: col(j / nv, i / nu) }));
  M.grid(nu, nv, (i, j) => ({ p: at(i / nu, j / nv, true), c: col(j / nv, i / nu) }), true);
  // the free edge: outer to inner
  M.grid(1, nv, (i, j) => ({ p: at(1, j / nv, i === 1), c: col(j / nv, 1) }));
}
