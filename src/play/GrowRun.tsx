// Set up, then let it grow (owner, 2026-12-10: "the player sets up a system, then the flowers grow freely, and we
// see what the final image looks like; now it is too much like a game"). The player arranges the conditions and the
// seeds, picks a span (a season, a year, three years) and lets it grow: the garden plays that span in GROW_SECONDS
// on its own, with the tools put away. At the end it stops on the final image, which can be saved, grown on, or
// thrown away: Back to setup puts the garden exactly as it was before the run (plants, ground, day), so the player
// can change the setup and try again.
//
// Calculate, then frames (owner, 2026-12-10: "Let it grow is very laggy"): drawing every plant growing, frame by
// frame, ran at 3–4 frames a second. Now the garden is calculated ahead (gardenStore advance, no drawing in between)
// and a keyframe is taken at even steps through the span: the plants catch up at once (GardenView catchUp), and the
// view is saved as a picture. The view can't be turned meanwhile, so every frame has the same framing. Then the
// pictures play as a time-lapse, each fading into the next (slow in, slow out), and it ends on the live garden.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useGarden, type GardenPlant } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";
import { catchUp, gardenSettled } from "../garden/GardenView";
import { view } from "./AxisTile";

const SPANS = [
  { days: 120, label: "A season", frames: 12 },
  { days: 365, label: "A year", frames: 18 },
  { days: 1095, label: "3 years", frames: 24 },
] as const;
/** Seconds each keyframe shows in the time-lapse (most of it fading into the next). */
const FRAME_SECONDS = 0.55;

interface Frame { url: string; day: number }
interface Run {
  from: number;
  to: number;
  label: string;
  /** calc: calculating ahead and taking keyframes; play: the time-lapse; done: the live garden at the end. */
  phase: "calc" | "play" | "done";
  frames: Frame[];
  /** of the time-lapse: which frame shows (fraction: fading into the next) */
  at: number;
  cancel?: boolean;
  /** The garden as it was set up: put back by Back to setup. */
  setup: { plants: GardenPlant[]; field: EnvField; stress: Record<number, number>; steady: Record<number, number>; day: number; speed: number };
}
// kept outside React so leaving and coming back to the panel doesn't lose the run
let run: Run | null = null;
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
function useRun(): Run | null {
  useSyncExternalStore(subscribe, () => version);
  return run;
}

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });
const stageCanvas = () => document.querySelector<HTMLCanvasElement>(".pl-stage canvas");
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const ease = (t: number) => t * t * (3 - 2 * t); // slow in, slow out

/** Download what the garden view shows now (its canvas keeps its drawing buffer for this). */
function saveImage(label: string) {
  const canvas = stageCanvas();
  if (!canvas) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `garden-${label.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
  a.click();
}

/** Wait until every plant is drawn at the garden's day (a few frames at least, 6 s at most). */
async function settled() {
  const t0 = performance.now();
  let calm = 0;
  for (let n = 0; performance.now() - t0 < 6000; n++) {
    await frame();
    calm = gardenSettled() ? calm + 1 : 0;
    if (n >= 3 && calm >= 3) break;
  }
}
/** The view now, as a picture. */
function capture(): Promise<string | null> {
  const canvas = stageCanvas();
  if (!canvas) return Promise.resolve(null);
  return new Promise((r) => canvas.toBlob((b) => r(b ? URL.createObjectURL(b) : null), "image/jpeg", 0.92));
}
function dropFrames(r: Run | null) {
  r?.frames.forEach((f) => URL.revokeObjectURL(f.url));
}
const lockView = (on: boolean) => { if (view.controls) view.controls.enabled = !on; };

async function calculate(r: Run, count: number) {
  catchUp.on = true;
  lockView(true);
  try {
    const step = (r.to - r.from) / count;
    for (let k = 0; k <= count; k++) {
      if (k > 0) useGarden.getState().advance(Math.min(step, r.to - useGarden.getState().day));
      await settled();
      if (r.cancel || run !== r) return;
      const url = await capture();
      if (url) r.frames.push({ url, day: useGarden.getState().day });
      changed();
    }
  } finally {
    catchUp.on = false;
    lockView(false);
  }
  if (run !== r || r.cancel) return;
  play(r);
}

function play(r: Run) {
  r.phase = "play";
  r.at = 0;
  changed();
  const last = r.frames.length - 1;
  const t0 = performance.now();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = () => {
    if (run !== r || r.phase !== "play") return;
    r.at = still ? last : Math.min(last, (performance.now() - t0) / 1000 / FRAME_SECONDS);
    if (r.at >= last) { r.phase = "done"; changed(); return; }
    changed();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** The keyframes over the garden view: the latest one while calculating (the plants jumping ahead aren't seen),
 *  then the time-lapse, each fading into the next. */
function Frames({ r }: { r: Run }) {
  if (r.phase === "done" || !r.frames.length) return null;
  // right over the canvas (in its own box), so the panels around stay above the pictures
  const box = stageCanvas()?.parentElement;
  if (!box) return null;
  const over = (n: ReactNode) => createPortal(<div className="pl-frames">{n}</div>, box);
  if (r.phase === "calc") return over(<img src={r.frames[r.frames.length - 1].url} alt="" />);
  const i = Math.floor(r.at), k = ease(r.at - i);
  const a = r.frames[i], b = r.frames[Math.min(r.frames.length - 1, i + 1)];
  return over(<><img src={a.url} alt="" />{b !== a && <img src={b.url} alt="" style={{ opacity: k }} />}</>);
}

export function GrowBar({ onStart }: { onStart: () => void }) {
  const r = useRun();
  const has = useGarden((s) => s.plants.length > 0 || s.vines.length > 0);
  const [span, setSpan] = useState<number>(365);
  // leaving the garden mid-run: stop calculating
  useEffect(() => () => { if (run?.phase === "calc") run.cancel = true; }, []);

  const start = (from = useGarden.getState().day, keepSetup = false) => {
    const g = useGarden.getState();
    const s = SPANS.find((x) => x.days === span) ?? SPANS[1];
    const setup = keepSetup && run ? run.setup : { plants: g.plants, field: copyField(g.field), stress: g.stress, steady: g.steady, day: g.day, speed: g.speed };
    dropFrames(run);
    const next: Run = { from, to: from + s.days, label: s.label, phase: "calc", frames: [], at: 0, setup };
    run = next;
    g.select([]);
    onStart();
    useGarden.setState({ playing: false });
    changed();
    void calculate(next, s.frames);
  };
  const backToSetup = () => {
    if (!run) return;
    run.cancel = true;
    const { plants, field, stress, steady, day: d, speed } = run.setup;
    useGarden.setState({ plants, field: copyField(field), stress, steady, day: d, speed, playing: false, selected: [] });
    dropFrames(run);
    run = null;
    changed();
  };
  const keep = () => {
    if (!run) return;
    useGarden.setState({ speed: run.setup.speed, playing: false });
    dropFrames(run);
    run = null;
    changed();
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
  const total = r.to - r.from;
  const shownDay = r.phase === "play" ? r.frames[Math.min(r.frames.length - 1, Math.round(r.at))]?.day ?? r.to : (r.frames[r.frames.length - 1]?.day ?? r.from);
  const into = Math.round(Math.max(0, Math.min(total, shownDay - r.from)));
  return (
    <>
      <Frames r={r} />
      <div className="pl-grow">
        {r.phase === "calc" && (
          <>
            <span className="pl-grow-note">Growing · day {into} of {total}</span>
            <span className="pl-grow-meter"><i style={{ width: `${(100 * into) / total}%` }} /></span>
            <button type="button" onClick={backToSetup}>Cancel</button>
          </>
        )}
        {r.phase === "play" && (
          <>
            <span className="pl-grow-note">Day {into} of {total}</span>
            <button type="button" onClick={() => { r.phase = "done"; changed(); }}>Skip</button>
          </>
        )}
        {r.phase === "done" && (
          <>
            <span className="pl-grow-note">Grown for {r.label.toLowerCase()}</span>
            <button type="button" onClick={() => saveImage(r.label)}>Save image</button>
            <button type="button" onClick={() => play(r)} title="Play the time-lapse again">Replay</button>
            <button type="button" onClick={() => start(useGarden.getState().day, true)} title="Grow on from here for the chosen span">Grow on</button>
            <button type="button" onClick={backToSetup} title="Put the garden back as it was set up, to change it and grow again">Back to setup</button>
            <button type="button" onClick={keep} title="Keep the garden as it has grown">Keep</button>
          </>
        )}
      </div>
    </>
  );
}

/** A run is calculating or playing: the tools wait. */
export function useGrowing(): boolean {
  const r = useRun();
  return !!r && r.phase !== "done";
}
