// Leaf look → Photo 照片贴图 (scene/leafPhoto.ts): upload a real leaf photo, place its base / tip marks on it, see the
// straightened color + normal maps, and optionally upload ready-made normal / height maps or an underside photo.
import { useEffect, useRef, useState } from "react";
import { Choice, Slider, pct } from "./controls";
import { guessMarks, leafMaps, mapPreview, onLeafMaps, shrinkPhoto } from "../scene/leafPhoto";
import type { LeafLookSpec, LeafPhotoSpec } from "../plant/spec";

const PAD = 220;

function newPhoto(src: string): LeafPhotoSpec {
  return { src, base: [0.5, 0.9], tip: [0.5, 0.1], cut: 0.15, darkVeins: false, normalSrc: "", heightSrc: "" };
}

function FileButton({ label, onFile, accept = "image/*" }: { label: string; onFile: (f: File) => void; accept?: string }) {
  return (
    <label className="ghost file-button">
      {label}
      <input type="file" accept={accept} hidden onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) onFile(f);
        e.target.value = "";
      }} />
    </label>
  );
}

/** The photo with its two marks: drag the nearer mark (orange = base 叶柄, blue = tip 叶尖). */
function MarkPad({ p, set }: { p: LeafPhotoSpec; set: (patch: Partial<LeafPhotoSpec>) => void }) {
  const [size, setSize] = useState<[number, number]>([PAD, PAD]);
  const [drag, setDrag] = useState<{ which: "base" | "tip"; at: [number, number] } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const s = PAD / Math.max(img.width, img.height);
      setSize([img.width * s, img.height * s]);
    };
    img.src = p.src;
  }, [p.src]);
  const base = drag?.which === "base" ? drag.at : p.base;
  const tip = drag?.which === "tip" ? drag.at : p.tip;
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const [w, h] = size;
  return (
    <div
      ref={ref}
      className="mark-pad"
      style={{ width: w, height: h, backgroundImage: `url(${p.src})` }}
      onPointerDown={(e) => {
        const at = pos(e);
        const d = (m: [number, number]) => Math.hypot((m[0] - at[0]) * w, (m[1] - at[1]) * h);
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        setDrag({ which: d(p.base) <= d(p.tip) ? "base" : "tip", at });
      }}
      onPointerMove={(e) => drag && setDrag({ ...drag, at: pos(e) })}
      onPointerUp={() => {
        if (drag) set({ [drag.which]: drag.at });
        setDrag(null);
      }}
    >
      <svg width={w} height={h}>
        <line x1={base[0] * w} y1={base[1] * h} x2={tip[0] * w} y2={tip[1] * h} stroke="#fff" strokeDasharray="4 3" />
        <circle cx={base[0] * w} cy={base[1] * h} r={6} fill="#ff9a1f" stroke="#000" />
        <circle cx={tip[0] * w} cy={tip[1] * h} r={6} fill="#4aa8ff" stroke="#000" />
      </svg>
    </div>
  );
}

/** The straightened maps (color + normal) once computed. */
function MapThumbs({ p, onOutline }: { p: LeafPhotoSpec; onOutline?: (profile: number[]) => void }) {
  const maps = leafMaps(p);
  const [prev, setPrev] = useState(() => (maps.ready ? mapPreview(maps) : null));
  useEffect(() => {
    setPrev(maps.ready ? mapPreview(maps) : null);
    const off = onLeafMaps((m) => m === maps && setPrev(mapPreview(m)));
    return () => { off(); };
  }, [maps]);
  if (!prev) return <p className="hint">Making maps 生成贴图中…</p>;
  return (
    <>
      <div className="map-thumbs">
        <figure><img src={prev.albedo} alt="" /><figcaption>Color 颜色 + UV</figcaption></figure>
        <figure><img src={prev.normal} alt="" /><figcaption>Normal 法线</figcaption></figure>
      </div>
      {onOutline && maps.outline.length > 0 && (
        <div className="presets">
          <button type="button" className="ghost" onClick={() => onOutline(maps.outline)}>Use photo outline 用照片轮廓 → Form</button>
        </div>
      )}
    </>
  );
}

function PhotoBlock({ title, p, set, clear, onOutline, extras }: {
  title: string;
  p: LeafPhotoSpec | null | undefined;
  set: (next: LeafPhotoSpec) => void;
  clear: () => void;
  onOutline?: (profile: number[]) => void;
  extras: boolean; // offer uploaded normal / height maps
}) {
  const upload = async (f: File) => {
    const src = await shrinkPhoto(f);
    const fresh = newPhoto(src);
    const marks = await guessMarks(src, fresh.cut);
    set(marks ? { ...fresh, ...marks } : fresh);
  };
  const patch = (q: Partial<LeafPhotoSpec>) => p && set({ ...p, ...q });
  return (
    <div className="photo-block">
      <div className="presets">
        <span className="ctl-label">{title}</span>
        <FileButton label={p?.src ? "Replace 更换" : "Upload 上传"} onFile={upload} />
        {p?.src && <button type="button" className="ghost" onClick={clear}>Remove 移除</button>}
      </div>
      {p?.src && (
        <>
          <MarkPad p={p} set={patch} />
          <p className="hint">Drag the marks: <b style={{ color: "#ff9a1f" }}>●</b> base 叶柄, <b style={{ color: "#4aa8ff" }}>●</b> tip 叶尖.</p>
          <div className="presets">
            <button type="button" className="ghost" onClick={async () => { const m = await guessMarks(p.src, p.cut); if (m) patch(m); }}>Auto marks 自动标记</button>
            <button type="button" className="ghost" onClick={() => patch({ base: p.tip, tip: p.base })}>Swap 交换 ↕</button>
          </div>
          <Slider label="Background Cut 去背景" value={p.cut} min={0.04} max={0.5} step={0.01} format={pct} onChange={(cut) => patch({ cut })} />
          <Choice
            label="Veins 叶脉颜色"
            value={p.darkVeins ? "dark" : "light"}
            onChange={(v) => patch({ darkVeins: v === "dark" })}
            options={[
              { value: "light", label: "Lighter 浅" },
              { value: "dark", label: "Darker 深" },
            ]}
          />
          {extras && (
            <div className="presets">
              <span className="ctl-label">Own maps 自带贴图</span>
              <FileButton label={p.normalSrc ? "Normal ✓" : "Normal map"} onFile={async (f) => patch({ normalSrc: await shrinkPhoto(f, 512, "image/png") })} />
              <FileButton label={p.heightSrc ? "Height ✓" : "Height map"} onFile={async (f) => patch({ heightSrc: await shrinkPhoto(f, 512, "image/png") })} />
              {(p.normalSrc || p.heightSrc) && <button type="button" className="ghost" onClick={() => patch({ normalSrc: "", heightSrc: "" })}>Clear 清除</button>}
            </div>
          )}
          <MapThumbs p={p} onOutline={onOutline} />
        </>
      )}
    </div>
  );
}

export default function LeafPhotoControls({ l, set, onOutline }: {
  l: LeafLookSpec;
  set: (patch: Partial<LeafLookSpec>) => void;
  onOutline?: (profile: number[]) => void;
}) {
  return (
    <div className="subgroup">
      <span className="ctl-label">Photo 照片贴图 (real leaf → UV / normal / height maps)</span>
      <PhotoBlock title="Front 正面" p={l.photo} set={(photo) => set({ photo })} clear={() => set({ photo: null, backPhoto: null })} onOutline={onOutline} extras />
      {l.photo?.src && (
        <>
          <Slider label="Relief 凹凸 (normal)" value={l.relief ?? 1} min={-2} max={2} step={0.05} onChange={(relief) => set({ relief })} />
          <Slider label="Displacement 置换" value={l.displace ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(displace) => set({ displace })} />
          <PhotoBlock title="Back 背面 (optional)" p={l.backPhoto} set={(backPhoto) => set({ backPhoto })} clear={() => set({ backPhoto: null })} extras={false} />
        </>
      )}
      {!l.photo?.src && <p className="hint">Best: a flat leaf on a plain light background, even light, no shadow. The base and tip are guessed; drag to fix.</p>}
    </div>
  );
}
