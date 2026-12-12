// Grow 生长 (owner, 2026-12-11: growth energy and an ecosystem cycle instead of days, years and seasons; no
// timeline, speed or span to pick). Each press of Grow runs one growth cycle of the garden, played live once, then
// it pauses and the tools come back to intervene (water, prune, change the conditions, sow more) before the next.
//  · First cycle: until every plant has reached its full bloom, so the player sees the plant designed in Construct.
//  · Later cycles: each plant goes on from where it was, under the new conditions; once all have bloomed, a cycle is
//    a stretch of their lives (CYCLE_SHARE of a typical one) in which they seed themselves, crowd, age and fade.
// How each plant grows (its pace, size, look) is still the garden's own simulation: gardenStore advance, from the
// plant's kind, sun, water, soil, wind, room and its neighbours.
// Played live, not calculated then replayed (owner: "the growth animation plays only once"): every frame the garden
// is stepped forward along a slow-in, slow-out curve, and the state it reaches is recorded, so Replay shows the
// same cycle again without growing it twice. Reset puts the garden back as it was before that Grow.
import { useEffect, useSyncExternalStore } from "react";
import { isAlive, timingOf, useGarden, type GardenPlant, type GardenState } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";

/** A later cycle: this share of a typical plant's life. */
const CYCLE_SHARE = 0.35;
const ease = (t: number) => t * t * (3 - 2 * t); // slow in, slow out, no overshoot

type Snap = Pick<GardenState, "plants" | "field" | "stress" | "steady" | "day">;
interface Run {
  from: number;
  to: number;
  seconds: number;
  /** grow: growing live; replay: showing the recorded frames; done: paused for the player. */
  phase: "grow" | "replay" | "done";
  /** of the play: 0 → 1 */
  at: number;
  frames: { t: number; s: Snap }[];
  /** The garden before this Grow: put back by Reset. */
  setup: Snap;
  cycle: number;
}
// kept outside React so leaving and coming back doesn't lose the run
let run: Run | null = null;
let cycles = 0;
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
function useRun(): Run | null {
  useSyncExternalStore(subscribe, () => version);
  return run;
}

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });
const snap = (): Snap => { const g = useGarden.getState(); return { plants: g.plants, field: g.field, stress: g.stress, steady: g.steady, day: g.day }; };

/** Age at which a plant is in full bloom: all its flowers open (plant/growth.ts timing). */
function peakAge(s: GardenState, p: GardenPlant): number {
  const t = timingOf(s, p);
  return t.germinate + t.vegetative + t.flowering + t.open + t.bloom * 0.3;
}
/** How far this cycle grows the garden: to the last plant's full bloom, or a stretch of their lives. */
function cycleSpan(s: GardenState): number {
  const living = s.plants.filter((p) => s.kinds[p.kind] && p.pulled === undefined && (p.sowDay > s.day || isAlive(s, p, s.day)));
  if (!living.length) return 0;
  const toBloom = Math.max(0, ...living.map((p) => p.sowDay + peakAge(s, p) - s.day));
  if (toBloom > 0.5) return toBloom;
  const lives = living.map((p) => { const t = timingOf(s, p); return t.life + t.decline; }).sort((a, b) => a - b);
  return lives[Math.floor(lives.length / 2)] * CYCLE_SHARE;
}

function play(r: Run) {
  const t0 = performance.now() - r.at * r.seconds * 1000;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = () => {
    if (run !== r || r.phase === "done") return;
    r.at = still ? 1 : Math.min(1, (performance.now() - t0) / 1000 / r.seconds);
    if (r.phase === "grow") {
      const want = r.from + (r.to - r.from) * ease(r.at);
      const g = useGarden.getState();
      if (want > g.day) g.advance(want - g.day);
      r.frames.push({ t: r.at, s: snap() });
    } else {
      // replay: the latest recorded frame up to now
      let i = 0;
      while (i + 1 < r.frames.length && r.frames[i + 1].t <= r.at) i++;
      const f = r.frames[i];
      if (f) useGarden.setState({ ...f.s, playing: false });
    }
    if (r.at >= 1) { r.phase = "done"; changed(); return; }
    changed();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Download what the garden view shows now (its canvas keeps its drawing buffer for this). */
function saveImage() {
  const canvas = document.querySelector<HTMLCanvasElement>(".pl-stage canvas");
  if (!canvas) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `garden-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
  a.click();
}

export function GrowBar({ onStart }: { onStart: () => void }) {
  const r = useRun();
  const has = useGarden((s) => s.plants.length > 0 || s.vines.length > 0);
  // leaving the garden mid-cycle: finish it at once, so the garden isn't left half way
  useEffect(() => () => {
    if (run?.phase === "grow") { const g = useGarden.getState(); g.advance(Math.max(0, run.to - g.day)); }
    if (run?.phase === "replay") useGarden.setState({ ...run.frames[run.frames.length - 1].s });
    if (run) { run.phase = "done"; changed(); }
  }, []);

  const grow = () => {
    const g = useGarden.getState();
    const span = cycleSpan(g);
    if (span <= 0) return;
    const setup = { ...snap(), field: copyField(g.field) };
    run = { from: g.day, to: g.day + span, seconds: Math.min(10, Math.max(5, 4 + span / 40)), phase: "grow", at: 0, frames: [], setup, cycle: ++cycles };
    g.select([]);
    useGarden.setState({ playing: false });
    onStart();
    changed();
    play(run);
  };
  const replay = () => {
    if (!run || !run.frames.length) return;
    useGarden.setState({ ...run.setup, field: copyField(run.setup.field), playing: false, selected: [] });
    run.phase = "replay";
    run.at = 0;
    onStart();
    changed();
    play(run);
  };
  const skip = () => {
    if (!run) return;
    if (run.phase === "grow") { const g = useGarden.getState(); g.advance(Math.max(0, run.to - g.day)); run.frames.push({ t: 1, s: snap() }); }
    else useGarden.setState({ ...run.frames[run.frames.length - 1].s });
    run.at = 1;
    run.phase = "done";
    changed();
  };
  const reset = () => {
    if (!run) return;
    useGarden.setState({ ...run.setup, field: copyField(run.setup.field), playing: false, selected: [] });
    cycles = Math.max(0, run.cycle - 1);
    run = null;
    changed();
  };

  const busy = r && r.phase !== "done";
  return (
    <div className="pl-grow">
      {busy ? (
        <>
          <span className="pl-grow-note">{r.phase === "replay" ? "Replaying" : "Growing"}</span>
          <span className="pl-grow-meter"><i style={{ width: `${100 * ease(r.at)}%` }} /></span>
          <button type="button" onClick={skip}>Skip</button>
        </>
      ) : (
        <>
          <button type="button" className="pl-grow-go" disabled={!has} onClick={grow}
            title={r ? "Grow on from here, under the conditions as they are now" : "Grow the garden until your plants are in full bloom"}>▶ Grow</button>
          {r && <button type="button" onClick={replay} title="Play the last growth again">Replay</button>}
          {r && <button type="button" onClick={reset} title="Put the garden back as it was before the last Grow">Reset</button>}
          {r && <button type="button" onClick={saveImage}>Save image</button>}
        </>
      )}
    </div>
  );
}

/** A cycle is growing or replaying: the tools wait. */
export function useGrowing(): boolean {
  const r = useRun();
  return !!r && r.phase !== "done";
}
