// Owner tools switch at the top of every owner panel: Builder 造花工具 (#builder) / Lab 实验室 (#lab) / Digital Garden
// 数字花园 (#digital) / Motion 动效 (#motion, tunes the player site's button motion). The mode lives in the URL hash, so each page can be linked to and the back button works.
// #paint = Painted Plant 颜料植物: the Builder's plant with a simulated paint layer on it (src/paint/).
// No hash = the player site (src/play/), which has no tabs: players never see the owner tools (GARDEN_UX.md §8).
// The mode id "garden" is the Builder (its old name).
import { useSyncExternalStore } from "react";

export type Mode = "play" | "garden" | "lab" | "digital" | "motion" | "pattern" | "paint";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, () => {
    const h = window.location.hash;
    return h === "#lab" ? "lab" : h === "#motion" ? "motion" : h === "#pattern" ? "pattern" : h === "#paint" ? "paint" : h === "#digital" ? "digital" : h === "#builder" ? "garden" : "play";
  });
}
export function goTo(mode: Mode) {
  window.location.hash = mode === "play" ? "" : mode === "garden" ? "builder" : mode;
}

export default function ModeTabs() {
  const mode = useMode();
  return (
    <nav className="mode-tabs">
      <a href="#builder" className={mode === "garden" ? "on" : ""}>Builder 造花</a>
      <a href="#lab" className={mode === "lab" ? "on" : ""}>Lab 实验室</a>
      <a href="#digital" className={mode === "digital" ? "on" : ""}>Digital Garden 数字花园</a>
      <a href="#motion" className={mode === "motion" ? "on" : ""}>Motion 动效</a>
      <a href="#pattern" className={mode === "pattern" ? "on" : ""}>Pattern 图案</a>
      <a href="#paint" className={mode === "paint" ? "on" : ""}>Paint 颜料</a>
      <a href="#" title="The player site 玩家页">Player 玩家页</a>
    </nav>
  );
}
