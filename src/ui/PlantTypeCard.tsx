// 00 Plant Type 植物种类 (plant/taxonomy.ts): preset buttons for the 10 classes, and a live card that says which
// class the current plant is closest to, and its needs — the two closest classes blended by similarity, then
// adjusted by the plant's own traits.
import { useMemo, useState } from "react";
import { usePlant } from "../state/store";
import { shapesOf } from "../plant/spec";
import { CLASSES, classify, needsOf, type Range3 } from "../plant/taxonomy";
import { exportPresets, usePresets } from "../state/presets";
import { useLab } from "../lab/labStore";
import { randomizeLevel } from "../plant/randomize";

const pctOf = (x: number) => `${Math.round(x * 100)}%`;

/** 0–100 track: the min–max band, the optimum as a tick. */
export function RangeBar({ label, r, color }: { label: string; r: Range3; color: string }) {
  return (
    <div className="need">
      <span className="need-label">{label}</span>
      <div className="need-track">
        <div className="need-band" style={{ left: `${r[0]}%`, width: `${r[2] - r[0]}%`, background: color }} />
        <div className="need-opt" style={{ left: `${r[1]}%` }} />
      </div>
      <span className="need-value">{r[0]} / {r[1]} / {r[2]}</span>
    </div>
  );
}

export function LevelBar({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div className="need">
      <span className="need-label">{label}</span>
      <div className="need-track">
        <div className="need-band" style={{ left: 0, width: `${v}%`, background: color }} />
      </div>
      <span className="need-value">{v}</span>
    </div>
  );
}

/** Dev only (vite.config.ts /__publish), owner 2026-12-09 "make it obvious": one button puts every saved preset on
 *  the player page (default flowers, Classification, presets) together with the Lab recipes, commits those files and
 *  pushes them, so the live site has them in a minute or two. It says what happened. */
function PublishButton({ list }: { list: { name: string; spec: unknown }[] }) {
  const recipes = useLab((st) => st.recipes);
  const [state, setState] = useState<{ busy?: boolean; msg?: string; ok?: boolean }>({});
  const publish = async () => {
    setState({ busy: true, msg: "Publishing… 发布中…" });
    try {
      const r = await fetch("/__publish", {
        method: "POST",
        body: JSON.stringify({ presets: list.map((p) => ({ name: p.name, spec: p.spec })), recipes }),
      });
      const j = (await r.json()) as { ok: boolean; live?: boolean; sha?: string; error?: string };
      if (!j.ok) setState({ ok: false, msg: `✗ Not published 未发布: ${j.error}` });
      else if (j.live) setState({ ok: true, msg: `✓ Already on the player page 已经是最新 (${list.length} flowers)` });
      else setState({ ok: true, msg: `✓ Published ${list.length} flowers 已发布 (${j.sha}). The live site updates in 1–2 min 线上 1–2 分钟后更新.` });
    } catch {
      setState({ ok: false, msg: "✗ Not published: the dev server didn't answer 本地服务器没有响应" });
    }
  };
  return (
    <div className="publish">
      <button type="button" className="publish-btn" disabled={state.busy || !list.length} onClick={publish}>
        ⬆ Publish all to the player page 全部发布到玩家页
      </button>
      <p className="hint">
        Your {list.length} presets become the player's default flowers and Classification, with your Lab recipes. 你的预设会成为玩家的默认花和分类。
      </p>
      {state.msg && <p className={state.ok ? "publish-msg ok" : "publish-msg"}>{state.msg}</p>}
    </div>
  );
}

/** My presets 我的预设: save the current plant by name; saved ones load here and are seeds in the Digital Garden. */
function SavedPresets() {
  const { list, save, remove } = usePresets();
  const [name, setName] = useState("");
  const saveNow = () => {
    const n = name.trim();
    if (!n) return;
    save(n, usePlant.getState().spec);
    setName("");
  };
  return (
    <div className="saved-presets">
      <span className="ctl-label">My presets 我的预设 (seeds in the Digital Garden 数字花园的种子)</span>
      <div className="save-row">
        <input type="text" placeholder="Name 名字" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveNow()} />
        <button type="button" className="ghost" onClick={saveNow} disabled={!name.trim()}>Save 保存</button>
      </div>
      {list.length > 0 && (
        <div className="presets">
          {list.map((p) => (
            <span key={p.id} className="saved-chip">
              <button type="button" className="ghost" onClick={() => usePlant.setState((st) => ({ spec: { ...p.spec, growth: st.spec.growth } }))}>{p.name}</button>
              <button type="button" className="ghost x" title="Delete 删除" onClick={() => remove(p.id)}>×</button>
            </span>
          ))}
          <button type="button" className="ghost" onClick={() => exportPresets(list)}>Export JSON 导出</button>
        </div>
      )}
      {import.meta.env.DEV && <PublishButton list={list} />}
    </div>
  );
}

export default function PlantTypeCard() {
  const spec = usePlant((s) => s.spec);
  const matches = useMemo(() => classify(shapesOf(spec)), [spec.parts, spec.architecture]); // eslint-disable-line react-hooks/exhaustive-deps
  const needs = useMemo(() => needsOf(spec, matches), [spec, matches]);
  const [a, b] = matches;
  return (
    <>
      <div className="presets">
        <span className="ctl-label">Preset 预设 (one per class 每类一个)</span>
        {CLASSES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={c.id === a.cls.id ? "ghost active" : "ghost"}
            title={`${c.en} · ${c.example}`}
            onClick={() => usePlant.setState((st) => ({ spec: { ...c.preset, growth: st.spec.growth } }))} // keep the growth day / timing
          >
            {c.zh}
          </button>
        ))}
      </div>

      <div className="presets">
        {/* Three strengths (owner, 2026-12-09): mild keeps the family, medium goes partway, wild changes everything */}
        <span className="ctl-label">🎲 Randomize 随机形态</span>
        <button type="button" className="ghost" title={`Same family (${a.cls.zh} ${a.cls.en}): numbers jittered, every choice kept. Colors and materials stay.`}
          onClick={() => usePlant.setState((st) => ({ spec: randomizeLevel(st.spec, "mild") }))}>Mild 保守</button>
        <button type="button" className="ghost" title="Any family, partway to wild: numbers in between, about a third of the choices change. Colors and materials stay."
          onClick={() => usePlant.setState((st) => ({ spec: randomizeLevel(st.spec, "medium") }))}>Medium 中等</button>
        <button type="button" className="ghost" title="Everything random from its whole range: shapes, Build, pose, drawn outlines, architecture, habit. Colors and materials stay."
          onClick={() => usePlant.setState((st) => ({ spec: randomizeLevel(st.spec, "wild") }))}>Wild 大胆</button>
      </div>
      <p className="hint">Mild 保守: a cactus stays a cactus · Medium 中等: partway · Wild 大胆: every setting random.</p>

      <SavedPresets />

      <div className="type-card">
        <div className="type-head">
          <strong>{a.cls.zh} {pctOf(a.score)}</strong> <span className="zh">{a.cls.en}</span>
          {b && <span className="type-second"> · 次接近：{b.cls.zh} {pctOf(b.score)}</span>}
        </div>
        <div className="type-blend">
          {needs.blend.map((x, i) => (
            <div key={x.cls.id} className={i ? "blend-b" : "blend-a"} style={{ flex: x.share }}>
              {x.cls.zh} {pctOf(x.share)}
            </div>
          ))}
        </div>
        <p className="hint">Needs = the two closest classes mixed by this share 需求按比例混合两类.</p>
        <RangeBar label="☀ 阳光 Sun" r={needs.sun} color="#e8b923" />
        <RangeBar label="💧 水分 Water" r={needs.water} color="#4a90d9" />
        <LevelBar label="🌬 抗风 Wind" v={needs.wind} color="#8fb9a8" />
        <p className="hint">Bars: min – max on 0–100, white tick = optimum 最适.</p>
        {needs.abilities.length > 0 && (
          <div className="chips">
            {needs.abilities.map((t) => <span key={t} className="chip">{t}</span>)}
          </div>
        )}
        {needs.adjustments.length > 0 && (
          <ul className="adjust">
            {needs.adjustments.map((x) => (
              <li key={x.text}>
                {x.text}
                {x.water !== 0 && <span> · 水 {x.water > 0 ? "+" : ""}{x.water}</span>}
                {x.wind !== 0 && <span> · 风 {x.wind > 0 ? "+" : ""}{x.wind}</span>}
              </li>
            ))}
          </ul>
        )}
        <details className="type-why">
          <summary>Why 判断依据 · all classes 全部相似度</summary>
          <ul className="adjust">
            {a.hits.map((h) => (
              <li key={h.label}>{h.score >= 0.99 ? "✓" : h.score > 0 ? "◐" : "✗"} {h.label}</li>
            ))}
          </ul>
          <ul className="adjust">
            {matches.map((m) => (
              <li key={m.cls.id}>
                <span className="sim-bar" style={{ width: `${m.score * 60}px` }} /> {m.cls.zh} {pctOf(m.score)}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </>
  );
}
