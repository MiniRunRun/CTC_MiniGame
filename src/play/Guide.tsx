// Guide bubbles (owner, 2026-12-13: "at the start of Construct, bubbles that show players how to begin"): a few short
// steps, each in a bubble that points at the thing it is about. Only on the first visit to a screen: it counts as seen
// (playStore.seen) from the moment it starts, also when the player leaves halfway (owner, 2026-12-13). "?" and Tips bring it
// back. The page stays usable meanwhile: doing the thing itself is as good as pressing Next.
import { useEffect, useRef, useState } from "react";
import { useHold } from "./hold";
import { usePlay } from "./playStore";

export interface GuideStep {
  /** CSS selector of what it points at; if that is not on the screen, the step is skipped. */
  at: string;
  text: string;
  /** Which side of it the bubble stands on. */
  side: "top" | "bottom" | "left" | "right";
  /** Doing it starts what the guide waits for (`wait`), so it is done then. */
  starts?: boolean;
}
const GAP = 16, EDGE = 12;

/** `wait`: keep out of the way for now (the garden is growing), and go on afterwards. */
export function Guide({ id, steps, wait: busy = false }: { id: string; steps: GuideStep[]; wait?: boolean }) {
  const wait = useHold((s) => s.phase !== "still") || busy; // not before the screen stands
  const seen = usePlay((s) => !!s.seen[id]);
  const [n, setN] = useState(0), [on, setOn] = useState(!seen);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!seen) { setN(0); setOn(true); usePlay.getState().seeTip(id); } }, [seen, id]);
  const step = steps[n], starts = !!step?.starts;
  useEffect(() => { if (busy && starts) setN((k) => k + 1); }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  // follows its target: panels slide in and fold, the window changes size
  useEffect(() => {
    if (!on || wait || !step) return;
    let frame = 0, missing = 0;
    const place = () => {
      frame = requestAnimationFrame(place);
      const b = box.current;
      let t = document.querySelector(step.at)?.getBoundingClientRect();
      if (t && t.width > innerWidth * 0.6) t = new DOMRect(t.left + t.width / 2 - 90, t.top, 180, t.height); // the whole stage: what stands in its middle
      if (!b) return;
      if (!t || !t.width) {
        if (++missing > 90) setN((k) => k + 1);
        return;
      }
      missing = 0;
      const w = b.offsetWidth, h = b.offsetHeight, cx = t.left + t.width / 2, cy = t.top + t.height / 2;
      let x = step.side === "left" ? t.left - w - GAP : step.side === "right" ? t.right + GAP : cx - w / 2;
      let y = step.side === "top" ? t.top - h - GAP : step.side === "bottom" ? t.bottom + GAP : cy - h / 2;
      x = Math.min(innerWidth - w - EDGE, Math.max(EDGE, x));
      y = Math.min(innerHeight - h - EDGE, Math.max(EDGE, y));
      b.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      b.style.setProperty("--tx", `${Math.min(w - 26, Math.max(26, cx - x))}px`); // where its tail points
      b.style.setProperty("--ty", `${Math.min(h - 22, Math.max(22, cy - y))}px`);
      b.style.visibility = "visible";
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [on, wait, step?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || wait || !step) return null;
  const last = n === steps.length - 1;
  return (
    <div className={`pl-guide ${step.side}`} ref={box} role="note" aria-live="polite">
      <div key={n} className="pl-guide-in">
        <p>{step.text}</p>
        <div>
          <span>{n + 1} / {steps.length}</span>
          {!last && <button type="button" onClick={() => setOn(false)}>Skip</button>}
          <button type="button" className="on" onClick={() => setN(n + 1)}>{last ? "Start" : "Next"}</button>
        </div>
      </div>
    </div>
  );
}
