// Construct's row (owner, 2026-12-14): one large plant at a time (PlantPage.tsx), its buttons in two bubbles along the foot. A plant
// clicked in the Gallery opens here too, with a way back ("one page for both, take the others out"; owner, same day).
import { Arrow } from "./Arrow";
import { useState } from "react";
import { HazeBackdrop } from "./haze";
import { loadTurn, sceneDone } from "./hold";
import { Guide } from "./Guide";
import { Pop } from "./Pop";
import { PanelFrame } from "./PanelFrame";
import { BigPlant, from, Numbers } from "./PlantPage";
import { responseOf, responseWords } from "../plant/response";
import { plantKey } from "./Thumbs";
import { usePlay } from "./playStore";
import { RowMenu, SpeciesPicker } from "./Construct";

export function ConstructRow() {
  const flowers = usePlay((s) => s.flowers), current = usePlay((s) => s.current), back = usePlay((s) => s.fromPlants), { setCurrent, edit, newFlower, go, removeFlower, duplicateFlower } = usePlay.getState();
  const [picking, setPicking] = useState(false), [asking, setAsking] = useState<string | null>(null), [turn] = useState(loadTurn), [way, setWay] = useState(1);
  const mid = flowers[current], n = flowers.length;
  const step = (d: number) => { if (n > 1) { setWay(d); setPicking(false); setAsking(null); setCurrent((usePlay.getState().current + d + n) % n); } };
  const then = n > 1 ? flowers[(current + way + n) % n] : undefined; // going the same way on
  // two lines each
  const [by, ...when] = mid ? from(mid) : [], who = mid ? [by, ...(when.length ? [when.join(", ")] : [])] : [];
  const words = mid ? responseWords(responseOf(mid.spec)) : [], likes = words.length ? [words[0], words.slice(1).join(", ")].filter(Boolean) : [];
  const toGarden = <button type="button" className={back ? "pl-pill" : "pl-pill go"} disabled={!n} onClick={() => go("garden")}>Garden<Arrow to="right" /></button>;
  return (
    <div className="pl-screen framed two">
      <HazeBackdrop kind="garden" />
      <PanelFrame />
      <BigPlant one={mid && { key: plantKey(mid), name: mid.name, spec: mid.spec }} next={then && { key: plantKey(then), name: then.name, spec: then.spec }} haze mid={0.5} onStep={step} onReady={() => sceneDone(turn)}>
        <div className="pl-top">
          {mid && <Numbers spec={mid.spec} />}
          {/* from the Gallery two ways out: they share one bubble, like the buttons along the foot */}
          {back ? <div className="go pl-outs"><button type="button" className="pl-pill" onClick={() => go("gallery")}><Arrow to="left" />Plants</button>{toGarden}</div> : toGarden}
          <RowMenu />
        </div>
        <button type="button" className="pl-arrow left" aria-label="Previous flower" disabled={n < 2} onClick={() => step(-1)}><Arrow to="left" /></button>
        <button type="button" className="pl-arrow right" aria-label="Next flower" disabled={n < 2} onClick={() => step(1)}><Arrow to="right" /></button>
        {/* bubbles along the foot (owner, 2026-12-14: Edit and New flower in one, Duplicate and Delete in one); the name hangs across the middle (frameWord.ts) */}
        <div className="pl-blobs" onMouseDown={(e) => e.preventDefault() /* no focus ring from the mouse */}>
          {mid && <p className="pl-blob">{who.map((t) => <span key={t}>{t}</span>)}</p>}
          <div className="pl-blob" data-name="new">
            {mid && <button type="button" className="pl-edit" onClick={() => edit(mid.id)}>✎ Edit</button>}
            <button type="button" className="pl-new" onClick={() => { setAsking(null); setPicking(!picking); }}>+ New flower</button>
          </div>
          {mid && <div className="pl-blob" data-name="copy">
            <button type="button" onClick={() => { setPicking(false); setAsking(null); duplicateFlower(mid.id); }}>Duplicate</button>
            <button type="button" onClick={() => { setPicking(false); setAsking(asking === mid.id ? null : mid.id); }}>Delete</button>
            <Pop of="copy" open={asking === mid.id}>
              <div className="pl-float pl-templates pl-ask" role="dialog" aria-label={`Delete ${mid.name}`}>
                <b>Delete {mid.name}? This can't be undone.</b>
                <div className="ed-ask-row">
                  <button type="button" className="ed-ask-save" onClick={() => { setAsking(null); removeFlower(mid.id); }}>Delete</button>
                  <button type="button" onClick={() => setAsking(null)}>Cancel</button>
                </div>
              </div>
            </Pop>
          </div>}
          <Pop of="new" wide open={picking}><SpeciesPicker onPick={(i) => { setPicking(false); newFlower(i); }} /></Pop>
          {mid && <p className="pl-blob">{likes.map((t) => <span key={t}>{t}</span>)}</p>}
        </div>
      </BigPlant>
      <Guide id="guide-construct" steps={[
        { at: ".pl-one-all", side: "bottom", text: "These are presets: they show what is possible. You can't plant them. You need to make your own plant." },
        { at: ".pl-arrow.right", side: "left", text: "Look through all of them here, for ideas." },
        { at: ".pl-blob .pl-new", side: "top", text: "Start your own plant: pick a picture of a species." },
        { at: ".pl-blob .pl-edit", side: "top", text: "Or open a preset and change its shape and color. Then it is yours." },
        { at: ".pl-top .go", side: "left", text: "Happy with your plants? Take them to the garden and let them grow." },
      ]} />
    </div>
  );
}
