// Garden flow (owner, 2026-12-11: "Construct → Plant → Grow → Tend → Grow → Tend…", then: "once the user has planted
// and set up the system, Grow from all the conditions and jump quickly to full bloom; then clear weeds or whatever
// and grow the next round"). One Garden canvas; only the tools of the phase show.
//   Plant  — a new garden: sow (Plant, with Vine; Shape; Select) and set up the system (Sun, Water, Feed, Wind
//            brushes and the global sliders); time stands still.
//   Grow   — nature takes over (runToBloom): day by day, with weather, the garden grows, competes, gets hurt and
//            dies, and the view jumps to the day it is fullest in flower. The player only watches.
//   Tend   — time stands still at that bloom: the round's summary, each plant's state (Select), every tool (Clean,
//            Thin, Prune, Sun, Water, Feed, Wind, Shape, Plant to sow more); or no care at all. Grow again goes on to
//            the next bloom. Undo round puts the garden back as it was before the last Grow.
// Every day of a run goes in a fixed order (GAME_DESIGN "Turn-based ecosystem"): 1 Weather (rolled here, the day's
// sun / water / wind on top of the player's), then gardenStore advance(1) — 2 Environment, 3 Competition (shade,
// roots, crowding), 4 Survival (stress, damage, death), 5 Growth (grown form, memory), 6 Life cycle — and 7 Visual
// once, at the day it stops on (the plants then grow into it on screen). Never a jump without the days between.
import { useEffect, useState, useSyncExternalStore } from "react";
import { healthOf, isAlive, isBlooming, sproutDay, useGarden, type Health, type GardenPlant, type GrewIn } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";
import type { Environment } from "../plant/environment";
import { snapView, useGallery } from "../garden/gallery";

export type Mode = "plant" | "grow" | "tend";
/** Grow looks this far ahead at most for the next full bloom; with nothing new in flower it stops at NO_BLOOM_DAYS. */
const MAX_DAYS = 365, NO_BLOOM_DAYS = 30;

// ── Weather (owner, 2026-12-11 "P0.2 Chance & Weather"): natural events the player doesn't control, only in Grow.
// Each comes as a spell with its own strength (0.35 – 1) and length (days), and a chance to start on a calm day; it
// changes the day's sun / water / wind on top of the player's own (which come back after the round), and a spell
// can run on into the next round. What it does to a plant comes from that plant's own needs (gardenStore stressOf):
// a heatwave scorches only past the sun it bears, heavy rain drowns only those that want it dry, wind snaps stiff
// branches and spares flexible stems.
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
/** The spell on and its days left; the real garden's, or a forecast's own copy (Forecast.tsx). */
export interface WeatherState { spell: Spell | null }
const realWeather: WeatherState = { spell: null };
/** A copy of the real weather to forecast with (it carries on the spell now on, then rolls its own). */
export const forecastWeather = (): WeatherState => ({ spell: realWeather.spell && { ...realWeather.spell } });
const strength = (k: number) => (k < 0.55 ? "light" : k < 0.8 ? "moderate" : "severe");
/** Today's weather: the spell on, or a new one (or a calm day). */
export function nextDay(w: WeatherState = realWeather): { kind: WeatherKind; k: number; nth: number; of: number } {
  if (!w.spell || w.spell.left <= 0) {
    w.spell = null;
    if (Math.random() < SPELL_START) {
      let r = Math.random() * EVENTS.reduce((a, e) => a + e.odds, 0);
      const kind = EVENTS.find((e) => (r -= e.odds) < 0) ?? EVENTS[0];
      const k = 0.35 + 0.65 * Math.random();
      const days = Math.round(kind.days[0] + (kind.days[1] - kind.days[0]) * (0.5 * Math.random() + 0.5 * k));
      w.spell = { kind, k, days, left: days };
    }
  }
  if (!w.spell) return { kind: MILD, k: 0, nth: 1, of: 1 };
  w.spell.left--;
  return { kind: w.spell.kind, k: w.spell.k, nth: w.spell.days - w.spell.left, of: w.spell.days };
}
/** The environment and heat of a day of weather `w` over the player's own `base`. */
export const weatherEnv = (base: Environment, w: { kind: WeatherKind; k: number }) => ({ env: { ...base, ...w.kind.apply(base, w.k) }, heat: w.kind.heat ? w.k : 0 });
type Weather = ReturnType<typeof nextDay>;

interface Before { phase: Mode; outcome?: Outcome; plants: GardenPlant[]; field: EnvField; stress: Record<number, number>; damage: Record<number, number>; steady: Record<number, number>; grewIn: Record<number, GrewIn>; day: number; env: Environment }
export interface Outcome { from: number; to: number; sprouts: number; blooming: number; bloomingBefore: number; lost: number; bloomDay: number | null; peak: number; broken: number; stripped: number; health: Record<Health, number>; died: Record<string, number>; weather: { day: number; w: Weather }[] }
interface Round { mode: Mode; before?: Before; outcome?: Outcome }

// kept outside React so the round survives the panels coming and going
const round: Round = { mode: "plant" };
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
  const next: Mode = useGarden.getState().plants.length ? "tend" : "plant";
  if (next !== round.mode) { round.mode = next; changed(); }
}
/** Clear all: a new garden starts with Plant. */
export function newGarden() {
  Object.assign(round, { mode: "plant", before: undefined, outcome: undefined });
  changed();
}

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function outcomeOf(b: Before, weather: Outcome["weather"], bloom: { day: number | null; peak: number }): Outcome {
  const s = useGarden.getState();
  const to = s.day, from = b.day;
  const sum = (list: GardenPlant[]) => list.reduce((n, p) => n + (p.broken ?? 0), 0);
  return {
    from, to, weather, bloomDay: bloom.day, peak: bloom.peak,
    sprouts: s.plants.filter((p) => { const d = sproutDay(s, p); return d > from && d <= to && isAlive(s, p, to); }).length,
    blooming: s.plants.filter((p) => isBlooming(s, p, to)).length,
    bloomingBefore: b.plants.filter((p) => isBlooming(s, p, from)).length,
    // died this round: killed by conditions (the day it began to wither: see `died` below) or gone with age (not
    // pulled: that's Care)
    lost: s.plants.filter((q) => {
      if (q.pulled !== undefined) return false;
      if (q.died !== undefined) { const at = q.sowDay + (q.cut ?? 0); return at > from && at <= to; }
      return isAlive(s, q, from) && !isAlive(s, q, to);
    }).length,
    broken: Math.max(0, sum(s.plants) - sum(b.plants)),
    // plants that lost a tenth of their leaves or more to the wind this round
    stripped: s.plants.filter((p) => (p.stripped ?? 0) - (b.plants.find((q) => q.id === p.id)?.stripped ?? 0) >= 0.1).length,
    // how the standing plants are now (P0.3), and what killed the ones bad conditions killed this round
    health: s.plants.reduce((h, p) => {
      if (isAlive(s, p, to) && (p.cut === undefined || p.died !== undefined)) { const k = healthOf(s, p, to); if (k !== "Dead") h[k]++; }
      return h;
    }, { Healthy: 0, Stressed: 0, Damaged: 0, Recovering: 0, Dead: 0 } as Record<Health, number>),
    died: s.plants.reduce((d, p) => {
      const at = p.died !== undefined ? p.sowDay + (p.cut ?? 0) : NaN;
      if (at > from && at <= to) d[p.died!] = (d[p.died!] ?? 0) + 1;
      return d;
    }, {} as Record<string, number>),
  };
}

/** A garden's state, to keep and put back (the best day of a run, a forecast's Now). */
export interface Slice { plants: GardenPlant[]; field: EnvField; stress: Record<number, number>; damage: Record<number, number>; steady: Record<number, number>; grewIn: Record<number, GrewIn>; day: number; env: Environment; heat: number }
export const takeSlice = (): Slice => {
  const g = useGarden.getState();
  return { plants: g.plants, field: copyField(g.field), stress: g.stress, damage: g.damage, steady: g.steady, grewIn: g.grewIn, day: g.day, env: g.env, heat: g.heat };
};
export const putSlice = (s: Slice) => useGarden.setState({ ...s, field: copyField(s.field), selected: [] });

/**
 * Grow to the next full bloom (owner, 2026-12-11: "start growing from all the conditions, then jump quickly to when
 * the flowers are in full bloom; then clear weeds or whatever and grow the next round"). Runs the garden day by day
 * from now — weather (on `weather`), then gardenStore's day — counting the plants in flower that weren't in flower
 * at the start (so a round begun at a bloom looks for the next one), keeps the state of the day with the most, and
 * stops once the bloom has clearly passed (under 60 % of its best for 10 days) or after MAX_DAYS. The garden is left
 * at that day; nothing new in flower: at NO_BLOOM_DAYS. Runs in one go (one drawing), so it is quick.
 */
export function runToBloom(weather: WeatherState): { day: number | null; peak: number; weather: Outcome["weather"] } {
  const start = useGarden.getState();
  const base = start.env;
  const wasOpen = new Set(start.plants.filter((p) => isBlooming(start, p, start.day)).map((p) => p.id));
  const log: Outcome["weather"] = [];
  let best: { slice: Slice; spell: WeatherState["spell"]; n: number; k: number } | null = null;
  let quiet: { slice: Slice; spell: WeatherState["spell"]; k: number } | null = null;
  let low = 0;
  try {
    for (let k = 1; k <= MAX_DAYS; k++) {
      const w = nextDay(weather);
      useGarden.setState(weatherEnv(base, w));
      useGarden.getState().advance(1);
      const g = useGarden.getState();
      log.push({ day: Math.floor(g.day), w });
      const n = g.plants.reduce((a, p) => a + (!wasOpen.has(p.id) && isBlooming(g, p, g.day) ? 1 : 0), 0);
      const keep = () => ({ slice: { ...takeSlice(), env: base, heat: 0 }, spell: weather.spell && { ...weather.spell }, k });
      if (k === NO_BLOOM_DAYS) quiet = keep();
      if (n > (best?.n ?? 0)) { best = { ...keep(), n }; low = 0; }
      else if (best && n < best.n * 0.6) { if (++low >= 10) break; }
      else low = 0;
      if (!best && k >= NO_BLOOM_DAYS + 60 && !g.plants.some((p) => isAlive(g, p, g.day) && !isBlooming(g, p, g.day))) break;
    }
  } finally {
    useGarden.setState({ env: base, heat: 0 });
  }
  const end = best ?? quiet;
  if (end) { putSlice(end.slice); weather.spell = end.spell; }
  return { day: best ? Math.floor(best.slice.day) : null, peak: best?.n ?? 0, weather: log.slice(0, end?.k ?? log.length) };
}

async function grow() {
  const g = useGarden.getState();
  const before: Before = { phase: round.mode, outcome: round.outcome, plants: g.plants, field: copyField(g.field), stress: g.stress, damage: g.damage, steady: g.steady, grewIn: g.grewIn, day: g.day, env: g.env };
  Object.assign(round, { mode: "grow", before, outcome: undefined });
  useGarden.setState({ playing: false, selected: [] });
  changed();
  // let the bar say "Growing…" before the run takes the thread
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const res = runToBloom(realWeather);
  round.outcome = outcomeOf(before, res.weather, res);
  round.mode = "tend";
  changed();
}
/** Put the garden back as it was before the last Grow (Tend; Plant again if it was the first round). */
function undoRound() {
  const b = round.before;
  if (!b) return;
  useGarden.setState({ plants: b.plants, field: copyField(b.field), stress: b.stress, damage: b.damage, steady: b.steady, grewIn: b.grewIn, day: b.day, env: b.env, selected: [] });
  round.before = undefined;
  round.outcome = undefined;
  round.mode = b.phase;
  round.outcome = b.outcome;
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

/** The bar at the bottom: Plant / Tend (pick a step, Grow), Grow (the day and its weather, Stop); in Tend the last
 *  round's summary sits above it until closed. */
export function RoundBar({ onGrow }: { onGrow: () => void }) {
  const r = useRound();
  const has = useGarden((s) => s.plants.length > 0 || s.vines.length > 0);
  const [saved, setSaved] = useState(0);
  const [hide, setHide] = useState<Outcome | null>(null);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(0), 1600); return () => clearTimeout(t); }, [saved]);
  const save = () => { saveShot(); setSaved(Date.now()); };

  if (r.mode === "grow") {
    return (
      <div className="pl-grow">
        <Modes mode="grow" />
        <span className="pl-grow-note">Growing to full bloom…</span>
      </div>
    );
  }
  const o = r.mode === "tend" ? r.outcome : undefined;
  return (
    <>
      {o && hide !== o && (
        <div className="pl-round-card">
          <Summary o={o} />
          <button type="button" className="pl-round-close" onClick={() => setHide(o)} aria-label="Close the summary">✕</button>
        </div>
      )}
      <div className="pl-grow">
        <Modes mode={r.mode} />
        <button type="button" className="pl-grow-go" disabled={!has} onClick={() => { onGrow(); void grow(); }}
          title="Let nature take over until the garden is in full bloom: weather, competition, growth, damage and death">
          ▶ {r.mode === "plant" ? "Grow to full bloom" : "Grow to the next bloom"}
        </button>
        <button type="button" onClick={save} title="Save this view to the Gallery">{saved ? "Saved ✓" : "Save to Gallery"}</button>
        {r.mode === "tend" && r.before && <button type="button" onClick={undoRound} title="Put the garden back as it was before the last Grow">Undo round</button>}
      </div>
    </>
  );
}

function Summary({ o }: { o: Outcome }) {
  const days = Math.round(o.to - o.from);
  // each kind of weather once: how many spells, their days in all, and the worst strength
  const kinds = new Map<WeatherKind, { spells: number; days: number; k: number }>();
  o.weather.forEach(({ w }) => {
    if (w.kind === MILD) return;
    const e = kinds.get(w.kind) ?? { spells: 0, days: 0, k: 0 };
    if (w.nth === 1) e.spells++;
    e.days++; e.k = Math.max(e.k, w.k);
    kinds.set(w.kind, e);
  });
  const spells = [...kinds].map(([kind, e]) => `${kind.icon} ${kind.label}${e.spells > 1 ? ` ×${e.spells}` : ""} (${e.days} ${e.days === 1 ? "day" : "days"}${e.k >= 0.8 ? ", severe" : ""})`);
  const bloomDelta = o.blooming - o.bloomingBefore;
  return (
    <span className="pl-summary">
      <span className="pl-grow-note">
        {o.bloomDay !== null ? <>Full bloom on day {o.bloomDay}: <b>{o.blooming}</b> in flower{o.peak < o.blooming ? ` (${o.peak} newly)` : ""}</> : <>Nothing new came into flower: sow more or change the conditions</>} · {days} {days === 1 ? "day" : "days"} grown
      </span>
      <span className="pl-stat"><b>+{o.sprouts}</b> New sprouts</span>
      <span className="pl-stat"><b>{o.blooming}</b> Blooming{bloomDelta ? ` (${bloomDelta > 0 ? "+" : ""}${bloomDelta})` : ""}</span>
      <span className={o.lost ? "pl-stat bad" : "pl-stat"} title={Object.entries(o.died).map(([c, n]) => `${c}: ${n}`).join("\n") || undefined}>
        <b>−{o.lost}</b> Plant loss{Object.keys(o.died).length ? ` (${Object.entries(o.died).map(([c, n]) => `${c.toLowerCase()} ${n}`).join(", ")})` : ""}
      </span>
      {o.broken > 0 && <span className="pl-stat bad"><b>{o.broken}</b> Branches broken</span>}
      {o.stripped > 0 && <span className="pl-stat bad"><b>{o.stripped}</b> Lost leaves</span>}
      <span className="pl-stat pl-health-row">
        {(["Healthy", "Recovering", "Stressed", "Damaged"] as const).map((k) => (
          <i key={k} className={`h-${k.toLowerCase()}`}>{o.health[k]} {k}</i>
        ))}
      </span>
      <span className="pl-stat weather" title={o.weather.map((x) => `Day ${x.day}: ${x.w.kind.label}${x.w.kind !== MILD ? ` (${strength(x.w.k)})` : ""}`).join("\n")}>
        {spells.length ? spells.join(" · ") : "⛅ Mild weather"}
      </span>
    </span>
  );
}
