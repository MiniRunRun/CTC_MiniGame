// Player-site look: "haze" since 2026-12-13 (the owner's exhibition posters: silver haze, focus and blur type, panels
// of soft light; haze.css, haze.tsx), and two before it, as they were: "flat" (the Figma NewlyFormed look) and
// "gloss" (the glossy white pill buttons of the first player site; play.css "Gloss look"). The "glass" look was taken out
// on 2026-12-13 (owner); a saved "glass" opens Haze.
// Kept in this browser (localStorage), or forced for one visit with ?look=flat in the address. Every open player tab
// follows a change at once (storage event).
import { useEffect, useState } from "react";

export type Look = "haze" | "flat" | "gloss";
const KEY = "ctc-look-2"; // a new key with Haze, so a look saved before it doesn't hide the redesign

export function readLook(): Look {
  const q = new URLSearchParams(location.search).get("look");
  if (q === "haze" || q === "flat" || q === "gloss") return q;
  if (!import.meta.env.DEV) return "haze"; // the website has no switch, so no saved look either
  try {
    const v = localStorage.getItem(KEY);
    return v === "gloss" || v === "flat" ? v : "haze";
  } catch {
    return "haze";
  }
}

export const LOOKS: { value: Look; label: string }[] = [
  { value: "haze", label: "Haze" },
  { value: "flat", label: "Flat" },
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

/** The classes of a look: Haze is Gloss (its layout, bubbles and mouse reactions) with its own appearance on top. */
export const lookClass = (look: Look) => (look === "flat" ? "" : look === "haze" ? " gloss haze" : " gloss");
