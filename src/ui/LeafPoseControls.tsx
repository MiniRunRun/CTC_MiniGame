// Leaf pose 叶子姿态 controls (plant/leafPose.ts): one-click poses, then sliders. Missing pose = the plant
// family's own (auto). Used in the Garden's Leaves section and the Digital Garden's Advanced settings.
import { useMemo } from "react";
import { Slider } from "./controls";
import { shapesOf, type LeafSpec, type PlantSpec } from "../plant/spec";
import { classify, CLASS_BY_ID } from "../plant/taxonomy";
import { LEAF_POSE_FIELDS, LEAF_POSE_PRESETS, leafPoseOf, type LeafPose } from "../plant/leafPose";

export default function LeafPoseControls({ spec, setLeaves }: { spec: PlantSpec; setLeaves: (patch: Partial<LeafSpec>) => void }) {
  const classId = useMemo(() => classify(shapesOf(spec))[0].cls.id, [spec.parts, spec.architecture]); // eslint-disable-line react-hooks/exhaustive-deps
  const edited = spec.parts.leaves.shape.pose;
  const pose = leafPoseOf(edited, classId);
  const cls = CLASS_BY_ID[classId];
  const set = (patch: Partial<LeafPose>) => setLeaves({ pose: { ...pose, ...patch } });
  const same = (p: LeafPose) => !!edited && (Object.keys(p) as (keyof LeafPose)[]).every((k) => Math.abs(p[k] - edited[k]) < 1e-6);
  return (
    <details className="category">
      <summary>
        Pose 叶子姿态 <span className="zh">{edited ? "edited 已调整" : `auto · ${cls.zh}`}</span>
      </summary>
      <div className="category-body">
        <p className="hint">How each leaf bends: arch, curl, fold, twist, wavy edges; every leaf a little different. 叶子怎么弯：拱起、卷曲、对折、扭转、波浪边，每片都不一样。</p>
        <div className="presets">
          <button type="button" className={edited ? "ghost" : "ghost active"} onClick={() => setLeaves({ pose: undefined })}>
            Auto 自动 ({cls.zh})
          </button>
          {LEAF_POSE_PRESETS.map((p) => (
            <button key={p.id} type="button" className={same(p.pose) ? "ghost active" : "ghost"} onClick={() => setLeaves({ pose: p.pose })}>
              {p.label}
            </button>
          ))}
        </div>
        {LEAF_POSE_FIELDS.map((f) => (
          <Slider key={f.key} label={`${f.en} ${f.zh}`} value={pose[f.key]} min={f.min} max={f.max} step={f.step} format={(v) => v.toFixed(2)} onChange={(v) => set({ [f.key]: v })} />
        ))}
      </div>
    </details>
  );
}
