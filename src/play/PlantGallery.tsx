// Gallery → Plants (owner, 2026-12-13, after a picture of many flowers laid side by side): every plant that was made, whole,
// on one sheet. No grid: each lies where its own outline leaves room, so big and thin ones fit into each other. A small
// number stands at each foot. Under the mouse a plant closes and blooms again (Thumbs.tsx PlantBloom) and its name follows
// the mouse. A click opens it in Construct.
// For now "everyone" is this browser: the plants in the Construct row. The site has no server, so plants other people made
// can't reach it yet; `useMade` is the one place to add them.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlantSpec } from "../plant/spec";
import { usePlay } from "./playStore";
import { plantKey, PlantBloom, usePlantThumbs } from "./Thumbs";

interface Made { key: string; name: string; spec: PlantSpec; open: () => void }
function useMade(): Made[] {
  const flowers = usePlay((s) => s.flowers);
  return useMemo(() => flowers.map((f, i) => ({ key: plantKey(f), name: f.name, spec: f.spec, open: () => { const p = usePlay.getState(); p.setCurrent(i); p.go("construct"); } })), [flowers]);
}

const PICTURE = 640; // px of a picture, whole square
const CELL = 8; // px: the sheet is measured in little squares
const GAP = 10; // px free around every plant
const TAG = { w: 22, h: 14 }; // the number

/** A picture's outline: the part of the square that has something in it (0 – 1), and which of 64 × 64 fields do. */
interface Outline { x: number; y: number; w: number; h: number; full: Uint8Array }
const N = 64;
const outlines = new Map<string, Outline>(); // by picture
function outline(url: string): Promise<Outline> {
  const had = outlines.get(url);
  if (had) return Promise.resolve(had);
  return new Promise((ok, no) => {
    const img = new Image();
    img.onerror = no;
    img.onload = () => {
      const c = document.createElement("canvas"), S = N * 4;
      c.width = c.height = S;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, S, S);
      const px = g.getImageData(0, 0, S, S).data, full = new Uint8Array(N * N);
      let x0 = S, y0 = S, x1 = 0, y1 = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (px[(y * S + x) * 4 + 3] > 24) {
        full[(y >> 2) * N + (x >> 2)] = 1;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
      }
      const o = x1 > x0 ? { x: x0 / S, y: y0 / S, w: (x1 - x0) / S, h: (y1 - y0) / S, full } : { x: 0, y: 0, w: 1, h: 1, full: full.fill(1) };
      outlines.set(url, o);
      ok(o);
    };
    img.src = url;
  });
}

/** Where a plant lies, px: the picture's square (its empty edges may reach past the sheet), and its number. */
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
    const vary = 0.86 + 0.34 * ((i * 0.618034) % 1), size = Math.min((this.unit * vary) / Math.sqrt(Math.max(0.12, o.w * o.h)), (this.unit * 1.75) / o.h, (this.width - 2 * GAP) / o.w, PICTURE);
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
  const made = useMade(), box = useRef<HTMLDivElement>(null), name = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const see = new ResizeObserver(([e]) => setRoom({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const { thumb, baker } = usePlantThumbs(made, PICTURE);
  // They come one by one, in their order, each when its picture is there: those that lie there never move
  const urls = made.map((m) => thumb(m.key)), ready = urls.findIndex((u) => !u), known = ready < 0 ? urls.length : ready;
  const [, measured] = useState(0);
  useEffect(() => { urls.slice(0, known).forEach((u) => { if (!outlines.has(u!)) outline(u!).then(() => measured((v) => v + 1), () => {}); }); }); // eslint-disable-line react-hooks/exhaustive-deps
  const laid = useRef<{ sheet: Sheet; keys: string[]; spots: Spot[] } | null>(null);
  const unit = Math.min(300, Math.max(room.w < 600 ? 96 : 130, Math.sqrt((room.w * room.h * 0.6) / Math.max(1, made.length))));
  if (room.w) {
    const l = laid.current;
    if (!l || l.sheet.width !== room.w || l.sheet.unit !== unit || l.keys.some((k, i) => made[i]?.key !== k)) laid.current = { sheet: new Sheet(room.w, unit), keys: [], spots: [] };
    const to = laid.current!;
    while (to.spots.length < known && outlines.has(urls[to.spots.length]!)) {
      const i = to.spots.length;
      to.spots.push(to.sheet.add(outlines.get(urls[i]!)!, i));
      to.keys.push(made[i].key);
    }
  }
  const spots = laid.current?.spots ?? [];

  const [hover, setHover] = useState<{ i: number; box: { left: number; top: number; size: number }; live: boolean } | null>(null);
  /** The plant under the mouse, by its outline: squares overlap, plants don't. */
  const under = (x: number, y: number) => spots.findIndex((s, i) => {
    const u = (x - s.left) / s.size, v = (y - s.top) / s.size, o = outlines.get(urls[i]!)!;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (o.full[Math.min(N - 1, Math.max(0, Math.floor(v * N) + b)) * N + Math.min(N - 1, Math.max(0, Math.floor(u * N) + a))]) return true;
    return false;
  });
  const at = (e: React.PointerEvent | React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { i: under(e.clientX - r.left, e.clientY - r.top), r };
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    if (name.current) name.current.style.translate = `${Math.min(innerWidth - 150, e.clientX + 16)}px ${e.clientY + 14}px`;
    const { i, r } = at(e);
    if (i === (hover?.i ?? -1)) return;
    const s = spots[i];
    setHover(s ? { i, box: { left: r.left + s.left, top: r.top + s.top, size: s.size }, live: false } : null);
  };
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  return (
    <div className="pl-index" ref={box} onScroll={() => setHover(null)}>
      <div className={hover ? "pl-sheet over" : "pl-sheet"} style={{ height: laid.current?.sheet.height }} onPointerMove={move} onPointerLeave={() => setHover(null)} onClick={(e) => { const { i } = at(e); if (i >= 0) made[i].open(); }}>
        {spots.map((s, i) => (
          <div key={made[i].key}>
            <button type="button" aria-label={`${made[i].name}: open in Construct`} onClick={(e) => { if (!e.detail) made[i].open(); }} style={{ left: s.left, top: s.top, width: s.size, height: s.size }}>
              <img src={urls[i]} alt="" className={hover?.live && hover.i === i ? "away" : ""} />
            </button>
            <span style={{ left: s.tagX, top: s.tagY }}>{String(i + 1).padStart(2, "0")}</span>
          </div>
        ))}
      </div>
      {baker}
      {hover && !still && <PlantBloom key={made[hover.i].key} spec={made[hover.i].spec} box={hover.box} onReady={() => setHover((h) => h && { ...h, live: true })} />}
      <div className={hover ? "pl-sheet-name show" : "pl-sheet-name"} ref={name} aria-hidden>{hover ? made[hover.i].name : ""}</div>
    </div>
  );
}
