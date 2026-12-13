// The title's typeface (owner, 2026-12-13: "use this font on the cover", a folder with twelve families of Plain Form test
// fonts). The button beside 1 / 2 on the title goes through them, until the owner picks one.
// They are TRIAL fonts: the files are in public/fonts/, which git ignores, and must not be published. Where they are
// missing, the title has the grotesk it had before.
import { useEffect, useState } from "react";

const FALLBACK = '"ABC Favorit", "Neue Haas Grotesk Display Pro", "Neue Haas Grotesk Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
/** Name, file in public/fonts/. */
export const TITLE_FONTS: [string, string][] = [
  ["Petit Frère Wide", "PetitFrereWideTest-Medium"], ["Petit Frère Narrow", "PetitFrereNarrowTest-Medium"],
  ["Ferro III", "FerroTest-RegularIII"], ["Ferro I", "FerroTest-RegularI"], ["Ferro Mono", "FerroMonoTest-RegularI"], ["Keyframe", "KeyframeTest-Regular"],
  ["Michaux", "MichauxTest-Regular"], ["Nostra Stream", "NostraTest-Stream"], ["Nostra Sett", "NostraTest-Sett"], ["Ready Active", "ReadyActiveTest-Regular"],
  ["Ready Bygone", "ReadyBygoneTest-Regular"], ["Ready Clouded", "ReadyCloudedTest-Regular"], ["Paraiso", "ParaisoTest-Regular"], ["Paraiso Sans", "ParaisoTest-Sans"],
  ["Grandmaster", "GrandmasterTest-Regular"],
];
const KEY = "ctc-title-font";

/** The font family to set the title in; empty until its file is there (the word is drawn once, so it has to wait). */
export function useTitleFont() {
  const [at, setAt] = useState(() => {
    try { return Math.max(0, TITLE_FONTS.findIndex(([n]) => n === localStorage.getItem(KEY))); } catch { return 0; }
  });
  const [font, setFont] = useState("");
  useEffect(() => {
    let on = true;
    const file = TITLE_FONTS[at][1];
    new FontFace(file, `url(/fonts/${file}.woff2)`).load().then(
      (face) => { document.fonts.add(face); if (on) setFont(`"${file}", ${FALLBACK}`); },
      () => { if (on) setFont(FALLBACK); },
    );
    return () => { on = false; };
  }, [at]);
  const next = () => {
    const n = (at + 1) % TITLE_FONTS.length;
    setAt(n);
    try { localStorage.setItem(KEY, TITLE_FONTS[n][0]); } catch { /* storage blocked */ }
  };
  return { font, at, next };
}
