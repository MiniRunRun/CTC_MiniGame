// Builds the flower center 花心 from its form (plant/centerForm.ts; research in docs/CENTER_RESEARCH.md): a body
// (receptacle), filaments placed by an arrangement, each running along its own path as a thin tube with a tip on the
// end, and the pistil in the middle. Each filament is different (its own seed: length, lean, angle), so even a
// regular ring looks grown. Everything is written straight into one geometry per color (body, filaments, tips,
// pistil), so hundreds of filaments are still one draw call each and rebuild in a few ms.
// Every vertex carries aAlong (0 at the base of its filament → 1 at its tip; the body 0, tips 1), so Mix "along"
// can give the tips a material of their own (glass droplets on matte stalks) and the shader can grow and sway each
// filament, and aFil (the filament's seed, 0 – 1).
import * as THREE from "three";
import type { CenterSpec } from "./spec";
import type { ClassId } from "./taxonomy";
import { centerFormOf, type CenterForm, type CenterTip, type FilamentPath } from "./centerForm";

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ≈137.5°, the sunflower spiral angle
const UP = new THREE.Vector3(0, 1, 0);

export interface CenterPart {
  geometry: THREE.BufferGeometry;
  color: string;
}

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex);
  return "#" + (amount < 0 ? c.multiplyScalar(1 + amount) : c.lerp(new THREE.Color("#ffffff"), amount)).getHexString();
}
const hash = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233 + 0.5) * 43758.5453;
  return x - Math.floor(x);
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------------------------------------------------------
// Tip shapes: lathe profiles along +Y from the filament's end (0) outward, in units of the tip size. [radius, y].
function profile(tip: CenterTip): [number, number][] {
  const out: [number, number][] = [];
  const n = 10;
  const add = (len: number, r: (h: number) => number) => { for (let i = 0; i <= n; i++) out.push([Math.max(0, r(i / n)), (i / n) * len]); };
  switch (tip) {
    case "bead": add(2, (h) => Math.sqrt(1 - (2 * h - 1) ** 2)); break;
    case "oval": case "bilobed": add(3.2, (h) => Math.sqrt(1 - (2 * h - 1) ** 2) * 0.85); break;
    case "disc": add(0.7, (h) => Math.sqrt(1 - (2 * h - 1) ** 2) * 1.5); break;
    // narrow where it hangs, a round drop at the end
    case "droplet": add(2.6, (h) => Math.pow(Math.sin(Math.PI * Math.min(1, h * 1.02)), 0.6) * (0.25 + 0.75 * h) * 1.05); break;
    // a long neck swelling slowly to the bulb
    case "teardrop": add(4.2, (h) => Math.pow(Math.sin(Math.PI * Math.min(1, h * 1.02)), 0.55) * Math.pow(h, 1.1) * 1.25); break;
    case "capsule": add(4, (h) => Math.sqrt(Math.max(0, 1 - (Math.max(Math.abs(2 * h - 1) - 0.55, 0) / 0.45) ** 2)) * 0.7); break;
    case "needle": add(5, (h) => 0.45 * Math.pow(1 - h, 1.1)); break;
    case "bud": add(3.4, (h) => Math.pow(Math.sin(Math.PI * h), 0.8) * (1 - 0.35 * h)); break;
    case "bell": {
      // hollow: out along the outside to the open mouth, back in along the inside
      const o: [number, number][] = [[0.15, 0], [0.45, 0.5], [0.75, 1.3], [1.15, 2.2], [1.3, 2.45]];
      out.push(...o, [1.18, 2.42], [0.66, 1.4], [0.36, 0.6], [0.05, 0.2]);
      break;
    }
    default: break;
  }
  return out;
}
const TIPS = new Map<string, THREE.BufferGeometry>();
function tipGeometry(tip: CenterTip, fine: boolean): THREE.BufferGeometry | null {
  if (tip === "none") return null;
  const key = tip + (fine ? "+" : "");
  let g = TIPS.get(key);
  if (!g) {
    const pts = profile(tip).map(([r, y]) => new THREE.Vector2(r, y));
    g = new THREE.LatheGeometry(pts, fine ? 10 : 6);
    TIPS.set(key, g);
  }
  return g;
}
const tipLength = (tip: CenterTip) => { const p = profile(tip); return p.length ? Math.max(...p.map((x) => x[1])) : 0; };

// ---------------------------------------------------------------------------------------------------------------
/** Collects triangles with their attributes; one per color. */
class Mesh {
  pos: number[] = [];
  nor: number[] = [];
  al: number[] = [];
  fil: number[] = [];
  root: number[] = [];
  idx: number[] = [];
  /** Where the filament now being added stands (aRoot: it grows out from here and sways about it); null = each
   *  vertex is its own root, so it never moves (the body). */
  at: THREE.Vector3 | null = null;
  private v = new THREE.Vector3();
  private nm = new THREE.Matrix3();

  /** A template geometry placed by `m`, every vertex at `along` (or its own height along it when `along` < 0). */
  template(g: THREE.BufferGeometry, m: THREE.Matrix4, along: number, fil: number) {
    const p = g.attributes.position, n = g.attributes.normal;
    const base = this.pos.length / 3;
    this.nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(n, i).applyMatrix3(this.nm).normalize();
      this.nor.push(this.v.x, this.v.y, this.v.z);
      this.al.push(along);
      this.fil.push(fil);
      if (this.at) this.root.push(this.at.x, this.at.y, this.at.z);
      else this.root.push(this.pos[this.pos.length - 3], this.pos[this.pos.length - 2], this.pos[this.pos.length - 1]);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  /** A tube through `pts` (radius `rad[i]`, along `t[i]`), `sides` around, parallel-transported frames. Returns
   *  the frame normal at the end (for a tip lying across). */
  tube(pts: THREE.Vector3[], rad: number[], t: number[], sides: number, fil: number): THREE.Vector3 {
    const base = this.pos.length / 3;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), prevT = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      T.subVectors(b, a).normalize();
      if (i === 0) {
        N.set(0, 1, 0);
        if (Math.abs(T.dot(N)) > 0.9) N.set(1, 0, 0);
        N.sub(T.clone().multiplyScalar(N.dot(T))).normalize();
      } else {
        q.setFromUnitVectors(prevT, T);
        N.applyQuaternion(q);
      }
      prevT.copy(T);
      B.crossVectors(T, N);
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const nx = N.x * dx + B.x * dy, ny = N.y * dx + B.y * dy, nz = N.z * dx + B.z * dy;
        this.pos.push(pts[i].x + nx * rad[i], pts[i].y + ny * rad[i], pts[i].z + nz * rad[i]);
        this.nor.push(nx, ny, nz);
        this.al.push(t[i]);
        this.fil.push(fil);
        const r = this.at ?? pts[0];
        this.root.push(r.x, r.y, r.z);
      }
    }
    for (let i = 0; i < pts.length - 1; i++)
      for (let s = 0; s < sides; s++) {
        const a = base + i * sides + s, b = base + i * sides + ((s + 1) % sides);
        const c = a + sides, d = b + sides;
        this.idx.push(a, c, b, b, c, d);
      }
    return N.clone();
  }

  geometry(): THREE.BufferGeometry | null {
    if (this.idx.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("aAlong", new THREE.Float32BufferAttribute(this.al, 1));
    g.setAttribute("aFil", new THREE.Float32BufferAttribute(this.fil, 1));
    g.setAttribute("aRoot", new THREE.Float32BufferAttribute(this.root, 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}

const dirOf = (theta: number, phi: number, out = new THREE.Vector3()) => out.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));

/** Offsets of a filament's direction at t (0 base → 1 tip): pitch away from upright, and turn about the center. */
function bend(path: FilamentPath, f: CenterForm, t: number, phi0: number, s: number): [number, number] {
  const c = f.curl;
  let dp = 0, dt = f.twist * 1.4 * t;
  switch (path) {
    case "curved": dp = c * 1.0 * t; break;
    case "recurved": dp = c * Math.PI * 0.9 * t * t; break;
    case "hooked": dp = c * Math.PI * 0.95 * smooth(0.62, 1, t); break;
    case "drooping": dp = (Math.PI * 0.97 - phi0) * Math.min(1, c * 1.15) * smooth(0.0, 0.8, t); break;
    case "twisted": dp = 0.3 * c * Math.sin(7 * t + s * 6); dt += (0.4 + f.twist) * 2.4 * t + 0.25 * Math.sin(10 * t + s * 9); break;
    case "coiled": dp = c * (0.5 * t + 10 * t * t * t); break;
    case "wispy": dp = c * 0.7 * t + 0.3 * Math.sin(5 * t + s * 12) * t; dt += 0.4 * Math.sin(4 * t + s * 7) * t; break;
    default: break;
  }
  return [dp, dt];
}

interface Seat { at: THREE.Vector3; theta: number; phi: number; len: number }

export function buildCenter(spec: CenterSpec, classId?: ClassId): CenterPart[] {
  const f = centerFormOf(spec, classId);
  const r = spec.size / 2;
  const Lb = Math.max(spec.height, spec.size * 0.5, 0.004);
  const L = Lb * f.length;
  const n = Math.min(500, Math.max(0, Math.round(f.count ?? spec.density)));
  const unit = Math.max(0.0005, r * 0.045); // filament radius at thickness 1
  const w = unit * f.thickness;
  const ts = unit * 1.3 * f.tipSize; // tip radius at tip size 1
  const body = new Mesh(), fil = new Mesh(), tips = new Mesh(), pistil = new Mesh();
  const I = new THREE.Matrix4();

  // ---- body: its geometry, and its surface (height at radius ρ) for seating filaments -------------------------
  let topY = 0; // height of the body's top in the middle (pistil base)
  let surface = (_rho: number) => 0;
  let radiusAt = (_y: number) => r * 0.3; // column-like bodies: radius at height y
  let bodyH = 0;
  const half = (rad: number, h: number, ws = 24, hs = 8) => new THREE.SphereGeometry(rad, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / rad, 1);
  switch (f.body) {
    case "none": {
      const h = r * 0.14;
      body.template(half(r * 0.35, h, 18, 6), I, 0, 0);
      topY = h; surface = (rho) => h * Math.sqrt(Math.max(0, 1 - (rho / (r * 0.35)) ** 2));
      break;
    }
    case "disc": {
      const h = Math.max(spec.height * 0.25, r * 0.12);
      body.template(new THREE.CylinderGeometry(r, r * 0.92, h, 28).translate(0, h / 2, 0), I, 0, 0);
      topY = h; surface = () => h;
      break;
    }
    case "dome": {
      const h = Math.max(spec.type === "disc" ? spec.height : r * 0.55, 0.004);
      body.template(half(r, h, 32, 12), I, 0, 0);
      topY = h; surface = (rho) => h * Math.sqrt(Math.max(0, 1 - (rho / r) ** 2));
      break;
    }
    case "cone": case "spadix": case "column": case "tube": {
      const h = f.body === "column" ? Lb * 1.1 : f.body === "tube" ? Lb * 1.8 : Math.max(spec.height, 0.015);
      const rB = f.body === "tube" ? r * 0.14 : f.body === "column" ? r * 0.38 : r * 0.5;
      const rT = f.body === "tube" ? r * 0.1 : f.body === "column" ? r * 0.42 : r * 0.3;
      body.template(new THREE.CylinderGeometry(rT, rB, h, 20).translate(0, h / 2, 0), I, 0, 0);
      body.template(half(rT, rT * (f.body === "column" ? 0.5 : 1), 16, 6).translate(0, h, 0), I, 0, 0);
      topY = h + rT * 0.5; bodyH = h;
      radiusAt = (y) => THREE.MathUtils.lerp(rB, rT, y / h);
      surface = () => h;
      break;
    }
    case "cup": {
      const h = Math.max(spec.height * 0.6, r * 0.5);
      const pts = [[r * 0.2, 0], [r * 0.55, h * 0.12], [r * 0.85, h * 0.55], [r, h], [r * 0.93, h * 1.01], [r * 0.8, h * 0.6], [r * 0.52, h * 0.2], [0.0001, h * 0.12]]
        .map(([x, y]) => new THREE.Vector2(x, y));
      body.template(new THREE.LatheGeometry(pts, 28), I, 0, 0);
      topY = h * 0.12; surface = () => h * 0.12;
      break;
    }
  }

  // ---- seats: where each filament starts and which way --------------------------------------------------------
  const seats: Seat[] = [];
  const P = Math.PI / 2;
  const seat = (rho: number, theta: number, phi: number, len = 1, y?: number) =>
    seats.push({ at: new THREE.Vector3(rho * Math.cos(theta), y ?? surface(rho), rho * Math.sin(theta)), theta, phi, len });
  const rr = f.body === "none" ? r * 0.3 : f.body === "cup" ? r * 0.5 : r * 0.85;
  switch (f.arrangement) {
    case "ring":
      for (let i = 0; i < n; i++) seat(rr * (f.body === "none" ? 0.8 : 1), (i / n) * Math.PI * 2, f.spread * P, i % 3 === 2 && n === 6 ? 0.8 : 1);
      break;
    case "concentric": {
      const layers = Math.max(1, f.layers);
      let k0 = 0;
      const weights = Array.from({ length: layers }, (_, k) => k + 1);
      const sum = weights.reduce((a, b) => a + b, 0);
      for (let k = 0; k < layers; k++) {
        const m = k === layers - 1 ? n - k0 : Math.round((n * weights[k]) / sum);
        const u = (k + 1) / layers;
        for (let i = 0; i < m; i++) seat(rr * (0.3 + 0.7 * u), (i / m) * Math.PI * 2 + k * 0.7, f.spread * P * (0.45 + 0.55 * u), 0.65 + 0.35 * u);
        k0 += m;
      }
      break;
    }
    case "phyllotaxis":
      for (let i = 0; i < n; i++) {
        const u = Math.sqrt((i + 0.5) / n);
        const rho = r * 0.95 * u;
        // lean with the dome's slope, plus the spread
        const slope = f.body === "dome" ? Math.asin(Math.min(1, u)) * 0.9 : 0;
        seat(rho, i * GOLDEN_ANGLE, Math.min(P * 1.1, slope + f.spread * P * u), 1);
      }
      break;
    case "sphere": case "dome": case "pendant":
      for (let i = 0; i < n; i++) {
        // spread evenly: over the whole sphere, or the upper half (dome, pendant)
        const yy = f.arrangement === "sphere" ? 1 - (2 * (i + 0.5)) / n : 1 - ((i + 0.5) / n) * 0.95;
        const phi = Math.acos(Math.max(-1, Math.min(1, yy)));
        const theta = i * GOLDEN_ANGLE;
        const rho = (f.body === "dome" ? r : r * 0.2) * Math.sin(phi);
        const h = f.body === "dome" ? topY * Math.cos(Math.min(phi, P)) : topY + r * 0.1;
        seat(rho, theta, f.arrangement === "sphere" ? phi : Math.min(P * 1.05, phi * (0.6 + 0.8 * f.spread)), 1, h);
      }
      break;
    case "helical":
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const h = bodyH > 0 ? bodyH * (f.body === "tube" ? 0.55 + 0.45 * t : t) : topY;
        const theta = i * GOLDEN_ANGLE + f.twist * t * Math.PI * 4;
        const rho = bodyH > 0 ? radiusAt(h) : rr;
        seat(rho, theta, f.spread * P, 1, h);
      }
      break;
    case "unilateral":
      for (let i = 0; i < n; i++) {
        const theta = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.9;
        seat(r * 0.15, theta, f.spread * P, i % 2 ? 0.85 : 1);
      }
      break;
    case "clusters": {
      const m = Math.max(3, Math.round(Math.sqrt(n) / 2));
      for (let i = 0; i < n; i++) {
        const c = i % m;
        const tc = (c / m) * Math.PI * 2 + hash(c, 3) * 0.6;
        const theta = tc + (hash(i, 4) - 0.5) * 0.9;
        const rho = rr * (0.25 + 0.75 * Math.sqrt(hash(i, 5)));
        seat(rho, theta, f.spread * P * (0.5 + 0.8 * rho / rr) + (hash(c, 6) - 0.5) * 0.4, 0.8 + 0.4 * hash(c, 7));
      }
      break;
    }
    case "fountain": {
      // tiers up a central stalk: each tier a ring rising and arching out, the higher ones shorter
      const layers = Math.max(1, f.layers);
      const stalkTop = L * 0.55;
      fil.at = new THREE.Vector3();
      fil.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, stalkTop, 0)], [w * 2.2, w * 1.6], [0, 0.4], 6, 0);
      let k0 = 0;
      for (let k = 0; k < layers; k++) {
        const m = k === layers - 1 ? n - k0 : Math.round(n / layers);
        const u = layers === 1 ? 0 : k / (layers - 1);
        for (let i = 0; i < m; i++) seat(w * 2, (i / m) * Math.PI * 2 + k * 1.1, f.spread * P * (1 - 0.35 * u), 1 - 0.35 * u, stalkTop * (0.35 + 0.65 * u));
        k0 += m;
      }
      break;
    }
  }

  // ---- filaments ---------------------------------------------------------------------------------------------
  const segs = f.filament === "straight" ? 2 : f.filament === "coiled" ? 16 : 10;
  const sides = n > 200 ? 4 : n > 40 ? 5 : 7;
  const tipG = tipGeometry(f.tip, n <= 60);
  const tipLen = tipLength(f.tip);
  const dir = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), sc = new THREE.Vector3();
  seats.forEach((st, i) => {
    const s = hash(i, 1);
    fil.at = tips.at = st.at; // the filament, its tip and its trail grow out from its seat
    const irr = f.irregular;
    const len = L * st.len * (1 + irr * (hash(i, 2) - 0.5) * 0.8);
    const theta0 = st.theta + irr * (hash(i, 3) - 0.5) * Math.min(1.2, (Math.PI * 2) / Math.max(n, 3)) * 0.9;
    const phi0 = Math.max(0, st.phi + irr * (hash(i, 4) - 0.5) * 0.45);
    const pts: THREE.Vector3[] = [st.at.clone()];
    const rad: number[] = [w];
    const tt: number[] = [0];
    const p = st.at.clone();
    for (let k = 1; k <= segs; k++) {
      const t = (k - 0.5) / segs;
      const [dp, dt] = bend(f.filament, f, t, phi0, s);
      dirOf(theta0 + dt, phi0 + dp, dir);
      p.addScaledVector(dir, len / segs);
      pts.push(p.clone());
      const tk = k / segs;
      rad.push(w * (f.filament === "wispy" ? 1 - 0.75 * tk : 1 - 0.3 * tk));
      tt.push(tk * 0.95);
    }
    const endN = fil.tube(pts, rad, tt, sides, s);
    if (tipG) {
      const end = pts[pts.length - 1];
      const T = end.clone().sub(pts[pts.length - 2]).normalize();
      const k = ts * (0.85 + 0.3 * hash(i, 6));
      const place = (axis: THREE.Vector3, center: boolean) => {
        q.setFromUnitVectors(UP, axis);
        const at = center ? end.clone().addScaledVector(axis, -tipLen * k * 0.5) : end;
        m.compose(at, q, sc.set(k, k, k));
        tips.template(tipG, m, 1, s);
      };
      if (f.tip === "bilobed") {
        for (const a of [-0.55, 0.55]) place(T.clone().applyAxisAngle(endN, a), false);
      } else place(f.tipAcross ? endN.clone().normalize() : T, !!f.tipAcross);
      // a hair-thin thread hanging on from the tip, swaying a little as it falls
      if (f.trail) {
        const from = f.tipAcross ? end.clone() : end.clone().addScaledVector(T, tipLen * k * 0.97);
        const tl = Lb * f.trail * (0.7 + 0.6 * hash(i, 8));
        const tp = [from.clone()], tr = [w * 0.35], tq = [1];
        const pp = from.clone();
        for (let j = 1; j <= 8; j++) {
          const t = j / 8;
          dir.set(0.12 * Math.sin(t * 5 + s * 9) + T.x * (1 - t) * 0.3, -1, 0.12 * Math.cos(t * 4 + s * 7) + T.z * (1 - t) * 0.3).normalize();
          pp.addScaledVector(dir, tl / 8);
          tp.push(pp.clone()); tr.push(w * 0.35 * (1 - 0.6 * t)); tq.push(1);
        }
        fil.tube(tp, tr, tq, 4, s);
        // a tiny bead at its end, as in the reference
        m.compose(pp, q.identity(), sc.setScalar(w * 0.9));
        tips.template(tipGeometry("bead", false)!, m, 1, s);
      }
    }
  });

  // ---- pistil ------------------------------------------------------------------------------------------------
  if (f.pistil !== "none") {
    const Lp = Lb * f.pistilLength;
    const wp = w * 1.8;
    const top = new THREE.Vector3(0, topY + Lp, 0);
    const base = new THREE.Vector3(0, topY * 0.6, 0);
    pistil.at = base;
    const stalk = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, ta: number, tb: number, sd: number) => pistil.tube([a, a.clone().lerp(b, 0.5), b], [ra, (ra + rb) / 2, rb], [ta, (ta + tb) / 2, tb], 6, sd);
    const ball = tipGeometry("bead", true)!;
    const knob = (at: THREE.Vector3, k: number, axis = UP) => { q.setFromUnitVectors(UP, axis); m.compose(at.clone().addScaledVector(axis, -k), q, sc.set(k, k, k)); pistil.template(ball, m, 1, 0.5); };
    if (f.pistil === "bead") {
      stalk(base, top, wp, wp * 0.8, 0, 0.9, 0.5);
      knob(top, wp * 2.2);
    } else if (f.pistil === "lobed" || f.pistil === "split") {
      const forkAt = f.pistil === "split" ? 0.72 : 0.94;
      const fork = base.clone().lerp(top, forkAt);
      stalk(base, fork, wp, wp * 0.85, 0, forkAt * 0.9, 0.5);
      const lobeLen = Lp * (f.pistil === "split" ? 0.32 : 0.12);
      for (let j = 0; j < f.lobes; j++) {
        const th = (j / f.lobes) * Math.PI * 2;
        const pts = [fork.clone()];
        const pp = fork.clone();
        for (let k = 1; k <= 5; k++) {
          const t = k / 5;
          dirOf(th, (f.pistil === "split" ? 0.45 : 1.0) + t * (f.pistil === "split" ? 0.35 : 0.9), dir);
          pp.addScaledVector(dir, lobeLen / 5);
          pts.push(pp.clone());
        }
        pistil.tube(pts, pts.map((_, k) => wp * (f.pistil === "split" ? 0.7 : 0.9) * (1 - 0.5 * k / 5)), pts.map((_, k) => 0.9 + 0.1 * k / 5), 5, 0.5);
        if (f.pistil === "split") knob(pp, wp * 1.4, dir.clone());
      }
    } else if (f.pistil === "plumose") {
      // two feathery stigmas (grasses): branches with fine hairs both sides
      const fork = base.clone().lerp(top, 0.45);
      stalk(base, fork, wp, wp * 0.8, 0, 0.45, 0.5);
      for (const side of [-1, 1]) {
        const end = fork.clone().add(new THREE.Vector3(side * Lp * 0.25, Lp * 0.55, 0));
        stalk(fork, end, wp * 0.6, wp * 0.35, 0.45, 1, 0.5);
        for (let h = 0; h < 14; h++) {
          const t = 0.15 + 0.85 * (h / 13);
          const at = fork.clone().lerp(end, t);
          const out = new THREE.Vector3(side * 0.3, 0.2, (h % 2 ? 1 : -1)).normalize().multiplyScalar(Lp * 0.13 * (1 - 0.5 * t));
          pistil.tube([at, at.clone().add(out)], [wp * 0.22, wp * 0.08], [0.6 + 0.4 * t, 1], 3, 0.5);
        }
      }
    }
  }

  const parts: CenterPart[] = [];
  const add = (mesh: Mesh, color: string) => { const g = mesh.geometry(); if (g) parts.push({ geometry: g, color }); };
  add(body, shade(spec.color, -0.45));
  add(fil, shade(spec.color, 0.65));
  add(tips, spec.color);
  add(pistil, "#9cc46a");
  return parts;
}
