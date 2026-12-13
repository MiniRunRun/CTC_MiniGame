// The two title screens (owner, 2026-12-13: "keep this version, make another one"): 1 = the plants climb the letters,
// 2 = one small word in the haze, and plants that grow where the mouse passes. A small 1 / 2 on the title itself switches, until the owner picks one;
// ?title=1 or ?title=2 opens one for a visit.
import { useState } from "react";
import { TITLE_FONTS, useTitleFont } from "./titleFont";
import { Title } from "./Title";
import { Title2 } from "./Title2";

const KEY = "ctc-title";
const start = () => {
  let saved: string | null = null;
  try { saved = new URLSearchParams(location.search).get("title") ?? localStorage.getItem(KEY); } catch { /* storage blocked */ }
  return saved === "1" ? 1 : 2;
};

export function TitleScreen() {
  const [which, setWhich] = useState(start);
  const pick = (n: number) => { setWhich(n); try { localStorage.setItem(KEY, String(n)); } catch { /* storage blocked */ } };
  const { font, at, next } = useTitleFont();
  return (
    <>
      {font && (which === 1 ? <Title key={font} font={font} /> : <Title2 key={font} font={font} />)}
      <div className="pl-title-pick" role="group" aria-label="Title version">
        {[1, 2].map((n) => <button key={n} type="button" className={which === n ? "on" : ""} aria-pressed={which === n} onClick={() => pick(n)}>{n}</button>)}
        <button type="button" className="font" title="Next font" onClick={next}>{TITLE_FONTS[at][0]} {at + 1}/{TITLE_FONTS.length}</button>
      </div>
    </>
  );
}
