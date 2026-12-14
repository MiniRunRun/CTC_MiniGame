// Player garden saving: the garden (species, plants, garden day, environment) is kept in localStorage and put back
// on the next visit. While the player is away it goes on slowly by itself (owner, 2026-12-13; garden/away.ts).
import { flowerName } from "./examples";
import { fateEnd, kindInfo, timingOf, useGarden, type GardenPlant, type GardenVine } from "../garden/gardenStore";
import { feltHours, growAway } from "../garden/away";
import { growthRate } from "../garden/speed";
import { hostOf, strokeFrame, type GardenProp } from "../garden/props";
import type { PlantSpec } from "../plant/spec";
import { ENV_DEFAULT } from "../plant/environment";
import { FIELD_N, colorCode, emptyField, packField, unpackField } from "../garden/envField";

const STORAGE = "ctc-player-garden-v1";

let started = false;

/** The whole garden as one plain object: what is kept in this browser, and with every picture in the Gallery. */
export function packGarden() {
  const g = useGarden.getState();
  return { kinds: g.kinds, kindMeta: g.kindMeta, plants: g.plants, day: g.day, env: g.env, shapes: g.shapes, props: g.props, vines: g.vines, grassColor: g.grassColor, pebbleColor: g.pebbleColor, topiaries: g.topiaries, stress: Object.fromEntries(Object.entries(g.stress).map(([k, v]) => [k, Math.round(v * 100) / 100])), steady: Object.fromEntries(Object.entries(g.steady).map(([k, v]) => [k, Math.round(v * 100) / 100])), field: { sun: packField(g.field.sun), water: packField(g.field.water), nutr: packField(g.field.nutr), chan: packField(g.field.chan.map((v) => v * 100)), path: packField(g.field.path.map((v) => v * 100)), grass: packField(g.field.grass.map((v) => v * 100)), grassH: packField(g.field.grassH.map((v) => v * 100)), grassC: packField(g.field.grassC), pebble: packField(g.field.pebble.map((v) => v * 100)), pebbleC: packField(g.field.pebbleC), height: packField(g.field.height.map((v) => v * 100)), windX: packField(g.field.windX), windZ: packField(g.field.windZ), sunMark: packField(g.field.sunMark), waterMark: packField(g.field.waterMark), nutrMark: packField(g.field.nutrMark) } };
}
/** Is there anything in the garden? */
export const hasGarden = () => { const g = useGarden.getState(); return g.plants.length + g.vines.length + g.props.length + g.topiaries.length > 0 || g.field.grass.some((v) => v > 0); };

/** Puts a packed garden (also an old one) in place of the one that stands. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function putGarden(s: any) {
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
  // A plant that had flowered stays in full flower, also when flowers take another time to open now (2026-12-13).
  plants.forEach((p, i) => {
    if (p.fate !== "bloom" || p.endAge === undefined || !kinds[p.kind] || day - p.sowDay < p.endAge - 0.01) return;
    const end = fateEnd(timingOf({ kinds, env }, p), "bloom");
    plants[i] = { ...p, sowDay: day - end, endAge: end };
  });
  if (Array.isArray(s.shapes)) useGarden.setState({ shapes: s.shapes });
  if (Array.isArray(s.props)) useGarden.setState({ props: s.props });
  if (typeof s.grassColor === "string") useGarden.setState({ grassColor: s.grassColor });
  if (typeof s.pebbleColor === "string") useGarden.setState({ pebbleColor: s.pebbleColor });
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
    // … and pebbles from before they had a color (2026-12-14) are white
    const pebbleC = unpackField(s.field.pebbleC);
    useGarden.setState({ field: { grassC, pebbleC, sun: unpackField(s.field.sun), water, nutr: unpackField(s.field.nutr), chan: unpackField(s.field.chan).map((v) => v / 100), path: s.field.path ? unpackField(s.field.path).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), grass: s.field.grass ? unpackField(s.field.grass).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), grassH: s.field.grassH ? unpackField(s.field.grassH).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), pebble: s.field.pebble ? unpackField(s.field.pebble).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), height: s.field.height ? unpackField(s.field.height).map((v) => v / 100) : new Float32Array(FIELD_N * FIELD_N), windX: unpackField(s.field.windX), windZ: unpackField(s.field.windZ),
      // saved before the brushes' marks (2026-12-13): what is still in the ground
      sunMark: unpackField("sunMark" in s.field ? s.field.sunMark : s.field.sun), waterMark: unpackField("sunMark" in s.field ? s.field.waterMark : s.field.water), nutrMark: "sunMark" in s.field ? unpackField(s.field.nutrMark) : unpackField(s.field.nutr).map((v) => Math.max(0, v)), v: 1 } });
  }
  useGarden.getState().restore({ kinds, kindMeta: Object.fromEntries(Object.entries((s.kindMeta ?? {}) as Record<string, { name: string }>).map(([k, m]) => [k, { ...m, name: flowerName(m.name) }])), plants, day, env: { ...ENV_DEFAULT, ...(s.env ?? {}) } });
  // Stress and steadiness as they were. What grew meanwhile is made up for in enterGarden.
  if (s.stress && typeof s.stress === "object") useGarden.setState({ stress: s.stress });
  if (s.steady && typeof s.steady === "object") useGarden.setState({ steady: s.steady });
}

/** What a packed garden is made of, to see whether two are the same one (its day, the weather and how the plants feel don't
 *  count). */
export const gardenMark = ({ kinds, plants, vines, props, topiaries, shapes, field }: ReturnType<typeof packGarden>) => JSON.stringify([kinds, plants, vines, props, topiaries, shapes, field?.grass, field?.grassC, field?.path, field?.height, field?.pebble, field?.pebbleC]);

// The garden lives on while the player isn't in it (garden/away.ts): from `leftAt` on the hours count, and are made up for
// when they come back. `from`: the picture in the Gallery this garden was opened from or last saved as; it is the same garden.
let here = false, leftAt = 0, from: string | null = null;
export const standing = () => ({ from: hasGarden() ? from : null, left: here || !leftAt ? Date.now() : leftAt });
export const belongsTo = (shot: string) => { from = shot; write(); };

/** Back to a garden kept with a picture (Gallery): everything that stands now makes room for it. `left`: when it was left. */
export function openGarden(packed: string, shot: string, left: number) {
  startGardenSave(); // else the last garden would be loaded over it
  const s = JSON.parse(packed), g = useGarden.getState();
  useGarden.setState({ plants: [], kinds: {}, kindMeta: {}, selected: [], shapes: [], draft: [], props: [], vines: [], topiaries: [], selTopiary: null, selProp: null, selVine: null, stress: {}, steady: {}, playing: false, field: { ...emptyField(), v: g.field.v + 1 } });
  putGarden(s);
  useGarden.setState((x) => ({ field: { ...x.field, v: g.field.v + 2 } }));
  from = shot;
  leftAt = left;
}

/** The player is in the garden (again). Returns whether it has changed meanwhile. */
export function enterGarden(): boolean {
  startGardenSave();
  if (here) return false;
  const hours = leftAt ? (Date.now() - leftAt) / 3_600_000 : 0;
  here = true;
  const changed = hours > 1 / 60 && growAway(feltHours(hours) * growthRate());
  if (changed) write();
  return changed;
}
/** … and gone: to another page, another tab, or away. */
export function leaveGarden() {
  if (!here) return;
  leftAt = Date.now();
  here = false;
  write();
}

let timer = 0;
function write() {
  window.clearTimeout(timer);
  timer = 0;
  if (!hasGarden()) from = null; // cleared: what is planted next is another garden
  try {
    localStorage.setItem(STORAGE, JSON.stringify({ ...packGarden(), savedAt: here || !leftAt ? Date.now() : leftAt, from }));
  } catch {
    // full or blocked: this visit only
  }
}

/** Load the saved garden once, then save whenever it changes (at most every 2 s, and when the page closes). */
export function startGardenSave() {
  if (started) return;
  started = true;
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if (s && Array.isArray(s.plants) && s.kinds) {
      putGarden(s);
      leftAt = s.savedAt ?? 0;
      from = s.from ?? null;
    }
  } catch {
    // broken save: keep the empty garden
  }
  useGarden.subscribe(() => {
    if (!timer) timer = window.setTimeout(write, 2000);
  });
  window.addEventListener("beforeunload", write);
}
