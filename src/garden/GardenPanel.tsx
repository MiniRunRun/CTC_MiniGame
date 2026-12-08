// Digital Garden 数字花园 panel:
//   01 Seeds 种子        pick a preset (one per family, plus the owner's saved ones from the Garden 花园 tool)
//   02 Advanced 高级设置  tune the seed's shape; the family it falls into (and so its needs and life) updates live
//   03 Brush 画笔         sow / erase / look, brush size, seeds per dab
//   04 Environment 全局环境 sun / irrigation / wind for the whole garden → how long each family lives here
//   05 Time 时间          play / pause, speed, clear; the families growing in the garden and how they fare
import { useMemo, type ReactNode } from "react";
import { Choice, ColorPicker, Slider, pct } from "../ui/controls";
import ModeTabs from "../ui/ModeTabs";
import { LevelBar, RangeBar } from "../ui/PlantTypeCard";
import { usePresets } from "../state/presets";
import LeafPoseControls from "../ui/LeafPoseControls";
import { CLASSES, CLASS_BY_ID, classify, type ClassId } from "../plant/taxonomy";
import { CLASS_TIMING, cycleDays } from "../plant/growth";
import { shapesOf, type ArchitectureMode, type PartName, type PartsSpec, type PlantSpec } from "../plant/spec";
import { useShallow } from "zustand/react/shallow";
import { isAlive, kindInfo, MAX_PLANTS, useGarden, type BrushMode } from "./gardenStore";

function Section(props: { num: string; en: string; zh: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="section" open={props.open}>
      <summary>
        <span className="num">{props.num}</span> {props.en} <span className="zh">{props.zh}</span>
      </summary>
      <div className="section-body">{props.children}</div>
    </details>
  );
}

const pctOf = (x: number) => `${Math.round(x * 100)}%`;
const days = (d: number) => (d >= 365 ? `${(d / 365).toFixed(1)} 年` : `${Math.round(d)} 天`);

function Seeds() {
  const seedName = useGarden((s) => s.seedName);
  const setSeed = useGarden((s) => s.setSeed);
  const saved = usePresets((s) => s.list);
  return (
    <>
      <div className="presets">
        <span className="ctl-label">Family presets 科目预设</span>
        {CLASSES.map((c) => (
          <button key={c.id} type="button" className={seedName === c.zh ? "ghost active" : "ghost"} title={`${c.en} · ${c.example}`} onClick={() => setSeed(c.preset, c.zh)}>
            {c.zh}
          </button>
        ))}
      </div>
      {saved.length > 0 && (
        <div className="presets">
          <span className="ctl-label">My presets 我的预设</span>
          {saved.map((p) => (
            <button key={p.id} type="button" className={seedName === p.name ? "ghost active" : "ghost"} onClick={() => setSeed(p.spec, p.name)}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <SeedCard />
    </>
  );
}

/** Which family the seed is, what it needs, and how it will do in this garden. */
function SeedCard() {
  const seed = useGarden((s) => s.seed);
  const env = useGarden((s) => s.env);
  const matches = useMemo(() => classify(shapesOf(seed)), [seed]);
  const info = kindInfo(seed, env);
  const full = cycleDays(CLASS_TIMING[info.classId]);
  const [a, b] = matches;
  return (
    <div className="type-card">
      <div className="type-head">
        <strong>{a.cls.zh} {pctOf(a.score)}</strong> <span className="zh">{a.cls.en}</span>
        {b && <span className="type-second"> · 次接近：{b.cls.zh} {pctOf(b.score)}</span>}
      </div>
      <RangeBar label="☀ 阳光 Sun" r={info.needs.sun} color="#e8b923" />
      <RangeBar label="💧 水分 Water" r={info.needs.water} color="#4a90d9" />
      <LevelBar label="🌬 抗风 Wind" v={Math.round(info.needs.wind)} color="#8fb9a8" />
      <p className="hint">
        在这个花园里 In this garden: 寿命 life {pctOf(info.fit.life)} → {days(info.cycle)}（满分 {days(full)}）
        {info.fit.notes.length ? ` · ${info.fit.notes.join(" · ")}` : " · 很适合 thriving"}
      </p>
    </div>
  );
}

const ARCH: { value: ArchitectureMode; label: string }[] = [
  { value: "single", label: "单花" },
  { value: "branched", label: "分枝" },
  { value: "spike", label: "穗状" },
  { value: "cluster", label: "聚集" },
  { value: "tree", label: "树" },
  { value: "none", label: "无花" },
];

/** Shape sliders for the seed: the same fields the Flower Builder edits, the ones that matter most for a garden. */
function Advanced() {
  const seed = useGarden((s) => s.seed);
  const editSeed = useGarden((s) => s.editSeed);
  const shape = <P extends PartName>(part: P, patch: Partial<PartsSpec[P]["shape"]>) =>
    editSeed((s): PlantSpec => ({ ...s, parts: { ...s.parts, [part]: { ...s.parts[part], shape: { ...s.parts[part].shape, ...patch } } } }));
  const p = seed.parts;
  return (
    <>
      <p className="hint">Changes the seed in hand; already sown plants keep theirs. 只改手里的种子，已播的不变。</p>
      <Choice label="Structure 结构" value={seed.architecture.mode} options={ARCH} onChange={(mode) => editSeed((s) => ({ ...s, architecture: { ...s.architecture, mode } }))} />
      <Slider label="Height 高度" value={p.stem.shape.length} min={0.3} max={2} step={0.01} onChange={(length) => shape("stem", { length })} format={(v) => `${v.toFixed(2)} m`} />
      <Slider label="Stem 茎粗" value={p.stem.shape.thickness} min={0.005} max={0.05} step={0.001} onChange={(thickness) => shape("stem", { thickness })} />
      <Slider label="Branches 分枝" value={p.stem.shape.branches} min={1} max={6} step={1} onChange={(branches) => shape("stem", { branches })} />
      <Slider label="Flowers 花数" value={seed.architecture.flowers} min={3} max={30} step={1} onChange={(flowers) => editSeed((s) => ({ ...s, architecture: { ...s.architecture, flowers } }))} />
      <Choice
        label="Leaf 叶形"
        value={p.leaves.shape.shape === "drawn" ? "oval" : p.leaves.shape.shape}
        options={[
          { value: "heart", label: "心" },
          { value: "oval", label: "卵" },
          { value: "slender", label: "细" },
          { value: "serrated", label: "锯齿" },
          { value: "succulent", label: "肉质" },
          { value: "compound", label: "复叶" },
        ]}
        onChange={(v) => shape("leaves", { shape: v })}
      />
      <Slider label="Leaves 叶数" value={p.leaves.shape.count} min={0} max={60} step={1} onChange={(count) => shape("leaves", { count })} />
      <Slider label="Leaf size 叶长" value={p.leaves.shape.size} min={0.04} max={0.3} step={0.005} onChange={(size) => shape("leaves", { size })} />
      <ColorPicker label="Leaf color 叶色" value={p.leaves.shape.color} onChange={(color) => shape("leaves", { color })} />
      <LeafPoseControls spec={seed} setLeaves={(patch) => shape("leaves", patch)} />
      <Slider label="Petals 花瓣数" value={p.petals.shape.count} min={0} max={24} step={1} onChange={(count) => shape("petals", { count })} />
      <Slider label="Layers 层数" value={p.petals.shape.layers} min={1} max={5} step={1} onChange={(layers) => shape("petals", { layers })} />
      <Slider label="Petal size 花瓣长" value={p.petals.shape.size} min={0.05} max={0.4} step={0.005} onChange={(size) => shape("petals", { size })} />
      <ColorPicker label="Petal color 花色" value={p.petals.shape.color} onChange={(color) => shape("petals", { color })} />
      <Slider label="Center 花心" value={p.center.shape.size} min={0.02} max={0.25} step={0.005} onChange={(size) => shape("center", { size })} />
      <Slider label="Fruits 果数" value={p.fruit.shape.count} min={0} max={20} step={1} onChange={(count) => shape("fruit", { count })} />
      <Slider label="Fruit size 果长" value={p.fruit.shape.size} min={0.01} max={0.3} step={0.005} onChange={(size) => shape("fruit", { size })} />
    </>
  );
}

const MODES: { value: BrushMode; label: string }[] = [
  { value: "sow", label: "Sow 播种" },
  { value: "erase", label: "Erase 擦除" },
  { value: "look", label: "Look 视角" },
];

function BrushControls() {
  const brush = useGarden((s) => s.brush);
  const setBrush = useGarden((s) => s.setBrush);
  const count = useGarden((s) => s.plants.filter((p) => isAlive(s, p, s.day)).length);
  return (
    <>
      <Choice label="Brush 画笔" value={brush.mode} options={MODES} onChange={(mode) => setBrush({ mode })} />
      <Slider label="Size 范围" value={brush.radius} min={0.15} max={2} step={0.05} onChange={(radius) => setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <Slider label="Seeds 每笔种子" value={brush.density} min={1} max={10} step={1} onChange={(density) => setBrush({ density })} />
      <p className="hint">
        Left drag on the ground to {brush.mode === "erase" ? "erase" : "sow"}, right drag to turn, wheel to zoom. 左键在地面上拖动播种/擦除，右键旋转，滚轮缩放。
        Plants 植株 {count}{Number.isFinite(MAX_PLANTS) ? ` / ${MAX_PLANTS}` : ""}
      </p>
    </>
  );
}

function EnvironmentControls() {
  const env = useGarden((s) => s.env);
  const setEnv = useGarden((s) => s.setEnv);
  return (
    <>
      <Slider label="☀ Sun 阳光" value={env.sun} min={0} max={100} step={1} onChange={(sun) => setEnv({ sun })} />
      <Slider label="💧 Irrigation 灌溉" value={env.water} min={0} max={100} step={1} onChange={(water) => setEnv({ water })} />
      <Slider label="🌬 Wind 风" value={env.wind} min={0} max={100} step={1} onChange={(wind) => setEnv({ wind })} />
      <p className="hint">Each family has its own needs: the further the garden is from them, the shorter it lives. 每个科的需求不同，越不合适寿命越短，太差的开不了花。</p>
      <LightControls />
    </>
  );
}

/** Light 光影 of the garden view: Soft white daylight, or Cinema (the "stage 3" light, scene/SceneLights.tsx). */
function LightControls() {
  const light = useGarden((s) => s.light);
  const setLight = useGarden((s) => s.setLight);
  return (
    <>
      <Choice
        label="Light 光影"
        value={light.mode}
        onChange={(mode) => setLight({ mode })}
        options={[
          { value: "soft", label: "Soft 柔光" },
          { value: "cinema", label: "Cinema 电影光" },
        ]}
      />
      <Slider label="Environment 环境光" value={light.env} min={0} max={2} step={0.01} format={(v) => `${v.toFixed(2)}×`} onChange={(env) => setLight({ env })} />
      {light.mode === "cinema" && (
        <>
          <Slider label="Darkness 暗部" value={light.dark} min={0} max={1} step={0.01} format={pct} onChange={(dark) => setLight({ dark })} />
          <Slider label="Warm / cool 冷暖对比" value={light.warm} min={0} max={1} step={0.01} format={pct} onChange={(warm) => setLight({ warm })} />
          <p className="hint">Low warm sun from one side, cool fill from the other, no light from everywhere; Sun 阳光 still sets how strong the sun is. With only Natural / Pearl plants it also darkens crevices and adds vignette and grain.</p>
        </>
      )}
    </>
  );
}

/** The families growing in the garden, how many, and how long they live here. */
function Census() {
  const plants = useGarden(useShallow((s) => s.plants.filter((p) => isAlive(s, p, s.day))));
  const kinds = useGarden((s) => s.kinds);
  const env = useGarden((s) => s.env);
  const rows = useMemo(() => {
    const by = new Map<ClassId, { n: number; life: number; cycle: number; notes: string[] }>();
    for (const p of plants) {
      const k = kinds[p.kind];
      if (!k) continue;
      const i = kindInfo(k, env);
      const r = by.get(i.classId) ?? { n: 0, life: i.fit.life, cycle: i.cycle, notes: i.fit.notes };
      r.n++;
      by.set(i.classId, r);
    }
    return [...by.entries()];
  }, [plants, kinds, env]);
  if (!rows.length) return <p className="hint">Nothing sown yet. 还没有播种。</p>;
  return (
    <div className="census">
      {rows.map(([id, r]) => (
        <div key={id} className="census-row">
          <span>{CLASS_BY_ID[id].zh} × {r.n}</span>
          <span className={r.life < 0.5 ? "bad" : r.life < 0.85 ? "meh" : "good"}>
            寿命 {pctOf(r.life)} · {days(r.cycle)}
            {r.notes.length ? ` · ${r.notes.map((n) => n.split(" ")[0]).join("、")}` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Slider end: a year, or far enough to see every sown plant to its end (and a bit past today). */
function useTimelineEnd(): number {
  return useGarden((s) => {
    let end = Math.max(365, s.day * 1.25);
    for (const p of s.plants) {
      const k = s.kinds[p.kind];
      if (!k) continue;
      const t = kindInfo(k, s.env).timing;
      end = Math.max(end, p.sowDay + (p.cut ?? t.life) + t.decline);
    }
    return Math.ceil(end / 10) * 10;
  });
}

function TimeControls() {
  const day = useGarden((s) => Math.floor(s.day));
  const playing = useGarden((s) => s.playing);
  const speed = useGarden((s) => s.speed);
  const afterJump = useGarden((s) => s.afterJump);
  const end = useTimelineEnd();
  const { setPlaying, setSpeed, setDay, setAfterJump, clear } = useGarden.getState();
  // Dragging the day pauses the clock; letting go plays on from there if "After jump" says so.
  const release = () => useGarden.getState().afterJump === "play" && setPlaying(true);
  return (
    <>
      <span className="ctl-label">Play 播放时间</span>
      <div className="save-row">
        <button type="button" className="ghost" onClick={() => setPlaying(!playing)}>{playing ? "Pause 暂停" : "Play 播放"}</button>
        <span className="ctl-value">Day 第 {day} 天</span>
        <button type="button" className="ghost" onClick={clear}>Clear 清空</button>
      </div>
      <Slider label="Speed 天/秒" value={speed} min={1} max={100} step={1} onChange={setSpeed} format={(v) => `${v} d/s`} />
      <span className="ctl-label">Jump to a day 跳到某一天</span>
      <label className="ctl">
        <span className="ctl-label">Day 天</span>
        <input type="range" min={0} max={end} step={1} value={day} onChange={(e) => setDay(Number(e.target.value))} onPointerUp={release} onKeyUp={release} />
        <span className="ctl-value">{day} / {end}</span>
      </label>
      <Choice
        label="After jump 跳转后"
        value={afterJump}
        options={[
          { value: "stay", label: "Stay 停在这天" },
          { value: "play", label: "Play on 继续播放" },
        ]}
        onChange={setAfterJump}
      />
      <Census />
    </>
  );
}

export default function GardenPanel() {
  return (
    <aside className="panel">
      <ModeTabs />
      <div className="panel-head">
        <h1>Digital Garden 数字花园</h1>
      </div>
      <Section num="01" en="Seeds" zh="种子" open>
        <Seeds />
      </Section>
      <Section num="02" en="Advanced" zh="高级设置">
        <Advanced />
      </Section>
      <Section num="03" en="Brush" zh="画笔" open>
        <BrushControls />
      </Section>
      <Section num="04" en="Environment" zh="全局环境" open>
        <EnvironmentControls />
      </Section>
      <Section num="05" en="Time" zh="时间" open>
        <TimeControls />
      </Section>
    </aside>
  );
}
