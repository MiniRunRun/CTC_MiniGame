// Gallery → Plants (owner, 2026-12-13, after a picture of many flowers laid side by side): every plant that was made, whole,
// on one sheet. No grid: each lies where its own outline leaves room, so big and thin ones fit into each other. A white
// shape follows their outlines and runs together where two come close (outline.ts), like everything in Haze. They turn and
// sway by themselves (PlantStage.tsx). A small number stands at each foot; the name of the one under the mouse follows the
// mouse; a click opens it in Construct's row (Row.tsx; owner, 2026-12-14).
// For now "everyone" is this browser: the plants in the Construct row. The site has no server, so plants other people made
// can't reach it yet; `useMade` is the one place to add them.
import { useEffect, useMemo, useRef, useState } from "react";
import { usePlay } from "./playStore";
import { plantKey } from "./Thumbs";
import { N, PlantStage, type Outline, type Place } from "./PlantStage";
import { fillets, MARGIN, outlinePath, rings } from "./outline";
import { mixRelief } from "./mixRelief";
import { useLook } from "./look";
import { BAND } from "./PanelFrame";
import { LoadBar } from "./LoadBar";
import { keptThumb, outlineOf, readThumbs, thumbsRead } from "./thumbStore";
import type { PlantSpec } from "../plant/spec";

interface Made { id: string; key: string; name: string; spec: PlantSpec; open: () => void }

function useMade(): Made[] {
  const flowers = usePlay((s) => s.flowers);
  return useMemo(() => flowers.map((f, i) => ({ id: f.id, key: plantKey(f), name: f.name, spec: f.spec, open: () => { const p = usePlay.getState(); p.setCurrent(i); usePlay.setState({ fromPlants: true }); p.go("construct"); } })), [flowers]);
}

const MAX = 640; // px, a plant's whole square
const CELL = 8; // px: the sheet is measured in little squares
const GAP = MARGIN + 5; // px free around every plant; two keep twice that, so their white shapes just run together
const FADE = [[0, 1], [0.15, 0.94], [0.35, 0.72], [0.5, 0.5], [0.65, 0.28], [0.85, 0.06], [1, 0]];
const JOINT = 70; // px from the frame where the shape has its own grey again
const ROUND = 22; // px: the corners where the shape goes under the frame
const TAG = { w: 28, h: 18 }; // the number
const SPARE = 0.2; // of the window: how much taller the living view is, above and below
const PAD = { x: 34, y: 88, foot: 50 }; // px round the sheet (play.css .pl-index)
const SIDE = PAD.x - BAND; // px from the sheet to the frame
let scrolled = 0; // px: where it was left, to come back to
const outlines = new Map<string, Outline>(); // by plant key, kept for the visit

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
  const made = useMade(), box = useRef<HTMLDivElement>(null), name = useRef<HTMLDivElement>(null), shape = useRef<SVGPathElement>(null), joints = useRef<SVGPathElement>(null), sheetEl = useRef<HTMLDivElement>(null), edge = useRef<HTMLCanvasElement>(null), haze = useLook() === "haze";
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const see = new ResizeObserver(([e]) => setRoom({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const edges = useRef<ReturnType<typeof rings>>([]), corners = useRef<SVGPathElement>(null);
  /** The corners between the shape and the frame's upper and lower band; they move when it is scrolled. */
  const round = () => {
    const b = box.current, c = corners.current;
    if (!b || !c) return;
    const top = b.scrollTop - PAD.y;
    c.setAttribute("d", fillets(edges.current, top + BAND, 1, ROUND) + fillets(edges.current, top + b.clientHeight - BAND, -1, ROUND));
  };
  // Each gets its place when its outline is known, in their order
  const [stands, setStands] = useState<ReadonlySet<string>>(new Set()); // the plants that can be drawn; outlines last longer than they do
  const laid = useRef<{ sheet: Sheet; keys: string[]; spots: Spot[] } | null>(null);
  const unit = Math.min(300, Math.max(room.w < 600 ? 104 : 150, Math.sqrt((room.w * room.h * 0.46) / Math.max(1, made.length))));
  const [known, setKnown] = useState(thumbsRead), [view, setView] = useState(() => (innerHeight ? Math.floor((scrolled * 2) / innerHeight) : 0)); // half windows scrolled
  useEffect(() => { if (!known) void readThumbs.then(() => setKnown(true)); }, [known]);
  if (known) for (const m of made) if (!outlines.has(m.key)) { const o = outlineOf(m.spec, false); if (o) outlines.set(m.key, o); }
  if (known && room.w) {
    const l = laid.current;
    if (!l || l.sheet.width !== room.w || l.sheet.unit !== unit || l.keys.some((k, i) => made[i]?.key !== k)) laid.current = { sheet: new Sheet(room.w, unit), keys: [], spots: [] };
    const to = laid.current!;
    for (let i = to.spots.length; i < made.length && outlines.has(made[i].key); i++) {
      to.spots.push(to.sheet.add(outlines.get(made[i].key)!, i));
      to.keys.push(made[i].key);
    }
  }
  // Living plants only where the window is, and a little round it, in their order; one that came stays (owner's list, 2026-12-14:
  // "load by what can be seen"). A plant whose outline nobody knows yet has to be built first of all: it needs a place.
  const queue = useRef<string[]>([]);
  queue.current = queue.current.filter((k) => made.some((m) => m.key === k));
  if (known && room.w) for (const m of made) if (!outlines.has(m.key) && !queue.current.includes(m.key)) queue.current.push(m.key);
  if (known && room.w && made.every((m) => outlines.has(m.key))) made.forEach((m, i) => {
    if (queue.current.includes(m.key)) return;
    const s = laid.current?.spots[i], top = (view * room.h) / 2;
    if (s && s.top < top + room.h * 2 && s.top + s.size > top - room.h * 0.5) queue.current.push(m.key);
  });
  const queued = queue.current.join(), living = useMemo(() => queued.split(",").flatMap((k) => made.filter((m) => m.key === k)), [queued, made]);
  const spots = laid.current?.spots ?? [], high = laid.current?.sheet.height ?? 0;
  // the sheet comes all at once, when every plant has its place (owner, 2026-12-13: "no growing"); a plant that is not built
  // yet shows its small picture there (owner's list, 2026-12-14: "pictures at once, don't wait for all of them")
  const ready = made.length > 0 && spots.length === made.length;
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!ready || !room.w || !high) return;
    const d = outlinePath(room.w, high, haze ? SIDE : 0, (put) => spots.forEach((s, i) => {
      const o = outlines.get(made[i].key)!, one = s.size / N;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (o.full[y * N + x]) {
        const x0 = x;
        while (x + 1 < N && o.full[y * N + x + 1]) x++; // a row at a time
        put(s.left + x0 * one, s.top + y * one, s.left + (x + 1) * one, s.top + (y + 1) * one, i);
      }
      put(s.tagX, s.tagY, s.tagX + TAG.w - 8, s.tagY + TAG.h, i);
    }));
    shape.current?.setAttribute("d", d);
    joints.current?.setAttribute("d", d);
    edges.current = rings(d);
    // inside its edge the shape is raised here and pressed in there (mixRelief.ts; owner, 2026-12-13)
    const c = edge.current;
    if (c && haze) {
      const wide = room.w + 2 * PAD.x; // as far as the screen: it reaches the frame
      const px = Math.min(1.5, Math.sqrt(1_400_000 / (wide * high)));
      c.width = Math.round(wide * px); c.height = Math.round(high * px);
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.setTransform(px, 0, 0, px, PAD.x * px, 0);
      g.fill(new Path2D(d), "evenodd");
      mixRelief(c, { px, rim: true, bevel: 25, depth: 6, wave: 130, middle: [20, 50, 0.8], seed: 77 });
    }
    setShown(true);
    // a plant saved just now is shown where it lies: the new one is the last of all, often below the window
    const own = made.findIndex((m) => m.id === usePlay.getState().justSaved);
    if (own >= 0 && box.current) {
      scrolled = Math.max(0, PAD.y + spots[own].top + spots[own].size / 2 - box.current.clientHeight / 2);
      usePlay.setState({ justSaved: null });
      box.current.scrollTop = scrolled;
    } else if (!shown && box.current) box.current.scrollTop = scrolled;
    round();
  }, [ready, room.w, high, made, haze]); // eslint-disable-line react-hooks/exhaustive-deps

  const [hover, setHover] = useState(-1), hoverKey = useRef<string | null>(null);
  hoverKey.current = made[hover]?.key ?? null;
  const place: Place = (key) => {
    const i = laid.current?.keys.indexOf(key) ?? -1, s = laid.current?.spots[i];
    if (!ready || !s) return null;
    return { left: PAD.x + s.left, top: PAD.y + s.top - from.current, size: s.size };
  };
  // The living plants lie on the sheet itself and are scrolled with it (owner, 2026-12-13: "they move when I scroll, they
  // must stay in their container"): a view that stood still was always a picture late. It is a little taller than the
  // window and moves along only now and then, in the same moment as its new picture.
  const live = useRef<HTMLDivElement>(null), from = useRef(0);
  const begin = () => {
    const b = box.current, l = live.current;
    if (!b || !l) return 0;
    const seen = b.clientHeight, want = Math.max(0, Math.min(b.scrollTop - seen * SPARE, b.scrollHeight - l.offsetHeight));
    if (Math.abs(want - from.current) > seen * SPARE * 0.4 || (want === 0 && from.current)) {
      from.current = Math.round(want);
      l.style.transform = `translateY(${from.current}px)`;
    }
    return from.current;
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
  const shot = (m: Made) => keptThumb(m.spec);
  return (
    <div className={`pl-index-page${shown ? " shown" : ""}`}>
      {!shown && made.length > 0 && <LoadBar value={spots.length / made.length} />}
      <div className="pl-index" ref={box} onScroll={(e) => { setHover(-1); scrolled = e.currentTarget.scrollTop; if (room.h) setView(Math.floor((scrolled * 2) / room.h)); round(); }}>
        <div className={hover >= 0 ? "pl-sheet over" : "pl-sheet"} ref={sheetEl} style={{ height: high }} onPointerMove={move} onPointerLeave={() => setHover(-1)} onClick={(e) => { const i = at(e); if (i >= 0) { setHover(-1); made[i].open(); } }}>
          <svg aria-hidden><path ref={shape} fillRule="evenodd" /></svg>
          <canvas className="pl-sheet-edge" ref={edge} aria-hidden />
          {/* towards the frame the shape turns slowly into the frame's white: no line where they meet */}
          {haze && <svg className="pl-sheet-joints" aria-hidden>
            <defs><linearGradient id="pl-joint" gradientUnits="userSpaceOnUse" x1={-SIDE} x2={room.w + SIDE} y1={0} y2={0}>
              {[...FADE.map(([x, o]) => [x * JOINT, o]), ...FADE.map(([x, o]) => [room.w + 2 * SIDE - x * JOINT, o]).reverse()].map(([x, o], i) => <stop key={i} offset={x / (room.w + 2 * SIDE)} stopOpacity={o} />)}
            </linearGradient></defs>
            <path ref={joints} fillRule="evenodd" fill="url(#pl-joint)" />
            <path ref={corners} className="pl-sheet-corners" />
          </svg>}
          {spots.map((s, i) => (
            <div key={made[i].key}>
              {shot(made[i]) && <img className="pl-sheet-shot" alt="" aria-hidden src={shot(made[i])} style={{ left: s.left, top: s.top, width: s.size, height: s.size, opacity: stands.has(made[i].key) ? 0 : 1 }} />}
              <button type="button" aria-label={`${made[i].name}`} onClick={(e) => { if (!e.detail) made[i].open(); }} style={{ left: s.left, top: s.top, width: s.size, height: s.size }} />
              <span style={{ left: s.tagX, top: s.tagY }}>{String(i + 1).padStart(2, "0")}</span>
            </div>
          ))}
          <div className="pl-index-clip" aria-hidden style={{ inset: `${-PAD.y}px ${-PAD.x}px ${-PAD.foot}px` }}>
            <div className="pl-index-live" ref={live} style={{ height: room.h ? Math.ceil((room.h + PAD.y + PAD.foot) * (1 + 2 * SPARE)) : "100%" }}>
              <PlantStage plants={living} place={place} hover={hoverKey} relief={haze} begin={begin} onOutline={(key, o) => { outlines.set(key, o ?? { x: 0.3, y: 0.3, w: 0.4, h: 0.4, full: new Uint8Array(N * N) }); setStands((v) => new Set(v).add(key)); }} />
            </div>
          </div>
        </div>
      </div>
      <div className={hover >= 0 ? "pl-sheet-name show" : "pl-sheet-name"} ref={name} aria-hidden>{made[hover]?.name}</div>
    </div>
  );
}
