// Gallery → Plants (owner, 2026-12-13, after a picture of many flowers laid side by side): every plant that was made, whole,
// on one sheet. No grid: each lies where its own outline leaves room, so big and thin ones fit into each other. A white
// shape follows their outlines and runs together where two come close (outline.ts), like everything in Haze. They turn and
// sway by themselves (PlantStage.tsx). A small number stands at each foot; the name of the one under the mouse follows the
// mouse; a click opens it in Construct.
// For now "everyone" is this browser: the plants in the Construct row. The site has no server, so plants other people made
// can't reach it yet; `useMade` is the one place to add them.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlantSpec } from "../plant/spec";
import { usePlay } from "./playStore";
import { plantKey } from "./Thumbs";
import { N, PlantStage, type Outline, type Place } from "./PlantStage";
import { MARGIN, outlinePath } from "./outline";
import { mixRelief } from "./mixRelief";
import { useLook } from "./look";

interface Made { key: string; name: string; spec: PlantSpec; open: () => void }
function useMade(): Made[] {
  const flowers = usePlay((s) => s.flowers);
  return useMemo(() => flowers.map((f, i) => ({ key: plantKey(f), name: f.name, spec: f.spec, open: () => { const p = usePlay.getState(); p.setCurrent(i); p.go("construct"); } })), [flowers]);
}

const MAX = 640; // px, a plant's whole square
const CELL = 8; // px: the sheet is measured in little squares
const GAP = MARGIN + 5; // px free around every plant; two keep twice that, so their white shapes just run together
const TAG = { w: 22, h: 14 }; // the number
const BORN = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.001 : 2.4; // s a new one takes to grow
const SWELL = 0.35; // how long a spot goes on getting thicker, × the whole growth
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };

const outlines = new Map<string, Outline>(); // by plant key, kept for the visit

/** When the growth comes to each field of a plant, 0 – 1: from its foot along its stem and out into what hangs on it
 *  (owner, 2026-12-13: "not scaled up, it should grow out"). */
const orders = new WeakMap<Outline, Float32Array>();
function orderOf(o: Outline): Float32Array {
  const had = orders.get(o);
  if (had) return had;
  const way = new Float32Array(N * N).fill(1e6), low: number[] = [];
  for (let i = (Math.round((o.y + o.h) * N) - 3) * N; i < N * N; i++) if (o.full[i]) low.push(i);
  low.sort((a, b) => (a % N) - (b % N));
  if (low.length) way[low[low.length >> 1]] = 0; // one spot, in the middle of its foot
  // the way through the plant; over a gap it counts 2.5 times, so loose pieces are reached too
  const from = (i: number, j: number, far: number) => { const v = way[j] + far * (o.full[i] ? 1 : 2.5); if (v < way[i]) { way[i] = v; return true; } return false; };
  for (let k = 0, more = true; more && k < 24; k++) {
    more = false;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; for (const [j, d] of [[i - 1, 1], [i - N, 1], [i - N - 1, 1.414], [i - N + 1, 1.414]]) if (from(i, j, d)) more = true; }
    for (let y = N - 2; y > 0; y--) for (let x = N - 2; x > 0; x--) { const i = y * N + x; for (const [j, d] of [[i + 1, 1], [i + N, 1], [i + N + 1, 1.414], [i + N - 1, 1.414]]) if (from(i, j, d)) more = true; }
  }
  let most = 1;
  for (let i = 0; i < way.length; i++) if (o.full[i] && way[i] < 1e6) most = Math.max(most, way[i]);
  const out = way.map((v, i) => Math.min(1, 0.75 * Math.min(1, v / most) + 0.25 * Math.max(0, (o.y + o.h - Math.floor(i / N) / N) / o.h)));
  orders.set(o, out);
  return out;
}

/** Where a plant lies, px: its square (the empty edges may reach past the sheet), and its number. */
interface Spot { left: number; top: number; size: number; tagX: number; tagY: number }
/** Lays plants on a sheet one after the other: each as high up as its outline fits between the ones before it. */
class Sheet {
  readonly cols: number;
  private used: Uint8Array[] = [];
  height = 0;
  constructor(readonly width: number, readonly unit: number) { this.cols = Math.floor(width / CELL); }
  private row(y: number) { while (this.used.length <= y) this.used.push(new Uint8Array(this.cols)); return this.used[y]; }
  add(o: Outline, i: number): Spot {
    // about the same area for every plant, so a thin one is tall and a round one wide; sizes differ a little
    const vary = 0.86 + 0.34 * ((i * 0.618034) % 1), size = Math.min((this.unit * vary) / Math.sqrt(Math.max(0.12, o.w * o.h)), (this.unit * 1.75) / o.h, (this.width - 2 * GAP) / o.w, MAX);
    const w = o.w * size, h = o.h * size, cw = Math.ceil((w + 2 * GAP) / CELL), ch = Math.ceil((h + 2 * GAP) / CELL), mask = new Uint8Array(cw * ch);
    const reach = Math.ceil(GAP / CELL);
    let foot = 0; // the right end of its lowest part
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (o.full[y * N + x]) {
      const px = ((x + 0.5) / N - o.x) * size, py = ((y + 0.5) / N - o.y) * size, cx = Math.floor((px + GAP) / CELL), cy = Math.floor((py + GAP) / CELL);
      for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) if (a * a + b * b <= reach * reach + 1 && cx + a >= 0 && cx + a < cw && cy + b >= 0 && cy + b < ch) mask[(cy + b) * cw + cx + a] = 1;
      if (py > h - 16) foot = Math.max(foot, px);
    }
    const tagX = Math.min(foot + 6, w + 2 * GAP - TAG.w), tagY = h - TAG.h;
    for (let y = Math.floor((tagY + GAP) / CELL); y < Math.min(ch, (tagY + GAP + TAG.h) / CELL); y++) for (let x = Math.floor((tagX + GAP) / CELL); x < Math.min(cw, (tagX + GAP + TAG.w) / CELL); x++) mask[y * cw + x] = 1;
    const cells: [number, number][] = [];
    mask.forEach((v, k) => { if (v) cells.push([k % cw, Math.floor(k / cw)]); });
    const fits = (x: number, y: number) => cells.every(([a, b]) => !this.row(y + b)[x + a]);
    let best = { x: 0, y: 0, score: Infinity };
    for (let k = 0, last = Math.max(0, this.cols - cw); k <= last; k += 2) {
      const uneven = 9 * ((Math.sin(k * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) / 2; // so no straight rows come out
      for (let y = 0; y + uneven < best.score; y++) if (fits(k, y)) { best = { x: k, y, score: y + uneven }; break; }
    }
    // not pressed against the upper edge: a little lower, if there is room
    const drop = Math.round(5 * ((i * 0.754878) % 1));
    if (best.y === 0 && fits(best.x, drop)) best.y = drop;
    for (const [a, b] of cells) this.row(best.y + b)[best.x + a] = 1;
    const x = best.x * CELL + GAP, y = best.y * CELL + GAP;
    this.height = Math.max(this.height, y + h + GAP);
    return { left: x - o.x * size, top: y - o.y * size, size, tagX: x + tagX, tagY: y + tagY };
  }
}

export function PlantGallery() {
  const made = useMade(), box = useRef<HTMLDivElement>(null), name = useRef<HTMLDivElement>(null), shape = useRef<SVGPathElement>(null), sheetEl = useRef<HTMLDivElement>(null), edge = useRef<HTMLCanvasElement>(null), haze = useLook() === "haze";
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const see = new ResizeObserver(([e]) => setRoom({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  // They come one by one, in their order, each when its outline is known: those that lie there never move
  const [, measured] = useState(0);
  const laid = useRef<{ sheet: Sheet; keys: string[]; spots: Spot[] } | null>(null), born = useRef(new Map<string, number>());
  const unit = Math.min(300, Math.max(room.w < 600 ? 104 : 150, Math.sqrt((room.w * room.h * 0.46) / Math.max(1, made.length))));
  if (room.w) {
    const l = laid.current;
    if (!l || l.sheet.width !== room.w || l.sheet.unit !== unit || l.keys.some((k, i) => made[i]?.key !== k)) laid.current = { sheet: new Sheet(room.w, unit), keys: [], spots: [] };
    const to = laid.current!;
    for (let i = to.spots.length; i < made.length && outlines.has(made[i].key); i++) {
      to.spots.push(to.sheet.add(outlines.get(made[i].key)!, i));
      to.keys.push(made[i].key);
    }
  }
  const spots = laid.current?.spots ?? [], high = laid.current?.sheet.height ?? 0;
  const grown = (key: string) => { const t = born.current.get(key); return t === undefined ? 0 : ease((performance.now() - t) / 1000 / BORN); };

  // the white shape; drawn again while a new one grows
  useEffect(() => {
    const now = performance.now();
    spots.forEach((_, i) => { if (!born.current.has(made[i].key)) born.current.set(made[i].key, now); });
    let frame = 0, wait = 0;
    edge.current?.classList.remove("show");
    // inside its edge the shape is raised here and pressed in there (mixRelief.ts; owner, 2026-12-13), once it stands still
    const press = (d: string) => {
      const c = edge.current;
      if (!c || !d || !room.w || !high) return;
      const px = Math.min(1.5, Math.sqrt(1_400_000 / (room.w * high)));
      c.width = Math.round(room.w * px); c.height = Math.round(high * px);
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.scale(px, px);
      g.fill(new Path2D(d), "evenodd");
      mixRelief(c, { px, rim: true, bevel: 11, depth: 9, wave: 85, seed: 77 });
      c.classList.add("show");
    };
    const draw = () => {
      let growing = false;
      const d = outlinePath(room.w, high, (put) => spots.forEach((s, i) => {
        const g = grown(made[i].key), o = outlines.get(made[i].key)!, one = s.size / N, born = g < 1 ? orderOf(o) : null;
        if (g < 1) growing = true;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (o.full[y * N + x]) {
          const x0 = x;
          if (born) { // each spot once the growth has come to it; it thickens from then on
            const age = (g * (1 + SWELL) - born[y * N + x]) / SWELL;
            if (age > 0) put(s.left + x * one, s.top + y * one, s.left + (x + 1) * one, s.top + (y + 1) * one, ease(age));
            continue;
          }
          while (x + 1 < N && o.full[y * N + x + 1]) x++; // a row at a time
          put(s.left + x0 * one, s.top + y * one, s.left + (x + 1) * one, s.top + (y + 1) * one);
        }
        if (g > 0.25) put(s.tagX, s.tagY, s.tagX + TAG.w - 8, s.tagY + TAG.h, ease((g - 0.25) / 0.5));
      }));
      shape.current?.setAttribute("d", d);
      frame = growing ? requestAnimationFrame(draw) : 0;
      if (!growing && haze) wait = window.setTimeout(press, 200, d);
    };
    draw();
    return () => { cancelAnimationFrame(frame); window.clearTimeout(wait); };
  }, [spots.length, room.w, high, made, haze]); // eslint-disable-line react-hooks/exhaustive-deps

  const [hover, setHover] = useState(-1), hoverKey = useRef<string | null>(null);
  hoverKey.current = made[hover]?.key ?? null;
  const place: Place = (key) => {
    const i = laid.current?.keys.indexOf(key) ?? -1, s = laid.current?.spots[i], o = outlines.get(key);
    if (!s || !o || !sheetEl.current || !box.current) return null;
    const a = sheetEl.current.getBoundingClientRect(), b = box.current.getBoundingClientRect(), g = grown(key);
    const up = g * (1 + SWELL) - 0.2; // it comes up a little behind the white
    return { left: a.left - b.left + s.left, top: a.top - b.top + s.top, size: s.size, from: g >= 1 ? 0 : Math.min(s.size, Math.max(0, (o.y + o.h * (1 - Math.max(0, up))) * s.size)) };
  };
  /** The plant under the mouse, by its outline: squares overlap, plants don't. */
  const under = (x: number, y: number) => spots.findIndex((s, i) => {
    const u = (x - s.left) / s.size, v = (y - s.top) / s.size, o = outlines.get(made[i]?.key);
    if (!o || u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (o.full[Math.min(N - 1, Math.max(0, Math.floor(v * N) + b)) * N + Math.min(N - 1, Math.max(0, Math.floor(u * N) + a))]) return true;
    return false;
  });
  const at = (e: React.PointerEvent | React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return under(e.clientX - r.left, e.clientY - r.top);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    if (name.current) name.current.style.translate = `${Math.min(innerWidth - 150, e.clientX + 16)}px ${e.clientY + 14}px`;
    setHover(at(e));
  };
  return (
    <div className="pl-index-page">
      <div className="pl-index" ref={box} onScroll={() => setHover(-1)}>
        <div className={hover >= 0 ? "pl-sheet over" : "pl-sheet"} ref={sheetEl} style={{ height: high }} onPointerMove={move} onPointerLeave={() => setHover(-1)} onClick={(e) => { const i = at(e); if (i >= 0) made[i].open(); }}>
          <svg aria-hidden><path ref={shape} fillRule="evenodd" /></svg>
          <canvas className="pl-sheet-edge" ref={edge} aria-hidden />
          {spots.map((s, i) => (
            <div key={made[i].key}>
              <button type="button" aria-label={`${made[i].name}: open in Construct`} onClick={(e) => { if (!e.detail) made[i].open(); }} style={{ left: s.left, top: s.top, width: s.size, height: s.size }} />
              <span style={{ left: s.tagX, top: s.tagY }}>{String(i + 1).padStart(2, "0")}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="pl-index-live" aria-hidden>
        <PlantStage plants={made} place={place} hover={hoverKey} relief={haze} onOutline={(key, o) => { outlines.set(key, o ?? { x: 0.3, y: 0.3, w: 0.4, h: 0.4, full: new Uint8Array(N * N) }); measured((v) => v + 1); }} />
      </div>
      <div className={hover >= 0 ? "pl-sheet-name show" : "pl-sheet-name"} ref={name} aria-hidden>{made[hover]?.name}</div>
    </div>
  );
}
