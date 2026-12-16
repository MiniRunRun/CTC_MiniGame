// Paint 颜料 page panel (#paint): the paint controls, then the Builder's own plant sections (the same plant as
// #builder: one store). Only the plant: no growth, wind, scene or effect sections.
import { usePlant } from "../state/store";
import ModeTabs from "../ui/ModeTabs";
import { Choice, ColorPicker, Slider } from "../ui/controls";
import PlantTypeCard from "../ui/PlantTypeCard";
import { ArchitectureControls, PART_SECTIONS, PartSection, Section } from "../ui/Panel";
import { usePaint } from "./paintStore";

const pct = (v: number) => `${Math.round(v * 100)}%`;

function PaintControls() {
  const s = usePaint((p) => p.s);
  const set = usePaint((p) => p.set);
  const { clear, coat } = usePaint.getState();
  return (
    <>
      <div className="ctl">
        <span className="ctl-label">Painter 画笔</span>
        <div className="choice" data-n={3}>
          <button type="button" className={s.painting ? "on" : ""} onClick={() => set({ painting: !s.painting })}>
            {s.painting ? "Painting 上色中" : "Paused 暂停"}
          </button>
          <button type="button" onClick={coat}>Quick coat 快速一层</button>
          <button type="button" onClick={clear}>Clear 清空</button>
        </div>
      </div>
      <Slider label="Brushes 画笔数" value={s.brushes} min={1} max={32} step={1} onChange={(v) => set({ brushes: v })} />
      <Slider label="Speed 速度" value={s.speed} min={0.1} max={3} step={0.05} onChange={(v) => set({ speed: v })} />
      <Slider label="Stroke width 笔宽" value={s.size} min={0.02} max={0.5} step={0.01} onChange={(v) => set({ size: v })} format={pct} />
      <Slider label="Stroke length 笔长" value={s.length} min={0.1} max={2} step={0.05} onChange={(v) => set({ length: v })} />
      <Slider label="Thickness 厚度" value={s.thickness} min={2} max={150} step={1} onChange={(v) => set({ thickness: v })} format={(v) => `${v} µm`} />
      <Slider label="Curve 弯曲" value={s.curve} min={0} max={1} step={0.01} onChange={(v) => set({ curve: v })} format={pct} />
      <Slider label="Bristles 笔毛痕" value={s.bristles} min={0} max={1} step={0.01} onChange={(v) => set({ bristles: v })} format={pct} />

      <Choice
        label="Colour 颜色"
        value={s.colourMode}
        options={[{ value: "tone", label: "Plant's own 植物本色" }, { value: "palette", label: "Palette 调色板" }]}
        onChange={(v) => set({ colourMode: v })}
      />
      {s.colourMode === "palette" &&
        s.palette.map((c, i) => (
          <ColorPicker key={i} label={`Paint ${i + 1} 颜料`} value={c} onChange={(v) => set({ palette: s.palette.map((x, j) => (j === i ? v : x)) })} />
        ))}
      <Slider label="Light / dark 明暗变化" value={s.valueJitter} min={0} max={0.8} step={0.01} onChange={(v) => set({ valueJitter: v })} format={pct} />
      <Slider label="Warm / cool 冷暖变化" value={s.hueJitter} min={0} max={0.6} step={0.01} onChange={(v) => set({ hueJitter: v })} format={pct} />

      <Slider label="Drying 干燥" value={s.dry} min={0.2} max={40} step={0.1} onChange={(v) => set({ dry: v })} format={(v) => `${v} µm/s`} />
      <Slider label="Runs 流挂" value={s.runs} min={0} max={5} step={0.05} onChange={(v) => set({ runs: v })} />
      <Choice
        label="Runs toward 流向"
        value={s.runDir}
        options={[{ value: "tip", label: "Tip 尖端" }, { value: "base", label: "Base 基部" }]}
        onChange={(v) => set({ runDir: v })}
      />

      <Slider label="Paint shown 显示量" value={s.amount} min={0} max={1} step={0.01} onChange={(v) => set({ amount: v })} format={pct} />
      <Slider label="Relief 厚涂起伏" value={s.relief} min={0} max={4} step={0.05} onChange={(v) => set({ relief: v })} />
      <Slider label="Wet roughness 湿时粗糙" value={s.wetGloss} min={0} max={1} step={0.01} onChange={(v) => set({ wetGloss: v })} />
      <Slider label="Dry roughness 干后粗糙" value={s.dryRough} min={0} max={1} step={0.01} onChange={(v) => set({ dryRough: v })} />
      <Choice
        label="Different copies 不同画面"
        value={String(s.tiles) as "4" | "8"}
        options={[{ value: "4", label: "16" }, { value: "8", label: "64" }]}
        onChange={(v) => set({ tiles: v === "4" ? 4 : 8 })}
      />
      <p className="hint">Paint shows on Natural 自然 materials only.</p>
    </>
  );
}

export default function PaintPanel() {
  const reset = usePlant((st) => st.reset);
  const resetPaint = usePaint((p) => p.reset);
  return (
    <aside className="panel">
      <ModeTabs />
      <div className="panel-head">
        <h1>Painted Plant</h1>
        <button type="button" className="ghost" onClick={resetPaint}>Reset paint 重置颜料</button>
        <button type="button" className="ghost" onClick={reset}>Reset plant 重置植物</button>
      </div>
      <Section num="P" en="Paint" zh="颜料" open>
        <PaintControls />
      </Section>
      <Section num="00" en="Plant Type" zh="植物种类" open>
        <PlantTypeCard />
      </Section>
      {PART_SECTIONS.map((sec, i) => (
        <PartSection key={sec.part} num={String(i + 1).padStart(2, "0")} {...sec} />
      ))}
      <Section num="07" en="Architecture" zh="整体结构">
        <ArchitectureControls />
      </Section>
    </aside>
  );
}
