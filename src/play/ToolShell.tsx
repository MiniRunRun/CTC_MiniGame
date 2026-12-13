// The tool panel's body in Haze (owner, 2026-12-13: "try a free-form shape for this panel too, like the one on the
// left"): the console's counterpart on the right. A big shoulder, a tip pointing at the garden, and a small orb hanging
// from the bottom right that closes the panel; the same two flat colors, a band around a lighter screen. The outline is
// worked out from the panel's size, so every tool's panel fits in it.
import { useLayoutEffect, useRef, useState } from "react";

const BAND = 18;
function outline(w: number, h: number) {
  const tip = h * 0.62, n = (v: number) => Math.round(v * 10) / 10;
  const p = (...v: number[]) => v.map(n).join(" ");
  return `M${p(w * 0.3, 2)}C${p(w * 0.45, -5, w * 0.62, -3, w * 0.74, 4)}C${p(w * 0.92, 14, w, 44, w, 86)}`
    + `C${p(w, h * 0.42, w - 9, h * 0.5, w - 9, h * 0.62)}C${p(w - 9, h * 0.8, w - 4, h - 26, w - 4, h + 6)}`
    + `A34 34 0 0 1 ${p(w - 68.8, h + 20.4)}C${p(w - 76, h + 6, w - 92, h, w - 122, h)}C${p(w * 0.5, h, w * 0.3, h + 6, 38, h)}`
    + `C${p(12, h - 4, 3, h - 22, 2, h - 40)}C${p(0, h - 64 > tip + 20 ? h - 64 : tip + 20, -6, tip + 14, -21, tip + 5)}Q${p(-27, tip, -21, tip - 5)}`
    + `C${p(-2, tip - 16, 4, h * 0.5, 4, h * 0.42)}C${p(4, h * 0.12, w * 0.1, 8, w * 0.3, 2)}Z`;
}

export function ToolShell({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize([el.offsetWidth, el.offsetHeight]);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="pl-shell" ref={box}>
      {size && (
        <svg className="pl-shell-body" width={size[0]} height={size[1]} aria-hidden>
          <path d={outline(size[0], size[1])} strokeWidth={BAND} strokeLinejoin="round" />
          <circle cx={size[0] - 38} cy={size[1] + 6} r={34} />
        </svg>
      )}
      <div className="pl-shell-in">{children}</div>
      <button type="button" className="pl-shell-close" aria-label="Close" onClick={onClose}>×</button>
    </div>
  );
}
