/** The owner works on a local copy of the site; the website is for players. `?player` in the local address shows it as they see it.
 *  A local build can be the owner's too (owner, 2026-12-15: presets must work in the built copy on localhost):
 *  `VITE_OWNER=1 npm run build`. The deployed site is built without it. */
export const OWNER = (import.meta.env.DEV || import.meta.env.VITE_OWNER === "1") && !new URLSearchParams(window.location.search).has("player");
