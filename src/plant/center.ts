// Builds the flower center 花心 from its form (plant/centerForm.ts; research in docs/CENTER_RESEARCH.md): a body
// (receptacle), filaments placed by an arrangement, each running along its own path as a thin tube with a tip on the
// end, and the pistil in the middle. Each filament is different (its own seed: length, lean, angle), so even a
// regular ring looks grown. Everything is written straight into one geometry per color (body, filaments, tips,
// pistil), so hundreds of filaments are still one draw call each and rebuild in a few ms.
// Every vertex carries aAlong (0 at the base of its filament → 1 at its tip; the body 0, tips 1), so Mix "along"
// can give the tips a material of their own (glass droplets on matte stalks) and the shader can grow and sway each
// filament, and aRoot (where its filament stands; w = the filament's seed, 0 – 1).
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
function profile(tip: CenterTip, n = 10): [number, number][] {
  const out: [number, number][] = [];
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
    // two swellings, a small one then a big one (a gourd)
    case "gourd": {
      const bump = (h: number, a: number, b: number) => Math.sqrt(Math.max(0, 1 - ((2 * (h - a)) / (b - a) - 1) ** 2));
      add(4, (h) => Math.max(0.62 * bump(h, 0, 0.45), bump(h, 0.36, 1)));
      break;
    }
    // a thin neck and a big round bladder
    case "bladder": add(4.2, (h) => Math.max(h < 0.28 ? 0.22 : 0, 1.7 * Math.sqrt(Math.max(0, 1 - (((h - 0.18) / 0.82) * 2 - 1) ** 2)))); break;
    // beads along the filament end in a bead
    case "beaded": add(2, (h) => Math.sqrt(1 - (2 * h - 1) ** 2)); break;
    case "umbrella": {
      // a short stalk opening into a cap that turns down at the rim
      out.push([0.2, 0], [0.2, 0.55], [0.35, 0.82], [0.25, 0.9], [1.2, 0.86], [1.75, 0.66], [1.95, 0.72], [1.55, 1.02], [0.85, 1.22], [0.0001, 1.28]);
      break;
    }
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
/** A tip's mesh at a detail level: 0 coarsest (hundreds of tiny tips) – 3 finest (a few big ones). One tip is
 *  copied onto every filament, so its triangle count is multiplied by hundreds and then by every flower: a daisy disc
 *  of 364 florets went from 43 680 tip triangles to 11 648 at level 0 (2026-12-12, "it is laggy"). */
function tipGeometry(tip: CenterTip, detail: number | boolean): THREE.BufferGeometry | null {
  if (tip === "none") return null;
  const d = typeof detail === "boolean" ? (detail ? 3 : 1) : detail;
  const key = tip + ":" + d;
  let g = TIPS.get(key);
  if (!g) {
    const [rings, sides] = [[4, 4], [6, 5], [8, 7], [10, 10]][d];
    const pts = profile(tip, rings).map(([r, y]) => new THREE.Vector2(r, y));
    g = new THREE.LatheGeometry(pts, sides);
    TIPS.set(key, g);
  }
  return g;
}
/** Detail for a center with n filaments (more, smaller tips → coarser). */
const tipDetail = (n: number) => (n <= 12 ? 3 : n <= 40 ? 2 : n <= 120 ? 1 : 0);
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
  /** Tips only: the point the tip now being added swells from (aTip.xyz, w = 2; it swells last as the flower
   *  opens, centerGrow.ts). */
  tipAt: THREE.Vector3 | null = null;
  tip: number[] = [];
  private tipUsed = false;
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
      if (this.at) this.root.push(this.at.x, this.at.y, this.at.z, fil);
      else this.root.push(this.pos[this.pos.length - 3], this.pos[this.pos.length - 2], this.pos[this.pos.length - 1], fil);
      if (this.tipAt) { this.tip.push(this.tipAt.x, this.tipAt.y, this.tipAt.z, 2); this.tipUsed = true; }
      else this.tip.push(0, 0, 0, 1);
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
        this.root.push(r.x, r.y, r.z, fil);
        this.tip.push(0, 0, 0, 1);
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
    // aRoot.w = the filament's seed (packed: some Stylings already use most of WebGL's 16 attribute slots)
    g.setAttribute("aRoot", new THREE.Float32BufferAttribute(this.root, 4));
    if (this.tipUsed) g.setAttribute("aTip", new THREE.Float32BufferAttribute(this.tip, 4));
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
    case "feathered": dp = c * 0.6 * t; break;
    // a little crooked between forks (antler, coral)
    case "branched": dp = c * 0.5 * t + 0.25 * f.irregular * Math.sin(9 * t + s * 11); dt += 0.3 * f.irregular * Math.sin(7 * t + s * 5); break;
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
    case "pod": {
      // lotus: a cone widening to a flat top with the seeds set in it
      const h = Math.max(spec.height * 0.8, r * 0.6);
      body.template(new THREE.CylinderGeometry(r, r * 0.5, h, 28).translate(0, h / 2, 0), I, 0, 0);
      const seed = tipGeometry("bead", true)!;
      const m0 = new THREE.Matrix4(), k = r * 0.085;
      for (let i = 0; i < 13; i++) {
        const u = Math.sqrt((i + 0.5) / 13), th = i * GOLDEN_ANGLE;
        m0.compose(new THREE.Vector3(r * 0.74 * u * Math.cos(th), h - k * 1.4, r * 0.74 * u * Math.sin(th)), new THREE.Quaternion(), new THREE.Vector3(k, k, k));
        body.template(seed, m0, 0, 0);
      }
      topY = h; surface = () => h;
      break;
    }
    case "funnel": {
      // a thin flaring trumpet, the filaments rising from deep inside
      const h = Math.max(Lb * 0.9, r * 0.8);
      const pts = [[r * 0.12, 0], [r * 0.25, h * 0.35], [r * 0.6, h * 0.75], [r * 1.05, h], [r * 0.98, h * 1.01], [r * 0.55, h * 0.77], [r * 0.2, h * 0.38], [0.0001, h * 0.05]]
        .map(([x, y]) => new THREE.Vector2(x, y));
      body.template(new THREE.LatheGeometry(pts, 32), I, 0, 0);
      topY = h * 0.05; surface = () => h * 0.05;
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

  // ---- nectary: bumps, pits, a ring or grains on the body ------------------------------------------------------
  if (f.nectary && f.nectary !== "none") {
    const rN = f.body === "none" ? r * 0.3 : f.body === "cup" || f.body === "funnel" ? r * 0.4 : r * 0.6;
    const bead = tipGeometry("bead", 0)!;
    const m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const nk = Math.max(w, r * 0.025);
    if (f.nectary === "ring") {
      m0.compose(new THREE.Vector3(0, surface(rN) + nk * 0.5, 0), flat, new THREE.Vector3(1, 1, 1));
      body.template(new THREE.TorusGeometry(rN, nk * 1.3, 6, 36), m0, 0, 0);
    } else {
      const count = f.nectary === "grains" ? 60 : 10;
      for (let i = 0; i < count; i++) {
        const u = f.nectary === "grains" ? Math.sqrt((i + 0.5) / count) * 1.2 : 1;
        const th = f.nectary === "grains" ? i * GOLDEN_ANGLE : (i / count) * Math.PI * 2 + 0.3;
        const at = new THREE.Vector3(rN * u * Math.cos(th), surface(rN * u), rN * u * Math.sin(th));
        if (f.nectary === "pits") {
          m0.compose(at.setY(at.y + nk * 0.2), flat, new THREE.Vector3(1, 1, 1));
          body.template(new THREE.TorusGeometry(nk * 1.4, nk * 0.45, 5, 12), m0, 0, 0);
        } else {
          const k = f.nectary === "grains" ? nk * 0.6 : nk * 1.5;
          m0.compose(at.setY(at.y - k * 0.6), q0, new THREE.Vector3(k, k * 0.8, k));
          body.template(bead, m0, 0, 0);
        }
      }
    }
  }

  // ---- seats: where each filament starts and which way --------------------------------------------------------
  const seats: Seat[] = [];
  const P = Math.PI / 2;
  const seat = (rho: number, theta: number, phi: number, len = 1, y?: number) =>
    seats.push({ at: new THREE.Vector3(rho * Math.cos(theta), y ?? surface(rho), rho * Math.sin(theta)), theta, phi, len });
  /** A seat at (x, z) leaning toward `theta` (not necessarily away from the middle). */
  const seatAt = (x: number, z: number, theta: number, phi: number, len = 1) =>
    seats.push({ at: new THREE.Vector3(x, surface(Math.hypot(x, z)), z), theta, phi, len });
  const rr = f.body === "none" ? r * 0.3 : f.body === "cup" || f.body === "funnel" ? r * 0.5 : r * 0.85;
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
    case "fan":
      // a flat fan in one plane, the middle upright and the edges leaning out
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
        seat(r * 0.12, u < 0 ? Math.PI : 0, Math.abs(u) * Math.max(0.15, f.spread) * P * 1.15, 1 - 0.18 * Math.abs(u));
      }
      break;
    case "eccentric": {
      // a ring off the middle, leaning away from its own center
      const ox = rr * 0.45, rc = rr * 0.5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        seatAt(ox + rc * Math.cos(a), rc * Math.sin(a), a, f.spread * P * (0.7 + 0.3 * Math.cos(a)), 0.8 + 0.25 * Math.cos(a));
      }
      break;
    }
    case "tiered": {
      // rings at different heights, up the body or a stalk of their own; the higher ones shorter and more upright
      const layers = Math.max(2, f.layers);
      const rise = L * 0.45;
      if (bodyH <= 0) {
        fil.at = new THREE.Vector3();
        fil.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, topY + rise, 0)], [w * 2, w * 1.5], [0, 0.4], 6, 0);
      }
      let k0 = 0;
      for (let k = 0; k < layers; k++) {
        const m = k === layers - 1 ? n - k0 : Math.round(n / layers);
        const u = k / (layers - 1);
        const y = bodyH > 0 ? bodyH * (0.2 + 0.8 * u) : topY + rise * u;
        const rho = bodyH > 0 ? radiusAt(y) : k === 0 ? rr : w * 2;
        for (let i = 0; i < m; i++) seat(rho, (i / m) * Math.PI * 2 + k * 0.6, f.spread * P * (1 - 0.25 * u), 1 - 0.3 * u, y);
        k0 += m;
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
  const tipG = tipGeometry(f.tip, tipDetail(n));
  const tipLen = tipLength(f.tip);
  const bead = tipGeometry("bead", Math.max(0, tipDetail(n) - 1))!;
  // forks: how often (fewer when there are many filaments, so the count of tubes stays sane) and how many ways
  const levels = Math.min(Math.max(0, Math.round(f.branching ?? (f.filament === "branched" ? 2 : 0))), n > 120 ? 1 : n > 40 ? 2 : 3);
  const forks = Math.max(2, Math.min(5, Math.round(f.forks ?? 2)));
  const dir = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), sc = new THREE.Vector3();
  const ends: { at: THREE.Vector3; root: THREE.Vector3 }[] = []; // each filament's first tip (for the web)

  /** The tip (and its trail) on the end of a filament through `pts`. */
  const placeTip = (pts: THREE.Vector3[], endN: THREE.Vector3, i: number, s: number, scale: number) => {
    if (!tipG) return;
    const end = pts[pts.length - 1];
    const T = end.clone().sub(pts[pts.length - 2]).normalize();
    const k = ts * (0.85 + 0.3 * hash(i, 6)) * scale;
    const place = (g: THREE.BufferGeometry, axis: THREE.Vector3, at: THREE.Vector3, kk: number, center: boolean, len: number) => {
      q.setFromUnitVectors(UP, axis);
      tips.tipAt = at;
      m.compose(center ? at.clone().addScaledVector(axis, -len * kk * 0.5) : at, q, sc.set(kk, kk, kk));
      tips.template(g, m, 1, s);
    };
    if (f.tip === "bilobed") {
      for (const a of [-0.55, 0.55]) place(tipG, T.clone().applyAxisAngle(endN, a), end, k, false, tipLen);
    } else if (f.tip === "beaded") {
      // smaller beads strung along the filament, a full one at its end
      for (let j = 2; j < pts.length - 1; j += 2) {
        const a = pts[j].clone().sub(pts[j - 1]).normalize();
        place(bead, a, pts[j], k * 0.6, true, 2);
      }
      place(tipG, T, end, k, true, tipLen);
    } else place(tipG, f.tipAcross ? endN.clone().normalize() : T, end, k, !!f.tipAcross, tipLen);
    // a hair-thin thread hanging on from the tip, swaying a little as it falls
    if (f.trail) {
      const from = f.tipAcross || f.tip === "beaded" ? end.clone() : end.clone().addScaledVector(T, tipLen * k * 0.97);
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
      tips.tipAt = pp;
      m.compose(pp, q.identity(), sc.setScalar(w * 0.9));
      tips.template(bead, m, 1, s); // a tiny bead at its end
    }
    tips.tipAt = null;
  };

  /** One filament (or one branch of it) from `start`: runs its path, then forks or ends in a tip. */
  const grow = (start: THREE.Vector3, theta0: number, phi0: number, len: number, w0: number, t0: number, level: number, i: number, s: number, first: boolean) => {
    const forking = level < levels;
    const share = forking ? 0.5 : 1; // part of the length before the fork
    const nSeg = Math.max(2, Math.round(segs * (forking ? 0.6 : level > 0 ? 0.7 : 1)));
    const tEnd = forking ? t0 + (0.95 - t0) * 0.5 : 0.95;
    const pts: THREE.Vector3[] = [start.clone()];
    const rad: number[] = [w0];
    const tt: number[] = [t0];
    const p = start.clone();
    for (let k = 1; k <= nSeg; k++) {
      const t = (k - 0.5) / nSeg;
      const [dp, dt] = bend(f.filament, f, level === 0 ? t * share : t, phi0, s);
      dirOf(theta0 + dt, phi0 + dp, dir);
      p.addScaledVector(dir, (len * share) / nSeg);
      pts.push(p.clone());
      const tk = k / nSeg;
      rad.push(w0 * (f.filament === "wispy" ? 1 - 0.75 * tk : forking ? 1 - 0.2 * tk : 1 - 0.3 * tk));
      tt.push(t0 + (tEnd - t0) * tk);
    }
    const endN = fil.tube(pts, rad, tt, sides, s);
    // feathered: fine hairs both sides along it (a plumose stigma, a feather)
    if (f.filament === "feathered") {
      const T = new THREE.Vector3(), side = new THREE.Vector3();
      for (let k = 1; k < pts.length; k++) {
        T.subVectors(pts[k], pts[k - 1]).normalize();
        side.crossVectors(T, UP);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        const tk = k / (pts.length - 1);
        const hl = len * 0.3 * (1 - 0.55 * tk);
        for (const sg of [-1, 1]) {
          const out = side.clone().multiplyScalar(sg * 0.85).addScaledVector(T, 0.55).normalize();
          const a = pts[k], b = a.clone().addScaledVector(out, hl), mid = a.clone().lerp(b, 0.5).addScaledVector(UP, -hl * 0.12);
          fil.tube([a, mid, b], [w0 * 0.55, w0 * 0.35, w0 * 0.12], [tt[k], tt[k] + 0.02, tt[k] + 0.04], 3, s);
        }
      }
    }
    if (forking) {
      // children turn away from the end's direction, evenly round it (bifurcated, trifurcated … stellate)
      const end = pts[pts.length - 1];
      const T = end.clone().sub(pts[pts.length - 2]).normalize();
      const N1 = endN.clone().normalize(), B = new THREE.Vector3().crossVectors(T, N1);
      for (let c = 0; c < forks; c++) {
        const a = (c / forks) * Math.PI * 2 + s * 6 + level * 0.9;
        const open = 0.5 + 0.35 * f.irregular * (hash(i * 7 + c, 9 + level) - 0.5) * 2;
        const perp = N1.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        const d = T.clone().multiplyScalar(Math.cos(open)).addScaledVector(perp, Math.sin(open)).normalize();
        const cl = len * 0.62 * (1 + f.irregular * (hash(i * 11 + c, 12 + level) - 0.5) * 0.6);
        grow(end, Math.atan2(d.z, d.x), Math.acos(Math.max(-1, Math.min(1, d.y))), cl, w0 * 0.7, tEnd, level + 1, i * 7 + c + 1, s + c * 0.137, first && c === 0);
      }
    } else {
      placeTip(pts, endN, i, s, level > 0 ? 0.8 : 1);
      if (first) ends.push({ at: pts[pts.length - 1].clone(), root: fil.at!.clone() });
    }
  };

  seats.forEach((st, i) => {
    const s = hash(i, 1);
    fil.at = tips.at = st.at; // the filament, its branches, tips and trail grow out from its seat
    const irr = f.irregular;
    const len = L * st.len * (1 + irr * (hash(i, 2) - 0.5) * 0.8);
    const theta0 = st.theta + irr * (hash(i, 3) - 0.5) * Math.min(1.2, (Math.PI * 2) / Math.max(n, 3)) * 0.9;
    const phi0 = Math.max(0, st.phi + irr * (hash(i, 4) - 0.5) * 0.45);
    grow(st.at, theta0, phi0, len, w, 0, 0, i, s, true);
  });

  // web: each tip joined to the next by a sagging thread
  if (f.web && ends.length > 2) {
    for (let j = 0; j < ends.length; j++) {
      const a = ends[j].at, b = ends[(j + 1) % ends.length].at;
      const dist = a.distanceTo(b);
      if (dist > L * 1.6 || dist < 1e-5) continue;
      fil.at = ends[j].root;
      const tp: THREE.Vector3[] = [], tr: number[] = [], tq: number[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        tp.push(a.clone().lerp(b, t).addScaledVector(UP, -dist * 0.22 * Math.sin(Math.PI * t)));
        tr.push(w * 0.3); tq.push(1);
      }
      fil.tube(tp, tr, tq, 3, hash(j, 13));
    }
  }

  // ---- corona: a ring of its own just inside the petals --------------------------------------------------------
  const cor = new Mesh();
  if (f.corona && f.corona !== "none") {
    const rc = f.body === "none" ? Math.max(r * 0.6, rr * 1.6) : r * 1.05;
    const yc = f.body === "dome" || f.body === "disc" || f.body === "pod" ? surface(Math.min(rc, r * 0.98)) * 0.5 : topY * 0.4;
    const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    if (f.corona === "ring") {
      m.compose(new THREE.Vector3(0, yc, 0), flat, sc.set(1, 1, 1));
      cor.template(new THREE.TorusGeometry(rc, Math.max(w * 2.4, r * 0.05), 8, 40), m, 0, 0);
    } else if (f.corona === "crown") {
      // pointed teeth round a ring, leaning out
      const teeth = 24, th = Lb * 0.45;
      const cone = new THREE.ConeGeometry(Math.max(w * 2.2, r * 0.045), th, 5).translate(0, th / 2, 0);
      for (let k = 0; k < teeth; k++) {
        const a = (k / teeth) * Math.PI * 2;
        const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -0.45);
        m.compose(new THREE.Vector3(rc * Math.cos(a), yc, rc * Math.sin(a)), lean, sc.set(1, 1 + 0.25 * hash(k, 14), 1));
        cor.template(cone, m, 0, 0);
      }
    } else if (f.corona === "cup") {
      const h = Lb * 0.55;
      const pts = [[rc * 0.62, 0], [rc * 0.8, h * 0.5], [rc * 1.05, h], [rc * 1.0, h * 1.02], [rc * 0.74, h * 0.52], [rc * 0.58, h * 0.04]].map(([x, y]) => new THREE.Vector2(x, y));
      m.compose(new THREE.Vector3(0, yc, 0), q.identity(), sc.set(1, 1, 1));
      cor.template(new THREE.LatheGeometry(pts, 36), m, 0, 0);
    } else {
      // threads (passionflower): two rings of fine radiating filaments, the outer long and wavy, the inner short
      for (const [ring, count, tl, ph] of [[1, 72, L * 0.9, 1.25], [0.82, 48, L * 0.35, 0.7]] as const) {
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + ring;
          const at = new THREE.Vector3(rc * ring * Math.cos(a), yc, rc * ring * Math.sin(a));
          cor.at = at;
          const pts = [at.clone()], rad = [w * 0.5], tt = [0];
          const pp = at.clone(), sd = hash(k, 15 + ring);
          for (let j = 1; j <= 6; j++) {
            const t = j / 6;
            dirOf(a + 0.08 * Math.sin(t * 8 + sd * 9), ph + 0.25 * Math.sin(t * 6 + sd * 7) * (ring === 1 ? 1 : 0.3), dir);
            pp.addScaledVector(dir, (tl * (0.85 + 0.3 * sd)) / 6);
            pts.push(pp.clone()); rad.push(w * 0.5 * (1 - 0.6 * t)); tt.push(t * 0.95);
          }
          cor.tube(pts, rad, tt, 3, sd);
        }
      }
      cor.at = null;
    }
  }

  // ---- pistil: one or more styles (straight or twisting round each other), each with its stigma; the ovary ------
  const Lp = Lb * f.pistilLength;
  const wp = w * 1.8;
  const base = new THREE.Vector3(0, topY * 0.6, 0);
  if (f.pistil !== "none") {
    pistil.at = base;
    const ns = Math.max(1, Math.min(5, Math.round(f.styles ?? 1)));
    const tw = f.styleTwist ?? 0;
    const ball = tipGeometry("bead", true)!;
    const knob = (at: THREE.Vector3, k: number, axis = UP) => { q.setFromUnitVectors(UP, axis); m.compose(at.clone().addScaledVector(axis, -k), q, sc.set(k, k, k)); pistil.template(ball, m, 1, 0.5); };
    for (let si = 0; si < ns; si++) {
      const a0 = (si / ns) * Math.PI * 2;
      const lean = ns === 1 ? 0 : 0.2;
      const wobble = ns === 1 ? wp * 3 * tw : wp * 1.5 * tw;
      // the style's path at t (0 base → 1 top): leaning out, twisting round the middle
      const at = (t: number) => {
        const a = a0 + tw * Math.PI * 2 * t;
        const out = lean * Lp * t + wobble * Math.sin(Math.PI * t) + (ns > 1 ? wp * 1.5 : 0);
        return new THREE.Vector3(Math.cos(a) * out, base.y + (topY + Lp - base.y) * t * (1 - 0.1 * lean), Math.sin(a) * out);
      };
      const path = (t0: number, t1: number) => Array.from({ length: 7 }, (_, k) => at(t0 + ((t1 - t0) * k) / 6));
      const style = (t0: number, t1: number, r0: number, r1: number) => {
        const pts = path(t0, t1);
        pistil.tube(pts, pts.map((_, k) => r0 + ((r1 - r0) * k) / 6), pts.map((_, k) => 0.9 * (t0 + ((t1 - t0) * k) / 6)), 6, 0.5);
      };
      const wps = ns > 1 ? wp * 0.75 : wp;
      if (f.pistil === "bead") {
        style(0, 1, wps, wps * 0.8);
        const tg = at(1).sub(at(0.95)).normalize();
        knob(at(1), wps * 2.2, tg);
      } else if (f.pistil === "lobed" || f.pistil === "split") {
        const forkAt = f.pistil === "split" ? 0.72 : 0.94;
        style(0, forkAt, wps, wps * 0.85);
        const fork = at(forkAt);
        const lobeLen = Lp * (f.pistil === "split" ? 0.32 : 0.12);
        for (let jl = 0; jl < f.lobes; jl++) {
          const th = (jl / f.lobes) * Math.PI * 2 + a0;
          const pts = [fork.clone()];
          const pp = fork.clone();
          for (let k = 1; k <= 5; k++) {
            const t = k / 5;
            dirOf(th, (f.pistil === "split" ? 0.45 : 1.0) + t * (f.pistil === "split" ? 0.35 : 0.9), dir);
            pp.addScaledVector(dir, lobeLen / 5);
            pts.push(pp.clone());
          }
          pistil.tube(pts, pts.map((_, k) => wps * (f.pistil === "split" ? 0.7 : 0.9) * (1 - 0.5 * k / 5)), pts.map((_, k) => 0.9 + 0.1 * k / 5), 5, 0.5);
          if (f.pistil === "split") knob(pp, wps * 1.4, dir.clone());
        }
      } else if (f.pistil === "plumose") {
        // two feathery stigmas (grasses): branches with fine hairs both sides
        style(0, 0.45, wps, wps * 0.8);
        const fork = at(0.45);
        for (const sd of [-1, 1]) {
          const side = new THREE.Vector3(Math.cos(a0 + Math.PI / 2), 0, Math.sin(a0 + Math.PI / 2)).multiplyScalar(sd);
          const end = fork.clone().addScaledVector(side, Lp * 0.25).add(new THREE.Vector3(0, Lp * 0.55, 0));
          pistil.tube([fork, fork.clone().lerp(end, 0.5), end], [wps * 0.6, wps * 0.47, wps * 0.35], [0.45, 0.72, 1], 6, 0.5);
          for (let h = 0; h < 14; h++) {
            const t = 0.15 + 0.85 * (h / 13);
            const p0 = fork.clone().lerp(end, t);
            const out = side.clone().multiplyScalar(0.3).add(new THREE.Vector3(0, 0.2, 0)).addScaledVector(new THREE.Vector3(-side.z, 0, side.x), h % 2 ? 1 : -1).normalize().multiplyScalar(Lp * 0.13 * (1 - 0.5 * t));
            pistil.tube([p0, p0.clone().add(out)], [wps * 0.22, wps * 0.08], [0.6 + 0.4 * t, 1], 3, 0.5);
          }
        }
      }
    }
  }
  if (f.ovary && f.ovary !== "none") {
    // the ovary stays put at the foot of the style (its own root)
    pistil.at = null;
    const ball = tipGeometry("bead", true)!;
    const k = Math.max(wp * 3.2, r * 0.12);
    if (f.ovary === "lobed") {
      const lobes = Math.max(3, f.lobes);
      for (let jl = 0; jl < lobes; jl++) {
        const a = (jl / lobes) * Math.PI * 2;
        m.compose(new THREE.Vector3(Math.cos(a) * k * 0.55, topY - k * 0.2, Math.sin(a) * k * 0.55), q.identity(), sc.set(k * 0.6, k * 0.75, k * 0.6));
        pistil.template(ball, m, 0.3, 0.5);
      }
    } else {
      const sy = f.ovary === "swollen" ? 1.5 : 1;
      m.compose(new THREE.Vector3(0, topY - k * sy * 0.35, 0), q.identity(), sc.set(k, k * sy, k)); // sitting on the body
      pistil.template(ball, m, 0.3, 0.5);
    }
  }

  const parts: CenterPart[] = [];
  const add = (mesh: Mesh, color: string) => { const g = mesh.geometry(); if (g) parts.push({ geometry: g, color }); };
  add(body, shade(spec.color, -0.45));
  add(fil, shade(spec.color, 0.65));
  add(cor, shade(spec.color, 0.3));
  add(tips, spec.color);
  // the tips' own surface (scene/centerGrow.ts applyTipLook)
  const tg = parts[parts.length - 1];
  if (tg && f.tipLook && f.tipLook !== "same" && tg.color === spec.color) tg.geometry.userData.tipLook = f.tipLook;
  add(pistil, "#9cc46a");
  return parts;
}
