// Player site (the public page): Title → Construct 造花 (row + editor) → Botanical Garden 植物园.
// Players never see the owner's tools (Flower Builder #builder, Lab #lab, Digital Garden #digital).
// Layout and flow: docs/GARDEN_UX.md §8 (owner's sketches). This is a working skeleton to build on.
import { useEffect } from "react";
import "./play.css";
import { usePlay } from "./playStore";
import { ConstructRow, FlowerEditor } from "./Construct";
import { Botanical } from "./Botanical";

function Title() {
  return (
    <button type="button" className="pl-title-screen" onClick={() => usePlay.getState().go("construct")}>
      <h1>Cyber<br />Garden</h1>
      <span>点击开始 · click to start</span>
    </button>
  );
}

/** "?" shows every tip again. */
function Help() {
  return (
    <button type="button" className="pl-help" title="再看一遍提示" onClick={() => usePlay.setState({ seen: {} })}>?</button>
  );
}

// Liquid-glass buttons: tell the hovered button (pills and the small controls) where the pointer is, so its light spot (::after)
// follows it and its gloss band leans toward it (see play.css "Liquid-glass interaction").
const GLASS = ".pl-pill, .pl-arrow, .pl-help, .pl-chip, .pl-tools button, .pl-dial, .pl-app .ghost, .pl-app .pattern-picker button";
function useGlassPointer() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(GLASS) as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      el.style.setProperty("--mx", `${x}px`);
      el.style.setProperty("--my", `${y}px`);
      el.style.setProperty("--dx", `${((x / r.width - 0.5) * 0.12 * r.width).toFixed(1)}px`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);
}

export default function PlayApp() {
  const screen = usePlay((s) => s.screen);
  useGlassPointer();
  return (
    <div className="pl-app">
      {screen === "title" && <Title />}
      {screen === "construct" && <ConstructRow />}
      {screen === "edit" && <FlowerEditor />}
      {screen === "garden" && <Botanical />}
      {screen !== "title" && <Help />}
    </div>
  );
}
