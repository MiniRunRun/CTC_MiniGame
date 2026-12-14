// The white shape round the plants of Gallery → Plants: the outline of every plant, some way off, and where two come close
// they run together with a soft neck, like the panels and bubbles of Haze (owner, 2026-12-13).
// How: on a grid, how far each spot is from the nearest plant; grown by MARGIN + JOIN and shrunk by JOIN again, which fills
// the narrow places between two shapes with round necks and leaves the rest as it was. Neighbours further apart are joined
// too, by necks of very different widths (`necks`; owner, 2026-12-14: no threads; all of them connected, the thickness of
// what sticks together more varied). Then the edge is walked round.

export const MARGIN = 48, JOIN = 9; // px: free room round a plant (at least 40 stay when it turns and sways; owner, 2026-12-13); how far apart two shapes still run together (about 2 ×)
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
const LEFT = 60_000, TO_FRAME = 150; // the number of the frame's left side among the plants; px a neck to the frame crosses
interface Neck { a: P; b: P; long: number }
const REACH = 330; // px of free space a neck crosses; further only where a plant would stand alone
const APART = 120; // px between two necks
const WIDEST = 27; // px, half the width of the broadest neck: more made large empty white patches (owner, 2026-12-14)
const rnd = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Where neighbours are joined, from plant to plant, in cells. `there`: number of the plant in each cell, 0 is free; `d1`: how far the nearest plant is. */
function necks(there: Uint16Array, d1: Float32Array, W: number, H: number, q: number): Neck[] {
  const rims = new Map<number, P[]>();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, n = there[i];
    if (!n || (there[i - 1] === n && there[i + 1] === n && there[i - W] === n && there[i + W] === n)) continue;
    const rim = rims.get(n);
    if (rim) rim.push([x, y]); else rims.set(n, [[x, y]]);
  }
  const all = [...rims].map(([n, rim]) => ({ n, rim: rim.filter((_, k) => k % Math.ceil(rim.length / 160) === 0) }));
  const found: (Neck & { m: number; n: number; nth: number })[] = [];
  all.forEach((A, i) => all.slice(i + 1).forEach((B) => {
    const frame = Math.max(A.n, B.n) > LEFT;
    if (Math.min(A.n, B.n) > LEFT) return;
    const ways = A.rim.map((a): Neck => {
      let b = B.rim[0], long = Infinity;
      for (const c of B.rim) { const l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < long) { long = l; b = c; } }
      return { a, b, long };
    }).sort((u, v) => u.long - v.long);
    const most = 1 + Math.floor(rnd(A.n, B.n) * 2.4), kept: Neck[] = []; // one to three
    for (const w of ways) {
      if (frame && w.long * q - 2 * MARGIN > TO_FRAME) break;
      if (kept.length === most) break;
      if (kept.some((k) => Math.min(Math.hypot(k.a[0] - w.a[0], k.a[1] - w.a[1]), Math.hypot(k.b[0] - w.b[0], k.b[1] - w.b[1])) * q < APART)) continue;
      // not past a third plant
      let free = true;
      for (let t = 0.1; t < 0.95 && free; t += 0.1) free = d1[Math.round(w.a[1] + (w.b[1] - w.a[1]) * t) * W + Math.round(w.a[0] + (w.b[0] - w.a[0]) * t)] > Math.min(t, 1 - t) * w.long * 0.75 - 2;
      if (!free) { if (!kept.length) break; continue; }
      found.push({ ...w, m: A.n, n: B.n, nth: kept.length });
      kept.push(w);
    }
  }));
  found.sort((u, v) => u.long - v.long);
  const group = new Map(all.map(({ n }) => [n, n])), root = (n: number): number => (group.get(n) === n ? n : root(group.get(n)!));
  const mids: P[] = [];
  return found.filter((w) => {
    const alone = root(w.m) !== root(w.n), mid: P = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
    // two necks side by side would run together into one white patch
    if (!alone && (w.long * q - 2 * MARGIN > REACH || mids.some((o) => Math.hypot(o[0] - mid[0], o[1] - mid[1]) * q < APART))) return false;
    mids.push(mid);
    group.set(root(w.m), root(w.n));
    return true;
  });
}
/** How far inside a neck each cell is (cells, below 0 outside): thin ones and broad ones, wider at their feet, a little bent. */
function neckField(list: Neck[], W: number, H: number, q: number): Float32Array {
  const out = new Float32Array(W * H).fill(-1e3), soft = 40 / q;
  list.forEach(({ a, b, long }, k) => {
    const gap = Math.max(0, long * q - 2 * MARGIN), size = (0.31 + k * 0.618034) % 1; // neighbours in the list differ most
    const half = (5 + (WIDEST - 5) * size ** 1.5) / q, foot = Math.min(16, gap * 0.16) / q, thinnest = 0.3 + 0.4 * rnd(k, 5), sag = long * (rnd(k, 11) - 0.5) * 0.24, n = Math.max(2, Math.ceil(long));
    for (let s = 0; s <= n; s++) {
      const t = s / n, bend = 4 * t * (1 - t) * sag, x = a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / long) * bend, y = a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / long) * bend;
      // along the part that can be seen, between the two shapes
      const u = gap ? Math.min(1, Math.max(0, (t * long * q - MARGIN) / gap)) : thinnest, far = u < thinnest ? 1 - u / thinnest : (u - thinnest) / (1 - thinnest), r = half + foot * far ** 2.5, to = r + soft;
      for (let v = Math.max(0, Math.ceil(y - to)); v <= Math.min(H - 1, y + to); v++) for (let h = Math.max(0, Math.ceil(x - to)); h <= Math.min(W - 1, x + to); h++) {
        const i = v * W + h, d = r - Math.hypot(h - x, v - y);
        if (d > out[i]) out[i] = d;
      }
    }
  });
  return out;
}

/** `stamp(put)` marks what is there with put(x0, y0, x1, y1, plant), px; plants are counted from 0.
 *  `side`: how far left and right of the sheet the screen's frame stands, px; the shapes near it are joined to it (owner, 2026-12-14:
 *  "the content must stick to the frame"). 0: no frame. Returns the outline as an SVG path. */
export function outlinePath(width: number, height: number, side: number, stamp: (put: (x0: number, y0: number, x1: number, y1: number, plant: number) => void) => void): string {
  const q = Math.max(CELL, Math.sqrt((width * height) / 160_000)), pad = Math.ceil((MARGIN + JOIN) / q) + 3;
  const wall = side ? side + 1 + MARGIN : 0, padX = pad + Math.ceil(side / q) + 2;
  const W = Math.ceil(width / q) + 2 * padX, H = Math.ceil(height / q) + 2 * pad, there = new Uint16Array(W * H);
  const far = (MARGIN + JOIN) / q, near = JOIN / q;
  let any = false;
  const put = (x0: number, y0: number, x1: number, y1: number, plant: number) => {
    const b = Math.min(H - 1, Math.round(y1 / q) + pad), r = Math.min(W - 1, Math.round(x1 / q) + padX);
    for (let y = Math.max(0, Math.round(y0 / q) + pad); y <= b; y++) for (let x = Math.max(0, Math.round(x0 / q) + padX); x <= r; x++) { there[y * W + x] = plant + 1; any = true; }
  };
  stamp(put);
  if (!any) return "";
  // the frame's two sides are neighbours like any other; their own edge is the frame's, so the shapes run into it with a round foot
  if (wall) { put(-wall, 0, -wall, height, LEFT); put(width + wall, 0, width + wall, height, LEFT + 1); }
  const d1 = distance(W, H, (i) => there[i] > 0), d2 = distance(W, H, (i) => d1[i] >= far);
  // the necks flow into the shapes: where both edges are close, a little is added
  const neck = neckField(necks(there, d1, W, H, q), W, H, q), melt = 26 / q;
  let f = d2.map((v, i) => { const a = v > 0 ? v - near : Math.max(-d1[i] + MARGIN / q, -1e3), b = neck[i], h = Math.max(0, melt - Math.abs(a - b)); return Math.max(a, b) + (h * h) / (4 * melt); });
  for (let k = 0; k < 3; k++) { // the grid's small steps go
    const g = f.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; g[i] = (f[i] * 4 + (f[i - 1] + f[i + 1] + f[i - W] + f[i + W]) * 2 + f[i - W - 1] + f[i - W + 1] + f[i + W - 1] + f[i + W + 1]) / 16; }
    f = g;
  }
  for (let y = 0; y < H; y++) f[y * W] = f[y * W + W - 1] = -1; // the frame's sides end here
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
    return [(x + (e & 1 ? 0 : t) - padX) * q, (y + (e & 1 ? t : 0) - pad) * q];
  };
  let out = "";
  while (next.size) {
    const first = next.keys().next().value!, line: [number, number][] = [];
    for (let e: number | undefined = first; e !== undefined && next.has(e);) { line.push(point(e)); const to: number = next.get(e)!; next.delete(e); e = to; }
    if (line.length < 6) continue;
    if (Math.abs(line.reduce((s, a, k) => { const b = line[(k + 1) % line.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) < 2 * 1600) continue; // no pinholes between necks
    const p = line.filter((_, k) => k % 2 === 0), mid = (k: number) => { const a = p[k % p.length], b = p[(k + 1) % p.length]; return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`; };
    out += `M${mid(p.length - 1)}`;
    p.forEach((a, k) => { out += `Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${mid(k)}`; });
    out += "Z";
  }
  return out;
}

type Pt = [number, number];
/** The outline as rings of points. */
export const rings = (d: string): Pt[][] => d.split("M").slice(1).map((part) => {
  const n = part.match(/-?[\d.]+/g)!.map(Number), out: Pt[] = [[n[0], n[1]]];
  for (let i = 2; i + 3 < n.length; i += 4) out.push([n[i + 2], n[i + 3]]); // of every curve its end
  return out;
});
/** Where the shape goes under the frame's upper or lower band while it is scrolled, it met it at an angle (owner, 2026-12-14: "turn the
 *  right angles into curves"): small pieces that round these corners off, `r` px. `y`: the band's edge on the sheet; `into`: 1 when the page
 *  lies below it, -1 above. */
export function fillets(all: Pt[][], y: number, into: 1 | -1, r: number): string {
  const cuts: { x: number; ring: Pt[]; from: number; step: 1 | -1 }[] = [];
  for (const ring of all) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (a[1] < y === b[1] < y) continue;
    const step = (b[1] - y) * into > 0 ? 1 : -1;
    cuts.push({ x: a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), ring, from: step > 0 ? i + 1 : i, step });
  }
  cuts.sort((a, b) => a.x - b.x);
  let d = "";
  cuts.forEach((c, i) => { // the shape begins at every even one and ends at the next
    const to = i % 2 ? 1 : -1, near = cuts[i + to], long = Math.min(r, near ? Math.abs(near.x - c.x) / 2 : r), way: Pt[] = [];
    let at: Pt = [c.x, y], left = long;
    for (let k = c.from; left > 0 && way.length < c.ring.length; k += c.step) {
      const q = c.ring[(k + c.ring.length) % c.ring.length], l = Math.hypot(q[0] - at[0], q[1] - at[1]);
      if ((q[1] - y) * into < 0) break;
      const t = l ? Math.min(1, left / l) : 1;
      way.push(at = [at[0] + (q[0] - at[0]) * t, at[1] + (q[1] - at[1]) * t]);
      left -= l;
    }
    if (!way.length) return;
    const say = (q: Pt) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`, over = y - into * 2; // a little into the band
    d += `M${say([c.x, over])}L${say([c.x + to * long, over])}L${say([c.x + to * long, y])}Q${say([c.x, y])} ${say(at)}${way.reverse().slice(1).map((q) => `L${say(q)}`).join("")}L${say([c.x, y])}Z`;
  });
  return d;
}
