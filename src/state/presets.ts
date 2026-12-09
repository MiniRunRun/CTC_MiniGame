// Saved presets 我的预设: plants the owner makes in the Garden 花园 tool and saves by name. The Digital Garden offers
// them as seeds next to the built-in one-per-class presets. Kept in localStorage on this browser (like the Lab's
// recipes); "Export" downloads them as JSON so good ones can be built into the code later.
import { create } from "zustand";
import type { PlantSpec } from "../plant/spec";
import PUSHED from "../play/presets.json";

export interface SavedPreset {
  id: string;
  name: string;
  spec: PlantSpec;
}

const STORAGE = "ctc-presets-v1";

function load(): SavedPreset[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function persist(list: SavedPreset[]) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(list));
  } catch {
    // full or blocked: keep them for this visit only
  }
  push(list);
}
/** Dev only (owner, 2026-12-09: "everything I save goes straight to the player page"): every save / delete also writes
 *  the list to src/play/presets.json (vite.config.ts /__presets), which the player's Classification shows. Commit
 *  the file to put them live. The built site has no such endpoint, so this does nothing there. */
function push(list: SavedPreset[]) {
  if (!import.meta.env.DEV) return;
  fetch("/__presets", { method: "POST", body: JSON.stringify(list.map((p) => ({ name: p.name, spec: p.spec }))) }).catch(() => {});
}

interface PresetState {
  list: SavedPreset[];
  /** Saves the plant under `name` (a preset with the same name is replaced). Growth state isn't part of a preset. */
  save: (name: string, spec: PlantSpec) => void;
  remove: (id: string) => void;
}

const first = load();
// Presets saved before the auto-push existed: send them once if the file is still empty.
if (first.length && (PUSHED as unknown[]).length === 0) push(first);

export const usePresets = create<PresetState>((set, get) => ({
  list: first,
  save: (name, spec) => {
    const clean: PlantSpec = { ...spec, growth: { ...spec.growth, on: false, day: 0 } };
    const others = get().list.filter((p) => p.name !== name);
    const list = [...others, { id: `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, name, spec: clean }];
    persist(list);
    set({ list });
  },
  remove: (id) => {
    const list = get().list.filter((p) => p.id !== id);
    persist(list);
    set({ list });
  },
}));

/** Downloads the saved presets as a JSON file. */
export function exportPresets(list: SavedPreset[]) {
  const blob = new Blob([JSON.stringify(list, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ctc-presets.json";
  a.click();
  URL.revokeObjectURL(a.href);
}
