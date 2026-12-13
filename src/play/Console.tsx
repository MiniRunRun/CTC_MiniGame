// The garden's tool console (owner, 2026-12-13): one free-form piece whose shape follows a media player skin the owner
// sent (shape only). At first it shows only the names; a click on one sends its tools
// out as round bubbles along the console's edge, a click
// on a tool opens that tool's panel on the right. One group is open at a time:
//   upper screen, left    Build   Path · Ground · Objects
//   oval, right           Plant   Seeds · Grass · Vines, as three round bubbles
//   lower screen, left    Care    Sun · Water · Feed · Wind · Thin
//   fin, top right        Clean   tidying up: the Clean tool itself, then Topiary · Select · Clear all
//   orb, bottom left      the plant in hand; opens Your plants: a row of bubbles under the console that scrolls
// The outlines (consoleShape.ts) are drawn at 370 × 400 and the body is cut to them with clip-path; the screens and the
// oval are lighter pieces on it.
import { useEffect, useMemo } from "react";
import { useGarden } from "../garden/gardenStore";
import { usePlay } from "./playStore";
import { BODY, FIN, LINE, OVAL, SCREEN } from "./consoleShape";
import { Chain, Spread } from "./Spread";
import { plantKey, usePlantThumbs } from "./Thumbs";

export interface ConsoleTool { id: string; label: string; hint: string; disabled?: string }
export type ConsolePlace = "build" | "plant" | "care" | "clean";
/** Where a group stands on the console, and its name there. `first`: the name is a tool itself. */
export interface ConsoleGroup { place: ConsolePlace; title: string; first?: string; tools: ConsoleTool[]; extra?: React.ReactNode }

export function Console({ groups, open, onOpen, tool, onTool, plantsOpen, onPlants, onPick }: {
  groups: ConsoleGroup[]; open: ConsolePlace | null; onOpen: (g: ConsoleGroup | null) => void; tool: string | null; onTool: (id: string) => void; plantsOpen: boolean; onPlants: () => void; onPick: () => void;
}) {
  const seedId = useGarden((s) => s.seedId), seedName = useGarden((s) => s.seedName);
  const flowers = usePlay((s) => s.flowers);
  const flower = flowers.find((f) => f.id === seedId) ?? flowers[0];
  const items = useMemo(() => flowers.map((f) => ({ key: plantKey(f), spec: f.spec })), [flowers]);
  const { thumb, baker } = usePlantThumbs(items);
  // something in hand on arrival: the first flower
  useEffect(() => {
    if (!useGarden.getState().seedId && flowers[0]) useGarden.getState().setSeed(flowers[0].spec, flowers[0].name, flowers[0].id);
  }, [flowers]);
  const mix = useGarden((s) => s.mix);
  // the row of plants ends before the Grow button; the rest scrolls
  const width = Math.max(200, window.innerWidth * 0.42 - 70);
  const url = flower && thumb(plantKey(flower));
  return (
    <div className={plantsOpen ? "pl-console up" : "pl-console"}>
      <div className="pl-con-body">
        <i className="pl-con-glass fin" style={{ clipPath: `path("${FIN}")` }} />
        <i className="pl-con-glass" style={{ clipPath: `path("${BODY}")` }} />
      </div>
      <svg className="pl-con-light" viewBox="0 0 370 400" aria-hidden><path d={SCREEN} /><path d={LINE} /><ellipse {...OVAL} /></svg>
      {groups.map((g) => (
        <section key={g.place} className={`pl-con-group ${g.place}${open === g.place ? " open" : ""}`}>
          <button type="button" className={open === g.place ? "pl-con-name on" : "pl-con-name"} aria-expanded={open === g.place} onClick={() => onOpen(open === g.place ? null : g)}>{g.title}</button>
          <Spread open={open === g.place}>
            {g.tools.map((t) => (
              <button key={t.id} type="button" className={tool === t.id ? "on" : ""} aria-pressed={tool === t.id} disabled={!!t.disabled} title={t.disabled ?? t.hint}
                onClick={() => onTool(t.id)}>{t.label}</button>
            ))}
            {g.extra}
          </Spread>
        </section>
      ))}
      <Chain open={plantsOpen} width={width}
        first={<span className="pl-bead"><button type="button" title="New flower" onClick={() => usePlay.getState().go("construct")}>+</button></span>}>
        {flowers.map((f) => {
          const pic = thumb(plantKey(f));
          const on = seedId === f.id ? "on" : mix.some((m) => m.id === f.id) ? "on mixed" : "";
          return (
            <span key={f.id} className={`pl-bead ${on}`}>
              <button type="button" aria-label={f.name} title={`${f.name} (Shift-click to mix)`}
                onClick={(e) => {
                  // Shift: add to / take from the mix sown with the flower in hand (Cottage planting)
                  if (e.shiftKey && useGarden.getState().seedId) useGarden.getState().toggleMix(f.spec, f.name, f.id);
                  else useGarden.getState().setSeed(f.spec, f.name, f.id);
                  onPick();
                }}>{pic && <img src={pic} alt="" />}</button>
              <button type="button" className="edit" title={`Edit ${f.name}`} onClick={() => usePlay.getState().edit(f.id)}>✎</button>
            </span>
          );
        })}
      </Chain>
      <button type="button" className={plantsOpen ? "pl-con-orb on" : "pl-con-orb"} aria-expanded={plantsOpen} aria-label="Your plants" title={seedName ? `Your plants (${seedName})` : "Your plants"} onClick={onPlants}>
        {url ? <img src={url} alt="" /> : <i />}
      </button>
      {baker}
    </div>
  );
}
