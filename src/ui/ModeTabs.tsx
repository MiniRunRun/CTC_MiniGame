// Garden 花园 / Lab 实验室 switch at the top of both panels. The mode lives in the URL hash (#lab), so the Lab can
// be linked to and the browser's back button works.
import { useSyncExternalStore } from "react";

export type Mode = "garden" | "lab";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, () => (window.location.hash === "#lab" ? "lab" : "garden"));
}
export function goTo(mode: Mode) {
  window.location.hash = mode === "lab" ? "lab" : "";
}

export default function ModeTabs() {
  const mode = useMode();
  return (
    <nav className="mode-tabs">
      <a href="#" className={mode === "garden" ? "on" : ""}>Garden 花园</a>
      <a href="#lab" className={mode === "lab" ? "on" : ""}>Lab 实验室</a>
    </nav>
  );
}
