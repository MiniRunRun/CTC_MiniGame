// Player garden saving: the garden (species, plants, garden day, environment) is kept in localStorage and put back
// on the next visit. Growth runs in real time (owner, 2026-12-08), so the days the player was away are added.
import { useGarden } from "../garden/gardenStore";
import type { PlantSpec } from "../plant/spec";

const STORAGE = "ctc-player-garden-v1";
const DAY_MS = 86_400_000;

let started = false;

/** Load the saved garden once, then save whenever it changes (at most every 2 s, and when the page closes). */
export function startGardenSave() {
  if (started) return;
  started = true;
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if (s && Array.isArray(s.plants) && s.kinds) {
      const away = Math.max(0, (Date.now() - (s.savedAt ?? Date.now())) / DAY_MS);
      // every plant in the player's garden blows away (飘散), also the ones sown before that default (owner, 2026-12-09)
      const kinds = Object.fromEntries(Object.entries(s.kinds as Record<string, PlantSpec>).map(([k, v]) => [k, { ...v, growth: { ...v.growth, death: "scatter" as const } }]));
      useGarden.getState().restore({ kinds, kindMeta: s.kindMeta ?? {}, plants: s.plants, day: (s.day ?? 0) + away, env: s.env ?? useGarden.getState().env });
    }
  } catch {
    // broken save: keep the empty garden
  }
  let timer = 0;
  const write = () => {
    timer = 0;
    const g = useGarden.getState();
    try {
      localStorage.setItem(STORAGE, JSON.stringify({ kinds: g.kinds, kindMeta: g.kindMeta, plants: g.plants, day: g.day, env: g.env, savedAt: Date.now() }));
    } catch {
      // full or blocked: this visit only
    }
  };
  useGarden.subscribe(() => {
    if (!timer) timer = window.setTimeout(write, 2000);
  });
  window.addEventListener("beforeunload", write);
}
