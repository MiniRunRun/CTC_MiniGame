// Seedling only. 2026-12-11 (owner: "construct 的时候 user 还是能看到的，但是 plant 的时候 user 是没法看到他长大之后的样子"):
// Construct shows the whole plant again, so the player designs with the full picture; the Garden is where it is
// hidden: the Your plants tray shows seedlings and a sown seed comes up as a seedling (gardenStore sowSeedlings),
// to be grown with care and Let it grow. The switch is in the garden's Scene panel.
// First version (owner, 2026-12-10: "在 construct 部分用户不能看到完整的花长成之后的样子，而只能看到小苗的样子，然后通过
// 后天的孕育培育出他们的 garden"). Outside the garden a plant is only ever seen as a seedling: the Construct preview,
// the flower row, the Classification tiles and the garden's Your plants tray. What it becomes (its flowers, its
// Styling in bloom) is found out only by growing it in the garden. "Full" turns it off for design work.
import { create } from "zustand";
import { timingOf } from "../plant/growth";
import { shapesOf, type PlantSpec } from "../plant/spec";
import { styledParts, styleShare } from "../garden/bloomStyle";
import { setSowSeedlings, useGarden } from "../garden/gardenStore";
import { usePlay } from "./playStore";
import { upright } from "../garden/care";

const KEY = "ctc-reveal";
const saved = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
export const useReveal = create<{ seedling: boolean }>(() => ({ seedling: saved !== "full" }));
setSowSeedlings(useReveal.getState().seedling);
export function setSeedlingOnly(on: boolean) {
  useReveal.setState({ seedling: on });
  setSowSeedlings(on);
  try { localStorage.setItem(KEY, on ? "seedling" : "full"); } catch { /* private mode */ }
}

/** The day it is shown on, and the last day the timeline may reach: late in the Seedling stage (growth.ts stageOf:
 *  germinate … germinate + vegetative × 0.25). */
export function seedlingDays(spec: PlantSpec): { show: number; cap: number } {
  const t = timingOf(spec.growth, shapesOf(spec)).timing;
  return { show: t.germinate + t.vegetative * 0.2, cap: t.germinate + t.vegetative * 0.24 };
}

const cache = new WeakMap<PlantSpec, PlantSpec>();
/** The plant as a seedling, with the share of Styling the garden shows then (cached per spec). */
export function asSeedling(spec: PlantSpec): PlantSpec {
  let out = cache.get(spec);
  if (out) return out;
  const { show } = seedlingDays(spec);
  const t = timingOf(spec.growth, shapesOf(spec)).timing;
  const share = useGarden.getState().bloomOnly ? styleShare(t, show) : 1;
  out = { ...spec, parts: styledParts(spec.parts, share), growth: { ...spec.growth, on: true, day: show, underground: false } };
  cache.set(spec, out);
  return out;
}
/** Seedling pictures: only on the garden screen. */
export const useSeedlingView = () => useReveal((s) => s.seedling) && usePlay((s) => s.screen) === "garden";
/** `spec` as it may be seen in pictures right now. */
export const shownSpec = (spec: PlantSpec, seedling: boolean) => (seedling ? asSeedling(upright(spec)) : upright(spec));
