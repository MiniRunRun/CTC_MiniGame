// Haze: the part of a button's word that is under the mouse glows like the title: white type that melts into the blue-grey
// haze; the rest of the word stays ink (owner, 2026-12-13: "not the whole word, the mouse is the center"). The light spot,
// the leaning and the sliding pill are untouched.
// What is picked is printed into the paper (haze.css, "Picked") and stays so.
// On Gallery → Plants the light also shows a relief, raised here and pressed in there (mixRelief.ts; owner, 2026-12-13): the
// edge inside the white letters, and the edge of the button, also of the pressed one. Nowhere else (the owner said so).
// The word is laid over itself once more, in white with its aura, and a round soft mask at the mouse shows only a part of
// it. It is a child of the button, so it leans with it. React never touches it (a plain node at the end, like the hover
// pill); if React rewrites the button's text it is simply made again.
import { useEffect } from "react";
import { mixRelief } from "./mixRelief";
import { reliefNow } from "./motion";

const ROOM = 16; // px around the button for the aura
const REACH = { min: 15, max: 34, part: 0.42 }; // the mask's radius: this part of the word's width

const texts = (el: Element) => {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out: Text[] = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue!.trim() && !n.parentElement!.closest("hover-glow")) out.push(n as Text);
  return out;
};
const says = (el: Element) => texts(el).map((t) => t.nodeValue).join("|");

/** Is this on Gallery → Plants? */
const onPlants = (el: Element) => !!el.closest(".pl-screen.gallery")?.querySelector(".pl-index-page");
const skip = (el: Element) => el.matches(".asking, .bare") || (el.matches(".on") && !onPlants(el));

const sheet = (w: number, h: number, px: number) => {
  const c = document.createElement("canvas");
  c.width = Math.round(w * px); c.height = Math.round(h * px);
  c.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px`;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(px, px);
  return { c, g };
};
const seedOf = (t: string) => { let k = 2481; for (let i = 0; i < t.length; i++) k = (Math.imul(k, 31) + t.charCodeAt(i)) | 0; return k >>> 0; };
interface Mark { text: string; x: number; y: number; font: string; gap: string }
/** The relief over a button of the Plants page: its edge, and its words. */
function relief(el: HTMLElement, glow: HTMLElement, W: number, H: number, marks: Mark[]) {
  const own = getComputedStyle(el), w = W - 2 * ROOM, h = H - 2 * ROOM, seed = seedOf(says(el));
  if (el.matches(".on") || !/^transparent$|, 0\)$/.test(own.backgroundColor)) {
    const { c, g } = sheet(W, H, 2);
    g.beginPath(); g.roundRect(ROOM, ROOM, w, h, Math.min(parseFloat(own.borderTopLeftRadius) || 0, w / 2, h / 2)); g.fill();
    mixRelief(c, { px: 2, rim: true, bevel: 4, depth: 5, wave: Math.max(26, Math.min(70, w * 0.4)), seed: seed + 7 });
    c.className = "edge";
    glow.prepend(c);
  }
  const { c, g } = sheet(W, H, 3), size = parseFloat(marks[0].font.match(/([\d.]+)px/)?.[1] ?? "13");
  for (const m of marks) {
    g.font = m.font;
    g.letterSpacing = m.gap === "normal" ? "0px" : m.gap;
    const t = g.measureText(m.text);
    g.fillText(m.text, m.x, m.y + (t.fontBoundingBoxAscent - t.fontBoundingBoxDescent) / 2);
  }
  mixRelief(c, { px: 3, bevel: size * 0.1, depth: size * 0.16, wave: size * 1.5, paper: 1, seed });
  glow.append(c);
}

/** The button's words again, each exactly on its own place. */
function lay(el: HTMLElement) {
  const nodes = texts(el);
  if (!nodes.length) return null;
  const glow = document.createElement("hover-glow"), zoom = (el as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
  const lean = el.style.transform;
  el.style.transform = ""; // measured flat
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  const box = el.getBoundingClientRect(), x0 = box.left / zoom + el.clientLeft - ROOM, y0 = box.top / zoom + el.clientTop - ROOM;
  let wide = 0;
  const marks: Mark[] = [];
  for (const node of nodes) {
    const cs = getComputedStyle(node.parentElement!), range = document.createRange();
    for (const m of node.nodeValue!.matchAll(/\S+/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      const word = document.createElement("hover-word");
      word.textContent = m[0];
      word.style.cssText = `left:${r.left / zoom - x0}px;top:${r.top / zoom - y0}px;line-height:${r.height / zoom}px;font-family:${cs.fontFamily};font-weight:${cs.fontWeight};font-style:${cs.fontStyle};letter-spacing:${cs.letterSpacing};text-transform:${cs.textTransform}`;
      word.style.setProperty("font-size", cs.fontSize, "important");
      glow.append(word);
      marks.push({ text: cs.textTransform === "uppercase" ? m[0].toUpperCase() : m[0], x: r.left / zoom - x0, y: (r.top + r.height / 2) / zoom - y0, font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, gap: cs.letterSpacing });
      wide = Math.max(wide, r.width / zoom);
    }
  }
  el.style.transform = lean;
  if (!wide) return null;
  if (onPlants(el)) relief(el, glow, box.width / zoom + 2 * ROOM, box.height / zoom + 2 * ROOM, marks);
  glow.setAttribute("aria-hidden", "true");
  glow.style.setProperty("--r", `${Math.min(REACH.max, Math.max(REACH.min, wide * REACH.part)).toFixed(1)}px`);
  el.append(glow);
  return glow;
}

export function useHoverGlow() {
  useEffect(() => {
    let on: { el: HTMLElement; glow: HTMLElement; text: string; wide: number; high: number } | null = null;
    let mx = 0, my = 0, frame = 0;
    const off = (now = false) => {
      if (!on) return;
      const { glow } = on;
      on = null;
      glow.classList.remove("show");
      if (now) glow.remove();
      else window.setTimeout(() => glow.remove(), reliefNow().hoverTime * 1000 + 300); // after it has faded
    };
    const start = (el: HTMLElement, still: boolean) => {
      el.querySelectorAll("hover-glow").forEach((g) => g.remove());
      const glow = lay(el);
      if (!glow) return;
      on = { el, glow, text: says(el), wide: el.offsetWidth, high: el.offsetHeight };
      aim();
      if (still) glow.style.transition = "none";
      else void glow.offsetWidth;
      glow.classList.add("show");
    };
    const aim = () => {
      const { el, glow } = on!, r = el.getBoundingClientRect();
      glow.style.setProperty("--x", `${(((mx - r.left) / r.width) * el.offsetWidth - el.clientLeft + ROOM).toFixed(1)}px`);
      glow.style.setProperty("--y", `${(((my - r.top) / r.height) * el.offsetHeight - el.clientTop + ROOM).toFixed(1)}px`);
    };
    // A click can make the button wider, move it or change its word (CARE · PLANT · BUILD): the glow stays on the word
    const follow = () => {
      frame = 0;
      if (!on) return;
      const { el, glow, text, wide, high } = on;
      const r = el.getBoundingClientRect(), inside = mx >= r.left - 2 && mx <= r.right + 2 && my >= r.top - 2 && my <= r.bottom + 2;
      const same = glow.isConnected && el.offsetWidth === wide && el.offsetHeight === high && says(el) === text;
      if (!el.isConnected || !inside || skip(el)) off(!same);
      else if (!same) { off(true); start(el, true); } else aim();
      if (on) frame = requestAnimationFrame(follow);
    };
    const move = (e: PointerEvent) => {
      mx = e.clientX; my = e.clientY;
      const el = (e.target as Element | null)?.closest?.(".pl-app.haze :is(button, a):not(.pl-title-screen)") as HTMLElement | null;
      if (!el || e.pointerType === "touch" || (el as HTMLButtonElement).disabled || skip(el)) return off();
      if (on && on.el !== el) off();
      if (!on) start(el, false);
      if (on && !frame) frame = requestAnimationFrame(follow);
    };
    const leave = () => off();
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => { document.removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", leave); cancelAnimationFrame(frame); off(true); };
  }, []);
}
