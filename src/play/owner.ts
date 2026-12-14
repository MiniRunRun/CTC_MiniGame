/** The owner works on a local copy of the site; the website is for players. `?player` in the local address shows it as they see it. */
export const OWNER = import.meta.env.DEV && !new URLSearchParams(window.location.search).has("player");
