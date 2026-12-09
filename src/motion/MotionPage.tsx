// #motion — the owner's motion tuning page (players never see it). Left: sliders for every number in the
// player site's button motion (liquid-glass hover / press). Right: the real player controls, live.
// Values are CSS variables (src/play/motion.ts). "保存" writes them to src/play/motion.json through a
// dev-only endpoint (vite.config.ts), so the saved values become the site's real settings once committed.
import { useEffect, useState } from "react";
import ModeTabs from "../ui/ModeTabs";
import { Slider, Choice } from "../ui/controls";
import { SAVED, applyMotion, withSlide, type Motion } from "../play/motion";
import BezierEditor from "./BezierEditor";
import { useGlassPointer } from "../play/PlayApp";
import { LIQUID_SVG, saveLook, useLook, type Look } from "../play/look";
import "../play/play.css";
import "./motion.css";

type Key = keyof typeof SAVED;
interface Def { k: Key; label: string; min: number; max: number; step: number; unit?: string }
const GROUPS: { title: string; note: string; defs: Def[] }[] = [
  { title: "弹性 Spring", note: "悬停时放大的速度和回弹", defs: [
    { k: "spring", label: "Spring time 弹性时长", min: 0.1, max: 1.5, step: 0.01, unit: "s" },
    { k: "bounce", label: "Bounce 回弹", min: 1, max: 2.5, step: 0.01 },
    { k: "fade", label: "Fade 光影渐变", min: 0.05, max: 1, step: 0.01, unit: "s" },
  ] },
  { title: "悬停 Hover", note: "鼠标移上去时鼓起多少、浮起多高", defs: [
    { k: "pillScale", label: "Pill 胶囊放大", min: 1, max: 1.2, step: 0.005 },
    { k: "smallScale", label: "Chip 小标签放大", min: 1, max: 1.2, step: 0.005 },
    { k: "tileScale", label: "Tile 方块/圆盘放大", min: 1, max: 1.2, step: 0.005 },
    { k: "lift", label: "Lift 浮起（投影）", min: 0, max: 30, step: 1, unit: "px" },
  ] },
  { title: "按下 Press", note: "按住时像果冻一样压扁", defs: [
    { k: "pressX", label: "Squish width 变宽", min: 0.9, max: 1.2, step: 0.005 },
    { k: "pressY", label: "Squish height 变矮", min: 0.8, max: 1.05, step: 0.005 },
    { k: "press", label: "Press time 按下速度", min: 0.03, max: 0.5, step: 0.01, unit: "s" },
  ] },
  { title: "光 Light", note: "跟着鼠标走的光斑", defs: [
    { k: "spot", label: "Spot size 光斑大小", min: 10, max: 160, step: 1, unit: "px" },
    { k: "spotAlpha", label: "Spot strength 光斑强度", min: 0, max: 1, step: 0.01 },
    { k: "lean", label: "Gloss lean 高光偏移", min: 0, max: 0.5, step: 0.01 },
  ] },
];

const fmt = (d: Def) => (v: number) => (d.unit ? `${v} ${d.unit}` : `${v}`);

/** The ease curve: cubic-bezier(0.34, bounce, 0.64, 1). The dashed line is "full size"; above it is the overshoot. */
function Curve({ bounce }: { bounce: number }) {
  const y = (v: number) => 85 - v * 60;
  return (
    <svg className="mo-curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Spring curve 弹性曲线">
      <line x1="0" x2="100" y1={y(1)} y2={y(1)} />
      <path d={`M0,${y(0)} C34,${y(bounce)} 64,${y(1)} 100,${y(1)}`} />
    </svg>
  );
}

function Samples({ look }: { look: Look }) {
  const [chip, setChip] = useState(1);
  const [tool, setTool] = useState(0);
  const [val, setVal] = useState(0.4);
  return (
    <div className={look === "flat" ? "pl-app mo-stage" : `pl-app mo-stage ${look}`}>
      {look !== "flat" && <div dangerouslySetInnerHTML={{ __html: LIQUID_SVG }} style={{ display: "contents" }} />}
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
  const look = useLook();
  useGlassPointer();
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

  return (
    <div className="app">
      <aside className="panel mo-panel">
        <ModeTabs />
        <div className="panel-head"><h1>Motion <span className="zh">动效</span></h1></div>
        <p className="mo-note">拖滑块，右边的真实按钮马上变。鼠标移上去、按住试手感。</p>
        <Choice label="Look 外观（玩家页，存在这个浏览器）" value={look} onChange={(v: Look) => saveLook(v)}
          options={[{ value: "flat", label: "Flat 平面" }, { value: "glass", label: "Glass 玻璃" }, { value: "gloss", label: "Gloss 光面" }]} />
        <Choice label="Slow-mo 慢放（只预览，不保存）" value={slow} onChange={setSlow}
          options={[{ value: "1", label: "×1" }, { value: "3", label: "×3 慢" }, { value: "6", label: "×6 很慢" }]} />
        <div className="mo-group">
          <h2>划动 Slide{(["slideTime", "slideX1", "slideY1", "slideX2", "slideY2"] as const).some((k) => sl[k] !== slSaved[k]) ? " •" : ""}</h2>
          <p className="mo-note">悬停高亮在按钮之间滑过去的曲线：拖两个圆点改形状，点下面的轨道播放。右边的小标签、工具方块马上用新曲线。</p>
          <BezierEditor value={{ x1: sl.slideX1, y1: sl.slideY1, x2: sl.slideX2, y2: sl.slideY2 }} time={sl.slideTime * Number(slow)}
            onChange={(b) => { setM({ ...sl, slideX1: b.x1, slideY1: b.y1, slideX2: b.x2, slideY2: b.y2 }); setMsg(""); }} />
          <Slider label="Slide time 滑动时长" value={sl.slideTime} min={0.05} max={0.8} step={0.01} format={(v) => `${v} s`}
            onChange={(v) => { setM({ ...sl, slideTime: v }); setMsg(""); }} />
        </div>
        {GROUPS.map((g) => (
          <div key={g.title} className="mo-group">
            <h2>{g.title}</h2>
            <p className="mo-note">{g.note}</p>
            {g.title.startsWith("弹性") && <Curve bounce={m.bounce} />}
            {g.defs.map((d) => (
              <Slider key={d.k} label={d.label + (sl[d.k] !== slSaved[d.k] ? " •" : "")} value={sl[d.k]} min={d.min} max={d.max} step={d.step}
                format={fmt(d)} onChange={(v) => set(d.k, v)} />
            ))}
          </div>
        ))}
        <div className="mo-actions">
          <button type="button" className="mo-save" disabled={!dirty || !import.meta.env.DEV} onClick={save}>保存 Save</button>
          <button type="button" disabled={!dirty} onClick={() => { setM(SAVED); setMsg("已恢复到保存的值"); }}>恢复 Revert</button>
          <button type="button" onClick={copy}>复制 Copy</button>
        </div>
        {!import.meta.env.DEV && <p className="mo-note">线上页面不能保存，只能预览和复制。</p>}
        {msg && <p className="mo-msg">{msg}</p>}
      </aside>
      <main className="viewport mo-view"><Samples look={look} /></main>
    </div>
  );
}
