// Growth Forecast 生长预测 (owner, 2026-12-11: "replace the current timeline with a Growth Forecast"). After planting
// or tending, preview how the garden might look 7, 30 or 90 days on under the current conditions, and jump between
// those previews and Now without changing the real garden, its time or its history. A forecast is one possible
// outcome: it runs the same days as Grow (weather on its own copy, competition, growth, damage, death, all with
// their chance), so it may differ from what Grow brings; "Another outcome" rolls again. Only Grow advances the real
// garden. Change the setup and the forecasts are worked out again when next asked for.
//
// How: the real garden's state is put aside, the store runs the days from it (one task, so React draws once), each
// horizon's state is kept, and the view shows the one picked (plants catch up at once). Now puts the real state back
// exactly. Meanwhile the autosave keeps writing the real garden, and the tools wait.
import { useEffect, useSyncExternalStore } from "react";
import { healthOf, isAlive, isBlooming, useGarden, type GardenPlant, type GrewIn, type Health } from "../garden/gardenStore";
import type { EnvField } from "../garden/envField";
import type { Environment } from "../plant/environment";
import { catchUp, gardenSettled } from "../garden/GardenView";
import { saveSource } from "./gardenSave";
import { forecastWeather, nextDay, weatherEnv } from "./Rounds";

export const HORIZONS = [7, 30, 90] as const;
type Horizon = (typeof HORIZONS)[number];

interface Slice { plants: GardenPlant[]; field: EnvField; stress: Record<number, number>; damage: Record<number, number>; steady: Record<number, number>; grewIn: Record<number, GrewIn>; day: number; env: Environment; heat: number }
interface Shot { state: Slice; alive: number; blooming: number; lost: number; health: Record<Health, number>; weather: string[] }

const copyField = (f: EnvField): EnvField => ({ sun: f.sun.slice(), water: f.water.slice(), nutr: f.nutr.slice(), chan: f.chan.slice(), windX: f.windX.slice(), windZ: f.windZ.slice(), v: f.v + 1 });
const take = (): Slice => {
  const g = useGarden.getState();
  return { plants: g.plants, field: copyField(g.field), stress: g.stress, damage: g.damage, steady: g.steady, grewIn: g.grewIn, day: g.day, env: g.env, heat: g.heat };
};
const put = (s: Slice) => useGarden.setState({ ...s, field: copyField(s.field), selected: [] });

// kept outside React: what is shown, the real garden behind it, and the worked-out horizons for this setup
const fc: { at: Horizon | 0; real: Slice | null; shots: Partial<Record<Horizon, Shot>>; key: unknown[] | null } = { at: 0, real: null, shots: {}, key: null };
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function useForecast() {
  useSyncExternalStore(subscribe, () => version);
  return fc;
}
/** A forecast is on view: the tools wait. */
export const useForecasting = () => useForecast().at !== 0;

/** The setup a forecast was worked out from (any change: work it out again). */
const keyOf = () => { const g = useGarden.getState(); return [g.plants, g.field.v, g.env, g.day, g.damage, g.stress, g.kinds, g.props, g.vines]; };
const sameKey = (a: unknown[] | null, b: unknown[]) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);

/** Standing on `day`: sown, not gone and not yet withering (from age or harm). */
const standing = (g: Parameters<typeof isAlive>[0], p: GardenPlant, day: number) => isAlive(g, p, day) && (p.cut === undefined || day < p.sowDay + p.cut);
function summarize(s: Slice, from: Slice, weather: string[]): Shot {
  const g = { ...useGarden.getState(), ...s };
  const health = { Healthy: 0, Stressed: 0, Damaged: 0, Recovering: 0, Dead: 0 } as Record<Health, number>;
  let alive = 0, blooming = 0;
  for (const p of s.plants) {
    if (!standing(g, p, s.day)) continue;
    alive++; health[healthOf(g, p, s.day)]++;
    if (isBlooming(g, p, s.day)) blooming++;
  }
  // standing now, not by then (harm or age)
  const g0 = { ...useGarden.getState(), ...from };
  const later = new Map(s.plants.map((p) => [p.id, p]));
  const lost = from.plants.filter((p) => { const q = later.get(p.id); return standing(g0, p, from.day) && (!q || !standing(g, q, s.day)); }).length;
  // each kind of weather once, with how many spells
  const counts = new Map<string, number>();
  weather.forEach((w) => counts.set(w, (counts.get(w) ?? 0) + 1));
  return { state: s, alive, blooming, lost, health, weather: [...counts].map(([w, n]) => (n > 1 ? `${w} ×${n}` : w)) };
}

/** Work out every horizon from the real garden: one run of 90 days, the state kept at 7 and 30 on the way. */
function workOut(real: Slice) {
  put(real);
  const weather = forecastWeather();
  const base = real.env;
  const seen: string[] = [];
  const shots: Partial<Record<Horizon, Shot>> = {};
  let done = 0;
  for (const h of HORIZONS) {
    for (; done < h; done++) {
      const w = nextDay(weather);
      if (w.kind.id !== "mild" && w.nth === 1) seen.push(`${w.kind.icon} ${w.kind.label}`);
      useGarden.setState(weatherEnv(base, w));
      useGarden.getState().advance(1);
    }
    useGarden.setState({ env: base, heat: 0 });
    shots[h] = summarize(take(), real, seen.slice());
  }
  return shots;
}

/** Show the forecast `h` days on (0: Now, the real garden). */
export function showForecast(h: Horizon | 0, again = false) {
  if (h === 0) { backToNow(); return; }
  if (!fc.real) {
    const k = keyOf();
    if (!sameKey(fc.key, k)) { fc.key = k; fc.shots = {}; }
    fc.real = take();
    const real = fc.real;
    saveSource.get = () => ({ ...useGarden.getState(), ...real });
  }
  catchUp.on = true;
  if (again || !fc.shots[h]) fc.shots = workOut(fc.real);
  fc.at = h;
  put(fc.shots[h]!.state);
  changed();
  settleThenGrowSlow();
}
/** Back to the real garden, exactly as it was. */
export function backToNow() {
  if (!fc.real) return;
  put(fc.real);
  fc.real = null;
  fc.at = 0;
  saveSource.get = () => useGarden.getState();
  fc.key = keyOf(); // the same setup: the forecasts stay
  changed();
  settleThenGrowSlow();
}
/** Plants jump to the shown day, then growth animates as usual again. */
let settleRun = 0;
function settleThenGrowSlow() {
  const run = ++settleRun;
  const t0 = performance.now();
  const step = () => {
    if (run !== settleRun) return;
    if ((gardenSettled() && performance.now() - t0 > 200) || performance.now() - t0 > 4000) { if (!fc.real) catchUp.on = false; return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** The bar at the bottom (in place of the timeline): Now and the three horizons, and what the one shown holds. */
export function ForecastBar({ hidden }: { hidden: boolean }) {
  const f = useForecast();
  const day = useGarden((s) => Math.floor(s.day));
  const has = useGarden((s) => s.plants.length > 0);
  // the setup changed since the forecasts were worked out: drop them (worked out again when next asked for)
  useEffect(() => useGarden.subscribe(() => {
    if (fc.real) return;
    const k = keyOf();
    if (!sameKey(fc.key, k)) { fc.key = k; fc.shots = {}; }
  }), []);
  // leaving the garden: back to Now
  useEffect(() => () => backToNow(), []);
  if (hidden) return null;
  const shot = f.at ? f.shots[f.at] : undefined;
  const realDay = Math.floor(f.real?.day ?? day);
  return (
    <div className="pl-forecast">
      <span className="pl-forecast-label">Forecast</span>
      <div className="pl-forecast-steps">
        <button type="button" className={f.at === 0 ? "on" : ""} onClick={() => showForecast(0)}>Now · Day {realDay}</button>
        {HORIZONS.map((h) => (
          <button key={h} type="button" disabled={!has} className={f.at === h ? "on" : ""} onClick={() => showForecast(h)}
            title={`How the garden might look on day ${realDay + h}, under the conditions now`}>+{h} days</button>
        ))}
      </div>
      {shot && (
        <span className="pl-forecast-note">
          A possible outcome on day {realDay + (f.at || 0)}: {shot.alive} plants, {shot.blooming} blooming
          {shot.lost ? `, ${shot.lost} lost` : ""}{shot.health.Damaged + shot.health.Stressed ? `, ${shot.health.Damaged + shot.health.Stressed} struggling` : ""}
          {shot.weather.length ? ` · ${shot.weather.slice(0, 4).join(", ")}${shot.weather.length > 4 ? "…" : ""}` : " · mild weather"}
          <button type="button" onClick={() => showForecast(f.at as Horizon, true)} title="Roll the weather and chance again">Another outcome</button>
        </span>
      )}
    </div>
  );
}
