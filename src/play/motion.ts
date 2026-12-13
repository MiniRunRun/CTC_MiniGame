// Motion settings for the player site's buttons (liquid-glass hover / press), as CSS variables.
// The saved values live in motion.json; the #motion page (src/motion/) tunes them live and, in dev,
// writes them back to motion.json. play.css reads only the --m-* variables, never fixed numbers.
import saved from "./motion.json";

/** The hover pill's slide between items (owner, 2026-12-09: design the curve on #motion). Missing from an older
 *  motion.json → these defaults; #motion's Save writes them into the file. x1 y1 x2 y2 = a CSS cubic-bezier. */
export const SLIDE_DEFAULT = { slideTime: 0.18, slideX1: 0.2, slideY1: 0.8, slideX2: 0.2, slideY2: 1 };
export type Motion = typeof saved & Partial<typeof SLIDE_DEFAULT>;
export const SAVED: Motion = saved;
/** A motion with every slide value filled in. */
export const withSlide = (m: Motion) => ({ ...SLIDE_DEFAULT, ...m }) as typeof saved & typeof SLIDE_DEFAULT;

/** No bounce anywhere (owner, 2026-12-13): nothing overshoots, swells under the pointer or squashes when pressed. Light,
 *  leaning and the sliding pill stay. The old numbers are still in motion.json, unused. */
const NO_BOUNCE = { "--m-ease": "cubic-bezier(0.34, 1, 0.64, 1)", "--m-pill-scale": "1", "--m-small-scale": "1", "--m-tile-scale": "1", "--m-press-x": "1", "--m-press-y": "1" };

/** Set the --m-* variables on an element (the page root by default). slow > 1 slows every duration (preview only). */
export function applyMotion(m: Motion, el: HTMLElement = document.documentElement, slow = 1) {
  const sl = withSlide(m);
  const v: Record<string, string> = {
    "--m-slide": `${sl.slideTime * slow}s`,
    "--m-slide-ease": `cubic-bezier(${sl.slideX1}, ${sl.slideY1}, ${sl.slideX2}, ${sl.slideY2})`,
    "--m-spring": `${m.spring * slow}s`,
    ...NO_BOUNCE,
    "--m-fade": `${m.fade * slow}s`,
    "--m-press": `${m.press * slow}s`,
    "--m-lift": `${m.lift}px`,
    "--m-spot": `${m.spot}px`,
    "--m-spot-a": `${m.spotAlpha}`,
    "--m-lean": `${m.lean}`,
  };
  for (const k in v) el.style.setProperty(k, v[k]);
}

applyMotion(SAVED);
