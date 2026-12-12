// Garden flow (owner, 2026-12-11: "Construct → Plant → Grow → Tend → Grow → Tend…"). One Garden canvas; only the
// tools of the phase show. One clock (gardenStore tick / advance) and one ecosystem.
//   Plant  — sow seeds (Plant, with Vine; Shape; Select) and set up the system (Sun, Water, Feed, Wind brushes and
//            the global sliders); time stands still. Seeds only lie in the ground: they come up in Grow.
//   Grow   — time runs on, day by day, and the garden grows by itself: weather, germination, competition, damage,
//            death, self-sowing, decay. The player may pause it and change the speed, but not intervene.
//   Tend   — time stands still: look (Select), water, sun, wind, prune, thin, clean, sow more. Grow again carries
//            on from the garden as it is. Undo round puts back everything as it was before the last Grow.
// Every day goes in a fixed order (GAME_DESIGN "Turn-based ecosystem"): 1 Weather (rolled here as the day begins,
// on top of the player's sun / water / wind, for the ecosystem only and not announced), then gardenStore's
// quarter-day steps: environment, competition, survival, growth, life cycle; the view follows smoothly. Speed only
// changes how fast the days are played.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { growUntil, isAlive, isBlooming, setDayHook, stressOf, timingOf, useGarden, type GardenPlant, type GrewIn, type StressCause } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";
import type { Environment } from "../plant/environment";
import { snapView, useGallery } from "../garden/gallery";

export type Mode = "plant" | "grow" | "tend";

// ── Weather (owner, 2026-12-11 "P0.2 Chance & Weather"): natural events the player doesn't control, only in Grow.
// Each comes as a spell with its own strength (0.35 – 1) and length (days), and a chance to start on a calm day; it
// changes the day's sun / water / wind on top of the player's own (which come back in Tend), and a spell can run on
// into the next Grow. What it does to a plant comes from that plant's own needs (gardenStore stressOf).
interface WeatherKind {
  id: string; label: string; icon: string;
  /** how often it is picked when a spell starts */
  odds: number;
  /** its length in days, shortest – longest (stronger spells last longer) */
  days: [number, number];
  apply: (e: Environment, k: number) => Partial<Environment>;
  heat?: boolean;
}
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const MILD: WeatherKind = { id: "mild", label: "Mild", icon: "⛅", odds: 0, days: [1, 1], apply: () => ({}) };
const EVENTS: WeatherKind[] = [
  { id: "gentle", label: "Gentle rain", icon: "🌦", odds: 0.26, days: [1, 3], apply: (e, k) => ({ water: clamp(e.water + 8 + 12 * k), sun: clamp(e.sun - 8) }) },
  { id: "cloudy", label: "Cloudy days", icon: "☁", odds: 0.2, days: [2, 5], apply: (e, k) => ({ sun: clamp(e.sun - 20 - 25 * k) }) },
  { id: "heavy", label: "Heavy rain", icon: "🌧", odds: 0.14, days: [1, 3], apply: (e, k) => ({ water: clamp(Math.max(e.water + 25, 70 + 30 * k)), sun: clamp(e.sun - 25) }) },
  { id: "heat", label: "Heatwave", icon: "🔥", odds: 0.14, days: [2, 6], heat: true, apply: (e, k) => ({ sun: clamp(e.sun + 15 + 25 * k), water: clamp(e.water - 20 - 25 * k) }) },
  { id: "wind", label: "Strong wind", icon: "🌬", odds: 0.14, days: [1, 2], apply: (e, k) => ({ wind: clamp(Math.max(e.wind + 30, 65 + 35 * k)) }) },
  { id: "drought", label: "Drought", icon: "🏜", odds: 0.12, days: [5, 12], apply: (e, k) => ({ water: clamp(e.water - 30 - 35 * k), sun: clamp(e.sun + 8 * k) }) },
];
/** Chance a new spell starts on a calm day (so about a third of the days have weather). */
const SPELL_START = 0.22;
interface Spell { kind: WeatherKind; k: number; days: number; left: number }
const weather: { spell: Spell | null } = { spell: null };
/** Today's weather: the spell on, or a new one (or a calm day). */
function nextDay(): Today {
  if (!weather.spell || weather.spell.left <= 0) {
    weather.spell = null;
    if (Math.random() < SPELL_START) {
      let r = Math.random() * EVENTS.reduce((a, e) => a + e.odds, 0);
      const kind = EVENTS.find((e) => (r -= e.odds) < 0) ?? EVENTS[0];
      const k = 0.35 + 0.65 * Math.random();
      const days = Math.round(kind.days[0] + (kind.days[1] - kind.days[0]) * (0.5 * Math.random() + 0.5 * k));
      weather.spell = { kind, k, days, left: days };
    }
  }
  if (!weather.spell) return { kind: MILD, k: 0, nth: 1, of: 1 };
  weather.spell.left--;
  return { kind: weather.spell.kind, k: weather.spell.k, nth: weather.spell.days - weather.spell.left, of: weather.spell.days };
}
interface Today { kind: WeatherKind; k: number; nth: number; of: number }
/** The day's weather for the ecosystem (gardenStore weatherEnv; the plants' looks keep the player's conditions). */
const weatherOf = (base: Environment, w: Today) => ({ weatherEnv: { ...base, ...w.kind.apply(base, w.k) }, heat: w.kind.heat ? w.k : 0 });

/** Everything a Grow changes, to put back with Undo round (the garden, its growth history and the weather). */
interface Before {
  phase: Mode; day: number; env: Environment; heat: number; field: EnvField;
  plants: GardenPlant[]; kinds: Record<string, unknown>; kindMeta: Record<string, unknown>;
  stress: Record<number, number>; damage: Record<number, number>; steady: Record<number, number>; grewIn: Record<number, GrewIn>;
  spell: Spell | null; today: Today | null; count: number;
}
interface Round {
  mode: Mode; before?: Before;
  /** Grows so far in this garden (the first is gentle) */
  count: number;
  /** plants already in flower when this Grow began (they don't count toward its bloom) */
  wasOpen?: Set<number>;
  /** the first Grow: the player's "Plants can die", put back when it ends */
  gentle?: { canDie: boolean };
  /** Tend reached by the auto-pause at full bloom */
  bloomed?: boolean;
  /** the weather of the garden's day now (not shown: owner, 2026-12-11, chance events go unannounced) */
  today: Today | null;
}

// kept outside React so the round survives the panels coming and going
const round: Round = { mode: "plant", today: null, count: 0 };
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function useRound(): Round {
  useSyncExternalStore(subscribe, () => version);
  return round;
}
/** Grow: the tools wait. */
export function useToolsAway(): boolean {
  return useRound().mode === "grow";
}
/** The phase now (Plant on a new garden, Tend once it has grown). */
export function usePhase(): Mode {
  return useRound().mode;
}
/** Coming into the garden: a garden with plants is tended, an empty one planted (unless a round is on). */
export function enterGarden() {
  if (round.mode === "grow") return;
  useGarden.setState({ playing: false });
  const next: Mode = useGarden.getState().plants.length ? "tend" : "plant";
  if (next !== round.mode) { round.mode = next; changed(); }
}
/** Clear all: a new garden starts with Plant. */
export function newGarden() {
  if (round.mode === "grow") stopGrow();
  Object.assign(round, { mode: "plant", before: undefined, today: null, count: 0, bloomed: false });
  weather.spell = null;
  changed();
}

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });

/** Each new day of a Grow: roll the weather and lay it over the player's own conditions (not in the first, gentle
 *  Grow), then pause if the garden is at its full bloom. */
function onDay() {
  if (round.mode !== "grow") return;
  if (!round.gentle) {
    const w = nextDay();
    round.today = w;
    useGarden.setState(weatherOf(useGarden.getState().env, w));
  }
  if (atFullBloom()) { round.bloomed = true; stopGrow(); }
}
/**
 * Full bloom, auto-pause (owner, 2026-12-11: "the complete form should be stopped at, so the player sees what they
 * made"): of the plants not already in flower when this Grow began, are as many in flower today as will be on any
 * day still to come? Each plant's flowering window comes from its own timing (first flower … end of its life, as
 * isBlooming), so this looks ahead without running the garden; nothing new will flower: no pause.
 */
function atFullBloom(): boolean {
  const s = useGarden.getState(), day = s.day;
  let now = 0;
  const ev: [number, number][] = [];
  for (const p of s.plants) {
    if (p.dud || p.pulled !== undefined || p.cleared !== undefined || round.wasOpen?.has(p.id) || !s.kinds[p.kind]) continue;
    if (p.sowDay <= day && !isAlive(s, p, day)) continue;
    if (isBlooming(s, p, day)) now++;
    const a = p.sowDay + growUntil(s, p), b = p.sowDay + (p.cut ?? timingOf(s, p).life);
    if (b > day + 1) { ev.push([Math.max(a, day + 1), 1], [b, -1]); }
  }
  if (!now) return false;
  ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let run = 0, best = 0;
  for (const [, d] of ev) { run += d; best = Math.max(best, run); }
  return now >= best;
}
/** Grow: time runs on from the garden as it is. */
function grow() {
  const g = useGarden.getState();
  round.before = {
    phase: round.mode, day: g.day, env: g.env, heat: g.heat, field: copyField(g.field),
    plants: g.plants, kinds: g.kinds, kindMeta: g.kindMeta,
    stress: g.stress, damage: g.damage, steady: g.steady, grewIn: g.grewIn,
    spell: weather.spell && { ...weather.spell }, today: round.today, count: round.count,
  };
  round.wasOpen = new Set(g.plants.filter((p) => isBlooming(g, p, g.day)).map((p) => p.id));
  // The first Grow is gentle (owner, 2026-12-11: "the first Grow should give a good chance of seeing the plants in
  // full bloom; pressure, competition, decay and death later"): no weather and nobody dies of bad conditions (they
  // still shape and wilt the plants). From the second Grow on, everything counts.
  if (round.count === 0) { round.gentle = { canDie: g.canDie }; useGarden.setState({ canDie: false }); }
  round.count++;
  round.bloomed = false;
  round.mode = "grow";
  setDayHook(onDay);
  onDay(); // the weather of the day it starts on
  useGarden.setState({ selected: [], playing: true });
  changed();
}
/** Pause / go on (still Grow: the tools stay away). */
function setPaused(on: boolean) {
  useGarden.setState({ playing: !on });
  changed();
}
/** End the Grow: time stands still, the player's own conditions come back, the tools come back (Tend). */
function stopGrow() {
  setDayHook(null);
  useGarden.setState({ playing: false, weatherEnv: null, heat: 0, ...(round.gentle ? { canDie: round.gentle.canDie } : {}) });
  round.gentle = undefined;
  round.mode = "tend";
  changed();
}
/** Put everything back as it was before the last Grow (Tend; Plant again if it was the first round). */
function undoRound() {
  const b = round.before;
  if (!b) return;
  useGarden.setState({
    day: b.day, env: b.env, heat: b.heat, field: copyField(b.field), plants: b.plants,
    kinds: b.kinds as never, kindMeta: b.kindMeta as never,
    stress: b.stress, damage: b.damage, steady: b.steady, grewIn: b.grewIn, selected: [], playing: false, weatherEnv: null,
  });
  weather.spell = b.spell && { ...b.spell };
  round.today = b.today;
  round.count = b.count;
  round.bloomed = false;
  round.before = undefined;
  round.mode = b.phase;
  changed();
}
function saveShot() {
  const url = snapView();
  const s = useGarden.getState();
  if (url) useGallery.getState().add({ url, day: Math.floor(s.day), plants: s.plants.filter((p) => isAlive(s, p, s.day)).length });
}

function Modes({ mode }: { mode: Mode }) {
  return (
    <span className="pl-modes" aria-label={`Phase: ${mode}`}>
      {(["plant", "grow", "tend"] as const).map((m) => <i key={m} className={m === mode ? "on" : ""}>{{ plant: "Plant", grow: "Grow", tend: "Tend" }[m]}</i>)}
    </span>
  );
}

/** What is changing the plants now, worked out once a garden day: the standing plants under real stress by their
 *  worst cause, and those bad conditions killed since the last Grow began, and of what. */
function useWhy(from: number | undefined): string {
  const day = useGarden((s) => Math.floor(s.day));
  const plants = useGarden((s) => s.plants);
  return useMemo(() => {
    const s = useGarden.getState();
    const by = new Map<StressCause, number>();
    const died = new Map<string, number>();
    for (const p of s.plants) {
      if (p.dud) continue;
      if (p.died !== undefined && from !== undefined) { const at = p.sowDay + (p.cut ?? 0); if (at > from && at <= s.day) died.set(p.died, (died.get(p.died) ?? 0) + 1); }
      if (!isAlive(s, p, s.day) || p.cut !== undefined || (s.stress[p.id] ?? 0) < 0.3) continue;
      const c = stressOf(s, p).causes[0]?.[0];
      if (c) by.set(c, (by.get(c) ?? 0) + 1);
    }
    const list = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ");
    const parts = [];
    if (by.size) parts.push(`Stressed: ${list(by)}`);
    if (died.size) parts.push(`Died since this Grow began: ${list(died)}`);
    return parts.join(" · ");
  }, [day, plants, from]); // eslint-disable-line react-hooks/exhaustive-deps
}

// Slower, so the bloom can be seen (owner, 2026-12-11: at 30 days a second the bloom was missed)
const SPEEDS = [{ v: 1, label: "Slow" }, { v: 3, label: "Normal" }, { v: 8, label: "Fast" }];

/** The bar at the bottom: the phase, the garden day and its weather, what is changing the plants; Plant / Tend:
 *  Grow (and Undo round, Save to Gallery); Grow: Pause / Go on, the speed, Stop to tend. */
export function RoundBar({ onGrow }: { onGrow: () => void }) {
  const r = useRound();
  const has = useGarden((s) => s.plants.length > 0 || s.vines.length > 0);
  const day = useGarden((s) => Math.floor(s.day));
  const playing = useGarden((s) => s.playing);
  const speed = useGarden((s) => s.speed);
  const why = useWhy(r.before?.day);
  const [saved, setSaved] = useState(0);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(0), 1600); return () => clearTimeout(t); }, [saved]);
  // leaving the garden mid-Grow ends the Grow
  useEffect(() => () => { if (round.mode === "grow") stopGrow(); }, []);
  const save = () => { saveShot(); setSaved(Date.now()); };

  return (
    <>
      {(r.mode !== "plant" && why) && <p className="pl-grow-why">{why}</p>}
      <div className="pl-grow">
        <Modes mode={r.mode} />
        <span className="pl-grow-note">Day {day}{r.mode === "tend" && r.bloomed ? " · Full bloom" : ""}</span>
        {r.mode === "grow" ? (
          <>
            <button type="button" onClick={() => setPaused(playing)}>{playing ? "Pause" : "Go on"}</button>
            {SPEEDS.map((s) => (
              <button key={s.v} type="button" className={speed === s.v ? "on" : ""} onClick={() => useGarden.setState({ speed: s.v })}
                title={`${s.v} garden days a second`}>{s.label}</button>
            ))}
            <button type="button" className="pl-grow-go" onClick={stopGrow} title="Stop time here and tend the garden">■ Stop and tend</button>
          </>
        ) : (
          <>
            <button type="button" className="pl-grow-go" disabled={!has} onClick={() => { onGrow(); grow(); }}
              title="Let time run: the garden grows by itself with the weather; pause or stop to tend">
              ▶ Grow
            </button>
            <button type="button" onClick={save} title="Save this view to the Gallery">{saved ? "Saved ✓" : "Save to Gallery"}</button>
            {r.mode === "tend" && r.before && <button type="button" onClick={undoRound} title="Put everything back as it was before the last Grow, weather and growth included">Undo round</button>}
          </>
        )}
      </div>
    </>
  );
}
