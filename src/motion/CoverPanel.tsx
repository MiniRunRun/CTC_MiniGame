// #motion → Cover: the second title's numbers (owner only), with the real title beside the sliders.
// Saved to src/play/title.json through the dev-only endpoint /__title (vite.config.ts).
import { useEffect, useState } from "react";
import { Choice, ColorPicker, Slider } from "../ui/controls";
import { Title2 } from "../play/Title2";
import { useTitleFont } from "../play/titleFont";
import PRESETS from "../play/titlePresets.json";
import { replayEntrance, setTitleTune, TITLE_SAVED, titleTune, useTitleTune, type TitleTune } from "../play/titleTune";

const pc = (v: number) => `${Math.round(v * 100)}%`, s = (v: number) => `${v} s`, x = (v: number) => `×${v}`;
type Def = [key: keyof TitleTune, label: string, min: number, max: number, step: number, text?: (v: number) => string];
interface Group { title: string; note: string; defs: Def[]; pick?: { key: "material" | "enter"; label: string; options: string[] }; only?: (t: TitleTune) => boolean; colors?: boolean }
const GROUPS: Group[] = [
  { title: "字 Word", note: "字本身", defs: [
    ["size", "Size 大小", 0.2, 0.95, 0.01, pc],
    ["weight", "Weight 粗细", -0.04, 0.12, 0.002],
    ["soft", "Soft edge 边缘柔和", 0.001, 0.08, 0.001],
    ["dark", "Darkness 深浅（0 = 白）", 0, 1, 0.01, pc],
    ["glow", "White light 贴边白光", 0, 0.12, 0.002],
  ] },
  { title: "材质 Material", note: "", pick: { key: "material", label: "字的材质", options: ["Light 光", "Pressed 压凹腐蚀"] }, defs: [] },
  { title: "压凹腐蚀 Pressed", note: "字太细时看不清，把 Weight 加粗一点", only: (t) => t.material === 1, defs: [
    ["depth", "Depth 深度（负 = 凸起）", -1.5, 1.5, 0.05],
    ["corrode", "Corrosion 腐蚀", 0, 1, 0.01, pc],
    ["light", "Light from 光的方向", 0, 360, 5, (v) => `${v}°`],
  ] },
  { title: "猫眼 Cat eye", note: "以字的中心为圆心，越往外越糊、越扭", defs: [
    ["eye", "Bulge 鼓起（负 = 内收）", -1, 1, 0.01, pc],
    ["edgeBlur", "Blur 往外变糊", 0, 1.5, 0.01, pc],
    ["edgeBend", "Distortion 往外变扭", 0, 1.5, 0.01, pc],
    ["clear", "Clear center 中心清楚的范围", 0, 1, 0.01, pc],
  ] },
  { title: "雾的形状 Fog shape", note: "字外面那些飘着的烟和碎片", defs: [
    ["range", "Range 散布范围", 0.2, 2.5, 0.05, x],
    ["blob", "Piece size 碎片大小", 0.2, 3, 0.05, x],
    ["layers", "Layers 层数", 1, 6, 1],
    ["bend", "Distortion 扭曲强度", 0, 3, 0.05, x],
    ["echo", "Lines 纹路深浅", 0, 1, 0.01, pc],
    ["rings", "Line count 纹路疏密", 5, 90, 1],
    ["speed", "Speed 流动速度", 0, 4, 0.05, x],
  ] },
  { title: "雾的光和渐变 Fog glow, gradient", note: "", colors: true, defs: [
    ["aura", "Density 浓度", 0, 1, 0.01, pc],
    ["auraReach", "Reach 离字多远变淡", 0.05, 0.9, 0.01],
    ["auraDark", "Dark near 靠近字的深浅", 0, 1, 0.01, pc],
    ["auraFar", "Dark far 远处的深浅", 0, 1, 0.01, pc],
    ["fade", "Gradient length 渐变长度", 0.05, 1.5, 0.01],
    ["fogGlow", "Glow 雾里发光", 0, 1, 0.01, pc],
    ["fogGlowReach", "Glow reach 发光范围", 0.05, 1.5, 0.01],
    ["tint", "Own colors 用下面的颜色", 0, 1, 0.01, pc],
  ] },
  { title: "出场 Entrance", note: "Written：按笔画一笔笔写出来，每个字母的起点不同，很慢地起、很慢地停。改了会自动重播", pick: { key: "enter", label: "怎么出现", options: ["None 没有", "Written 按笔画写", "Left 从左到右", "Patches 一块块", "Mist 从雾里变清楚"] }, defs: [
    ["enterTime", "Time 时长", 0.3, 12, 0.1, s],
    ["enterStagger", "Offset 字母之间差多少", 0, 0.5, 0.005],
    ["enterDelay", "Delay 先等多久", 0, 5, 0.1, s],
    ["enterSoft", "Soft front 笔尖多柔", 0.05, 1.5, 0.05],
    ["enterBend", "Distortion 出现时的扭曲（Written 不用）", 0, 2, 0.05],
  ] },
  { title: "植物 Plants", note: "在右边移动鼠标试。大小和变化从下一株开始", defs: [
    ["follow", "Follow 跟手快慢", 2, 40, 1],
    ["stem", "Stem 茎长", 0.2, 1, 0.01, pc],
    ["plant", "Size 大小", 0.3, 2, 0.05, x],
    ["variation", "Variation 差异", 0, 1.6, 0.05, pc],
    ["grow", "Grow 开花时间", 2, 25, 0.5, s],
    ["stay", "Stay 停留", 0, 15, 0.5, s],
    ["leave", "Leave 消散时间", 2, 25, 0.5, s],
  ] },
  { title: "画面 Picture", note: "", defs: [["grain", "Grain 颗粒", 0, 0.6, 0.01, pc]] },
];
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

// What is being tuned and not saved yet stays in this browser, so a reload of the page doesn't lose it.
const DRAFT = "ctc-title-draft";
function readDraft(): TitleTune {
  try { return { ...TITLE_SAVED, ...JSON.parse(localStorage.getItem(DRAFT) ?? "{}") }; } catch { return TITLE_SAVED; }
}
function keepDraft(t: TitleTune | null) {
  try {
    if (!t) localStorage.removeItem(DRAFT);
    else localStorage.setItem(DRAFT, JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k, v]) => v !== TITLE_SAVED[k as keyof TitleTune]))));
  } catch { /* storage blocked: only until the next reload */ }
}

export default function CoverPanel() {
  const t = useTitleTune();
  const [msg, setMsg] = useState("");
  useEffect(() => { setTitleTune(readDraft()); return () => setTitleTune(TITLE_SAVED); }, []); // leaving: back to the saved values
  const set = (patch: Partial<TitleTune>) => {
    const next = { ...titleTune(), ...patch };
    setTitleTune(next);
    keepDraft(next);
    setMsg("");
    if (Object.keys(patch).some((k) => k.startsWith("enter"))) replayEntrance();
  };
  const mark = (k: keyof TitleTune) => (t[k] !== TITLE_SAVED[k] ? " •" : "");
  const same = (p: Partial<TitleTune>) => (Object.keys(t) as (keyof TitleTune)[]).every((k) => t[k] === (p[k] ?? t[k]));
  const dirty = (Object.keys(t) as (keyof TitleTune)[]).some((k) => t[k] !== TITLE_SAVED[k]);
  const save = async () => {
    try {
      const r = await fetch("/__title", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(t, null, 2) });
      if (r.ok) keepDraft(null);
      setMsg(r.ok ? "已保存到 src/play/title.json ✓（提交后上线）" : `保存失败 ${r.status}`);
    } catch { setMsg("保存失败：只能在本地 dev 服务器上保存"); }
  };
  return (
    <>
      <p className="mo-note">拖滑块，右边的封面马上变。没保存的改动会留在这个浏览器里。</p>
      <div className="mo-group">
        <h2>预设 Presets</h2>
        <p className="mo-note">点一下先在右边看，按最下面的「保存 Save」才会用到封面上。Original = 一直在用的那一版。</p>
        <Choice label="封面版本" value={String(PRESETS.findIndex((p) => same(p.tune)))} onChange={(v: string) => set(PRESETS[Number(v)].tune)} options={PRESETS.map((p, i) => ({ value: String(i), label: p.name }))} />
      </div>
      {GROUPS.filter((g) => !g.only || g.only(t)).map((g) => (
        <div key={g.title} className="mo-group">
          <h2>{g.title}</h2>
          {g.note && <p className="mo-note">{g.note}</p>}
          {g.pick && <Choice label={g.pick.label + mark(g.pick.key)} value={String(t[g.pick.key])} onChange={(v: string) => set({ [g.pick!.key]: Number(v) })}
            options={g.pick.options.map((label, i) => ({ value: String(i), label }))} />}
          {g.pick?.key === "enter" && <div className="mo-actions mo-replay"><button type="button" onClick={replayEntrance}>重播 Replay</button></div>}
          {g.defs.map(([k, label, min, max, step, text]) => (
            <Slider key={k} label={label + mark(k)} value={t[k]} min={min} max={max} step={step} format={text} onChange={(v) => set({ [k]: v })} />
          ))}
          {g.colors && <>
            <ColorPicker label={"Near 靠近字的颜色" + mark("colorNear")} value={hex(t.colorNear)} onChange={(c) => set({ colorNear: parseInt(c.slice(1), 16), ...(t.tint ? {} : { tint: 1 }) })} />
            <ColorPicker label={"Far 远处的颜色" + mark("colorFar")} value={hex(t.colorFar)} onChange={(c) => set({ colorFar: parseInt(c.slice(1), 16), ...(t.tint ? {} : { tint: 1 }) })} />
          </>}
        </div>
      ))}
      <div className="mo-actions">
        <button type="button" className="mo-save" disabled={!dirty || !import.meta.env.DEV} onClick={save}>保存 Save</button>
        <button type="button" disabled={!dirty} onClick={() => { setTitleTune(TITLE_SAVED); keepDraft(null); setMsg("已恢复到保存的值"); }}>恢复 Revert</button>
        <button type="button" onClick={() => { navigator.clipboard.writeText(JSON.stringify(t, null, 2)); setMsg("已复制 JSON"); }}>复制 Copy</button>
      </div>
      {!import.meta.env.DEV && <p className="mo-note">线上页面不能保存，只能预览和复制。</p>}
      {msg && <p className="mo-msg">{msg}</p>}
    </>
  );
}

export function CoverStage() {
  const font = useTitleFont();
  return <div className="pl-app gloss haze mo-cover">{font && <Title2 font={font} demo />}</div>;
}
