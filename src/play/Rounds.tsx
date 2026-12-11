// Garden flow (owner, 2026-12-11: "Construct → Plant → Grow → Tend → Grow → Tend…"; it replaces Care / Grow /
// Observe): the player first sees what nature makes of a planting, then decides how to care. One Garden canvas;
// only the tools of the phase show.
//   Plant  — a new garden: pick plants and sow (Plant, with Vine; Shape; Select), time stands still; the care tools
//            and the global sliders wait, so the first round grows under the garden's own conditions.
//   Grow   — the tools are put away and nature takes over: time runs for the chosen step (a day, a week, a month,
//            or on and on), day by day, with weather; plants sprout, grow, compete, get hurt and die. Watch only.
//   Tend   — time stands still: the round's summary, every plant's state (Select), and the care tools (Sun, Water,
//            Wind, Feed, Clean, Shape, Thin, Prune, and Plant to sow more); the global sliders. Or no care at all:
//            Grow again straight away. Undo round puts the garden back as it was before the last Grow.
// Every day of a round runs in a fixed order (see GAME_DESIGN "Turn-based ecosystem"): 1 Weather (rolled here, it
// sets the day's sun / water / wind on top of the player's), then gardenStore advance(1) — 2 Environment (water
// runs and dries), 3 Competition (shade, roots, crowding), 4 Survival (stress, wind damage), 5 Growth (the grown
// form, growth memory), 6 Life cycle (flowering, decline, death) — and 7 Visual (the view catches up before the
// next day). A week is seven such days, never a jump to the end.
import { useEffect, useState, useSyncExternalStore } from "react";
import { healthOf, isAlive, isBlooming, sproutDay, useGarden, type Health, type GardenPlant, type GrewIn } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";
import type { Environment } from "../plant/environment";
import { gardenSettled } from "../garden/GardenView";
import { snapView, useGallery } from "../garden/gallery";
import { usePlay } from "./playStore";

export type Mode = "plant" | "grow" | "tend";
const STEPS = [
  { id: "day", days: 1, label: "Next day", perDay: 1.6 },
  { id: "week", days: 7, label: "Next week", perDay: 0.7 },
  { id: "month", days: 30, label: "Next month", perDay: 0.25 },
  { id: "on", days: Infinity, label: "Continuous", perDay: 0.6 },
] as const;
type StepId = (typeof STEPS)[number]["id"];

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
export interface Outcome { from: number; to: number; sprouts: number; blooming: number; bloomingBefore: number; lost: number; broken: number; stripped: number; health: Record<Health, number>; died: Record<string, number>; weather: { day: number; w: Weather }[] }
interface Round { mode: Mode; step: StepId; stop: boolean; day: number; today?: Weather; before?: Before; outcome?: Outcome }

// kept outside React so the round survives the panels coming and going
const round: Round = { mode: "plant", step: "week", stop: false, day: 0 };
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
/** 7 Visual: until the view shows the new day (2 s at most), and at least `ms` so the day can be seen. */
async function showDay(ms: number) {
  const t0 = performance.now();
  let calm = 0;
  while (performance.now() - t0 < 2000) {
    await frame();
    calm = gardenSettled() ? calm + 1 : 0;
    if (calm >= 2) break;
  }
  const left = ms - (performance.now() - t0);
  if (left > 0) await wait(left);
}

function outcomeOf(b: Before, weather: Outcome["weather"]): Outcome {
  const s = useGarden.getState();
  const to = s.day, from = b.day;
  const sum = (list: GardenPlant[]) => list.reduce((n, p) => n + (p.broken ?? 0), 0);
  return {
    from, to, weather,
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

async function grow(step: StepId) {
  const g = useGarden.getState();
  const st = STEPS.find((x) => x.id === step) ?? STEPS[1];
  const before: Before = { phase: round.mode, outcome: round.outcome, plants: g.plants, field: copyField(g.field), stress: g.stress, damage: g.damage, steady: g.steady, grewIn: g.grewIn, day: g.day, env: g.env };
  Object.assign(round, { mode: "grow", step, stop: false, day: g.day, before, outcome: undefined, today: undefined });
  useGarden.setState({ playing: false, selected: [] });
  changed();
  const weather: Outcome["weather"] = [];
  const base = before.env;
  try {
    for (let k = 0; k < st.days && !round.stop; k++) {
      // 1 Weather, then 2–6 in gardenStore's day (advance runs it in quarter days)
      const w = nextDay();
      round.today = w;
      useGarden.setState(weatherEnv(base, w));
      useGarden.getState().advance(1);
      weather.push({ day: Math.floor(useGarden.getState().day), w });
      round.day = useGarden.getState().day;
      changed();
      await showDay(st.perDay * 1000);
      if (usePlay.getState().screen !== "garden") round.stop = true;
    }
  } finally {
    useGarden.setState({ env: base, heat: 0 });
  }
  round.outcome = outcomeOf(before, weather);
  round.mode = "tend";
  round.today = undefined;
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
  const [step, setStep] = useState<StepId>(r.step);
  const [saved, setSaved] = useState(0);
  const [hide, setHide] = useState<Outcome | null>(null);
  // leaving the garden mid-round: stop it at the end of the day
  useEffect(() => () => { if (round.mode === "grow") round.stop = true; }, []);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(0), 1600); return () => clearTimeout(t); }, [saved]);
  const save = () => { saveShot(); setSaved(Date.now()); };

  if (r.mode === "grow") {
    const st = STEPS.find((x) => x.id === r.step) ?? STEPS[1];
    const into = Math.round((r.day - (r.before?.day ?? r.day)));
    return (
      <div className="pl-grow">
        <Modes mode="grow" />
        <span className="pl-grow-note">Day {Math.floor(r.day)}{Number.isFinite(st.days) ? ` · ${into} of ${st.days}` : ""}</span>
        {r.today && (
          <span className={r.today.kind === MILD ? "pl-weather-now" : "pl-weather-now event"}>
            {r.today.kind.icon} {r.today.kind.label}{r.today.kind !== MILD && ` · ${strength(r.today.k)}${r.today.of > 1 ? ` · day ${r.today.nth} of ${r.today.of}` : ""}`}
          </span>
        )}
        {Number.isFinite(st.days) && <span className="pl-grow-meter"><i style={{ width: `${(100 * into) / st.days}%` }} /></span>}
        <button type="button" onClick={() => { round.stop = true; }}>Stop</button>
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
        <div className="pl-grow-spans">
          {STEPS.map((s) => (
            <button key={s.id} type="button" className={step === s.id ? "on" : ""} onClick={() => setStep(s.id)}>{s.label}</button>
          ))}
        </div>
        <button type="button" className="pl-grow-go" disabled={!has} onClick={() => { onGrow(); void grow(step); }}
          title={r.mode === "plant" ? "Let nature take over for this long" : "Grow on, with your care or without"}>▶ {r.mode === "plant" ? "Grow" : "Grow again"}</button>
        <button type="button" onClick={save} title="Save this view to the Gallery">{saved ? "Saved ✓" : "Save to Gallery"}</button>
        {r.mode === "tend" && r.before && <button type="button" onClick={undoRound} title="Put the garden back as it was before the last Grow">Undo round</button>}
      </div>
    </>
  );
}

function Summary({ o }: { o: Outcome }) {
  const days = Math.round(o.to - o.from);
  // each spell once: its kind, strength and the days of it this round
  const spells: { w: Weather; n: number }[] = [];
  o.weather.forEach((x, i) => {
    if (x.w.kind === MILD) return;
    const prev = o.weather[i - 1]?.w;
    if (prev && prev.kind === x.w.kind && prev.k === x.w.k && x.w.nth > 1) spells[spells.length - 1].n++;
    else spells.push({ w: x.w, n: 1 });
  });
  const bloomDelta = o.blooming - o.bloomingBefore;
  return (
    <span className="pl-summary">
      <span className="pl-grow-note">Day {Math.floor(o.from)} → {Math.floor(o.to)} ({days} {days === 1 ? "day" : "days"})</span>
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
        {spells.length ? spells.map((e) => `${e.w.kind.icon} ${strength(e.w.k)} ${e.w.kind.label.toLowerCase()}${e.n > 1 ? ` (${e.n} days)` : ""}`).join(" · ") : "⛅ Mild weather"}
      </span>
    </span>
  );
}
