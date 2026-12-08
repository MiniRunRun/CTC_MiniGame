// Garden 花园 / Lab 实验室 / Digital Garden 数字花园 switch at the top of every panel. The mode lives in the URL hash
// (#lab, #digital), so each page can be linked to and the browser's back button works. Garden is the owner's
// preset-making tool; Digital Garden is the drawing tool for players (src/garden/).
import { useSyncExternalStore } from "react";

export type Mode = "garden" | "lab" | "digital";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, () => (window.location.hash === "#lab" ? "lab" : window.location.hash === "#digital" ? "digital" : "garden"));
}
export function goTo(mode: Mode) {
  window.location.hash = mode === "garden" ? "" : mode;
}

export default function ModeTabs() {
  const mode = useMode();
  return (
    <nav className="mode-tabs">
      <a href="#" className={mode === "garden" ? "on" : ""}>Garden 花园</a>
      <a href="#lab" className={mode === "lab" ? "on" : ""}>Lab 实验室</a>
      <a href="#digital" className={mode === "digital" ? "on" : ""}>Digital Garden 数字花园</a>
    </nav>
  );
}
