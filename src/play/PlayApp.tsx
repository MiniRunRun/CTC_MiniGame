// Player site (the public page): Title → Construct 造花 (row + editor) → Botanical Garden 植物园.
// Players never see the owner's tools (Flower Builder #builder, Lab #lab, Digital Garden #digital).
// Layout and flow: docs/GARDEN_UX.md §8 (owner's sketches). This is a working skeleton to build on.
import { useEffect, useRef } from "react";
import "./play.css";
import "./motion";
import { usePlay } from "./playStore";
import { ConstructRow, FlowerEditor } from "./Construct";
import { Botanical } from "./Botanical";

function Title() {
  return (
    <button type="button" className="pl-title-screen" onClick={() => usePlay.getState().go("construct")}>
      <h1>Cyber<br />Garden</h1>
      <span>Click to start</span>
    </button>
  );
}

/** "?" shows every tip again. */
function Help() {
  return (
    <button type="button" className="pl-help" title="Show tips again" onClick={() => usePlay.setState({ seen: {} })}>?</button>
  );
}

// Hover light: tell the hovered control where the pointer is (--mx / --my in px), so its soft light follows the pointer
// (play.css "Hover light").
const GLASS = ".pl-pill, .pl-arrow, .pl-help, .pl-chip, .pl-tools button, .pl-dial, .pl-app .ghost, .pl-app .pattern-picker button, .pl-app .choice button, .ed-grid button, .ed-save, .ed-rand, .ed-navpill button, .ed-menu, .ed-drawer-tab, .ed-menu-list button, .ed-class-row button";
export function useGlassPointer() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(GLASS) as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      // As percentages of the box, so it also lands right inside the zoomed editor UI.
      el.style.setProperty("--mx", `${((x / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${((y / r.height) * 100).toFixed(1)}%`);
      el.style.setProperty("--px", (x / r.width).toFixed(3));
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);
}

// English only (owner, 2026-12-08): the shared editors (ui/Panel, MaterialEditors …) carry bilingual labels like
// "Number 数量" for the owner tools. On the player site the Chinese is taken out as text is rendered: text nodes and
// the title / placeholder / aria-label attributes under .pl-app. React never reads text back, so editing the nodes is safe.
const CJK = /[\u2E80-\u2FFF\u3000-\u303F\u3040-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]+/g;
const ATTRS = ["title", "placeholder", "aria-label"];
function strip(t: string) {
  if (!CJK.test(t)) return t;
  CJK.lastIndex = 0;
  return t.replace(CJK, " ").replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s*·\s*(?=$|·)/g, "").replace(/\s{2,}/g, " ").trim();
}
function useEnglishOnly(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const fixText = (n: Node) => {
      if (n.parentElement?.closest("input, textarea, script, style")) return;
      const v = n.nodeValue ?? "";
      const t = strip(v);
      if (t !== v) n.nodeValue = t;
    };
    const fixEl = (e: Element) => {
      for (const a of ATTRS) { const v = e.getAttribute(a); if (v) { const t = strip(v); if (t !== v) e.setAttribute(a, t); } }
    };
    const walk = (n: Node) => {
      if (n.nodeType === Node.TEXT_NODE) return fixText(n);
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      fixEl(n as Element);
      const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let c = w.nextNode(); c; c = w.nextNode()) c.nodeType === Node.TEXT_NODE ? fixText(c) : fixEl(c as Element);
    };
    walk(el);
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") fixText(m.target);
        else if (m.type === "attributes") fixEl(m.target as Element);
        else m.addedNodes.forEach(walk);
      }
    });
    mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return () => mo.disconnect();
  }, [root]);
}

export default function PlayApp() {
  const screen = usePlay((s) => s.screen);
  const root = useRef<HTMLDivElement>(null);
  useGlassPointer();
  useEnglishOnly(root);
  return (
    <div className="pl-app" ref={root}>
      {screen === "title" && <Title />}
      {screen === "construct" && <ConstructRow />}
      {screen === "edit" && <FlowerEditor />}
      {screen === "garden" && <Botanical />}
      {screen !== "title" && <Help />}
    </div>
  );
}
