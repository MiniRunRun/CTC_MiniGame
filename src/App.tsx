// Top-level layout: slider panel on the left, 3D view on the right.
// Three modes (ModeTabs, URL hash): Garden 花园 = the Flower Builder (the owner's preset tool); Lab 实验室 (#lab) =
// mix materials on specimens; Digital Garden 数字花园 (#digital) = players sow seeds with a brush (src/garden/).
import Panel from "./ui/Panel";
import Viewport from "./scene/Viewport";
import LabPanel from "./lab/LabPanel";
import LabView from "./lab/LabView";
import GardenPanel from "./garden/GardenPanel";
import GardenView from "./garden/GardenView";
import { useMode } from "./ui/ModeTabs";

export default function App() {
  const mode = useMode();
  return (
    <div className="app">
      {mode === "lab" ? <LabPanel /> : mode === "digital" ? <GardenPanel /> : <Panel />}
      <main className="viewport">{mode === "lab" ? <LabView /> : mode === "digital" ? <GardenView /> : <Viewport />}</main>
    </div>
  );
}
