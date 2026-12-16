// Grow 生长 (owner, 2026-12-11): one growth cycle for the whole garden. Pressing Grow starts every seed at once
// (gardenStore startGrowth: each gets its fate from the conditions where it stands); the garden then grows, played
// live once, until every plant has reached its final state (growthLeft) — a seed that never came up, a seedling that
// withered and left its remains on the ground (Litter.tsx), one that stayed small, or a plant in flower and fruit, which holds there — and stops on that
// picture. No days, no repeated flowering, no seeding itself, no ageing. Seeds sown after that start at the next
// Grow; plants already done stay as they are.
// Played live, not calculated then replayed: every frame the garden is stepped forward along a slow-in, slow-out
// curve and the state it reaches is recorded, so Replay shows the same growth again without growing it twice.
// First it gets ready (owner, 2026-12-14: "load first, then start to grow, but keep that time in check"): every plant takes
// its first step and the shaders are made while the garden stands still, READY ms at most; only then the clock starts.
// Reset puts the garden back as it was before that Grow.
import { useEffect, useState, useSyncExternalStore } from "react";
import { takePicture } from "../garden/picture";
import { useGallery } from "./galleryStore";
import { belongsTo, hasGarden, packGarden, standing } from "./gardenSave";
import { calm, growthLeft, startGrowth, useGarden, type GardenPlant, type GardenState, type Why } from "../garden/gardenStore";
import { gardenSettled, warmDraw, warming } from "../garden/GardenView";
import { growthRate } from "../garden/speed";
import type { EnvField } from "../garden/envField";

const READY = 2500, SMOOTH = 70; // ms
/** A slow picture makes the growth slower for a moment; it never jumps ahead by more than this (s). */
const LONGEST = 0.25;
/** States kept for Replay, per second of it, however fast the screen is (2026-12-15). */
const KEPT = 30;

const ease = (t: number) => t * t * (3 - 2 * t); // slow in, slow out, no overshoot

type Snap = Pick<GardenState, "plants" | "field" | "stress" | "steady" | "day">;
interface Run {
  from: number;
  to: number;
  seconds: number;
  /** ready: getting ready; grow: growing live; replay: showing the recorded frames; done: paused for the player. */
  phase: "ready" | "grow" | "replay" | "done";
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

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), path: f.path.slice(), grass: f.grass.slice(), grassH: f.grassH.slice(), grassC: f.grassC.slice(), pebble: f.pebble.slice(), pebbleC: f.pebbleC.slice(), height: f.height.slice(), sunMark: f.sunMark.slice(), waterMark: f.waterMark.slice(), nutrMark: f.nutrMark.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });
const snap = (): Snap => { const g = useGarden.getState(); return { plants: g.plants, field: g.field, stress: g.stress, steady: g.steady, day: g.day }; };

/** The end: every plant has one more turn to look at its conditions, so they don't all do it in one picture. */
function calmDown(r: Run, left: number) {
  if (run === r && left > 0 && calm.on) {
    calm.tick++;
    useGarden.setState({});
    requestAnimationFrame(() => calmDown(r, left - 1));
  } else if (run === r && r.phase === "done") { calm.on = false; useGarden.setState({}); }
}
function play(r: Run) {
  let last = performance.now();
  Object.assign(calm, { on: true, every: Math.max(1, Math.min(40, Math.round(useGarden.getState().plants.length / 5))) });
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = () => {
    if (run !== r || r.phase === "done") { calm.on = false; return; }
    calm.tick++;
    const now = performance.now();
    r.at = still ? 1 : Math.min(1, r.at + (Math.min(LONGEST, (now - last) / 1000) * growthRate()) / r.seconds);
    last = now;
    if (r.phase === "grow") {
      const want = r.from + (r.to - r.from) * ease(r.at);
      const g = useGarden.getState();
      if (want > g.day) g.advance(want - g.day);
      const kept = r.frames[r.frames.length - 1];
      if (!kept || r.at >= 1 || (r.at - kept.t) * r.seconds >= 1 / KEPT - 0.002) r.frames.push({ t: r.at, s: snap() });
    } else {
      // replay: the latest recorded frame up to now
      let i = 0;
      while (i + 1 < r.frames.length && r.frames[i + 1].t <= r.at) i++;
      const f = r.frames[i];
      if (f) useGarden.setState({ ...f.s, playing: false });
    }
    if (r.at >= 1) { r.phase = "done"; changed(); return calmDown(r, calm.every); }
    changed();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Waits until the plants stand as they start and the pictures go by smoothly, then calls `go`. */
function getReady(r: Run, go: () => void) {
  const t0 = performance.now();
  let last = t0, n = 0, good = 0;
  const look = () => {
    if (run !== r || r.phase !== "ready") { warmDraw.on = false; return; }
    const now = performance.now();
    if (n === 2) warmDraw.on = true; // "Getting ready" is on the screen by now
    good = ++n > 4 && now - last < SMOOTH && gardenSettled() && !warming() ? good + 1 : 0;
    last = now;
    r.at = Math.min(1, (now - t0) / READY);
    changed();
    if (good >= 3 || r.at >= 1) { r.at = 0; warmDraw.on = false; return go(); }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** Another garden is opened: the last Grow is not its own. */
export function forgetRun() { if (run) run.phase = "done"; run = null; changed(); }

/** The garden as it stands, without background, into the Gallery (Gallery.tsx), with the garden itself to go back to. */
async function saveImage(): Promise<"Saved" | "Nothing to save" | "Couldn't save"> {
  try {
    const pic = await takePicture();
    if (!pic) return "Nothing to save";
    const g = useGarden.getState();
    const flowers = [...new Set(g.plants.map((p) => g.kindMeta[p.kind]?.name).filter((n): n is string => !!n))];
    belongsTo(await useGallery.getState().add({ ...pic, flowers, garden: JSON.stringify(packGarden()) }));
    return "Saved";
  } catch { return "Couldn't save"; } // no room left, or storage blocked (private window)
}
/** The player leaves the garden (another page, another tab): its picture in the Gallery is made anew, as it looks now
 *  (owner, 2026-12-14: "every time one leaves, the screenshot has to be updated"). A garden has one such picture: the one it
 *  was last saved as or opened from; one that was never saved gets its own. Drawn at once, kept a moment later. */
let keeping: Promise<unknown> = Promise.resolve();
/** Done when the last one is in the Gallery. */
export const pictureKept = () => keeping;
export function renewPicture() {
  if (!hasGarden()) return;
  const { from } = standing(), taken = takePicture();
  keeping = keeping.then(async () => {
    const pic = await taken, gallery = useGallery.getState();
    if (!pic || !hasGarden()) return;
    await gallery.load();
    const g = useGarden.getState(), now = Date.now();
    const shot = { ...pic, flowers: [...new Set(g.plants.map((p) => g.kindMeta[p.kind]?.name).filter((n): n is string => !!n))], garden: JSON.stringify(packGarden()), left: now };
    const id = from ?? standing().from; // the one before this may just have given it its picture
    if (id && useGallery.getState().shots?.some((s) => s.id === id)) await gallery.update(id, { ...shot, at: now });
    else belongsTo(await gallery.add(shot));
  }).catch(() => {}); // no room left, or storage blocked: the old one stays
}
export function SaveButton() {
  const [note, setNote] = useState("");
  const save = async () => {
    setNote("Saving");
    setNote(await saveImage());
    setTimeout(() => setNote(""), 1800);
  };
  return <button type="button" disabled={!!note} title="Picture and garden into the Gallery" onClick={() => void save()}>{note || "Save"}</button>;
}

/** `save`: Save image stands here too (in Haze it is in the menu). */
export function GrowBar({ onStart, save = true }: { onStart: () => void; save?: boolean }) {
  const r = useRun();
  // something still to grow: a seed not started yet, or plants not at their final state
  const has = useGarden((s) => s.plants.some((p) => !p.fate && s.kinds[p.kind]) || growthLeft(s) > 0.01);
  const stands = useGarden((s) => s.plants.length > 0); // something to make a picture of
  // leaving the garden mid-cycle: finish it at once, so the garden isn't left half way
  useEffect(() => () => {
    if (run?.phase === "grow" || run?.phase === "ready") { const g = useGarden.getState(); g.advance(Math.max(0, run.to - g.day)); }
    if (run?.phase === "replay") useGarden.setState({ ...run.frames[run.frames.length - 1].s });
    if (run) { run.phase = "done"; changed(); }
    calm.on = false;
  }, []);

  const grow = () => {
    const before = useGarden.getState();
    const setup = { ...snap(), field: copyField(before.field) };
    startGrowth();
    const g = useGarden.getState();
    const span = growthLeft(g);
    if (span <= 0) return;
    run = { from: g.day, to: g.day + span, seconds: Math.min(18, Math.max(11, 10 + span / 40)), phase: "ready", at: 0, frames: [], setup, cycle: ++cycles };
    g.select([]);
    useGarden.setState({ playing: false });
    onStart();
    changed();
    const r = run;
    getReady(r, () => { r.phase = "grow"; changed(); play(r); });
  };
  const replay = () => {
    if (!run || !run.frames.length) return;
    useGarden.setState({ ...run.setup, field: copyField(run.setup.field), playing: false, selected: [], pickedProps: [], pickedVines: [] });
    run.phase = "replay";
    run.at = 0;
    onStart();
    changed();
    play(run);
  };
  const skip = () => {
    if (!run) return;
    calm.on = false;
    if (run.phase === "grow" || run.phase === "ready") { const g = useGarden.getState(); g.advance(Math.max(0, run.to - g.day)); run.frames.push({ t: 1, s: snap() }); }
    else useGarden.setState({ ...run.frames[run.frames.length - 1].s });
    run.at = 1;
    run.phase = "done";
    changed();
  };
  const reset = () => {
    if (!run) return;
    calm.on = false;
    useGarden.setState({ ...run.setup, field: copyField(run.setup.field), playing: false, selected: [], pickedProps: [], pickedVines: [] });
    cycles = Math.max(0, run.cycle - 1);
    run = null;
    changed();
  };

  const busy = r && r.phase !== "done";
  return (
    <div className="pl-grow">
      {busy ? (
        <>
          <span className="pl-grow-note">{{ ready: "Getting ready", grow: "Growing", replay: "Replaying", done: "" }[r.phase]}</span>
          <span className="pl-grow-meter"><i style={{ width: r.phase === "ready" ? 0 : `${100 * ease(r.at)}%` }} /></span>
          <button type="button" onClick={skip}>Skip</button>
        </>
      ) : (
        <>
          <button type="button" className="pl-grow-go" disabled={!has} onClick={grow}
            title={has ? "Grow the garden once: every seed starts together and grows as far as its conditions allow" : "The garden has finished growing. Sow more seeds to grow them"}>▶ Grow</button>
          {r && <button type="button" onClick={replay} title="Play the last growth again">Replay</button>}
          {r && <button type="button" onClick={reset} title="Put the garden back as it was before the last Grow">Reset</button>}
          {save && stands && <SaveButton />}
        </>
      )}
      {r && r.phase === "done" && <Withered r={r} />}
    </div>
  );
}

/** Why plants withered in the last Grow, and what to do about it (owner, 2026-12-15: "if a plant dies, tell the player why,
 *  so they know what to do"). Tool names as on the screen (Care: Sun, Water, Feed, Wind, Thin; Prune; Water's Channel). */
const WHY: Record<Why, [string, string]> = {
  "Too dark": ["too little sun", "paint Sun there, or Prune what shades them"],
  Thirsty: ["too dry", "Water them, or dig a Channel to them"],
  "Too wet": ["too wet", "water less there, or rub out the Channel"],
  Hungry: ["poor soil", "Feed the ground there"],
  Crowded: ["too crowded", "Thin them, or sow fewer seeds"],
  Windswept: ["too windy", "shelter them, or paint less Wind"],
  untended: ["not cared for", "give them Sun, Water and Feed before you Grow"],
  luck: ["bad luck", "the better they are cared for, the rarer this is"],
};
/** The plants that withered in this run: started by it and fated to, or killed by their conditions on the way. */
function witheredIn(r: Run, now: GardenPlant[]): Why[] {
  const before = new Map(r.setup.plants.map((p) => [p.id, p]));
  const out: Why[] = [];
  for (const p of now) {
    const b = before.get(p.id);
    const fated = (p.fate === "die" || p.fate === "dud") && !b?.fate;
    const killed = p.cut !== undefined && b?.cut === undefined && p.fate !== "die" && p.fate !== "dud";
    if ((fated || killed) && p.why?.length) out.push(p.why[0]);
  }
  return out;
}
function Withered({ r }: { r: Run }) {
  const plants = useGarden((s) => s.plants);
  const [shut, setShut] = useState<number | null>(null);
  const whys = witheredIn(r, plants);
  if (!whys.length || shut === r.cycle) return null;
  const count = new Map<Why, number>();
  for (const w of whys) count.set(w, (count.get(w) ?? 0) + 1);
  const lines = [...count].sort((a, b) => b[1] - a[1]);
  return (
    <div className="pl-grow-why" role="status">
      <p>{whys.length === 1 ? "1 plant withered." : `${whys.length} plants withered.`}</p>
      {lines.map(([w, n]) => <p key={w}><b>{n} {WHY[w][0]}</b>: {WHY[w][1]}.</p>)}
      <button type="button" onClick={() => setShut(r.cycle)}>OK</button>
    </div>
  );
}

/** A cycle is growing or replaying: the tools wait. */
export function useGrowing(): boolean {
  const r = useRun();
  return !!r && r.phase !== "done";
}
