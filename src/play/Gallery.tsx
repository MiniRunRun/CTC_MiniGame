// Gallery (owner, 2026-12-13): every picture saved in the garden, on no background. Filter (all, starred, by flower),
// A picture keeps its garden with it: Open garden goes back to it. The garden that stands then is kept here too, if it
// wasn't yet, so nothing is lost.
// Two pages: Gardens (these pictures) and Plants (PlantGallery.tsx). In Gardens: click pictures to pick them, then export: one as a PNG, several as a ZIP. Nothing picked = everything shown.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useGallery, type Shot } from "./galleryStore";
import { PlantGallery } from "./PlantGallery";
import { HazeBackdrop } from "./haze";
import { useWait } from "./hold";
import { useLook } from "./look";
import { usePlay } from "./playStore";
import { useGarden } from "../garden/gardenStore";
import { gardenMark, hasGarden, openGarden, packGarden, standing, startGardenSave } from "./gardenSave";
import { forgetRun } from "./GrowRun";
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
const pictured = (s: Shot): s is Shot & { blob: Blob } => !!s.blob;
/** Goes back to a picture's garden, which has gone on growing since (garden/away.ts). */
async function visit(shot: Shot) {
  if (!shot.garden) return;
  startGardenSave(); // the last garden, if it wasn't loaded on this visit yet
  const now = packGarden(), mark = gardenMark(now), { from, left } = standing();
  await useGallery.getState().load();
  if (from === shot.id) return usePlay.getState().go("garden"); // it is the one that stands
  if (from && useGallery.getState().shots?.some((s) => s.id === from)) await useGallery.getState().update(from, { garden: JSON.stringify(now), left });
  else if (hasGarden() && !useGallery.getState().shots?.some((s) => s.garden && gardenMark(JSON.parse(s.garden)) === mark)) {
    const g = useGarden.getState(), flowers = [...new Set(g.plants.map((p) => g.kindMeta[p.kind]?.name).filter((n): n is string => !!n))];
    await useGallery.getState().add({ w: 0, h: 0, flowers, garden: JSON.stringify(now), left });
  }
  forgetRun();
  openGarden(shot.garden, shot.id, shot.left ?? shot.at);
  usePlay.getState().go("garden");
}
async function exportShots(all: Shot[]) {
  const shots = all.filter(pictured);
  if (!shots.length) return;
  if (shots.length === 1) return download(shots[0].blob, `phytopia-${stamp(shots[0].at)}.png`);
  const files = shots.map((s, i) => ({ name: `phytopia-${stamp(s.at)}-${pad(i + 1)}.png`, blob: s.blob }));
  download(await zip(files), `phytopia-${shots.length}-pictures.zip`);
}

function Tile({ shot, on, onPick, onFail }: { shot: Shot; on: boolean; onPick: () => void; onFail: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => { if (!shot.blob) return; const u = URL.createObjectURL(shot.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [shot.blob]);
  return (
    <div className={on ? "pl-shot on" : "pl-shot"} style={{ "--ratio": shot.w && shot.h ? Math.min(2.2, Math.max(0.7, shot.w / shot.h)) : 1.2 } as CSSProperties}>
      <button type="button" className="pic" aria-pressed={on} aria-label={`Picture of ${shot.flowers.join(", ") || "the garden"}, ${stamp(shot.at)}`} onClick={onPick}>{shot.blob ? url && <img src={url} alt="" /> : <span>{`Garden of ${new Date(shot.at).toLocaleDateString("en", { day: "numeric", month: "long" })}, ${pad(new Date(shot.at).getHours())}:${pad(new Date(shot.at).getMinutes())}`}</span>}</button>
      {shot.garden && <button type="button" className="pl-pill open" title="Back to this garden. It has gone on growing since" onClick={() => void visit(shot).catch(onFail)}>Open garden</button>}
      <button type="button" className="star" aria-pressed={shot.star} title={shot.star ? "Remove star" : "Star"} onClick={() => void useGallery.getState().star(shot.id)}>{shot.star ? "★" : "☆"}</button>
    </div>
  );
}

export function Gallery() {
  const shots = useGallery((s) => s.shots);
  const [failed, setFailed] = useState(false);
  useEffect(() => { useGallery.getState().load().catch(() => setFailed(true)); }, []);
  useWait(!shots && !failed);
  const [filter, setFilter] = useState<{ star?: boolean; flower?: string }>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [plants, setPlants] = useState(false); // which page
  const [asking, setAsking] = useState(false);
  const haze = useLook() === "haze";
  const flowers = useMemo(() => [...new Set((shots ?? []).flatMap((s) => s.flowers))].sort(), [shots]);
  const shown = (shots ?? []).filter((s) => (!filter.star || s.star) && (!filter.flower || s.flowers.includes(filter.flower)));
  // only what is in sight counts as picked, so nothing hidden by a filter is exported or deleted
  const chosen = shown.filter((s) => picked.includes(s.id)), out = chosen.length ? chosen : shown;
  const show = (f: typeof filter) => { setFilter(f); setAsking(false); };
  const pick = (id: string) => { setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]); setAsking(false); };
  return (
    <div className="pl-screen gallery">
      {haze && <HazeBackdrop kind="garden" />}
      <header className="pl-gal-top">
        <nav className="pl-look pl-gal-page" aria-label="Page">
          <button type="button" className={plants ? "" : "on"} aria-pressed={!plants} onClick={() => setPlants(false)}>Gardens</button>
          <button type="button" className={plants ? "on" : ""} aria-pressed={plants} onClick={() => setPlants(true)}>Plants</button>
        </nav>
        {!plants && <nav className="pl-look" aria-label="Filter">
          <button type="button" className={!filter.star && !filter.flower ? "on" : ""} onClick={() => show({})}>All</button>
          <button type="button" className={filter.star ? "on" : ""} onClick={() => show({ star: true })}>Starred</button>
          {flowers.map((f) => <button key={f} type="button" className={filter.flower === f ? "on" : ""} onClick={() => show({ flower: f })}>{f}</button>)}
        </nav>}
        <button type="button" className="pl-pill" onClick={() => usePlay.getState().go("garden")}>← Garden</button>
      </header>
      {plants ? <PlantGallery /> : <><div className="pl-gal-grid">
        {shown.map((s) => <Tile key={s.id} shot={s} on={picked.includes(s.id)} onPick={() => pick(s.id)} onFail={() => setNote("This garden couldn't be opened")} />)}
      </div>
      {!shown.length && <p className="pl-gal-none">{failed ? "This browser doesn't let the page keep pictures" : !shots ? "" : shots.length ? "No pictures here" : "No pictures yet. Grow your garden, then press Save"}</p>}
      {shown.length > 0 && (
        <div className="pl-grow">
          <span className="pl-grow-note">{note || (chosen.length ? `${chosen.length} picked` : `${shown.length} picture${shown.length > 1 ? "s" : ""}`)}</span>
          {chosen.length > 0 && <button type="button" onClick={() => { setPicked([]); setAsking(false); }}>Clear</button>}
          {chosen.length > 0 && <button type="button" onClick={() => {
            if (!asking) return setAsking(true);
            void useGallery.getState().remove(chosen.map((s) => s.id));
            setPicked([]);
            setAsking(false);
          }}>{asking ? `Delete ${chosen.length} for good?` : "Delete"}</button>}
          <button type="button" className="pl-grow-go" title={out.length > 1 ? "As one ZIP file of PNGs" : "As a PNG"} onClick={() => void exportShots(out)}>{chosen.length ? "Export" : "Export all"}</button>
        </div>
      )}</>}
    </div>
  );
}
