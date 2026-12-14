// Small screens (2026-12-15): phones and upright tablets get a layout of their own (the end of haze.css), because the desktop's
// shrunk to fit could not be read there. `tall`: upright; otherwise a phone lying down. `panels`: the panels can be put away, so that
// only the plant or the garden is left (owner, 2026-12-15); the button is SmallFold.
import { create } from "zustand";

const look = () => { const w = window.innerWidth, h = window.innerHeight; return { small: w <= 900 || h <= 500, tall: h > w }; };
export const useSmall = create<{ small: boolean; tall: boolean; panels: boolean }>(() => ({ ...look(), panels: true }));
addEventListener("resize", () => {
  const now = look(), was = useSmall.getState();
  if (now.small !== was.small || now.tall !== was.tall) useSmall.setState(now);
});
export const smallClass = (s: { small: boolean; tall: boolean; panels: boolean }) => (s.small ? ` small ${s.tall ? "tall" : "flat"}${s.panels ? "" : " bare"}` : "");
