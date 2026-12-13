// Grow 生长 (owner, 2026-12-11): one growth cycle for the whole garden. Pressing Grow starts every seed at once
// (gardenStore startGrowth: each gets its fate from the conditions where it stands); the garden then grows, played
// live once, until every plant has reached its final state (growthLeft) — a seed that never came up, a seedling that
// withered and faded, one that stayed small, or a plant in flower and fruit, which holds there — and stops on that
// picture. No days, no repeated flowering, no seeding itself (removed 2026-12-12), no ageing; a plant that died
// before is not started again (gardenStore toStart). Seeds sown after that start at the next
// Grow; plants already done stay as they are.
// Played live, not calculated then replayed: every frame the garden is stepped forward along a slow-in, slow-out
// curve and the state it reaches is recorded, so Replay shows the same growth again without growing it twice.
// Edit Garden (was Reset) puts the garden back as it was before that Grow, to sow and tend again.
import { useEffect, useSyncExternalStore } from "react";
import { growthLeft, startGrowth, toStart, useGarden, type GardenState } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";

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

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), path: f.path.slice(), grass: f.grass.slice(), grassH: f.grassH.slice(), pebble: f.pebble.slice(), height: f.height.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });
const snap = (): Snap => { const g = useGarden.getState(); return { plants: g.plants, field: g.field, stress: g.stress, steady: g.steady, day: g.day }; };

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
  // something still to grow: a seed not started yet, or plants not at their final state
  const has = useGarden((s) => s.plants.some((p) => toStart(s, p)) || growthLeft(s) > 0.01);
  // leaving the garden mid-cycle: finish it at once, so the garden isn't left half way
  useEffect(() => () => {
    if (run?.phase === "grow") { const g = useGarden.getState(); g.advance(Math.max(0, run.to - g.day)); }
    if (run?.phase === "replay") useGarden.setState({ ...run.frames[run.frames.length - 1].s });
    if (run) { run.phase = "done"; changed(); }
  }, []);

  const grow = () => {
    const before = useGarden.getState();
    const setup = { ...snap(), field: copyField(before.field) };
    startGrowth();
    const g = useGarden.getState();
    const span = growthLeft(g);
    if (span <= 0) return;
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
          {/* after a Grow (owner, 2026-12-12): Replay, Edit Garden, Save Image; Grow only while there is something to grow */}
          {has && <button type="button" className="pl-grow-go" onClick={grow}
            title="Grow the garden once: every seed starts together and grows as far as its conditions allow">▶ Grow</button>}
          {r && <button type="button" onClick={replay} title="Play the last growth again, the same way">Replay</button>}
          {r && <button type="button" onClick={reset} title="Back to sowing and care: the garden as it was before this Grow, ready to change and grow again">Edit Garden</button>}
          {r && <button type="button" onClick={saveImage} title="Save the garden as you see it now">Save Image</button>}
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
