// Player garden saving: the garden (species, plants, garden day, environment) is kept in localStorage and put back
// on the next visit, at the day it was left: it only grows while the player runs it (owner, 2026-12-10).
import { kindInfo, useGarden, type GardenPlant, type GardenVine } from "../garden/gardenStore";
import { hostOf, strokeFrame, type GardenProp } from "../garden/props";
import type { PlantSpec } from "../plant/spec";
import { ENV_DEFAULT } from "../plant/environment";
import { FIELD_N, colorCode, packField, unpackField } from "../garden/envField";

const STORAGE = "ctc-player-garden-v1";

let started = false;

/** Load the saved garden once, then save whenever it changes (at most every 2 s, and when the page closes). */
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
      if (typeof s.grassColor === "string") useGarden.setState({ grassColor: s.grassColor });
      if (Array.isArray(s.topiaries)) useGarden.setState({ topiaries: s.topiaries });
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
        // grass painted while all of it shared one color (before 2026-12-13) keeps that color
        const grassC = unpackField(s.field.grassC), was = colorCode(useGarden.getState().grassColor);
        if (Array.isArray(s.field.grass)) s.field.grass.forEach((v: number, i: number) => { if (v > 0 && !grassC[i]) grassC[i] = was; });
        useGarden.setState({ field: { grassC, sun: unpackField(s.field.sun), water, nutr: unpackField(s.field.nutr), chan: unpackField(s.field.chan).map((v) => v / 100), path: s.field.path ? unpackField(s.field.path).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), grass: s.field.grass ? unpackField(s.field.grass).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), grassH: s.field.grassH ? unpackField(s.field.grassH).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), pebble: s.field.pebble ? unpackField(s.field.pebble).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), height: s.field.height ? unpackField(s.field.height).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), windX: unpackField(s.field.windX), windZ: unpackField(s.field.windZ),
          // saved before the brushes' marks (2026-12-13): what is still in the ground
          sunMark: unpackField("sunMark" in s.field ? s.field.sunMark : s.field.sun), waterMark: unpackField("sunMark" in s.field ? s.field.waterMark : s.field.water), nutrMark: "sunMark" in s.field ? unpackField(s.field.nutrMark) : unpackField(s.field.nutr).map((v) => Math.max(0, v)), v: 1 } });
      }
      useGarden.getState().restore({ kinds, kindMeta: s.kindMeta ?? {}, plants, day, env: { ...ENV_DEFAULT, ...(s.env ?? {}) } });
      // Stress and steadiness as they were. The garden doesn't grow while the player is away (set up, then let it grow,
      // owner 2026-12-10): it waits at its day until they run it.
      if (s.stress && typeof s.stress === "object") useGarden.setState({ stress: s.stress });
      if (s.steady && typeof s.steady === "object") useGarden.setState({ steady: s.steady });
    }
  } catch {
    // broken save: keep the empty garden
  }
  let timer = 0;
  const write = () => {
    timer = 0;
    const g = useGarden.getState();
    try {
      localStorage.setItem(STORAGE, JSON.stringify({ kinds: g.kinds, kindMeta: g.kindMeta, plants: g.plants, day: g.day, env: g.env, shapes: g.shapes, props: g.props, vines: g.vines, grassColor: g.grassColor, topiaries: g.topiaries, stress: Object.fromEntries(Object.entries(g.stress).map(([k, v]) => [k, Math.round(v * 100) / 100])), steady: Object.fromEntries(Object.entries(g.steady).map(([k, v]) => [k, Math.round(v * 100) / 100])), field: { sun: packField(g.field.sun), water: packField(g.field.water), nutr: packField(g.field.nutr), chan: packField(g.field.chan.map((v) => v * 100)), path: packField(g.field.path.map((v) => v * 100)), grass: packField(g.field.grass.map((v) => v * 100)), grassH: packField(g.field.grassH.map((v) => v * 100)), grassC: packField(g.field.grassC), pebble: packField(g.field.pebble.map((v) => v * 100)), height: packField(g.field.height.map((v) => v * 100)), windX: packField(g.field.windX), windZ: packField(g.field.windZ), sunMark: packField(g.field.sunMark), waterMark: packField(g.field.waterMark), nutrMark: packField(g.field.nutrMark) }, savedAt: Date.now() }));
    } catch {
      // full or blocked: this visit only
    }
  };
  useGarden.subscribe(() => {
    if (!timer) timer = window.setTimeout(write, 2000);
  });
  window.addEventListener("beforeunload", write);
}
