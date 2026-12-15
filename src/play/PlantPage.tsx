// One plant as large as the page (owner, 2026-12-14): the plant in the middle, its name across the frame, part of it
// (frameWord.ts), its own numbers along the top. Construct's row (Row.tsx) is made of it; the Gallery's plants open there too.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { shapesOf, type PlantSpec } from "../plant/spec";
import { timingOf } from "../plant/growth";
import { PlantStage, type Outline } from "./PlantStage";
import { useHold } from "./hold";
import { frameWord, hungWord, type Blob } from "./frameWord";
import { BAND } from "./PanelFrame";
import { useSmall } from "./small";
import { useTitleFont } from "./titleFont";
import { isPreset } from "./examples";
import { responseOf } from "../plant/response";

interface Shown { key: string; name: string; spec: PlantSpec }

const part = (n: number, one: string, many = one + "s") => (n > 0 ? [`${n} ${n === 1 ? one : many}`] : []);
/** The plant's own numbers (owner, 2026-12-14: "its parameters, like how it stands wind and water"): what the garden's
 *  wind, sun and water do to it (plant/response.ts), how long it lives, and how it is built. All read from the plant. */
function numbers(spec: PlantSpec) {
  const r = responseOf(spec), { stem, petals, leaves, center, sepals, fruit } = spec.parts, mode = spec.architecture.mode, time = timingOf(spec.growth, shapesOf(spec)).timing;
  const pc = (v: number) => `${Math.round(100 * Math.min(1, Math.max(0, v)))}%`;
  const blooms = mode !== "none" && petals.shape.count > 0;
  return [
    `Wind resistance ${pc((1.8 - r.flex) / 1.5)}`, `Drought resistance ${pc(1 - (r.waterOpt - r.waterRange) / 100)}`, `Water tolerance ${pc((r.waterOpt + r.waterRange) / 100)}`,
    `Shade tolerance ${pc(1 - (r.sunOpt - r.sunRange) / 100)}`, `Sun tolerance ${pc((r.sunOpt + r.sunRange) / 100)}`, `Sun tracking ${pc((r.turn - 0.2) / 1.4)}`,
    `Best at sun ${Math.round(r.sunOpt)} and water ${Math.round(r.waterOpt)}`,
    `Sprouts in ${Math.round(time.germinate)} days`, ...(blooms ? [`Flowers for ${Math.round(time.flowering)} days`] : []), `Lives ${Math.round(time.life)} days`,
    `${stem.shape.shape[0].toUpperCase()}${stem.shape.shape.slice(1)} stem of ${Math.round(stem.shape.length * 100)} cm`, ...part(stem.shape.branches, "branch", "branches"),
    ...(leaves.shape.count > 0 ? [`${leaves.shape.count} ${leaves.shape.arrangement} ${leaves.shape.shape} ${leaves.shape.count === 1 ? "leaf" : "leaves"}`] : []),
    ...(blooms ? [`${petals.shape.count} ${petals.shape.shape} ${petals.shape.count === 1 ? "petal" : "petals"}${petals.shape.layers > 1 ? ` in ${petals.shape.layers} layers` : ""}`, `Heart: ${center.shape.type}`, ...part(sepals.shape.count, "sepal"), ...part(sepals.shape.budCount, "bud")] : []),
    ...part(fruit.shape.count, "fruit", "fruits"),
  ];
}
/** Who made it and when: a flower's id begins with the moment it was made (playStore.ts newId). */
/** A preset is "Made by you" too (owner, 2026-12-14); once it is changed and saved, the time of that stands there. */
export function from({ id, spec, changed }: { id: string; spec: PlantSpec; changed?: number }) {
  if (!changed && isPreset(spec)) return ["Made by you", "Preset"];
  const at = new Date(changed ?? parseInt(id.slice(1, 9), 36));
  if (!(at.getFullYear() > 2025 && at.getFullYear() < 2100)) return ["Made by you"];
  return ["Made by you", at.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }), at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })];
}

const FOOT = 0.895, TOP = 0.135; // of the page: where the plant stands, and where it may begin

const AHEAD = 900; // ms after a plant is there, the next one is begun
const COMES = 4400; // ms: a name across the middle coming in
/** Very slow to start and very slow to end, quick in between (owner, 2026-12-14: "start and end are right, the middle faster");
 *  it begins where the first stroke is about to show. */
const slow = (t: number) => { const half = (u: number) => 0.229 * u ** 2 + 0.271 * u ** 4; return 0.13 + 0.87 * (t < 0.5 ? half(2 * t) : 1 - half(2 - 2 * t)); };
/** The name, drawn in the frame's own picture, or in one of its own where a look has no frame. */
function Name({ text = "", w, h, blobs, mid }: { text?: string; w: number; h: number; blobs?: Blob[]; mid: number }) {
  const font = useTitleFont(), [frame, setFrame] = useState<Element | null>(null);
  useEffect(() => setFrame(document.querySelector(".pl-screen > .pl-frame")), []);
  const hung = useMemo(() => (font && w ? hungWord(text, font, w, h, BAND, h * 0.27, mid * h) : null), [text, font, w, h, mid]);
  // it comes in once for every name, when the screen is there to be seen; not again when the window changes
  const line = useRef<SVGPathElement>(null), came = useRef(""), seen = useHold((s) => s.phase !== "load");
  useLayoutEffect(() => {
    const el = line.current;
    if (!hung || !el) return;
    if (came.current === text || matchMedia("(prefers-reduced-motion: reduce)").matches) return el.setAttribute("d", hung.path);
    el.setAttribute("d", "");
    if (!seen) return;
    let frame = 0, t0 = 0;
    const draw = (now: number) => {
      t0 ||= now;
      const t = Math.min(1, (now - t0) / COMES);
      el.setAttribute("d", hung.at(slow(t)));
      if (t < 1) frame = requestAnimationFrame(draw); else came.current = text;
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [hung, text, seen, frame]);
  const still = useMemo(() => (font && w && blobs?.length ? frameWord("", font, w, h, BAND, 1, blobs) : ""), [font, w, h, blobs]);
  const path = <>{still && <path className="pl-one-blobs" d={still} fillRule="evenodd" />}{hung && <path ref={line} className="pl-one-hung" fillRule="evenodd" />}</>;
  return <><h1 className="pl-one-name">{text}</h1>{frame ? createPortal(path, frame) : <svg className="pl-one-own" aria-hidden>{path}</svg>}</>;
}

/** Where the bubbles at the foot of the page stand (`.pl-blob` in `root`); the same list until one of them moves. */
function useBlobs(root: React.RefObject<HTMLElement | null>, name?: string) {
  const [blobs, setBlobs] = useState<Blob[]>([]);
  useLayoutEffect(() => {
    const all = [...root.current!.querySelectorAll<HTMLElement>(".pl-blob")];
    const look = () => {
      const o = root.current!.getBoundingClientRect(), now = all.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height }; }).filter((b) => b.w > 0);
      setBlobs((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
    };
    look();
    const see = new ResizeObserver(look);
    for (const e of [root.current!, ...all]) see.observe(e);
    return () => see.disconnect();
  }, [root, name]);
  return blobs;
}

/** One plant as large as the page, its name in the frame. Dragging turns it; the wheel and the arrow keys go to the next
 *  one. `children`: the words and buttons on the frame. */
export function BigPlant({ one, next, haze, mid, onStep, onReady, children }: { /** The name's middle (of the page's height). */ mid: number; one?: Shown; /** The plant that will probably come next: made ready unseen, while this one is looked at. */ next?: Shown; haze: boolean; onStep: (d: 1 | -1) => void; onReady?: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [room, setRoom] = useState({ w: 0, h: 0 }), [ready, setReady] = useState<ReadonlySet<string>>(new Set()), [ahead, setAhead] = useState<Shown>();
  const { small, tall, panels } = useSmall();
  const blobs = useBlobs(box, one?.key);
  const outlines = useRef(new Map<string, Outline>()).current, none = useRef<string | null>(null), turned = useRef(0), x = useRef<number | null>(null), wheel = useRef({ sum: 0, until: 0 });
  useEffect(() => {
    const see = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }));
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const plants = !one ? [] : ahead && ahead.key !== one.key ? [one, ahead] : [one], there = !!one && ready.has(one.key);
  // only one is made ahead: all of them would fill the memory. A moment later, so this one comes in undisturbed
  const nextKey = next?.key;
  useEffect(() => {
    if (!there || !next || nextKey === one?.key) return;
    const t = setTimeout(() => setAhead(next), AHEAD);
    return () => clearTimeout(t);
  }, [there, nextKey, one?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = plants.map((p) => p.key).join();
  useEffect(() => setReady((r) => { const left = [...r].filter((k) => keys.split(",").includes(k)); return left.length === r.size ? r : new Set(left); }), [keys]); // the others are no longer there
  const step = useRef(onStep);
  step.current = onStep;
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.key === "ArrowRight") step.current(1); else if (e.key === "ArrowLeft") step.current(-1); };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
  /** Its outline through a whole turn stands in the middle of the page and fills the height, or the width between the texts. */
  const place = (key: string) => {
    const o = outlines.get(key);
    if (!o || key !== one?.key || !room.w) return null;
    const top = small && tall ? (panels ? 0.25 : 0.12) : TOP; // upright, its numbers stand above it
    // in the very middle of the page, however big or small (owner, 2026-12-14): as high as fits evenly above and below it
    const half = Math.min(0.5 - top, FOOT - 0.5);
    const size = Math.min((2 * half * room.h) / o.h, (room.w * (small && tall ? 0.8 : 0.62)) / o.w);
    return { left: room.w / 2 - (o.x + o.w / 2) * size, top: room.h / 2 - (o.y + o.h / 2) * size, size };
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.button !== 0) return;
    x.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onWheel = (e: React.WheelEvent) => { // as in Construct's row: one swipe, one plant
    const w = wheel.current, now = performance.now();
    if (now < w.until || (e.target as HTMLElement).closest(".pl-float")) return;
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    w.sum += e.deltaMode === 1 ? d * 30 : d;
    if (Math.abs(w.sum) < 60) return;
    onStep(w.sum > 0 ? 1 : -1);
    w.sum = 0;
    w.until = now + 700;
  };
  return (
    <div className="pl-one" ref={box} onPointerDown={down} onWheel={onWheel} onPointerMove={(e) => { if (x.current !== null) { turned.current += (e.clientX - x.current) * 0.012; x.current = e.clientX; } }} onPointerUp={() => { x.current = null; }} onPointerCancel={() => { x.current = null; }}>
      {(one || !!blobs.length) && <Name text={one?.name} w={room.w} h={room.h} blobs={blobs} mid={mid} />}
      <div className={there ? "pl-one-plant ready" : "pl-one-plant"} aria-hidden>
        <PlantStage plants={plants} place={place} hover={none} relief={haze} begin={() => 0} large turned={turned}
          onOutline={(key, o) => { outlines.set(key, o ?? { x: 0, y: 0, w: 1, h: 1, full: new Uint8Array() }); setReady((r) => new Set(r).add(key)); if (key === one?.key) onReady?.(); }} />
      </div>
      {children}
    </div>
  );
}
export const Numbers = ({ spec }: { spec: PlantSpec }) => <p className="pl-one-all">{numbers(spec).map((t, i, all) => <span key={t}>{t.split(/(\d[\d.]*%?)/).map((s, k) => k % 2 ? <i key={k}>{s}</i> : s)}{i < all.length - 1 && ", "}</span>)}</p>;
