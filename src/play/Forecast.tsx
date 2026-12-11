// Bloom preview 盛开预览 (owner, 2026-12-11: first a Growth Forecast of 7 / 30 / 90 days; then "Grow jumps to full
// bloom", so the preview shows that same moment). In Plant and Tend, "Preview full bloom" shows how the garden might
// look at its next full bloom under the conditions now, without changing the real garden, its time or its history.
// It is one possible outcome: the same run as Grow (Rounds runToBloom) with its own copy of the weather and chance,
// so Grow may bring something else; "Another outcome" rolls again. Now puts the real garden back exactly; only Grow
// advances it. Meanwhile the autosave keeps writing the real garden, and the tools wait.
import { useEffect, useSyncExternalStore } from "react";
import { healthOf, isAlive, useGarden, type GardenPlant, type Health } from "../garden/gardenStore";
import { catchUp, gardenSettled } from "../garden/GardenView";
import { saveSource } from "./gardenSave";
import { forecastWeather, putSlice, runToBloom, takeSlice, type Slice } from "./Rounds";

interface Shot { state: Slice; bloomDay: number | null; peak: number; alive: number; lost: number; struggling: number; weather: string[] }

// kept outside React: whether the preview shows, the real garden behind it, and the preview for this setup
const fc: { on: boolean; real: Slice | null; shot: Shot | null; key: unknown[] | null } = { on: false, real: null, shot: null, key: null };
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function useForecast() {
  useSyncExternalStore(subscribe, () => version);
  return fc;
}
/** The preview is on view: the tools wait. */
export const useForecasting = () => useForecast().on;

/** The setup a preview was worked out from (any change: work it out again). */
const keyOf = () => { const g = useGarden.getState(); return [g.plants, g.field.v, g.env, g.day, g.damage, g.stress, g.kinds, g.props, g.vines]; };
const sameKey = (a: unknown[] | null, b: unknown[]) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
/** Standing on `day`: sown, not gone and not yet withering (from age or harm). */
const standing = (g: Parameters<typeof isAlive>[0], p: GardenPlant, day: number) => isAlive(g, p, day) && (p.cut === undefined || day < p.sowDay + p.cut);

function workOut(real: Slice): Shot {
  putSlice(real);
  const res = runToBloom(forecastWeather());
  const s = takeSlice();
  const g = { ...useGarden.getState(), ...s }, g0 = { ...useGarden.getState(), ...real };
  const later = new Map(s.plants.map((p) => [p.id, p]));
  const health = { Healthy: 0, Stressed: 0, Damaged: 0, Recovering: 0, Dead: 0 } as Record<Health, number>;
  let alive = 0;
  for (const p of s.plants) if (standing(g, p, s.day)) { alive++; health[healthOf(g, p, s.day)]++; }
  const lost = real.plants.filter((p) => { const q = later.get(p.id); return standing(g0, p, real.day) && (!q || !standing(g, q, s.day)); }).length;
  const counts = new Map<string, number>();
  res.weather.forEach(({ w }) => { if (w.kind.id !== "mild" && w.nth === 1) { const k = `${w.kind.icon} ${w.kind.label}`; counts.set(k, (counts.get(k) ?? 0) + 1); } });
  return { state: s, bloomDay: res.day, peak: res.peak, alive, lost, struggling: health.Stressed + health.Damaged, weather: [...counts].map(([w, n]) => (n > 1 ? `${w} ×${n}` : w)) };
}

/** Show the bloom preview (again: roll another outcome). */
export function showForecast(again = false) {
  if (!fc.real) {
    const k = keyOf();
    if (!sameKey(fc.key, k)) { fc.key = k; fc.shot = null; }
    fc.real = takeSlice();
    const real = fc.real;
    saveSource.get = () => ({ ...useGarden.getState(), ...real });
  }
  catchUp.on = true;
  if (again || !fc.shot) fc.shot = workOut(fc.real);
  fc.on = true;
  putSlice(fc.shot.state);
  changed();
  settle();
}
/** Back to the real garden, exactly as it was. */
export function backToNow() {
  if (!fc.real) return;
  putSlice(fc.real);
  fc.real = null;
  fc.on = false;
  saveSource.get = () => useGarden.getState();
  fc.key = keyOf(); // the same setup: the preview stays
  changed();
  settle();
}
/** Plants jump to the shown day, then growth animates as usual again. */
let settleRun = 0;
function settle() {
  const run = ++settleRun;
  const t0 = performance.now();
  const step = () => {
    if (run !== settleRun) return;
    if ((gardenSettled() && performance.now() - t0 > 200) || performance.now() - t0 > 4000) { if (!fc.real) catchUp.on = false; return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Under the garden (in the timeline's old place): Now / Preview full bloom, and what the preview holds. */
export function ForecastBar({ hidden }: { hidden: boolean }) {
  const f = useForecast();
  const day = useGarden((s) => Math.floor(s.day));
  const has = useGarden((s) => s.plants.length > 0);
  // the setup changed since the preview was worked out: drop it (worked out again when next asked for)
  useEffect(() => useGarden.subscribe(() => {
    if (fc.real) return;
    const k = keyOf();
    if (!sameKey(fc.key, k)) { fc.key = k; fc.shot = null; }
  }), []);
  // leaving the garden: back to Now
  useEffect(() => () => backToNow(), []);
  if (hidden) return null;
  const shot = f.on ? f.shot : null;
  const realDay = Math.floor(f.real?.day ?? day);
  return (
    <div className="pl-forecast">
      <span className="pl-forecast-label">Forecast</span>
      <div className="pl-forecast-steps">
        <button type="button" className={!f.on ? "on" : ""} onClick={backToNow}>Now · Day {realDay}</button>
        <button type="button" disabled={!has} className={f.on ? "on" : ""} onClick={() => showForecast()}
          title="How the garden might look at its next full bloom, under the conditions now">Preview full bloom</button>
      </div>
      {shot && (
        <span className="pl-forecast-note">
          {shot.bloomDay !== null ? `A possible full bloom on day ${shot.bloomDay} (in ${shot.bloomDay - realDay} days): ${shot.peak} in flower` : "Nothing new would come into flower: sow more or change the conditions"}
          {`, ${shot.alive} plants`}{shot.lost ? `, ${shot.lost} lost` : ""}{shot.struggling ? `, ${shot.struggling} struggling` : ""}
          {shot.weather.length ? ` · ${shot.weather.slice(0, 4).join(", ")}${shot.weather.length > 4 ? "…" : ""}` : " · mild weather"}
          <button type="button" onClick={() => showForecast(true)} title="Roll the weather and chance again">Another outcome</button>
        </span>
      )}
    </div>
  );
}
