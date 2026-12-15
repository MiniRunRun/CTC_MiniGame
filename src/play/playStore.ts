// Player site state (zustand): which screen is showing, the player's own flowers (Construct 造花), and which tips
// they have already seen. Flowers and tips are kept in localStorage on this browser. See docs/GARDEN_UX.md §8.
import { create } from "zustand";
import { useGarden } from "../garden/gardenStore";
import type { PlantSpec } from "../plant/spec";
import { CLASSES } from "../plant/taxonomy";
import { usePlant } from "../state/store";
import { withResponse } from "../plant/response";
import STARTERS from "./starters.json";
import { flowerName, isExample, newerOf } from "./examples";
import { uiPlant } from "./uiPlant";

export type Screen = "title" | "construct" | "edit" | "garden" | "gallery";

export interface Flower {
  id: string;
  name: string;
  spec: PlantSpec;
  /** When the player last saved it (form, style or name). */
  changed?: number;
}

const STORAGE = "ctc-player-v1";

interface Saved {
  flowers: Flower[];
  seen: Record<string, boolean>;
  visited: boolean;
  /** Names of the owner's default flowers (starters.json) this browser has already been given. */
  starters?: string[];
}

const newId = () => `f${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
/** A flower is stored finished (growth off); the editor and the garden switch growth on themselves. */
/** It also carries its full environment response (plant/response.ts withResponse, 2026-12-10): fixed when the
 *  flower is made, so editing its form no longer changes how it takes sun and water. No preview look is kept. */
const clean = (spec: PlantSpec): PlantSpec => ({ ...withResponse(spec), look: undefined, growth: { ...spec.growth, on: false, day: 0, death: "scatter" } });
/** Players don't choose how a plant dies: on the player site every flower blows away (飘散, owner 2026-12-09),
 *  also the ones saved before, which carry "wither". */
const scatter = (f: Flower): Flower => ({ ...f, name: flowerName(f.name), spec: { ...withResponse(f.spec), growth: { ...f.spec.growth, death: "scatter" } } });

/** An example the owner has made anew since: the new one takes its place, unless it got a name of its own. */
const renewed = (f: Flower): Flower => {
  const to = newerOf(f.spec), now = to && (STARTERS as unknown as { name: string; spec: PlantSpec }[]).find((x) => x.name === to);
  return now && f.name === flowerName(now.name) ? { ...f, spec: clean(now.spec) } : f;
};

/** First visit: the owner's default flowers (starters.json, set from the Builder's "My presets"), so the
 *  Construct row isn't empty. If that file is empty, one example per family: asteraceae, orchidaceae, liliaceae. */
function starters(): Flower[] {
  const own = (STARTERS as { name: string; spec: PlantSpec }[]).map((f, i) => ({ id: newId() + "s" + i, name: flowerName(f.name), spec: clean(f.spec) }));
  if (own.length) return own;
  return ["asteraceae", "orchidaceae", "liliaceae"].flatMap((id) => {
    const c = CLASSES.find((x) => x.id === id);
    return c ? [{ id: newId() + id, name: c.en.replace(/ family$/i, ""), spec: clean(c.preset) }] : [];
  });
}

const STARTER_NAMES = (STARTERS as { name: string }[]).map((f) => flowerName(f.name));

/** Owner, 2026-12-09 ("I set default flowers but they're not there"): when the owner's defaults change, a returning
 *  player gets the new ones added to their row too, not only first-time visitors. Each default is given once (by
 *  name), so one the player deleted doesn't come back. Older saves don't record this: there, a default is new if no
 *  flower of that name is in the row. */
function addNewStarters(s: Saved): Saved {
  const given = new Set((s.starters ?? s.flowers.map((f) => f.name)).map(flowerName));
  const fresh = starters().filter((f) => STARTER_NAMES.includes(f.name) && !given.has(f.name));
  return { ...s, flowers: [...s.flowers, ...fresh], starters: [...new Set([...given, ...STARTER_NAMES])] };
}

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if (s && Array.isArray(s.flowers)) return addNewStarters({ flowers: (s.flowers as Flower[]).map(scatter).map(renewed), seen: s.seen ?? {}, visited: !!s.visited, starters: s.starters });
  } catch {
    // broken save: start fresh
  }
  return { flowers: starters(), seen: {}, visited: false, starters: STARTER_NAMES };
}
function persist(s: Saved) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(s));
  } catch {
    // full or blocked: keep for this visit only
  }
}

interface PlayState extends Saved {
  screen: Screen;
  /** Index of the flower in the middle of the Construct row. */
  current: number;
  /** The flower open in the editor (its settings are loaded into the builder store, usePlant). */
  editing: string | null;
  go: (screen: Screen) => void;
  /** The flower in the row was clicked in the Gallery's Plants: the row has a way back there, and the Gallery opens on that page. */
  fromPlants: boolean;
  /** The flower saved just now: the Gallery opens where it lies (PlantGallery.tsx). */
  justSaved: string | null;
  setCurrent: (i: number) => void;
  /** Open a flower in the editor. */
  edit: (id: string) => void;
  /** New flower from a family template, opened in the editor. */
  newFlower: (classIndex: number) => void;
  /** Save the editor's plant (usePlant) into the flower being edited, under this name. */
  saveEditing: (name: string) => void;
  addFlower: (name: string, spec: PlantSpec) => string;
  updateFlower: (id: string, spec: PlantSpec) => void;
  removeFlower: (id: string) => void;
  /** A copy of a flower, placed right after it and made current (owner, 2026-12-10). Planted flowers follow
   *  their flower when it is edited, so Duplicate is how to change one and keep the old one too. */
  duplicateFlower: (id: string) => void;
  seeTip: (key: string) => void;
}

const saved = load();

export const usePlay = create<PlayState>((set, get) => {
  const keep = (patch: Partial<Saved>) => {
    const s = { ...get(), ...patch };
    persist({ flowers: s.flowers, seen: s.seen, visited: s.visited, starters: s.starters });
    set(patch);
  };
  return {
    ...saved,
    // The title is the way in, so every page load starts there (owner, 2026-12-08: it was skipped for returning
    // players and the owner couldn't find it). Only the tips are skipped on later visits.
    screen: "title",
    current: 0,
    editing: null,
    fromPlants: false,
    justSaved: null,
    go: (screen) => {
      if (screen !== "title" && !get().visited) keep({ visited: true });
      if (screen !== "gallery") set({ justSaved: null });
      set(screen === "garden" || screen === "title" ? { screen, fromPlants: false } : { screen });
    },
    setCurrent: (i) => set({ current: Math.max(0, Math.min(get().flowers.length - 1, i)) }),
    edit: (id) => {
      const f = get().flowers.find((x) => x.id === id);
      if (!f) return;
      usePlant.setState({ spec: f.spec });
      set({ editing: id, screen: "edit" });
    },
    newFlower: (classIndex) => {
      const c = CLASSES[classIndex] ?? CLASSES[0];
      const n = get().flowers.length + 1;
      const id = get().addFlower(`${c.en.replace(/ family$/i, "")} ${n}`, uiPlant(c.preset));
      set({ current: get().flowers.length - 1 });
      get().edit(id);
    },
    saveEditing: (name) => {
      const id = get().editing;
      if (!id) return;
      const spec = clean(usePlant.getState().spec), was = get().flowers.find((x) => x.id === id);
      if (!was || isExample(spec)) return; // an example has to be changed first (examples.ts)
      if (isExample(was.spec)) { // the changed one is the player's own; the example stays beside it
        const title = name.trim(), own = { id: newId(), name: title && title !== was.name ? title : `My ${was.name}`, spec, changed: Date.now() }, i = get().flowers.indexOf(was);
        keep({ flowers: [...get().flowers.slice(0, i + 1), own, ...get().flowers.slice(i + 1)] });
        useGarden.getState().setSeed(own.spec, own.name, own.id);
        return set({ editing: null, fromPlants: false, screen: "construct", current: i + 1 }); // to its own page, beside the example
      }
      keep({ flowers: get().flowers.map((f) => (f.id === id ? { ...f, name: name.trim() || f.name, spec, changed: Date.now() } : f)) });
      // Saved, then to the flower's own page in Construct (owner, 2026-12-15: "after saving it should go to the other flower, not
      // to the Gallery"; before: the Gallery's Plants page, 2026-12-14, and before that the Garden). It is in hand in the garden too.
      const f = get().flowers.find((x) => x.id === id);
      if (f) useGarden.getState().setSeed(f.spec, f.name, f.id);
      set({ editing: null, fromPlants: false, screen: "construct", current: Math.max(0, get().flowers.findIndex((x) => x.id === id)) });
    },
    addFlower: (name, spec) => {
      const id = newId();
      keep({ flowers: [...get().flowers, { id, name, spec: clean(spec) }] });
      return id;
    },
    updateFlower: (id, spec) => keep({ flowers: get().flowers.map((f) => (f.id === id ? { ...f, spec: clean(spec), changed: Date.now() } : f)) }),
    removeFlower: (id) => {
      keep({ flowers: get().flowers.filter((f) => f.id !== id) });
      set({ current: Math.max(0, Math.min(get().current, get().flowers.length - 1)) });
    },
    duplicateFlower: (id) => {
      const fl = get().flowers, i = fl.findIndex((f) => f.id === id);
      if (i < 0) return;
      const names = new Set(fl.map((f) => f.name));
      const base = fl[i].name.replace(/ copy( \d+)?$/, "");
      let name = `${base} copy`;
      for (let n = 2; names.has(name); n++) name = `${base} copy ${n}`;
      const copy: Flower = { id: newId(), name, spec: fl[i].spec };
      keep({ flowers: [...fl.slice(0, i + 1), copy, ...fl.slice(i + 1)] });
      set({ current: i + 1 });
    },
    seeTip: (key) => keep({ seen: { ...get().seen, [key]: true } }),
  };
});
