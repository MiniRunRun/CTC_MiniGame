// The white shape round the plants of Gallery → Plants: the outline of every plant, some way off, and where two come close
// they run together with a soft neck, like the panels and bubbles of Haze (owner, 2026-12-13).
// How: on a grid, how far each spot is from the nearest plant; grown by MARGIN + JOIN and shrunk by JOIN again, which fills
// the narrow places between two shapes with round necks and leaves the rest as it was. Then the edge is walked round.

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
/** Distance of every cell to the nearest one for which `is` holds, in cells. `is` may give a squared head start instead: a
 *  spot that counts as that much farther away, so it reaches less far. */
function distance(W: number, H: number, is: (i: number) => boolean | number) {
  const out = new Float32Array(W * H), n = Math.max(W, H), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let i = 0; i < out.length; i++) { const v = is(i); out[i] = v === true ? 0 : v === false ? 1e9 : v; }
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = out[y * W + x]; pass(f, H, d, v, z); for (let y = 0; y < H; y++) out[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = out[y * W + x]; pass(f, W, d, v, z); for (let x = 0; x < W; x++) out[y * W + x] = Math.sqrt(d[x]); }
  return out;
}

/** `stamp(put)` marks what is there with put(x0, y0, x1, y1), px; `thick` 0 – 1: how much of its free room it has already
 *  (while it grows). Returns the outline as an SVG path. */
export function outlinePath(width: number, height: number, stamp: (put: (x0: number, y0: number, x1: number, y1: number, thick?: number) => void) => void): string {
  const q = Math.max(CELL, Math.sqrt((width * height) / 160_000)), pad = Math.ceil((MARGIN + JOIN) / q) + 3;
  const W = Math.ceil(width / q) + 2 * pad, H = Math.ceil(height / q) + 2 * pad, there = new Float32Array(W * H).fill(1e9);
  const far = (MARGIN + JOIN) / q, near = JOIN / q;
  let any = false;
  stamp((x0, y0, x1, y1, thick = 1) => {
    const start = far * far - (near + (far - near) * thick) ** 2; // at 0 it reaches only as far as the shrinking takes back
    const b = Math.min(H - 1, Math.round(y1 / q) + pad), r = Math.min(W - 1, Math.round(x1 / q) + pad);
    for (let y = Math.max(0, Math.round(y0 / q) + pad); y <= b; y++) for (let x = Math.max(0, Math.round(x0 / q) + pad); x <= r; x++) { const i = y * W + x; if (start < there[i]) there[i] = start; any = true; }
  });
  if (!any) return "";
  const d1 = distance(W, H, (i) => there[i]), d2 = distance(W, H, (i) => d1[i] >= far);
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
  let out = "";
  while (next.size) {
    const first = next.keys().next().value!, line: [number, number][] = [];
    for (let e: number | undefined = first; e !== undefined && next.has(e);) { line.push(point(e)); const to: number = next.get(e)!; next.delete(e); e = to; }
    if (line.length < 6) continue;
    const p = line.filter((_, k) => k % 2 === 0), mid = (k: number) => { const a = p[k % p.length], b = p[(k + 1) % p.length]; return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`; };
    out += `M${mid(p.length - 1)}`;
    p.forEach((a, k) => { out += `Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${mid(k)}`; });
    out += "Z";
  }
  return out;
}
