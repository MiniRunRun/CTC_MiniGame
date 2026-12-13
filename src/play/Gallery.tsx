// Gallery (owner, 2026-12-13): every picture saved in the garden, on no background. Filter (all, starred, by flower),
// click pictures to pick them, then export: one as a PNG, several as a ZIP. Nothing picked = everything shown.
import { useEffect, useMemo, useState } from "react";
import { useGallery, type Shot } from "./galleryStore";
import { hazeTexture } from "./haze";
import { useLook } from "./look";
import { usePlay } from "./playStore";
import { zip } from "./zip";

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`; };
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
async function exportShots(shots: Shot[]) {
  if (shots.length === 1) return download(shots[0].blob, `phytopia-${stamp(shots[0].at)}.png`);
  const files = shots.map((s, i) => ({ name: `phytopia-${stamp(s.at)}-${pad(i + 1)}.png`, blob: s.blob }));
  download(await zip(files), `phytopia-${shots.length}-pictures.zip`);
}

function Tile({ shot, on, onPick }: { shot: Shot; on: boolean; onPick: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(shot.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [shot.blob]);
  return (
    <div className={on ? "pl-shot on" : "pl-shot"}>
      <button type="button" className="pic" aria-pressed={on} aria-label={`Picture of ${shot.flowers.join(", ") || "the garden"}, ${stamp(shot.at)}`} onClick={onPick}>{url && <img src={url} alt="" />}</button>
      <button type="button" className="star" aria-pressed={shot.star} title={shot.star ? "Remove star" : "Star"} onClick={() => void useGallery.getState().star(shot.id)}>{shot.star ? "★" : "☆"}</button>
    </div>
  );
}

export function Gallery() {
  const shots = useGallery((s) => s.shots);
  const [failed, setFailed] = useState(false);
  useEffect(() => { useGallery.getState().load().catch(() => setFailed(true)); }, []);
  const [filter, setFilter] = useState<{ star?: boolean; flower?: string }>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const haze = useLook() === "haze";
  const back = useMemo(() => {
    if (!haze) return undefined;
    const t = hazeTexture("garden"), url = (t.image as HTMLCanvasElement).toDataURL();
    t.dispose();
    return { backgroundImage: `url(${url})` };
  }, [haze]);
  const flowers = useMemo(() => [...new Set((shots ?? []).flatMap((s) => s.flowers))].sort(), [shots]);
  const shown = (shots ?? []).filter((s) => (!filter.star || s.star) && (!filter.flower || s.flowers.includes(filter.flower)));
  // only what is in sight counts as picked, so nothing hidden by a filter is exported or deleted
  const chosen = shown.filter((s) => picked.includes(s.id)), out = chosen.length ? chosen : shown;
  const show = (f: typeof filter) => { setFilter(f); setAsking(false); };
  const pick = (id: string) => { setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]); setAsking(false); };
  return (
    <div className="pl-screen gallery" style={back}>
      <header className="pl-gal-top">
        <nav className="pl-look" aria-label="Filter">
          <button type="button" className={!filter.star && !filter.flower ? "on" : ""} onClick={() => show({})}>All</button>
          <button type="button" className={filter.star ? "on" : ""} onClick={() => show({ star: true })}>Starred</button>
          {flowers.map((f) => <button key={f} type="button" className={filter.flower === f ? "on" : ""} onClick={() => show({ flower: f })}>{f}</button>)}
        </nav>
        <button type="button" className="pl-pill" onClick={() => usePlay.getState().go("garden")}>← Garden</button>
      </header>
      <div className="pl-gal-grid">
        {shown.map((s) => <Tile key={s.id} shot={s} on={picked.includes(s.id)} onPick={() => pick(s.id)} />)}
      </div>
      {!shown.length && <p className="pl-gal-none">{failed ? "This browser doesn't let the page keep pictures" : !shots ? "" : shots.length ? "No pictures here" : "No pictures yet. Grow your garden, then press Save image"}</p>}
      {shown.length > 0 && (
        <div className="pl-grow">
          <span className="pl-grow-note">{chosen.length ? `${chosen.length} picked` : `${shown.length} picture${shown.length > 1 ? "s" : ""}`}</span>
          {chosen.length > 0 && <button type="button" onClick={() => { setPicked([]); setAsking(false); }}>Clear</button>}
          {chosen.length > 0 && <button type="button" onClick={() => {
            if (!asking) return setAsking(true);
            void useGallery.getState().remove(chosen.map((s) => s.id));
            setPicked([]);
            setAsking(false);
          }}>{asking ? `Delete ${chosen.length} for good?` : "Delete"}</button>}
          <button type="button" className="pl-grow-go" title={out.length > 1 ? "As one ZIP file of PNGs" : "As a PNG"} onClick={() => void exportShots(out)}>{chosen.length ? "Export" : "Export all"}</button>
        </div>
      )}
    </div>
  );
}
