// The brush dial, bottom left in Haze (owner, 2026-12-13): circles inside each other, each with a dot on it. Pull a dot
// outward and its circle gets bigger and so does its value; push it in and both get smaller.
//   outer    how big the tool works (Size, Width …)
//   middle   the tool's second amount (Plant: Spread; Care: Strength; Grass: Density …)
//   inner    Plant: Seeds in one dab, drawn as dots; Spread draws them together or apart
// The number shows beside the circle only while it is being changed.
// A circle the tool has no use for is not there. Arrow keys work on the dots too.
import { useEffect, useRef, useState } from "react";
import { useGarden } from "../garden/gardenStore";
import { isDrawn } from "../garden/props";

interface Amount { label: string; value: number; min: number; max: number; step: number; text: string; set: (v: number) => void }

const m = (v: number) => `${v.toFixed(2)} m`, pc = (v: number) => `${Math.round(v * 100)}%`;

/** What the circles change for the tool in hand, from the outside in. */
function useAmounts(tool: string | null): (Amount | undefined)[] {
  const b = useGarden((s) => s.brush);
  const s = useGarden((s) => s.propSize), thick = useGarden((s) => s.tubeThick), rise = useGarden((s) => s.tubeRise), rock = useGarden((s) => s.rockThick);
  const type = useGarden((s) => s.propType), editing = useGarden((s) => s.editing);
  const prop = useGarden((s) => s.props.find((p) => p.id === s.selProp));
  const top = useGarden((s) => s.topiaries.find((t) => t.id === s.selTopiary));
  const g = useGarden.getState();
  const a = (label: string, value: number, min: number, max: number, step: number, text: (v: number) => string, set: (v: number) => void): Amount => ({ label, value, min, max, step, text: text(value), set });
  const size = (min: number, max: number) => a("Size", b.radius, min, max, 0.05, m, (radius) => g.setBrush({ radius }));
  const density = (d: number) => a("Density", b.grassDensity ?? d, 0, 1, 0.05, pc, (grassDensity) => g.setBrush({ grassDensity }));
  const strength = () => a("Strength", b.strength ?? 0.5, 0.05, 1, 0.05, pc, (strength) => g.setBrush({ strength }));
  switch (tool) {
    case "seeds": return [
      (b.how ?? "brush") === "brush" ? size(0.1, 3) : a("Spacing", b.space ?? 1.2, 0.8, 1.8, 0.1, (v) => `${v.toFixed(1)}×`, (space) => g.setBrush({ space })),
      a("Spread", b.spread ?? 1, 0, 1, 0.05, pc, (spread) => g.setBrush({ spread })),
      (b.how ?? "brush") === "brush" ? a("Seeds", b.density, 1, 10, 1, String, (density) => g.setBrush({ density })) : undefined,
    ];
    case "grass": return [size(0.1, 3), density(0.6)];
    case "path": return [a("Width", b.radius * 2, 0.2, 5, 0.05, m, (w) => g.setBrush({ radius: w / 2 }))];
    case "ground": return b.mode === "pebble" ? [size(0.1, 3), density(0.7)]
      : [size(0.2, 3.5), (b.sign ?? 1) > 0 ? a("Height", b.moundHeight ?? 0.4, 0.05, 1.2, 0.05, m, (moundHeight) => g.setBrush({ moundHeight })) : undefined];
    case "sun": case "water": case "nutr": return [size(0.1, 3), strength()];
    case "wind": return [size(0.1, 3), (b.sign ?? 1) > 0 ? strength() : undefined];
    case "thin": case "clean": case "erase": case "select": return [size(0.1, 3)];
    case "objects":
      if (editing) return prop ? [
        a(isDrawn(prop.type) ? "Scale" : "Size", prop.size, 0.3, 2.5, 0.05, isDrawn(prop.type) ? pc : m, (size) => g.updateProp(prop.id, { size })),
        a("Turn", Math.round(((prop.rot * 180) / Math.PI + 360) % 360), 0, 355, 5, (v) => `${v}°`, (d) => g.updateProp(prop.id, { rot: (d * Math.PI) / 180 })),
      ] : [];
      if (type === "scholar") return [a("Thickness", rock, 0.08, 0.4, 0.01, (v) => `${Math.round(v * 200)} cm`, (rockThick) => useGarden.setState({ rockThick }))];
      return type === "tube"
        ? [a("Thickness", thick, 0.01, 0.2, 0.005, (v) => `${Math.round(v * 200)} cm`, (tubeThick) => useGarden.setState({ tubeThick })), a("Rise", rise, 0, 2, 0.05, m, (tubeRise) => useGarden.setState({ tubeRise }))]
        : [a("Size", s, 0.3, 2.5, 0.05, m, (propSize) => useGarden.setState({ propSize }))];
    case "topiary": return top
      ? [a("Width", top.w, 0.15, 8, 0.05, m, (w) => g.updateTopiary(top.id, { w })), a("Height", top.h, 0.1, 3, 0.05, m, (h) => g.updateTopiary(top.id, { h }))]
      : [a("Size", b.topiarySize ?? 1, 0.2, 4, 0.05, m, (topiarySize) => g.setBrush({ topiarySize })), a("Height", b.topiaryHeight ?? 1, 0.1, 3, 0.05, m, (topiaryHeight) => g.setBrush({ topiaryHeight }))];
    default: return [];
  }
}

/** Where on each circle the dot starts (degrees, clockwise from the right). */
const START = [-52, 90, 200];
/** The smallest and biggest radius of each circle, by how many there are. The outer one gets the most room, and each moves
 *  alone: pulling one never changes another (owner, 2026-12-13). Later that day: 1.5 × as large in the same tile, so the
 *  smallest ones start larger and a circle has less room to grow. */
const ROOM = [
  [{ min: 26, max: 98 }],
  [{ min: 79, max: 98 }, { min: 18, max: 60 }],
  [{ min: 79, max: 98 }, { min: 42, max: 67 }, { min: 14, max: 36 }],
];
function circles(amounts: (Amount | undefined)[]) {
  const room = ROOM[Math.max(0, amounts.filter(Boolean).length - 1)];
  return START.map((_, i) => { const r = room[i] ?? room[room.length - 1]; return { ...r, r: r.min + (r.max - r.min) * (amounts[i] ? part(amounts[i]!) : 0.5) }; });
}
const EASY = 1.25, PULL = 40; // the shortest way for the mouse from least to most; // the mouse goes this much farther than the dot, so a small circle can still be set finely
const part = (x: Amount) => Math.min(1, Math.max(0, (x.value - x.min) / (x.max - x.min)));
const put = (x: Amount, t: number) => {
  const v = x.min + Math.round((Math.min(1, Math.max(0, t)) * (x.max - x.min)) / x.step) * x.step;
  const to = Number(Math.min(x.max, v).toFixed(3));
  if (to !== x.value) x.set(to);
};

export function GardenDial({ tool }: { tool: string | null }) {
  const amounts = useAmounts(tool);
  const [at, setAt] = useState(START); // each dot stays where it was let go
  const [shown, setShown] = useState<{ i: number; leaving: boolean } | null>(null); // whose number is shown
  useEffect(() => {
    if (!shown?.leaving) return;
    const t = window.setTimeout(() => setShown(null), 900);
    return () => window.clearTimeout(t);
  }, [shown]);
  const held = useRef<{ i: number; from: number; t: number } | null>(null);
  const rings = circles(amounts), size = rings.map((r) => r.r);
  const dot = (i: number) => { const a = (at[i] * Math.PI) / 180; return [100 + Math.cos(a) * size[i], 100 + Math.sin(a) * size[i]]; };
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), k = 200 / box.width;
    return [(e.clientX - box.left) * k, (e.clientY - box.top) * k];
  };
  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    const [x, y] = point(e), d = Math.hypot(x - 100, y - 100);
    // the dot under the mouse, else the circle whose line is nearest
    let best = -1, near = Infinity;
    amounts.forEach((a, i) => {
      if (!a) return;
      const [hx, hy] = dot(i), away = Math.hypot(x - hx, y - hy) < 13 ? -1 : Math.abs(d - size[i]);
      if (away < near) { near = away; best = i; }
    });
    if (best < 0 || near > 14) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = { i: best, from: d, t: part(amounts[best]!) };
    setShown({ i: best, leaving: false });
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const h = held.current, x = h && amounts[h.i];
    if (!x) return;
    const [px, py] = point(e), r = rings[h.i];
    put(x, h.t + (Math.hypot(px - 100, py - 100) - h.from) / Math.max((r.max - r.min) * EASY, PULL));
    setAt((a) => a.map((v, i) => (i === h.i ? (Math.atan2(py - 100, px - 100) * 180) / Math.PI : v)));
  };
  const up = () => { if (held.current) setShown({ i: held.current.i, leaving: true }); held.current = null; };
  // the number stands in the corner of the tile nearest to the dot: beside the circles, never on them
  const number = shown && amounts[shown.i], [nx, ny] = number ? dot(shown.i) : [0, 0];
  const seeds = amounts[2];
  return (
    <>
    <div className="pl-dial-name">Brush</div>
    <div className={amounts[0] ? "pl-dial2" : "pl-dial2 off"}>
      <svg viewBox="0 0 200 200" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {START.map((_, i) => (amounts[i] || i === 0) && <circle key={i} className={`disc d${i}`} cx={100} cy={100} r={size[i]} />)}
        {seeds && (
          <g className="pic">
            {Array.from({ length: seeds.value }, (_, i) => { // golden-angle spread, as the seeds of one dab lie
              const a = i * 2.39996, d = size[2] * 0.82 * (0.25 + 0.75 * (amounts[1] ? part(amounts[1]) : 1)) * Math.sqrt((i + 0.5) / seeds.value);
              return <circle key={i} cx={100 + Math.cos(a) * d} cy={100 + Math.sin(a) * d} r={2.2} />;
            })}
          </g>
        )}
        {amounts.map((x, i) => {
          if (!x) return null;
          const [hx, hy] = dot(i);
          return (
            <circle key={i} className={`dot p${i}`} cx={hx} cy={hy} r={7.5} role="slider" tabIndex={0} aria-label={x.label} aria-valuemin={x.min} aria-valuemax={x.max} aria-valuenow={x.value} aria-valuetext={x.text}
              onKeyDown={(e) => {
                const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
                if (!d) return;
                e.preventDefault();
                setShown({ i, leaving: true });
                put(x, part(x) + (d * x.step) / (x.max - x.min));
              }}><title>{`${x.label}: pull out for more, push in for less`}</title></circle>
          );
        })}
        {number && <text className={shown.leaving ? "num leaving" : "num"} x={nx < 100 ? -4 : 204} y={ny < 100 ? 10 : 198} textAnchor={nx < 100 ? "start" : "end"}>{number.text}</text>}
      </svg>
    </div>
    </>
  );
}
