// Player site (the public page): Title → Construct 造花 (row + editor) → Botanical Garden 植物园.
// Players never see the owner's tools (Flower Builder #builder, Lab #lab, Digital Garden #digital).
// Layout and flow: docs/GARDEN_UX.md §8 (owner's sketches). This is a working skeleton to build on.
import { useEffect, useRef, useState } from "react";
import { alive } from "../scene/alive";
import { Help } from "./Help";
import { SmallFold } from "./SmallFold";
import { smallClass, useSmall } from "./small";
import { LoadBar } from "./LoadBar";
import { HazeBackdrop } from "./haze";
import { LEAVE, held, startLoading, useHold, useLoading } from "./hold";
import { lookClass, useLook } from "./look";
import "./play.css";
import "./haze.css";
import "./motion";
import { usePlay } from "./playStore";
import { TitleScreen } from "./TitleScreen";
import { FlowerEditor } from "./Construct";
import { ConstructRow } from "./Row";
import { useHoverGlow } from "./hoverGlow";
import { useRelief } from "./relief";
import { Gallery } from "./Gallery";
import { Botanical } from "./Botanical";
import { renewPicture } from "./GrowRun";

/** "?" shows every tip again. */
// Hover light: tell the hovered control where the pointer is (--mx / --my in px), so its soft light follows the pointer
// (play.css "Hover light").
const GLASS = ".pl-con-tools button, .pl-con-name, .pl-pill, .pl-arrow, .pl-help, .pl-chip, .pl-tools button, .pl-dial, .pl-app .ghost, .pl-app .pattern-picker button, .pl-app .choice button, .ed-grid button, .ed-save, .ed-rand, .ed-navpill button, .pl-pull-item button, .ed-menu, .ed-drawer-tab, .ed-menu-list button, .ed-class-row button, .pl-look button, .ed-menu-look button, .ed-ask-row button";
// Tilt (owner, 2026-12-09: "on hover, a button leans left when the mouse goes left and right when it goes right:
// it tilts toward the mouse"). The side of the button under the pointer dips away (3D, with perspective), so the
// button leans toward wherever the pointer is, left/right and up/down. The angle is eased toward its target every
// frame: quick to follow (~90 ms), slower to settle back flat when the pointer leaves (~220 ms). Wide pills lean less,
// so their ends don't swing far. Off under reduced motion. Inline transform only; nothing in play.css sets transform
// on these buttons (their hover grow uses the separate `scale` property).
const TILT = { deg: 12, follow: 0.09, settle: 0.22, perspective: 520 };
/** Haze: what is picked lies in the paper, so it doesn't lean (owner, 2026-12-13: its hollow and its word came apart). */
const PRESSED = ".pl-app.haze .on";
type Tilt = { x: number; y: number; tx: number; ty: number };
const tilts = new Map<HTMLElement, Tilt>();
let tiltFrame = 0, tiltLast = 0;
function tiltStep(now: number) {
  const dt = Math.min(0.05, (now - (tiltLast || now)) / 1000);
  tiltLast = now;
  for (const [el, t] of tilts) {
    if (el.matches(PRESSED)) { t.tx = 0; t.ty = 0; }
    const k = 1 - Math.exp(-dt / (t.tx === 0 && t.ty === 0 ? TILT.settle : TILT.follow));
    t.x += (t.tx - t.x) * k;
    t.y += (t.ty - t.y) * k;
    if (t.tx === 0 && t.ty === 0 && Math.abs(t.x) < 0.02 && Math.abs(t.y) < 0.02) {
      el.style.transform = "";
      tilts.delete(el);
      continue;
    }
    el.style.transform = `perspective(${TILT.perspective}px) rotateX(${t.x.toFixed(2)}deg) rotateY(${t.y.toFixed(2)}deg)`;
  }
  tiltFrame = tilts.size ? requestAnimationFrame(tiltStep) : 0;
  if (!tiltFrame) tiltLast = 0;
}
function tiltTo(el: HTMLElement, tx: number, ty: number) {
  const t = tilts.get(el) ?? { x: 0, y: 0, tx: 0, ty: 0 };
  t.tx = tx;
  t.ty = ty;
  tilts.set(el, t);
  if (!tiltFrame) tiltFrame = requestAnimationFrame(tiltStep);
}

export function useGlassPointer() {
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(GLASS) as HTMLElement | null;
      for (const [o, t] of tilts) if (o !== el) { t.tx = 0; t.ty = 0; } // the one we left settles back
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      // As percentages of the box, so it also lands right inside the zoomed editor UI.
      el.style.setProperty("--mx", `${((x / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${((y / r.height) * 100).toFixed(1)}%`);
      el.style.setProperty("--px", (x / r.width).toFixed(3));
      if (still.matches || e.pointerType === "touch" || (el as HTMLButtonElement).disabled || el.matches(PRESSED)) return;
      const nx = Math.max(-1, Math.min(1, (x / r.width) * 2 - 1)), ny = Math.max(-1, Math.min(1, (y / r.height) * 2 - 1));
      const fit = (size: number) => Math.min(1, 130 / Math.max(size, 1)); // wide or tall boxes lean less
      tiltTo(el, -ny * TILT.deg * fit(r.height) * 0.8, nx * TILT.deg * fit(r.width));
    };
    const onLeave = () => { for (const t of tilts.values()) { t.tx = 0; t.ty = 0; } if (tilts.size && !tiltFrame) tiltFrame = requestAnimationFrame(tiltStep); };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      onLeave();
    };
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
  return t.replace(CJK, " ").replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s*·\s*(?=$|·)/g, "").replace(/\s{2,}/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\s*\/\s*$/, "").trim();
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

// Flat hover: in a group of choices, one white pill slides to the hovered button (play.css "Flat hover"). The pill is a
// plain DOM node appended to the group; React never touches it (it only inserts and removes its own children).
const GROUPS = ".ed-grid, .pl-app .choice, .ed-navpill, .pl-chips, .ed-menu-list, .pl-tools, .pl-look"
  // Haze: every row of choices, and the buttons under the flowers in Construct (owner, 2026-12-13: "I like it sliding to the next button")
  + ", .pl-app.haze :is(.ss-chips, .ss-start, .ed-locks, .pl-brush-opts, .pl-shape-row, .pl-shape-types, .pl-grow-spans, .pl-view)";
function useHoverPill() {
  useEffect(() => {
    let group: HTMLElement | null = null;
    const pillOf = (g: HTMLElement) => {
      let p = g.querySelector<HTMLElement>(":scope > .hover-pill");
      if (!p) {
        p = document.createElement("i");
        p.className = "hover-pill";
        p.setAttribute("aria-hidden", "true");
        g.classList.add("hover-group");
        g.appendChild(p);
      }
      return p;
    };
    const hide = () => {
      if (group) group.querySelector(":scope > .hover-pill")?.classList.remove("show");
      group = null;
    };
    const over = (e: PointerEvent) => {
      const item = (e.target as Element | null)?.closest?.("button") as HTMLButtonElement | null;
      const g = item?.parentElement?.matches(GROUPS) ? item.parentElement : null;
      // in the gap between two buttons of the same group: keep the pill where it is
      if (!item && group && (e.target as Element | null)?.closest?.(GROUPS) === group) return;
      if (g !== group) hide();
      if (!g || !item || item.disabled) return;
      const p = pillOf(g);
      // A fresh pill appears in place (fades in); after that it slides between items. Never outside the group: clamped
      // to the group's inner box (owner, 2026-12-09).
      // One that is still fading out slides on from where it stands.
      const fresh = !p.classList.contains("show") && +getComputedStyle(p).opacity < 0.05;
      p.classList.toggle("instant", fresh);
      const x0 = Math.max(item.offsetLeft, 0), y0 = Math.max(item.offsetTop, 0);
      const x1 = Math.min(item.offsetLeft + item.offsetWidth, g.clientWidth), y1 = Math.min(item.offsetTop + item.offsetHeight, g.clientHeight);
      p.style.width = `${Math.max(0, x1 - x0)}px`;
      p.style.height = `${Math.max(0, y1 - y0)}px`;
      p.style.translate = `${x0}px ${y0}px`;
      p.classList.add("show");
      group = g;
    };
    document.addEventListener("pointerover", over, { passive: true });
    document.addEventListener("pointerleave", hide);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("pointerleave", hide); };
  }, []);
}

/** Can this browser draw in 3D at all? Asked once; the try is given back at once. */
const draws3d = () => {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch { return false; }
};
export default function PlayApp() {
  const [can] = useState(draws3d);
  return can ? <Play /> : (
    <div className="pl-app pl-no-3d" role="alert">
      <p>Phytopia draws its plants in 3D, and this browser can't do that right now. Turn on hardware acceleration (WebGL) in the browser's settings, or open the page in another browser.</p>
    </div>
  );
}
function Play() {
  useState(() => { alive.on = true; }); // every flower here moves a little (scene/alive.ts)
  // `screen` is the one to show; it changes only after the old one has faded out (hold.ts)
  const to = usePlay((s) => s.screen);
  const [screen, setScreen] = useState(to);
  const root = useRef<HTMLDivElement>(null);
  const phase = useLoading(root, screen);
  useEffect(() => {
    if (to === screen) { if (useHold.getState().phase === "leave") useHold.setState({ phase: "still" }); return; }
    const change = () => { if (screen === "garden" && !held()) renewPicture(); /* nothing is seen now, so nothing stutters */ startLoading(to !== "gallery"); setScreen(to); };
    if (held()) return change();
    useHold.setState({ phase: "leave" });
    const t = setTimeout(change, LEAVE);
    return () => clearTimeout(t);
  }, [to, screen]);
  useGlassPointer();
  useHoverPill();
  useHoverGlow();
  useEnglishOnly(root);
  const look = useLook(), fit = useSmall();
  useRelief(root, look === "haze");
  return (
    <div className={`pl-app${lookClass(look)} ${phase}${smallClass(fit)}`} ref={root}>
      {/* while a screen loads the page is plain (owner, 2026-12-14): only the bar, with the haze moving in its loaded part */}
      {screen === "title" && to === "title" && phase !== "still" && <div className="pl-loading-haze" aria-hidden><HazeBackdrop kind="title" /></div>}
      {/* no bar on the title (owner, 2026-12-14): its haze is there at once and the word comes in on it */}
      {screen !== "title" && (phase === "load" || phase === "in") && <LoadBar />}
      {screen === "title" && <TitleScreen />}
      {screen === "construct" && <ConstructRow />}
      {screen === "edit" && <FlowerEditor />}
      {screen === "garden" && <Botanical />}
      {screen === "gallery" && <Gallery />}
      {(screen === "construct" || screen === "garden") && <Help />} {/* the editor has its own, drawn at its scale */}
      {(screen === "construct" || screen === "edit" || screen === "garden") && <SmallFold />}
    </div>
  );
}
