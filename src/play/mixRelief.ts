// Raised and pressed in at once (owner, 2026-12-13: "a mix of both, like in the js I gave you"): the "mixed" mode of the
// owner's RELIEF tool (relief-core.js) at the size of type and buttons. Every island of a shape (a letter, a leaf) is
// raised or pressed, more or less deep, and a slow wave runs through it and turns parts of it over; its edge is a slope;
// three lamps light it. The result is a transparent picture: shade and light only, to lie on anything.
// Only for Gallery → Plants (owner, 2026-12-13): the white shape (PlantGallery.tsx), and the words and buttons there under
// the mouse's light (hoverGlow.ts). The living plants get the same look from a shader (PlantStage.tsx).
import { reliefNow } from "./motion";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function hash(x: number) { x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); return ((x ^ (x >>> 16)) >>> 0) / 4294967295; }
function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y); let u = x - ix, v = y - iy;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const h = (a: number, b: number) => hash(seed + Math.imul(a, 374761393) + Math.imul(b, 668265263));
  return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v;
}

export interface MixOptions {
  px: number; // canvas pixels per css px
  bevel: number; // css px: how wide the slope at an edge is
  depth: number; // css px from the paper to the top or the floor
  wave: number; // css px: size of the wave that turns parts over
  paper?: number; // 0 – 1: how white the shape itself becomes
  seed?: number;
  middle?: [number, number, number]; // css px from the edge where it starts to get brighter and where it is brightest; how much, 0 – 1
  rim?: boolean; // only a ridge or a groove along the edge; the middle stays flat and clean
}
const SHADE = [92, 110, 156], ELEV = (36 * Math.PI) / 180, SPREAD = 0.3, GLOSS = 18;

/** Turns what is drawn on `c` (its alpha is the shape) into its relief, on the same canvas. */
export function mixRelief(c: HTMLCanvasElement, o: MixOptions) {
  const w = c.width, h = c.height, n = w * h, g = c.getContext("2d", { willReadFrequently: true })!;
  if (!n) return;
  const set = reliefNow(), im = g.getImageData(0, 0, w, h), d = im.data, seed = o.seed ?? 2481;
  // islands: which are up, which are down, and how much
  const ids = new Int32Array(n), queue = new Int32Array(n), force: number[] = [0];
  for (let i = 0; i < n; i++) {
    if (ids[i] || d[i * 4 + 3] < 48) continue;
    const id = force.length;
    let head = 0, tail = 1;
    queue[0] = i; ids[i] = id;
    while (head < tail) {
      const j = queue[head++], x = j % w;
      for (const z of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w < n ? j + w : -1]) if (z >= 0 && !ids[z] && d[z * 4 + 3] >= 48) { ids[z] = id; queue[tail++] = z; }
    }
    force.push((hash(seed + id * 17173) < 0.5 ? 1 : -1) * (1 - 0.4 * hash(seed + id * 90107 + 31)));
  }
  // how far in from the edge
  const dist = new Float32Array(n), field = new Float32Array(n), D = Math.SQRT2;
  for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; dist[i] = a >= 0.5 ? (a < 1 ? a : 1e6) : 0; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = dist[i]; if (!v) continue; if (x) v = Math.min(v, dist[i - 1] + 1); if (y) { v = Math.min(v, dist[i - w] + 1); if (x) v = Math.min(v, dist[i - w - 1] + D); if (x < w - 1) v = Math.min(v, dist[i - w + 1] + D); } dist[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = dist[i]; if (!v) continue; if (x < w - 1) v = Math.min(v, dist[i + 1] + 1); if (y < h - 1) { v = Math.min(v, dist[i + w] + 1); if (x) v = Math.min(v, dist[i + w - 1] + D); if (x < w - 1) v = Math.min(v, dist[i + w + 1] + D); } dist[i] = v; }
  const slope = Math.max(1, o.bevel * o.px), wave = o.wave * o.px;
  for (let i = 0; i < n; i++) {
    if (!dist[i]) continue;
    const x = i % w, y = (i / w) | 0, t = clamp(dist[i] / slope, 0, 1);
    const v = 0.75 * noise(x / wave, y / wave, seed + 19) + 0.25 * noise((x / wave) * 2.7, (y / wave) * 2.7, seed + 41);
    const amp = (force[ids[i]] || 1) * clamp(1 - 4.2 * Math.max(0, 0.56 - v), -1, 1); // low parts of the wave turn it over
    field[i] = amp * (o.rim ? Math.sin(Math.PI * clamp(dist[i] / (2 * slope), 0, 1)) ** 2 : t * t * (3 - 2 * t));
  }
  // softened a little
  const r = Math.max(1, Math.round(slope * 0.16)), b = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; const row = y * w; for (let k = -r; k <= r; k++) s += field[row + clamp(k, 0, w - 1)]; for (let x = 0; x < w; x++) { b[row + x] = s / (2 * r + 1); s += field[row + Math.min(w - 1, x + r + 1)] - field[row + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let k = -r; k <= r; k++) s += b[clamp(k, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { field[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  // light
  const angle = (set.reliefAngle * Math.PI) / 180, lamps = [0, 1, -1].map((k) => {
    let x = Math.cos(angle) * Math.cos(ELEV) - k * Math.sin(angle) * SPREAD, y = Math.sin(angle) * Math.cos(ELEV) + k * Math.cos(angle) * SPREAD, z = Math.sin(ELEV);
    const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
    const hl = Math.hypot(x, y, z + 1);
    return [x, y, z, x / hl, y / hl, (z + 1) / hl, ((z + 1) / hl) ** GLOSS, k ? 0.25 : 0.5];
  });
  const high = o.depth * o.px * 0.5, paper = (o.paper ?? 0) * 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i * 4, a = d[j + 3] / 255;
    const dx = (field[x < w - 1 ? i + 1 : i] - field[x ? i - 1 : i]) * high, dy = (field[y < h - 1 ? i + w : i] - field[y ? i - w : i]) * high;
    const nz = 1 / Math.hypot(1, dx, dy), nx = -dx * nz, ny = -dy * nz;
    let s = Math.min(0, field[i]) * 26; // less light on a floor
    for (const l of lamps) s += l[7] * ((Math.max(0, nx * l[0] + ny * l[1] + nz * l[2]) - l[2]) * 190 + (Math.max(0, nx * l[3] + ny * l[4] + nz * l[5]) ** GLOSS - l[6]) * 50);
    if (o.middle) { // no light on the outermost line, or it reads as a white border
      const out = clamp(dist[i] / (4 * o.px), 0, 1), m = clamp((dist[i] / o.px - o.middle[0]) / (o.middle[1] - o.middle[0]), 0, 1);
      s = s * (s > 0 ? out : 1) + m * m * (3 - 2 * m) * o.middle[2] * 85 * a;
    }
    const white = paper * a, dark = clamp(-s * 1.5, 0, 225) * Math.min(1, a * 1.2), light = clamp(s * 3, 0, 255) * a;
    // white paper, then shade or light on it
    const over = s < 0 ? dark : light, out = over + white * (1 - over / 255), k = out ? over / out : 0;
    for (let q = 0; q < 3; q++) d[j + q] = 255 + ((s < 0 ? SHADE[q] : 255) - 255) * k;
    d[j + 3] = out;
  }
  g.putImageData(im, 0, 0);
}
