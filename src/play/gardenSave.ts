// Player garden saving: the garden (species, plants, garden day, environment) is kept in localStorage and put back
// on the next visit, at the day it was left: it only grows while the player runs it (owner, 2026-12-10).
import { kindInfo, useGarden, type GardenPlant, type GardenVine } from "../garden/gardenStore";
import { hostOf, strokeFrame, type GardenProp } from "../garden/props";
import type { PlantSpec } from "../plant/spec";
import { ENV_DEFAULT } from "../plant/environment";
import { packField, unpackField } from "../garden/envField";

const STORAGE = "ctc-player-garden-v1";

let started = false;

/** Load the saved garden once, then save whenever it changes (at most every 2 s, and when the page closes). */
/** What gets saved: the garden, or while a forecast is shown, the real garden behind it (Forecast.tsx). */
export const saveSource: { get: () => ReturnType<typeof useGarden.getState> } = { get: () => useGarden.getState() };
export function startGardenSave() {
  if (started) return;
  started = true;
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if (s && Array.isArray(s.plants) && s.kinds) {
      // every plant in the player's garden blows away (飘散), also the ones sown before that default (owner, 2026-12-09)
      const kinds = Object.fromEntries(Object.entries(s.kinds as Record<string, PlantSpec>).map(([k, v]) => [k, { ...v, growth: { ...v.growth, death: "scatter" as const } }]));
      // Repair a garden day that ran away (timeline feedback loop, before 2026-12-09): put it back just after the
      // latest sowing, so the plants are there again.
      let day = s.day ?? 0;
      if (!Number.isFinite(day) || day > 36_500) day = Math.max(0, ...(s.plants as { sowDay: number }[]).map((p) => p.sowDay)) + 1;
      // Plants sown before sowing was staggered (2026-12-09) all share one start and grow and blow away in step:
      // spread each one once, by up to 24 % of its life cycle (the same range a new sowing gets), from its id so the
      // spread is the same on every load. Marked, so it happens only once.
      const env = s.env ?? useGarden.getState().env;
      const plants = (s.plants as GardenPlant[]).map((p) => {
        if (p.staggered || !kinds[p.kind]) return p;
        const r = Math.abs(Math.sin(p.id * 12.9898 + 78.233) * 43758.5453) % 1;
        return { ...p, sowDay: p.sowDay + r * kindInfo(kinds[p.kind], env).cycle * 0.24, cut: undefined, staggered: true };
      });
      if (Array.isArray(s.shapes)) useGarden.setState({ shapes: s.shapes });
      if (Array.isArray(s.props)) useGarden.setState({ props: s.props });
      if (Array.isArray(s.vines)) {
        // vines saved before they were attached to their shape (2026-12-10) are attached now
        const props: GardenProp[] = Array.isArray(s.props) ? s.props : [];
        const vines = (s.vines as GardenVine[]).map((v) => {
          if (v.host !== undefined) return v;
          const host = hostOf(v.stroke, props);
          return host ? { ...v, host: host.id, stroke: strokeFrame(v.stroke, host, "local") } : v;
        });
        useGarden.setState({ vines });
      }
      if (s.field) {
        const water = unpackField(s.field.water);
        useGarden.setState({ field: { sun: unpackField(s.field.sun), water, nutr: unpackField(s.field.nutr), chan: unpackField(s.field.chan).map((v) => v / 100), windX: unpackField(s.field.windX), windZ: unpackField(s.field.windZ), v: 1 } });
      }
      useGarden.getState().restore({ kinds, kindMeta: s.kindMeta ?? {}, plants, day, env: { ...ENV_DEFAULT, ...(s.env ?? {}) } });
      // Stress and steadiness as they were. The garden doesn't grow while the player is away (set up, then let it grow,
      // owner 2026-12-10): it waits at its day until they run it.
      if (s.stress && typeof s.stress === "object") useGarden.setState({ stress: s.stress });
      if (s.damage && typeof s.damage === "object") useGarden.setState({ damage: s.damage });
      if (s.steady && typeof s.steady === "object") useGarden.setState({ steady: s.steady });
      if (s.grewIn && typeof s.grewIn === "object") useGarden.setState({ grewIn: s.grewIn });
      if (Array.isArray(s.plots)) useGarden.setState({ plots: s.plots });
    }
  } catch {
    // broken save: keep the empty garden
  }
  let timer = 0;
  const write = () => {
    timer = 0;
    const g = saveSource.get();
    try {
      localStorage.setItem(STORAGE, JSON.stringify({ kinds: g.kinds, kindMeta: g.kindMeta, plants: g.plants, day: g.day, env: g.env, shapes: g.shapes, props: g.props, vines: g.vines, stress: Object.fromEntries(Object.entries(g.stress).map(([k, v]) => [k, Math.round(v * 100) / 100])), damage: Object.fromEntries(Object.entries(g.damage).map(([k, v]) => [k, Math.round(v * 100) / 100])), steady: Object.fromEntries(Object.entries(g.steady).map(([k, v]) => [k, Math.round(v * 100) / 100])), plots: g.plots.map((p) => ({ ...p, outline: p.outline.map(([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]) })), grewIn: Object.fromEntries(Object.entries(g.grewIn).map(([k, m]) => [k, { sun: Math.round(m.sun), water: Math.round(m.water), wx: Math.round(m.wx), wz: Math.round(m.wz), h: m.h && Math.round(m.h * 100) / 100, v: m.v && Math.round(m.v * 100) / 100, l: m.l && Math.round(m.l * 100) / 100, t: m.t && Math.round(m.t * 100) / 100 }])), field: { sun: packField(g.field.sun), water: packField(g.field.water), nutr: packField(g.field.nutr), chan: packField(g.field.chan.map((v) => v * 100)), windX: packField(g.field.windX), windZ: packField(g.field.windZ) }, savedAt: Date.now() }));
    } catch {
      // full or blocked: this visit only
    }
  };
  useGarden.subscribe(() => {
    if (!timer) timer = window.setTimeout(write, 2000);
  });
  window.addEventListener("beforeunload", write);
}
