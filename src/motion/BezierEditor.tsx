// Curve graph for #motion (owner, 2026-12-09: "a graph to adjust the animation curve, so I can design it in that
// panel"). A CSS cubic-bezier drawn as time (→) against progress (↑): drag the two round handles to shape it.
// x stays 0–1 (CSS requires it); y may go past 0–1 for an overshoot (above the dashed "end" line) or a wind-up.
// Presets set common curves; ▶ plays a dot along a track with the curve and time, so you see the feel, not only
// the shape.
import { useRef, useState } from "react";

export interface Bezier { x1: number; y1: number; x2: number; y2: number }

const PRESETS: { label: string; b: Bezier }[] = [
  { label: "Linear", b: { x1: 0, y1: 0, x2: 1, y2: 1 } },
  { label: "Ease", b: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } },
  { label: "Ease-out", b: { x1: 0.2, y1: 0.8, x2: 0.2, y2: 1 } },
  { label: "Snappy", b: { x1: 0.05, y1: 0.9, x2: 0.1, y2: 1 } },
  { label: "In-out", b: { x1: 0.65, y1: 0, x2: 0.35, y2: 1 } },
  { label: "Overshoot", b: { x1: 0.3, y1: 1.45, x2: 0.5, y2: 1 } },
];

// Graph space: x 0–1 over the inner width; y from -0.5 (bottom) to 1.5 (top), so overshoot fits.
const W = 220, H = 220, PAD = 16, Y_MIN = -0.5, Y_MAX = 1.5;
const px = (x: number) => PAD + x * (W - 2 * PAD);
const py = (y: number) => PAD + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * (H - 2 * PAD);
const r2 = (v: number) => Math.round(v * 100) / 100;

export default function BezierEditor({ value, time, onChange }: { value: Bezier; time: number; onChange: (b: Bezier) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<1 | 2 | null>(null);
  const [play, setPlay] = useState(0); // bump to replay the preview

  const toGraph = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const gx = ((e.clientX - r.left) / r.width) * W, gy = ((e.clientY - r.top) / r.height) * H;
    const x = Math.min(1, Math.max(0, (gx - PAD) / (W - 2 * PAD)));
    const y = Math.min(Y_MAX, Math.max(Y_MIN, Y_MAX - ((gy - PAD) / (H - 2 * PAD)) * (Y_MAX - Y_MIN)));
    return { x: r2(x), y: r2(y) };
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const { x, y } = toGraph(e);
    onChange(drag.current === 1 ? { ...value, x1: x, y1: y } : { ...value, x2: x, y2: y });
  };
  const down = (h: 1 | 2) => (e: React.PointerEvent) => {
    drag.current = h;
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const up = () => { if (drag.current) { drag.current = null; setPlay((n) => n + 1); } };

  const { x1, y1, x2, y2 } = value;
  const css = `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
  return (
    <div className="mo-bez">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Curve 曲线">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t} className="grid">
            <line x1={px(t)} x2={px(t)} y1={py(Y_MAX)} y2={py(Y_MIN)} />
            <line x1={px(0)} x2={px(1)} y1={py(t)} y2={py(t)} />
          </g>
        ))}
        <line className="end" x1={px(0)} x2={px(1)} y1={py(1)} y2={py(1)} />
        <line className="end" x1={px(0)} x2={px(1)} y1={py(0)} y2={py(0)} />
        <line className="arm" x1={px(0)} y1={py(0)} x2={px(x1)} y2={py(y1)} />
        <line className="arm" x1={px(1)} y1={py(1)} x2={px(x2)} y2={py(y2)} />
        <path d={`M${px(0)},${py(0)} C${px(x1)},${py(y1)} ${px(x2)},${py(y2)} ${px(1)},${py(1)}`} />
        <circle className="end-dot" cx={px(0)} cy={py(0)} r="3" />
        <circle className="end-dot" cx={px(1)} cy={py(1)} r="3" />
        <circle className="handle" cx={px(x1)} cy={py(y1)} r="7" onPointerDown={down(1)} />
        <circle className="handle" cx={px(x2)} cy={py(y2)} r="7" onPointerDown={down(2)} />
        <text x={px(0)} y={H - 2}>time →</text>
        <text x={4} y={py(1) - 4}>end</text>
      </svg>
      <div className="mo-bez-track" onClick={() => setPlay((n) => n + 1)} title="Click to play 点击播放">
        <i key={play} style={{ animationDuration: `${time}s`, animationTimingFunction: css }} />
      </div>
      <div className="mo-bez-presets">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => { onChange(p.b); setPlay((n) => n + 1); }}>{p.label}</button>
        ))}
      </div>
      <code>{css}</code>
    </div>
  );
}
