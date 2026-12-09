// Learn-by-doing tip bubble (player site): shown once, where it is needed; "知道了" hides it for good (playStore.seen).
// The "?" button in the player site shows every tip again.
import { usePlay } from "./playStore";

export function Tip({ id, text }: { id: string; text: string }) {
  const seen = usePlay((s) => !!s.seen[id]);
  if (seen) return null;
  return (
    <div className="pl-tip" role="note">
      <span>{text}</span>
      <button type="button" onClick={() => usePlay.getState().seeTip(id)}>Got it</button>
    </div>
  );
}
