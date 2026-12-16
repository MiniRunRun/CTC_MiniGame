// Top level. No hash = the player site (src/play/: Title → Construct → Botanical Garden).
// Owner tools (ModeTabs, URL hash), each a slider panel on the left and a 3D view on the right:
// #builder = the Flower Builder; #lab = Material Lab; #digital = the Digital Garden test page (src/garden/);
// #paint = Painted Plant (src/paint/); #pattern = the pattern trial (src/pattern/); #motion = Motion page, tunes the player buttons' hover / press (src/motion/).
// Each tool is loaded when it is opened: a visitor of the player site doesn't wait for the owner's pages.
import { lazy, Suspense } from "react";
import { useMode } from "./ui/ModeTabs";
import PlayApp from "./play/PlayApp";
const Panel = lazy(() => import("./ui/Panel")), Viewport = lazy(() => import("./scene/Viewport"));
const LabPanel = lazy(() => import("./lab/LabPanel")), LabView = lazy(() => import("./lab/LabView"));
const GardenPanel = lazy(() => import("./garden/GardenPanel")), GardenView = lazy(() => import("./garden/GardenView"));
const PaintPanel = lazy(() => import("./paint/PaintPanel")), PaintView = lazy(() => import("./paint/PaintView"));
const MotionPage = lazy(() => import("./motion/MotionPage")), PatternPage = lazy(() => import("./pattern/PatternPage"));

export default function App() {
  const mode = useMode();
  if (mode === "play") return <PlayApp />;
  if (mode === "motion") return <Suspense fallback={null}><MotionPage /></Suspense>;
  if (mode === "pattern") return <Suspense fallback={null}><PatternPage /></Suspense>;
  if (mode === "paint")
    return (
      <Suspense fallback={null}><div className="app"><PaintPanel /><main className="viewport"><PaintView /></main></div></Suspense>
    );
  return (
    <Suspense fallback={null}><div className="app">
      {mode === "lab" ? <LabPanel /> : mode === "digital" ? <GardenPanel /> : <Panel />}
      <main className="viewport">{mode === "lab" ? <LabView /> : mode === "digital" ? <GardenView /> : <Viewport />}</main>
    </div></Suspense>
  );
}
