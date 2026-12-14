// The white shape round the plants of Gallery → Plants: the outline of every plant, some way off, and where two come close
// they run together with a soft neck, like the panels and bubbles of Haze (owner, 2026-12-13).
// How: on a grid, how far each spot is from the nearest plant; grown by MARGIN + JOIN and shrunk by JOIN again, which fills
// the narrow places between two shapes with round necks and leaves the rest as it was. Then the edge is walked round.
// Across the gaps that stay open run threads, thick where they leave the shape and thin in the middle, as if something
// sticky had been pulled apart (owner, 2026-12-13: "more strands between the links, many and finer").

export const MARGIN = 48, JOIN = 17; // px: free room round a plant (at least 40 stay when it turns and sways; owner, 2026-12-13); how far apart two shapes still run together (about 2 ×)
const CELL = 4;

/** Squared distance to the nearest 0 of `f`, along one line (Felzenszwalb & Huttenlocher). */
function pass(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
}
/** Distance of every cell to the nearest one for which `is` holds, in cells. */
function distance(W: number, H: number, is: (i: number) => boolean) {
  const out = new Float32Array(W * H), n = Math.max(W, H), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let i = 0; i < out.length; i++) out[i] = is(i) ? 0 : 1e9;
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = out[y * W + x]; pass(f, H, d, v, z); for (let y = 0; y < H; y++) out[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = out[y * W + x]; pass(f, W, d, v, z); for (let x = 0; x < W; x++) out[y * W + x] = Math.sqrt(d[x]); }
  return out;
}

type P = [number, number];
const REACH = 210; // px: the widest gap a thread crosses
const rnd = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Threads from edge to edge through the free space. `into(x, y)`: how far inside the shape (px, below 0 outside). */
function threads(edges: P[][], into: (x: number, y: number) => number, sign: number): string {
  const found: { a: P; b: P; long: number; score: number; id: number }[] = [];
  let id = 0;
  for (const line of edges) for (let k = 0; k < line.length; k += 2) {
    const p = line[k], slope = (x: number, y: number): P => { const u = into(x + 4, y) - into(x - 4, y), v = into(x, y + 4) - into(x, y - 4), l = Math.hypot(u, v) || 1; return [u / l, v / l]; };
    const n = slope(p[0], p[1]);
    for (let turn = 0; turn < 2; turn++) {
      id++;
      const lean = (rnd(id, 3) - 0.5) * 1.1, c = Math.cos(lean), s = Math.sin(lean), d: P = [-(n[0] * c - n[1] * s), -(n[0] * s + n[1] * c)]; // out of the shape, a little to one side
      let t = 5;
      while (t < REACH && into(p[0] + d[0] * t, p[1] + d[1] * t) < 0) t += 3;
      if (t < 16 || t >= REACH) continue;
      const b: P = [p[0] + d[0] * t, p[1] + d[1] * t], m = slope(b[0], b[1]);
      if (m[0] * d[0] + m[1] * d[1] < 0.45) continue; // only grazes the other side
      found.push({ a: p, b, long: t, score: t * (0.5 + rnd(id, 7)), id });
    }
  }
  found.sort((x, y) => x.score - y.score); // short gaps first
  const kept: P[][] = [];
  let out = "";
  for (const { a, b, long, id } of found) {
    const across: P = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long], sag = long * (rnd(id, 11) - 0.5) * 0.22;
    const on = (t: number): P => { const h = 4 * t * (1 - t) * sag; return [a[0] + (b[0] - a[0]) * t + across[0] * h, a[1] + (b[1] - a[1]) * t + across[1] * h]; };
    const own = [0.08, 0.29, 0.5, 0.71, 0.92].map(on), room = 7 + 13 * rnd(id, 13) ** 1.5; // some stand close together, some apart
    if (kept.some((o) => o.some((u) => own.some((v) => Math.hypot(u[0] - v[0], u[1] - v[1]) < room)))) continue;
    kept.push(own);
    const thin = 0.9 + 0.8 * rnd(id, 17) ** 2 + (rnd(id, 19) > 0.88 ? 1.6 : 0), foot = Math.min(long * 0.16, 4 + 6 * rnd(id, 23)), lowest = 0.35 + 0.3 * rnd(id, 29); // half widths, px
    const left: P[] = [], right: P[] = [], n = Math.max(10, Math.round(long / 5)), over = 7 / long; // a little into the shape at both ends
    for (let k = 0; k <= n; k++) {
      const t = -over + (1 + 2 * over) * (k / n), q = Math.min(1, Math.max(0, t)), far = q < lowest ? 1 - q / lowest : (q - lowest) / (1 - lowest), w = thin + foot * far ** 5, c = on(q), e = (t - q) * long;
      const x = c[0] + ((b[0] - a[0]) / long) * e, y = c[1] + ((b[1] - a[1]) / long) * e;
      left.push([x + across[0] * w, y + across[1] * w]); right.push([x - across[0] * w, y - across[1] * w]);
    }
    const ring = [...left, ...right.reverse()];
    if (area(ring) * sign < 0) ring.reverse(); // filled the same way round as the shape
    out += `M${ring.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}Z`;
  }
  return out;
}
const area = (p: P[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);

/** `stamp(put)` marks what is there with put(x0, y0, x1, y1), px. Returns the outline as an SVG path (fill rule nonzero: the threads lie over its edge). */
export function outlinePath(width: number, height: number, stamp: (put: (x0: number, y0: number, x1: number, y1: number) => void) => void): string {
  const q = Math.max(CELL, Math.sqrt((width * height) / 160_000)), pad = Math.ceil((MARGIN + JOIN) / q) + 3;
  const W = Math.ceil(width / q) + 2 * pad, H = Math.ceil(height / q) + 2 * pad, there = new Uint8Array(W * H);
  const far = (MARGIN + JOIN) / q, near = JOIN / q;
  let any = false;
  stamp((x0, y0, x1, y1) => {
    const b = Math.min(H - 1, Math.round(y1 / q) + pad), r = Math.min(W - 1, Math.round(x1 / q) + pad);
    for (let y = Math.max(0, Math.round(y0 / q) + pad); y <= b; y++) for (let x = Math.max(0, Math.round(x0 / q) + pad); x <= r; x++) { there[y * W + x] = 1; any = true; }
  });
  if (!any) return "";
  const d1 = distance(W, H, (i) => there[i] === 1), d2 = distance(W, H, (i) => d1[i] >= far);
  let f = d2.map((v) => v - near);
  for (let k = 0; k < 3; k++) { // the grid's small steps go
    const g = f.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; g[i] = (f[i] * 4 + (f[i - 1] + f[i + 1] + f[i - W] + f[i + W]) * 2 + f[i - W - 1] + f[i - W + 1] + f[i + W - 1] + f[i + W + 1]) / 16; }
    f = g;
  }
  // the edge: in every square the line where f passes 0; an edge of the grid is named 2i (to the right) or 2i + 1 (down)
  const next = new Map<number, number>();
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, a = f[i] > 0, b = f[i + 1] > 0, c = f[i + W + 1] > 0, d = f[i + W] > 0;
    if (a === b && b === c && c === d) continue;
    const top = 2 * i, right = 2 * (i + 1) + 1, bottom = 2 * (i + W), left = 2 * i + 1;
    // inside on the right hand; corner pairs across from each other count as apart
    if (a && !d) next.set(left, !b ? top : !c ? right : bottom);
    if (b && !a) next.set(top, !c ? right : !d ? bottom : left);
    if (c && !b) next.set(right, !d ? bottom : !a ? left : top);
    if (d && !c) next.set(bottom, !a ? left : !b ? top : right);
  }
  const point = (e: number): [number, number] => {
    const i = e >> 1, j = e & 1 ? i + W : i + 1, t = f[i] / (f[i] - f[j]), x = i % W, y = Math.floor(i / W);
    return [(x + (e & 1 ? 0 : t) - pad) * q, (y + (e & 1 ? t : 0) - pad) * q];
  };
  let out = "", most = 0;
  const edges: P[][] = [];
  while (next.size) {
    const first = next.keys().next().value!, line: [number, number][] = [];
    for (let e: number | undefined = first; e !== undefined && next.has(e);) { line.push(point(e)); const to: number = next.get(e)!; next.delete(e); e = to; }
    if (line.length < 6) continue;
    const p = line.filter((_, k) => k % 2 === 0), mid = (k: number) => { const a = p[k % p.length], b = p[(k + 1) % p.length]; return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`; };
    out += `M${mid(p.length - 1)}`;
    p.forEach((a, k) => { out += `Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${mid(k)}`; });
    out += "Z";
    edges.push(p);
    const size = area(p);
    if (Math.abs(size) > Math.abs(most)) most = size;
  }
  const into = (x: number, y: number) => {
    const u = x / q + pad, v = y / q + pad, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return -99;
    const s = u - i, t = v - j, k = j * W + i;
    return q * ((f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[k + W] * (1 - s) + f[k + W + 1] * s) * t);
  };
  return out + threads(edges, into, Math.sign(most));
}
