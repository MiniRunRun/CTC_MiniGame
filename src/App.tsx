// Top level. No hash = the player site (src/play/: Title → Construct → Botanical Garden).
// Owner tools (ModeTabs, URL hash), each a slider panel on the left and a 3D view on the right:
// #builder = the Flower Builder; #lab = Material Lab; #digital = the Digital Garden test page (src/garden/);
// #pattern = the pattern trial (src/pattern/); #motion = Motion page, tunes the player buttons' hover / press (src/motion/).
import Panel from "./ui/Panel";
import Viewport from "./scene/Viewport";
import LabPanel from "./lab/LabPanel";
import LabView from "./lab/LabView";
import GardenPanel from "./garden/GardenPanel";
import GardenView from "./garden/GardenView";
import { useMode } from "./ui/ModeTabs";
import PlayApp from "./play/PlayApp";
import MotionPage from "./motion/MotionPage";
import PatternPage from "./pattern/PatternPage";

export default function App() {
  const mode = useMode();
  if (mode === "play") return <PlayApp />;
  if (mode === "motion") return <MotionPage />;
  if (mode === "pattern") return <PatternPage />;
  return (
    <div className="app">
      {mode === "lab" ? <LabPanel /> : mode === "digital" ? <GardenPanel /> : <Panel />}
      <main className="viewport">{mode === "lab" ? <LabView /> : mode === "digital" ? <GardenView /> : <Viewport />}</main>
    </div>
  );
}
