// The title's typeface: Michaux Light (Plain Form), picked by the owner from the foundry's test fonts (2026-12-13). Only
// the word itself; the small type on the title is body text (play.css).
// The file is in public/fonts/ and online since 2026-12-14: the owner says they hold the license. Where it is missing, the title has the grotesk it had before.
import { useEffect, useState } from "react";

const FALLBACK = '"ABC Favorit", "Neue Haas Grotesk Display Pro", "Neue Haas Grotesk Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
const FILE = "MichauxTest-Light";

/** The font family to set the title in; empty until its file is there (the word is drawn once, so it has to wait). */
export function useTitleFont() {
  const [font, setFont] = useState("");
  useEffect(() => {
    let on = true;
    new FontFace(FILE, `url(${import.meta.env.BASE_URL}fonts/${FILE}.otf)`).load().then(
      (face) => { document.fonts.add(face); if (on) setFont(`"${FILE}", ${FALLBACK}`); },
      () => { if (on) setFont(FALLBACK); },
    );
    return () => { on = false; };
  }, []);
  return font;
}
