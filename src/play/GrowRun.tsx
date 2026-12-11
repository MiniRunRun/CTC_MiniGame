// Set up, then let it grow (owner, 2026-12-10: "the player sets up a system, then the flowers grow freely, and we
// see what the final image looks like; now it is too much like a game"). The player arranges the conditions and the
// seeds, picks a span (a season, a year, three years) and lets it grow: the garden plays that span in GROW_SECONDS
// on its own, with the tools put away. At the end it stops on the final image, which can be saved, grown on, or
// thrown away: Back to setup puts the garden exactly as it was before the run (plants, ground, day), so the player
// can change the setup and try again.
import { useEffect, useState } from "react";
import { useGarden, type GardenPlant } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";

/** Seconds one run takes on screen, whatever its span. */
const GROW_SECONDS = 40;
const SPANS = [
  { days: 120, label: "A season" },
  { days: 365, label: "A year" },
  { days: 1095, label: "3 years" },
] as const;

interface Run {
  from: number;
  to: number;
  label: string;
  /** The garden as it was set up: put back by Back to setup. */
  setup: { plants: GardenPlant[]; field: EnvField; stress: Record<number, number>; steady: Record<number, number>; day: number; speed: number };
}
// kept outside React so leaving and coming back to the panel doesn't lose the run
let run: Run | null = null;

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });

/** Download what the garden view shows now (its canvas keeps its drawing buffer for this). */
function saveImage(label: string) {
  const canvas = document.querySelector<HTMLCanvasElement>(".pl-stage canvas");
  if (!canvas) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `garden-${label.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
  a.click();
}

export function GrowBar({ onStart }: { onStart: () => void }) {
  const day = useGarden((s) => s.day);
  const playing = useGarden((s) => s.playing);
  const has = useGarden((s) => s.plants.length > 0 || s.vines.length > 0);
  const [span, setSpan] = useState<number>(365);
  const [, redraw] = useState(0);
  const r = run;
  const done = !!r && day >= r.to - 1e-6;
  // the end of the span: stop there, on the final image
  useEffect(() => {
    if (r && playing && day >= r.to) useGarden.setState({ playing: false, day: r.to });
  }, [r, playing, day]);

  const start = (from = useGarden.getState().day, keepSetup = false) => {
    const g = useGarden.getState();
    const s = SPANS.find((x) => x.days === span) ?? SPANS[1];
    const setup = keepSetup && run ? run.setup : { plants: g.plants, field: copyField(g.field), stress: g.stress, steady: g.steady, day: g.day, speed: g.speed };
    run = { from, to: from + s.days, label: s.label, setup };
    g.select([]);
    onStart();
    useGarden.setState({ speed: s.days / GROW_SECONDS, playing: true });
    redraw((n) => n + 1);
  };
  const backToSetup = () => {
    if (!run) return;
    const { plants, field, stress, steady, day: d, speed } = run.setup;
    useGarden.setState({ plants, field: copyField(field), stress, steady, day: d, speed, playing: false, selected: [] });
    run = null;
    redraw((n) => n + 1);
  };
  const keep = () => {
    if (!run) return;
    useGarden.setState({ speed: run.setup.speed, playing: false });
    run = null;
    redraw((n) => n + 1);
  };

  if (!r) {
    return (
      <div className="pl-grow">
        <div className="pl-grow-spans">
          {SPANS.map((s) => (
            <button key={s.days} type="button" className={span === s.days ? "on" : ""} onClick={() => setSpan(s.days)}>{s.label}</button>
          ))}
        </div>
        <button type="button" className="pl-grow-go" disabled={!has} onClick={() => start()}
          title="Let the garden grow on its own for this long, then see the picture it makes">▶ Let it grow</button>
      </div>
    );
  }
  const into = Math.max(0, Math.min(r.to - r.from, day - r.from));
  if (done) {
    return (
      <div className="pl-grow">
        <span className="pl-grow-note">Grown for {r.label.toLowerCase()}</span>
        <button type="button" onClick={() => saveImage(r.label)}>Save image</button>
        <button type="button" onClick={() => start(useGarden.getState().day, true)} title="Grow on from here for the chosen span">Grow on</button>
        <button type="button" onClick={backToSetup} title="Put the garden back as it was set up, to change it and grow again">Back to setup</button>
        <button type="button" onClick={keep} title="Keep the garden as it has grown">Keep</button>
      </div>
    );
  }
  return (
    <div className="pl-grow">
      <span className="pl-grow-note">{playing ? "Growing" : "Paused"} · day {Math.floor(into)} of {r.to - r.from}</span>
      {playing ? (
        <button type="button" onClick={() => useGarden.setState({ playing: false })}>❚❚ Pause</button>
      ) : (
        <button type="button" onClick={() => useGarden.setState({ speed: (r.to - r.from) / GROW_SECONDS, playing: true })}>▶ Resume</button>
      )}
      <button type="button" onClick={backToSetup}>Back to setup</button>
    </div>
  );
}

/** A run is on (growing or paused before its end): the tools wait. */
export function useGrowing(): boolean {
  return useGarden((s) => !!run && s.day < run.to - 1e-6);
}
