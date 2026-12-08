// Player site (the public page): Title → Construct 造花 (row + editor) → Botanical Garden 植物园.
// Players never see the owner's tools (Flower Builder #builder, Lab #lab, Digital Garden #digital).
// Layout and flow: docs/GARDEN_UX.md §8 (owner's sketches). This is a working skeleton to build on.
import "./play.css";
import { usePlay } from "./playStore";
import { ConstructRow, FlowerEditor } from "./Construct";
import { Botanical } from "./Botanical";

function Title() {
  return (
    <button type="button" className="pl-title-screen" onClick={() => usePlay.getState().go("construct")}>
      <h1>Cyber<br />Garden</h1>
      <span>点击开始 · click to start</span>
    </button>
  );
}

/** "?" shows every tip again. */
function Help() {
  return (
    <button type="button" className="pl-help" title="再看一遍提示" onClick={() => usePlay.setState({ seen: {} })}>?</button>
  );
}

export default function PlayApp() {
  const screen = usePlay((s) => s.screen);
  return (
    <div className="pl-app">
      {screen === "title" && <Title />}
      {screen === "construct" && <ConstructRow />}
      {screen === "edit" && <FlowerEditor />}
      {screen === "garden" && <Botanical />}
      {screen !== "title" && <Help />}
    </div>
  );
}
