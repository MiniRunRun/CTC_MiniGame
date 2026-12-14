// Motion settings for the player site's buttons (liquid-glass hover / press), as CSS variables.
// The saved values live in motion.json; the #motion page (src/motion/) tunes them live and, in dev,
// writes them back to motion.json. play.css reads only the --m-* variables, never fixed numbers.
import saved from "./motion.json";

/** The hover pill's slide between items (owner, 2026-12-09: design the curve on #motion). Missing from an older
 *  motion.json → these defaults; #motion's Save writes them into the file. x1 y1 x2 y2 = a CSS cubic-bezier. */
export const SLIDE_DEFAULT = { slideTime: 0.18, slideX1: 0.2, slideY1: 0.8, slideX2: 0.2, slideY2: 1,
  hoverTime: 1.2 }; // s a hovered button's light takes to come and to go (Haze)
/** Type and the room inside buttons, for the whole player site (owner, 2026-12-13). typeSize, leading, padX: × the
 *  design's own; kerning: em added between letters; padY: px added above and below a button's word. */
export const TYPE_DEFAULT = { typeSize: 1, leading: 1, kerning: 0, padX: 1, padY: 0 };
/** The hollow of what is picked (relief.ts; owner, 2026-12-13). Depth and Wall: × half the button's smaller side; Soft: how
 *  gently the wall leaves the paper (0 = a straight slope with an edge); Light: how strong; Angle: where it comes from, °
 *  (0 = right, 90 = below, 225 = top left); Sheen: the gleam on the lit side; Word: how deep the word is printed. */
export const RELIEF_DEFAULT = { reliefDepth: 0.2, reliefWall: 0.5, reliefSoft: 0.4, reliefLight: 0.6, reliefAngle: 222, reliefSheen: 1, reliefWord: 1 };
export type Motion = typeof saved & Partial<typeof SLIDE_DEFAULT & typeof TYPE_DEFAULT & typeof RELIEF_DEFAULT>;
export const SAVED: Motion = saved;
/** A motion with every value filled in. */
export const withSlide = (m: Motion) => ({ ...SLIDE_DEFAULT, ...TYPE_DEFAULT, ...RELIEF_DEFAULT, ...m }) as typeof saved & typeof SLIDE_DEFAULT & typeof TYPE_DEFAULT & typeof RELIEF_DEFAULT;

/** The garden bar's sizes (GardenBar.tsx) with the type and padding as they are now, px: half a bubble's width and height, the radius
 *  of its corners, a closed name. 17 looks like the corners of the bar they stand on
 *  (PanelFrame.tsx, R = 20, whose curve is a little flatter than a circle). A bubble keeps 12 px beside its longest word ("Objects"), also with a small padding. Bubbles have the height and the round ends of the menu's (PullMenu.tsx, LOW and ROUND; owner, 2026-12-13). */
let now = withSlide(SAVED);
export const barSizes = () => ({ wide: Math.round(Math.max(32 * now.typeSize + 11 * now.padX, 43 * now.typeSize)), tall: Math.round(15 * now.typeSize + 3 + now.padY), corner: 17, name: Math.round(79 * now.typeSize + 48 * now.padX) });
export const reliefNow = () => now;
const listeners = new Set<() => void>();
export const onMotion = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** No bounce anywhere (owner, 2026-12-13): nothing overshoots, swells under the pointer or squashes when pressed. Light,
 *  leaning and the sliding pill stay. The old numbers are still in motion.json, unused. */
const NO_BOUNCE = { "--m-ease": "cubic-bezier(0.34, 1, 0.64, 1)", "--m-pill-scale": "1", "--m-small-scale": "1", "--m-tile-scale": "1", "--m-press-x": "1", "--m-press-y": "1" };

/** Set the --m-* variables on an element (the page root by default). slow > 1 slows every duration (preview only). */
export function applyMotion(m: Motion, el: HTMLElement = document.documentElement, slow = 1) {
  const sl = withSlide(m);
  const v: Record<string, string> = {
    "--m-slide": `${sl.slideTime * slow}s`,
    "--m-slide-ease": `cubic-bezier(${sl.slideX1}, ${sl.slideY1}, ${sl.slideX2}, ${sl.slideY2})`,
    "--m-hover": `${sl.hoverTime * slow}s`,
    "--m-spring": `${m.spring * slow}s`,
    ...NO_BOUNCE,
    "--m-fade": `${m.fade * slow}s`,
    "--m-press": `${m.press * slow}s`,
    "--m-lift": `${m.lift}px`,
    "--m-spot": `${m.spot}px`,
    "--m-spot-a": `${m.spotAlpha}`,
    "--m-lean": `${m.lean}`,
  };
  now = sl;
  Object.assign(v, { "--m-type": `${sl.typeSize}`, "--m-lead": `${sl.leading}`, "--m-kern": `${sl.kerning}em`, "--m-pad-x": `${sl.padX}`, "--m-pad-y": `${sl.padY}px`, "--m-print": `${sl.reliefWord}`, "--m-soft": `${0.25 + 0.75 * sl.reliefSoft}`, "--m-bubble": `${barSizes().wide * 2}px`, "--m-bubble-h": `${barSizes().tall * 2}px`, "--m-bubble-r": `${barSizes().corner}px` });
  for (const k in v) el.style.setProperty(k, v[k]);
  listeners.forEach((f) => f());
}

applyMotion(SAVED);
