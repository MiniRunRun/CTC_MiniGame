// #motion → Cover: the second title's numbers (owner only), with the real title beside the sliders.
// Saved to src/play/title.json through the dev-only endpoint /__title (vite.config.ts).
import { useEffect, useState } from "react";
import { Slider } from "../ui/controls";
import { Title2 } from "../play/Title2";
import { useTitleFont } from "../play/titleFont";
import { setTitleTune, TITLE_SAVED, useTitleTune, type TitleTune } from "../play/titleTune";

const pc = (v: number) => `${Math.round(v * 100)}%`, s = (v: number) => `${v} s`, x = (v: number) => `×${v}`;
type Def = [key: keyof TitleTune, label: string, min: number, max: number, step: number, text?: (v: number) => string];
const GROUPS: { title: string; note: string; defs: Def[] }[] = [
  { title: "字 Word", note: "字本身", defs: [
    ["size", "Size 大小", 0.2, 0.95, 0.01, pc],
    ["weight", "Weight 粗细", -0.04, 0.08, 0.002],
    ["soft", "Soft edge 边缘柔和", 0.001, 0.08, 0.001],
    ["dark", "Darkness 深浅（0 = 白）", 0, 1, 0.01, pc],
  ] },
  { title: "光 Glow", note: "贴着字的白光，和外面那层雾", defs: [
    ["glow", "White light 白光宽度", 0, 0.12, 0.002],
    ["aura", "Aura 雾的浓度", 0, 1, 0.01, pc],
    ["auraDark", "Aura darkness 雾的深浅", 0, 1, 0.01, pc],
    ["auraReach", "Aura reach 雾散多远", 0.05, 0.9, 0.01],
    ["bend", "Distortion 扭曲", 0, 3, 0.05, x],
    ["speed", "Speed 流动速度", 0, 4, 0.05, x],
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

export default function CoverPanel() {
  const t = useTitleTune();
  const [msg, setMsg] = useState("");
  useEffect(() => () => setTitleTune(TITLE_SAVED), []); // leaving: back to the saved values
  const dirty = (Object.keys(t) as (keyof TitleTune)[]).some((k) => t[k] !== TITLE_SAVED[k]);
  const save = async () => {
    try {
      const r = await fetch("/__title", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(t, null, 2) });
      setMsg(r.ok ? "已保存到 src/play/title.json ✓（提交后上线）" : `保存失败 ${r.status}`);
    } catch { setMsg("保存失败：只能在本地 dev 服务器上保存"); }
  };
  return (
    <>
      <p className="mo-note">拖滑块，右边的封面马上变（封面版本 2）。</p>
      {GROUPS.map((g) => (
        <div key={g.title} className="mo-group">
          <h2>{g.title}</h2>
          {g.note && <p className="mo-note">{g.note}</p>}
          {g.defs.map(([k, label, min, max, step, text]) => (
            <Slider key={k} label={label + (t[k] !== TITLE_SAVED[k] ? " •" : "")} value={t[k]} min={min} max={max} step={step} format={text}
              onChange={(v) => { setTitleTune({ ...t, [k]: v }); setMsg(""); }} />
          ))}
        </div>
      ))}
      <div className="mo-actions">
        <button type="button" className="mo-save" disabled={!dirty || !import.meta.env.DEV} onClick={save}>保存 Save</button>
        <button type="button" disabled={!dirty} onClick={() => { setTitleTune(TITLE_SAVED); setMsg("已恢复到保存的值"); }}>恢复 Revert</button>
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
