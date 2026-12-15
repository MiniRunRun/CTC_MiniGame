// The arrows (owner, 2026-12-14: "all arrows to the SVG I gave you"): one hand-drawn shape each way, in place of ◀ and ▶.
// A mask in the button's own ink (play.css, .pl-arr), so it is printed into the white like the words beside it. The light round
// it is on the outer one: a mask would cut it away.
export const Arrow = ({ to }: { to: "left" | "right" }) => <i className="pl-arr-lit" aria-hidden><i className={`pl-arr ${to}`} /></i>;
