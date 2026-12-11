// Gallery 画廊 (owner, 2026-12-11: Construct → Garden → Gallery): the pictures saved from the garden, newest first,
// to look at, download or delete. Saved with "Save to Gallery" in Care or Observe.
import { useState } from "react";
import { useGallery, type Shot } from "../garden/gallery";
import { usePlay } from "./playStore";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
function download(s: Shot) {
  const a = document.createElement("a");
  a.href = s.url;
  a.download = `garden-day-${s.day}.jpg`;
  a.click();
}

export function Gallery() {
  const shots = useGallery((s) => s.shots);
  const remove = useGallery((s) => s.remove);
  const [big, setBig] = useState<Shot | null>(null);
  return (
    <div className="pl-screen gallery">
      <header className="pl-gallery-head"><h1>Gallery</h1><span>{shots.length} {shots.length === 1 ? "picture" : "pictures"}</span></header>
      {shots.length === 0 ? (
        <p className="pl-gallery-empty">Nothing saved yet. In the garden, Save to Gallery keeps the view as it is, in Care or after a round.</p>
      ) : (
        <ul className="pl-gallery-grid">
          {shots.map((s) => (
            <li key={s.id}>
              <button type="button" className="pl-gallery-pic" onClick={() => setBig(s)}><img src={s.url} alt={`Garden on day ${s.day}`} /></button>
              <div className="pl-gallery-meta">
                <span>Day {s.day} · {s.plants} plants · {when(s.at)}</span>
                <span>
                  <button type="button" onClick={() => download(s)}>Download</button>
                  <button type="button" onClick={() => remove(s.id)}>Delete</button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {big && (
        <button type="button" className="pl-gallery-big" onClick={() => setBig(null)} aria-label="Close">
          <img src={big.url} alt={`Garden on day ${big.day}`} />
        </button>
      )}
      <button type="button" className="pl-pill back" onClick={() => usePlay.getState().go("garden")}>← Garden</button>
    </div>
  );
}
