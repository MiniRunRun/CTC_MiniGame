// A word that grows out of the frame (owner, 2026-12-14: "the big type without the effect, but stuck to the frame at the
// bottom", then "bold, stuck to each other and to the left and right too, but no thin threads"): plain heavy letters in the
// frame's own white. Each stands on the lower band with its lowest point, also one that usually hangs below the line, and
// is pushed against the one before it; the first and the last touch the frame's sides. Narrow gaps are then filled and
// everything thinner than a thread's width is taken away. The result is an outline, drawn in the same picture as the
// frame, so both have one edge and one light.
// Later that day: "more sticking together in the middle": halfway up, two neighbours melt into each other wherever they
// come near, only between letters, so the holes inside a letter stay. In Construct the word hangs across the middle of the
// page, held by the frame's two sides and all in one piece, without a gap (`mid`), and the bubbles of the buttons stand on the band by themselves (`blobs`).
import { distances } from "./glowWord";

const CELL = 1.5; // px: one step of the field
// × a capital's height: how much heavier than the typeface on every side; how far two letters run into each other; a space
const BOLD = 0.038, OVER = 0.035, SPACE = 0.2;
const NEST = 0.2; // × the narrower letter: how far one may reach under or over its neighbour, or they cannot be read
const FILL = 0.022, THREAD = 0.04; // × a capital's height: half the gap that is filled; half the least thickness of anything
// × a capital's height: from how far off two neighbours run together, at the top and foot, and halfway up (HUNG: a name
// between the sides; on the band they only touch); NEAR: the space between a hung name's words
const MELT = [0.001, 0.001], HUNG = [0.05, 0.42], NEAR = 0.07;
const ROUND = 20, RUN = 22; // px: a bubble's corners; how softly it runs into the band and the letters
const WAVE = 0.8; // × half the page: how wide the part is that is just coming in
const HIGH = 1.45; // a hung word's letters get at most this much higher than they are wide, so they can be read though they melt
const WIDE = 1.9; // a short name's letters get at most this much wider, to reach both sides

/** Signed distance (cells, inside negative) to the edge of what `cover` (0 – 1) says is filled. */
function signed(cover: (i: number) => number, nx: number, ny: number) {
  const out = new Float64Array(nx * ny), inn = new Float64Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) {
    const k = cover(i);
    out[i] = k >= 1 ? 0 : k <= 0 ? 1e20 : Math.max(0, 0.5 - k) ** 2;
    inn[i] = k <= 0 ? 0 : k >= 1 ? 1e20 : Math.max(0, k - 0.5) ** 2;
  }
  distances(out, nx, ny); distances(inn, nx, ny);
  for (let i = 0; i < nx * ny; i++) out[i] = Math.sqrt(out[i]) - Math.sqrt(inn[i]);
  return out;
}

/** Makes one piece of everything filled in `f` (cells, inside negative): wherever a part stands alone, a thick neck (`r` to
 *  each side, flared by `k`) grows to it from the nearest point of the rest. */
function join(f: Float64Array, nx: number, ny: number, r: number, k: number) {
  const size = nx * ny, near = [1, -1, nx, -nx];
  for (let turn = 0; turn < 40; turn++) {
    // the piece the left side belongs to, then outward from it until another one is met
    const from = new Int32Array(size).fill(-1), start = Math.floor(ny / 2) * nx, list = new Int32Array(size);
    let n = 1, hit = -1;
    list[0] = start; from[start] = start;
    const step = (i: number, d: number) => { const j = i + d; return j < 0 || j >= size || (d === 1 && j % nx === 0) || (d === -1 && i % nx === 0) ? -1 : j; };
    for (let h = 0; h < n; h++) for (const d of near) { const j = step(list[h], d); if (j >= 0 && from[j] < 0 && f[j] < 0) { from[j] = j; list[n++] = j; } }
    for (let h = 0; h < n && hit < 0; h++) for (const d of near) {
      const j = step(list[h], d);
      if (j < 0 || from[j] >= 0) continue;
      from[j] = from[list[h]]; // where in the first piece this way began
      if (f[j] < 0) { hit = j; break; }
      list[n++] = j;
    }
    if (hit < 0) return;
    const a = from[hit], bx = hit % nx, by = (hit / nx) | 0, ax = a % nx, ay = (a / nx) | 0, l = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / l, uy = (by - ay) / l, x0 = ax - ux * r, y0 = ay - uy * r, long = l + 2 * r, reach = r + k + 2; // a little into both
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r - reach)); y < Math.min(ny, Math.max(ay, by) + r + reach); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r - reach)); x < Math.min(nx, Math.max(ax, bx) + r + reach); x++) {
        const t = Math.max(0, Math.min(long, (x - x0) * ux + (y - y0) * uy)), i = y * nx + x;
        f[i] = smin(f[i], Math.hypot(x - x0 - ux * t, y - y0 - uy * t) - r, k);
      }
  }
}

/** The letters side by side, each against the one before; all in capitals' heights. `x`: where its origin is. */
function pack(text: string, font: string, gap: number) {
  const U = 100, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = `500 100px ${font}`;
  const em = (U * 100) / g.measureText("H").actualBoundingBoxAscent;
  g.font = `500 ${em}px ${font}`;
  const letters: { ch: string; x: number; up: number; down: number }[] = [];
  let before: { right: Float64Array; wide: number } | null = null, pen = 0, space = 0, end = 0;
  for (const ch of text) {
    const b = g.measureText(ch), wide = Math.ceil(b.actualBoundingBoxLeft + b.actualBoundingBoxRight), tall = Math.ceil(b.actualBoundingBoxAscent + b.actualBoundingBoxDescent);
    if (!ch.trim() || !wide || !tall) { space += gap * U; continue; }
    c.width = wide + 2; c.height = 3 * U;
    g.font = `500 ${em}px ${font}`;
    g.fillText(ch, 1 + b.actualBoundingBoxLeft, c.height - b.actualBoundingBoxDescent); // rows counted from its lowest point
    const a = g.getImageData(0, 0, c.width, c.height).data, left = new Float64Array(c.height).fill(Infinity), right = new Float64Array(c.height).fill(-Infinity);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (a[(y * c.width + x) * 4 + 3] > 127) { left[y] = Math.min(left[y], x); right[y] = x; }
    if (before) {
      let gap = Infinity; // between the two where they come closest
      for (let y = 0; y < c.height; y++) if (left[y] < Infinity) for (let q = -4; q <= 4; q += 2) if (before.right[y + q] > -Infinity) gap = Math.min(gap, left[y] - (before.right[y + q]));
      pen += Math.max(gap < Infinity ? (2 * BOLD - OVER) * U - gap : 0, before.wide - NEST * Math.min(before.wide, wide)) + space;
    }
    letters.push({ ch, x: (pen + 1 + b.actualBoundingBoxLeft) / U, up: b.actualBoundingBoxAscent / U, down: b.actualBoundingBoxDescent / U });
    end = Math.max(end, pen + wide);
    before = { right, wide };
    space = 0;
  }
  return { letters, em: em / U, wide: end / U };
}

const smin = (a: number, b: number, k: number) => { const t = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - (t * t * k) / 4; };
export interface Blob { x: number; y: number; w: number; h: number }

/** `blobs`: bubbles on the band (px on the page). `w`, `h`: the page; `band`: the frame's thickness; `tall`: the highest a capital may get. An SVG path in the page's px. */
export function frameWord(text: string, font: string, w: number, h: number, band: number, tall: number, blobs: Blob[] = []): string {
  return make(text, font, w, h, band, tall, blobs)?.path ?? "";
}
export interface HungWord { path: string; at: (t: number) => string }
/** A name across the middle (`mid`), and how it comes in: `at(t)`, t = 0 – 1 (owner, 2026-12-14: "strokes appear from the middle
 *  and stick together out to both sides"). From the middle outward each stroke swells out of its own middle line, then
 *  melts into its neighbours; the frame's sides are reached last. */
export function hungWord(text: string, font: string, w: number, h: number, band: number, tall: number, mid: number): HungWord | null {
  const made = make(text, font, w, h, band, tall, [], mid);
  if (!made) return null;
  const { f, bare, nx, ny, top, thick } = made, now = new Float64Array(nx * ny), soft = (v: number) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
  const at = (t: number) => {
    if (t >= 1) return made.path;
    for (let x = 0; x < nx; x++) {
      const s = (t * (1 + WAVE) - Math.abs((2 * x) / (nx - 1) - 1)) / WAVE, grown = soft(s / 0.6), melted = soft((s - 0.35) / 0.65), less = (1 - grown) * thick + (s <= 0 ? 99 : 0);
      for (let i = x; i < nx * ny; i += nx) now[i] = x === 0 || x === nx - 1 || i < nx || i >= nx * (ny - 1) ? 1 : (bare[i] + less) * (1 - melted) + f[i] * melted;
    }
    return trace(now, nx, ny, top);
  };
  return { path: made.path, at };
}
function make(text: string, font: string, w: number, h: number, band: number, tall: number, blobs: Blob[], mid?: number) {
  const { letters, em, wide } = pack(text, font, mid === undefined ? SPACE : NEAR);
  if (!letters.length && !blobs.length) return null;
  // from side to side, every end a little inside the frame
  const span = wide + 2 * BOLD - 2 * OVER, cap = Math.min((w - 2 * band) / span, tall), sx = Math.min(WIDE, (w - 2 * band) / (span * cap));
  const left = (w - span * cap * sx) / 2 + (BOLD - OVER) * cap * sx;
  const hung = mid !== undefined, v = cap * (hung ? Math.max(1, Math.min(HIGH, tall / cap)) : 1); // v: a capital's height on the page
  const rise = Math.max(0, ...blobs.map((b) => h - band - b.y)); // what the word stands on
  const high = (Math.max(0, ...letters.map((l) => l.up + l.down)) + BOLD) * v + (blobs.length ? ROUND + 12 : 10) + rise, foot = high; // the band begins at `foot`, from the field's top
  const nx = Math.ceil(w / CELL) + 1, ny = Math.ceil((high + band) / CELL) + 1;
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = nx; c.height = ny;
  g.font = `500 ${em * cap}px ${font}`;
  const size = nx * ny, u = cap / CELL, top = hung ? mid - high / 2 : h - band - foot;
  // every other letter by itself, so that only different letters melt together
  const [word, other] = [0, 1].map((odd) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, nx, ny);
    letters.forEach((l, i) => { if (i % 2 === odd) { g.setTransform(sx / CELL, 0, 0, v / cap / CELL, (left + l.x * cap * sx) / CELL, (foot - rise - (l.down + BOLD - OVER) * v) / CELL); g.fillText(l.ch, 0, 0); } });
    const a = g.getImageData(0, 0, nx, ny).data;
    return signed((i) => a[i * 4 + 3] / 255, nx, ny);
  });
  const bare = new Float64Array(hung ? size : 0); // the strokes by themselves
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { // heavier, and one with the band and the sides
    const i = y * nx + x, px = (x + 0.5) * CELL, py = (y + 0.5) * CELL;
    const up = (foot - rise - py) / v, [least, most] = hung ? HUNG : MELT, melt = least + (most - least) * Math.exp(-(((up - (hung ? 0.36 : 0.45)) / (hung ? 0.17 : 0.32)) ** 2));
    const type = smin(word[i], other[i], melt * u) - BOLD * u;
    if (hung) bare[i] = Math.min(word[i], other[i]) - BOLD * u;
    if (hung) { // only the sides hold it
      word[i] = smin(type, Math.min(px - band, w - band - px) / CELL, RUN / CELL);
      continue;
    }
    let floor = foot - py;
    for (const b of blobs) { // round at the top, open into the band, and into the side where it reaches it
      const l = b.x <= band + 2 ? -99 : b.x, r = b.x + b.w >= w - band - 2 ? w + 99 : b.x + b.w;
      const dx = Math.abs(px - (l + r) / 2) - (r - l) / 2 + ROUND, dy = b.y - top - py + ROUND;
      floor = smin(floor, Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy)) - ROUND, RUN);
    }
    const side = Math.min(px - band, w - band - px) / CELL;
    // also where a bubble reaches the side: a curve, no right angle (owner, 2026-12-14)
    word[i] = blobs.length ? smin(smin(type, floor / CELL, RUN / CELL), side, ROUND / CELL) : Math.min(type, floor / CELL, side);
  }
  if (hung) join(word, nx, ny, 0.075 * u, 0.2 * u);
  const filled = signed((i) => 0.5 - (word[i] - FILL * u), nx, ny); // grown, then drawn back: narrow gaps stay closed
  const f = signed((i) => 0.5 - (filled[i] + (FILL + THREAD) * u), nx, ny); // drawn back, then grown: threads are gone
  for (let i = 0; i < size; i++) { const x = i % nx, y = (i / nx) | 0; f[i] = x === 0 || y === 0 || x === nx - 1 || y === ny - 1 ? 1 : f[i] - THREAD * u; } // closed all round
  return { path: trace(f, nx, ny, top), f, bare, nx, ny, top, thick: 0.2 * u };
}
/** The outline of what is filled in `f`, as an SVG path; `top`: where the field begins on the page. */
function trace(f: Float64Array, nx: number, ny: number, top: number): string {
  // from one side of a cell to the next, the shape always on the same side
  const next = new Map<number, number>(), at = new Map<number, [number, number]>();
  const cut = (i: number, j: number, down: number) => { // where the edge crosses between two neighbours
    const key = i * 2 + down;
    if (!at.has(key)) { const t = f[i] / (f[i] - f[j]), x = i % nx, y = (i / nx) | 0; at.set(key, [(x + 0.5 + (down ? 0 : t)) * CELL, top + (y + 0.5 + (down ? t : 0)) * CELL]); }
    return key;
  };
  for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const p = y * nx + x, q = p + 1, r = p + nx + 1, s = p + nx, A = f[p] < 0, B = f[q] < 0, C = f[r] < 0, D = f[s] < 0;
    if (A === B && B === C && C === D) continue;
    const N = () => cut(p, q, 0), E = () => cut(q, r, 1), S = () => cut(s, r, 0), W = () => cut(p, s, 1), go = (u: number, v: number) => next.set(u, v);
    switch ((A ? 8 : 0) + (B ? 4 : 0) + (C ? 2 : 0) + (D ? 1 : 0)) {
      case 1: go(S(), W()); break; case 2: go(E(), S()); break; case 3: go(E(), W()); break; case 4: go(N(), E()); break;
      case 5: go(N(), W()); go(S(), E()); break; case 6: go(N(), S()); break; case 7: go(N(), W()); break; case 8: go(W(), N()); break;
      case 9: go(S(), N()); break; case 10: go(W(), S()); go(E(), N()); break; case 11: go(E(), N()); break; case 12: go(W(), E()); break;
      case 13: go(S(), E()); break; case 14: go(W(), S()); break;
    }
  }
  let d = "";
  while (next.size) {
    const loop: [number, number][] = [];
    for (let k = next.keys().next().value as number | undefined; k !== undefined && next.has(k);) { const to: number = next.get(k)!; next.delete(k); loop.push(at.get(k)!); k = to; }
    const pts = loop.filter((_, i) => i % 3 === 0), n = pts.length;
    if (n < 4) continue;
    const mid = (i: number) => { const [p, q] = [pts[i % n], pts[(i + 1) % n]]; return `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`; };
    d += `M${mid(n - 1)}`;
    for (let i = 0; i < n; i++) d += `Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mid(i)}`;
    d += "Z";
  }
  return d;
}
