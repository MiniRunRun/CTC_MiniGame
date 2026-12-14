// #motion — the owner's motion tuning page (players never see it). Left: sliders for every number in the
// player site's button motion (liquid-glass hover / press). Right: the real player controls, live.
// Values are CSS variables (src/play/motion.ts). "保存" writes them to src/play/motion.json through a
// dev-only endpoint (vite.config.ts), so the saved values become the site's real settings once committed.
import { useEffect, useRef, useState } from "react";
import ModeTabs from "../ui/ModeTabs";
import { Slider, Choice } from "../ui/controls";
import { SAVED, applyMotion, withSlide, type Motion } from "../play/motion";
import BezierEditor from "./BezierEditor";
import { useGlassPointer } from "../play/PlayApp";
import { useHoverGlow } from "../play/hoverGlow";
import { useRelief } from "../play/relief";
import { lookClass, saveLook, useLook, type Look } from "../play/look";
import { GardenBar } from "../play/GardenBar";
import CoverPanel, { CoverStage } from "./CoverPanel";
import "../play/play.css";
import "./motion.css";

type Key = keyof ReturnType<typeof withSlide>;
interface Def { k: Key; label: string; min: number; max: number; step: number; unit?: string }
const GROUPS: { title: string; note: string; defs: Def[] }[] = [
  { title: "文字 Type", note: "整个玩家网站的字（封面大字除外，在 Cover 里调）", defs: [
    { k: "typeSize", label: "Size 整体大小", min: 0.7, max: 1.6, step: 0.01, unit: "×" },
    { k: "leading", label: "Leading 行距", min: 0.7, max: 1.8, step: 0.01, unit: "×" },
    { k: "kerning", label: "Kerning 字距", min: -0.06, max: 0.12, step: 0.002, unit: "em" },
  ] },
  { title: "按钮留白 Button padding", note: "按钮里的字离边缘多远，花园的圆泡泡也跟着变", defs: [
    { k: "padX", label: "Sides 左右", min: 0.3, max: 2.5, step: 0.05, unit: "×" },
    { k: "padY", label: "Top & bottom 上下", min: -8, max: 16, step: 1, unit: "px" },
  ] },
  { title: "速度 Speed", note: "展开和渐变的快慢（不再有回弹和放大）", defs: [
    { k: "spring", label: "Move time 动作时长", min: 0.1, max: 1.5, step: 0.01, unit: "s" },
    { k: "hoverTime", label: "Hover light 悬停的光出现 / 消失", min: 0.1, max: 3, step: 0.05, unit: "s" },
    { k: "fade", label: "Fade 光影渐变", min: 0.05, max: 1, step: 0.01, unit: "s" },
  ] },
  { title: "悬停 Hover", note: "鼠标移上去时浮起多高", defs: [
    { k: "lift", label: "Lift 浮起（投影）", min: 0, max: 30, step: 1, unit: "px" },
  ] },
  { title: "光 Light", note: "跟着鼠标走的光斑", defs: [
    { k: "spot", label: "Spot size 光斑大小", min: 10, max: 160, step: 1, unit: "px" },
    { k: "spotAlpha", label: "Spot strength 光斑强度", min: 0, max: 1, step: 0.01 },
    { k: "lean", label: "Gloss lean 高光偏移", min: 0, max: 0.5, step: 0.01 },
  ] },
];

const RELIEF: (typeof GROUPS)[number] = { title: "压凹 Pressed in", note: "选中的按钮：高度 → 法线 → 打光。右边选中的按钮马上变（Haze 外观）", defs: [
  { k: "reliefDepth", label: "Depth 深度", min: 0, max: 1, step: 0.01, unit: "×" },
  { k: "reliefWall", label: "Wall 坡面宽度", min: 0.1, max: 1, step: 0.01, unit: "×" },
  { k: "reliefSoft", label: "Softness 边缘柔软", min: 0, max: 1, step: 0.01 },
  { k: "reliefLight", label: "Light 光的强度", min: 0, max: 2, step: 0.01, unit: "×" },
  { k: "reliefAngle", label: "Light from 光的方向", min: 0, max: 360, step: 1, unit: "°" },
  { k: "reliefSheen", label: "Sheen 反光", min: 0, max: 3, step: 0.05, unit: "×" },
  { k: "reliefWord", label: "Word depth 字压多深", min: 0, max: 2, step: 0.05, unit: "×" },
] };

const fmt = (d: Def) => (v: number) => (d.unit ? `${v} ${d.unit}` : `${v}`);

const BAR = [{ id: "plant", title: "Plant", tools: ["Brush", "Area", "Row"].map((t) => ({ id: t.toLowerCase(), label: t, hint: "" })) }];

function Samples({ look }: { look: Look }) {
  const [chip, setChip] = useState(1);
  const [tool, setTool] = useState(0);
  const [val, setVal] = useState(0.4);
  const [bar, setBar] = useState("brush");
  const root = useRef<HTMLDivElement>(null);
  useRelief(root, look === "haze");
  return (
    <div className={`pl-app mo-stage${lookClass(look)}`} ref={root}>
      <section>
        <h3>胶囊 Pills</h3>
        <div className="mo-row">
          <button type="button" className="pl-pill">Construct 造花</button>
          <button type="button" className="pl-pill go">去种花 → Garden</button>
          <button type="button" className="pl-pill quiet">删除</button>
          <button type="button" className="pl-arrow">◀</button>
          <button type="button" className="pl-arrow">▶</button>
          <button type="button" className="pl-help">?</button>
        </div>
      </section>
      <section>
        <h3>文字和花园按钮 Type and garden buttons</h3>
        <p className="mo-text">Start on an object and it climbs it as a vine. Shift-click more plants to mix them. How far each seed gets depends on the sun, water, soil, wind and room where it lands.</p>
        <div className="pl-screen laid mo-garden">
          <div className="pl-grow"><button type="button" className="pl-grow-go">▶ Grow</button><button type="button">Replay</button></div>
          <GardenBar groups={BAR} open="plant" onOpen={() => {}} active={bar} onTool={setBar} />
        </div>
      </section>
      <section>
        <h3>小标签 Chips</h3>
        <div className="pl-chips">
          {["菊花", "兰花", "百合花", "整株 Whole", "花瓣 Petal"].map((t, i) => (
            <button key={t} type="button" className={chip === i ? "pl-chip on" : "pl-chip"} onClick={() => setChip(i)}>{t}</button>
          ))}
          <button type="button" className="ghost">🎲 Random</button>
        </div>
      </section>
      <section className="mo-split">
        <div>
          <h3>工具方块 Tools</h3>
          <div className="pl-tools">
            {["Plant", "Select", "Clean"].map((t, i) => (
              <button key={t} type="button" className={tool === i ? "on" : ""} onClick={() => setTool(i)}>{t}</button>
            ))}
          </div>
        </div>
        <div>
          <h3>天气圆盘 Dial</h3>
          <button type="button" className="pl-dial">
            <svg viewBox="0 0 100 100">
              {[{ r: 44, c: "#e8b84a", f: 0.7 }, { r: 36, c: "#4a8fe8", f: 0.55 }, { r: 28, c: "#8fd6a8", f: 0.4 }].map((x) => (
                <g key={x.r}>
                  <circle cx="50" cy="50" r={x.r} fill="none" stroke="#e4e4e4" strokeWidth="5" />
                  <circle cx="50" cy="50" r={x.r} fill="none" stroke={x.c} strokeWidth="5" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * x.r * x.f} 999`} transform="rotate(-90 50 50)" />
                </g>
              ))}
            </svg>
            <span className="pl-dial-label">Global</span>
          </button>
        </div>
        <div className="mo-grow">
          <h3>配方 Recipes</h3>
          <div className="pl-recipes">
            {["#f2c14e", "#e88fb4", "#8fb4e8", "#9ad6a0"].map((c, i) => (
              <button key={c} type="button" className="pl-recipe"><i style={{ background: c }} /><span>Recipe {i + 1}</span></button>
            ))}
          </div>
        </div>
      </section>
      <section>
        <h3>滑块 Slider</h3>
        <div className="mo-slider"><Slider label="Brush 范围" value={val} min={0} max={1} step={0.01} onChange={setVal} /></div>
      </section>
    </div>
  );
}

export default function MotionPage() {
  const [m, setM] = useState<Motion>(SAVED);
  const [slow, setSlow] = useState<"1" | "3" | "6">("1");
  const [msg, setMsg] = useState("");
  const [what, setWhat] = useState<"buttons" | "cover">("buttons");
  const look = useLook();
  useGlassPointer();
  useHoverGlow();
  // SAVED is in the deps: when motion.json changes (a save, or an edit by hand), its module re-applies the file
  // values, so put the page's own values back on top.
  useEffect(() => { applyMotion(m, document.documentElement, Number(slow)); }, [m, slow, SAVED]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => applyMotion(SAVED), []); // leaving the page: back to the saved values at full speed

  const set = (k: Key, v: number) => { setM({ ...m, [k]: v }); setMsg(""); };
  const sl = withSlide(m), slSaved = withSlide(SAVED);
  const dirty = (Object.keys(sl) as (keyof typeof sl)[]).some((k) => sl[k] !== slSaved[k]);

  const save = async () => {
    try {
      const r = await fetch("/__motion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(m, null, 2) });
      setMsg(r.ok ? "已保存到 src/play/motion.json ✓（提交后上线）" : `保存失败 ${r.status}`);
    } catch { setMsg("保存失败：只能在本地 dev 服务器上保存"); }
  };
  const copy = () => { navigator.clipboard.writeText(JSON.stringify(m, null, 2)); setMsg("已复制 JSON"); };

  const group = (g: (typeof GROUPS)[number]) => (
    <div key={g.title} className="mo-group">
      <h2>{g.title}</h2>
      <p className="mo-note">{g.note}</p>
      {g.defs.map((d) => (
        <Slider key={d.k} label={d.label + (sl[d.k] !== slSaved[d.k] ? " •" : "")} value={sl[d.k]} min={d.min} max={d.max} step={d.step}
          format={fmt(d)} onChange={(v) => set(d.k, v)} />
      ))}
    </div>
  );
  return (
    <div className="app">
      <aside className="panel mo-panel">
        <ModeTabs />
        <div className="panel-head"><h1>Motion <span className="zh">动效</span></h1></div>
        <Choice label="调什么" value={what} onChange={setWhat} options={[{ value: "buttons", label: "Buttons 按钮" }, { value: "cover", label: "Cover 封面" }]} />
        {what === "cover" ? <CoverPanel /> : <>
        <p className="mo-note">拖滑块，右边的真实按钮马上变。鼠标移上去、按住试手感。</p>
        <Choice label="Look 外观（玩家页，存在这个浏览器）" value={look} onChange={(v: Look) => saveLook(v)}
          options={[{ value: "haze", label: "Haze 雾" }, { value: "flat", label: "Flat 平面" }, { value: "gloss", label: "Gloss 光面" }]} />
        <Choice label="Slow-mo 慢放（只预览，不保存）" value={slow} onChange={setSlow}
          options={[{ value: "1", label: "×1" }, { value: "3", label: "×3 慢" }, { value: "6", label: "×6 很慢" }]} />
        {group(RELIEF)}
        {GROUPS.slice(0, 2).map(group)}
        <div className="mo-group">
          <h2>划动 Slide{(["slideTime", "slideX1", "slideY1", "slideX2", "slideY2"] as const).some((k) => sl[k] !== slSaved[k]) ? " •" : ""}</h2>
          <p className="mo-note">悬停高亮在按钮之间滑过去的曲线：拖两个圆点改形状，点下面的轨道播放。右边的小标签、工具方块马上用新曲线。</p>
          <BezierEditor value={{ x1: sl.slideX1, y1: sl.slideY1, x2: sl.slideX2, y2: sl.slideY2 }} time={sl.slideTime * Number(slow)}
            onChange={(b) => { setM({ ...sl, slideX1: b.x1, slideY1: b.y1, slideX2: b.x2, slideY2: b.y2 }); setMsg(""); }} />
          <Slider label="Slide time 滑动时长" value={sl.slideTime} min={0.05} max={0.8} step={0.01} format={(v) => `${v} s`}
            onChange={(v) => { setM({ ...sl, slideTime: v }); setMsg(""); }} />
        </div>
        {GROUPS.slice(2).map(group)}
        <div className="mo-actions">
          <button type="button" className="mo-save" disabled={!dirty || !import.meta.env.DEV} onClick={save}>保存 Save</button>
          <button type="button" disabled={!dirty} onClick={() => { setM(SAVED); setMsg("已恢复到保存的值"); }}>恢复 Revert</button>
          <button type="button" onClick={copy}>复制 Copy</button>
        </div>
        {!import.meta.env.DEV && <p className="mo-note">线上页面不能保存，只能预览和复制。</p>}
        {msg && <p className="mo-msg">{msg}</p>}
        </>}
      </aside>
      <main className="viewport mo-view">{what === "cover" ? <CoverStage /> : <Samples look={look} />}</main>
    </div>
  );
}
