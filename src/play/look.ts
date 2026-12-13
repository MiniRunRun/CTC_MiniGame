// Player-site look: "haze" since 2026-12-13 (the owner's exhibition posters: silver haze, small uppercase type; haze.css,
// haze.tsx), and the three before it (owner, 2026-12-09), still in the switch: "flat" (the Figma NewlyFormed look), "glass" ("try a liquid / Figma-glass
// feel": frosted, light-edged, slightly refracting panels; play.css "Glass look") or "gloss" (the glossy white pill
// buttons of the first player site, from the owner's reference picture; play.css "Gloss look").
// Chosen on the #motion page and kept in this browser (localStorage), or forced for one visit with ?look=glass /
// ?look=flat in the address. Every open player tab follows a change at once (storage event).
import { useEffect, useState } from "react";

export type Look = "haze" | "flat" | "glass" | "gloss";
const KEY = "ctc-look-2"; // a new key with Haze, so a look saved before it doesn't hide the redesign

export function readLook(): Look {
  const q = new URLSearchParams(location.search).get("look");
  if (q === "haze" || q === "glass" || q === "flat" || q === "gloss") return q;
  try {
    const v = localStorage.getItem(KEY);
    return v === "glass" || v === "gloss" || v === "flat" ? v : "haze";
  } catch {
    return "haze";
  }
}

export const LOOKS: { value: Look; label: string }[] = [
  { value: "haze", label: "Haze" },
  { value: "flat", label: "Flat" },
  { value: "glass", label: "Glass" },
  { value: "gloss", label: "Gloss" },
];

export function saveLook(look: Look) {
  // a ?look= in the address would win over the saved choice: drop it
  const url = new URL(location.href);
  if (url.searchParams.has("look")) {
    url.searchParams.delete("look");
    history.replaceState(history.state, "", url);
  }
  try {
    localStorage.setItem(KEY, look);
  } catch {
    // blocked: this tab only
  }
  window.dispatchEvent(new Event("ctc-look"));
}

export function useLook(): Look {
  const [look, setLook] = useState(readLook);
  useEffect(() => {
    const on = () => setLook(readLook());
    window.addEventListener("storage", on);
    window.addEventListener("ctc-look", on);
    return () => { window.removeEventListener("storage", on); window.removeEventListener("ctc-look", on); };
  }, []);
  return look;
}

/** SVG filter for the glass's liquid refraction: a slow, low-frequency wobble that bends what is behind a panel a
 *  little. Used as backdrop-filter: url(#pl-liquid) (Chromium); other browsers get the plain frosted blur. */
export const LIQUID_SVG = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="pl-liquid" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="n"/><feGaussianBlur in="n" stdDeviation="2" result="s"/><feDisplacementMap in="SourceGraphic" in2="s" scale="18" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
