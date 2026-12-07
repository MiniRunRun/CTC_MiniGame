// Top-level layout: slider panel on the left, 3D view on the right.
// Two modes (ModeTabs, URL #lab): Garden 花园 = the Flower Builder; Lab 实验室 = mix materials on specimens.
import Panel from "./ui/Panel";
import Viewport from "./scene/Viewport";
import LabPanel from "./lab/LabPanel";
import LabView from "./lab/LabView";
import { useMode } from "./ui/ModeTabs";

export default function App() {
  const mode = useMode();
  return (
    <div className="app">
      {mode === "lab" ? <LabPanel /> : <Panel />}
      <main className="viewport">{mode === "lab" ? <LabView /> : <Viewport />}</main>
    </div>
  );
}
