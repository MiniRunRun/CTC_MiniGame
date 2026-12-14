// How fast the gardens grow, one choice for all of them, set in the Gallery (owner, 2026-12-14; play/Gallery.tsx): for Grow
// (play/GrowRun.tsx) and for what grows while the player is away (play/gardenSave.ts).
import { create } from "zustand";

export const SPEEDS = [{ id: "slow", label: "Slow", rate: 0.5 }, { id: "normal", label: "Normal", rate: 1 }, { id: "fast", label: "Fast", rate: 2 }] as const;
type SpeedId = (typeof SPEEDS)[number]["id"];
const KEY = "ctc-player-growth-speed";
const read = (): SpeedId => { try { return SPEEDS.find((s) => s.id === localStorage.getItem(KEY))?.id ?? "normal"; } catch { return "normal"; } };
export const useSpeed = create<{ speed: SpeedId }>(() => ({ speed: read() }));
export const growthRate = () => SPEEDS.find((s) => s.id === useSpeed.getState().speed)!.rate;
export function setSpeed(speed: SpeedId) {
  useSpeed.setState({ speed });
  try { localStorage.setItem(KEY, speed); } catch { /* this visit only */ }
}
