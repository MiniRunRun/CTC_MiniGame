// Motion settings for the player site's buttons (liquid-glass hover / press), as CSS variables.
// The saved values live in motion.json; the #motion page (src/motion/) tunes them live and, in dev,
// writes them back to motion.json. play.css reads only the --m-* variables, never fixed numbers.
import saved from "./motion.json";

export type Motion = typeof saved;
export const SAVED: Motion = saved;

/** Set the --m-* variables on an element (the page root by default). slow > 1 slows every duration (preview only). */
export function applyMotion(m: Motion, el: HTMLElement = document.documentElement, slow = 1) {
  const v: Record<string, string> = {
    "--m-spring": `${m.spring * slow}s`,
    "--m-ease": `cubic-bezier(0.34, ${m.bounce}, 0.64, 1)`,
    "--m-fade": `${m.fade * slow}s`,
    "--m-press": `${m.press * slow}s`,
    "--m-pill-scale": `${m.pillScale}`,
    "--m-small-scale": `${m.smallScale}`,
    "--m-tile-scale": `${m.tileScale}`,
    "--m-press-x": `${m.pressX}`,
    "--m-press-y": `${m.pressY}`,
    "--m-lift": `${m.lift}px`,
    "--m-spot": `${m.spot}px`,
    "--m-spot-a": `${m.spotAlpha}`,
    "--m-lean": `${m.lean}`,
  };
  for (const k in v) el.style.setProperty(k, v[k]);
}

applyMotion(SAVED);
