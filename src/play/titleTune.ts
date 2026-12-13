// The numbers of the second title (Title2.tsx, glowWord.ts), tuned on the owner's #motion page under Cover and saved to
// title.json (owner, 2026-12-13: "a hidden panel for the cover's settings, in Motion"). The title reads them as it draws,
// so the page's sliders show at once.
import { useSyncExternalStore } from "react";
import SAVED from "./title.json";

export type TitleTune = typeof SAVED;
export const TITLE_SAVED: TitleTune = SAVED;
let now: TitleTune = { ...SAVED };
const listeners = new Set<() => void>();
export const titleTune = () => now;
export function setTitleTune(t: TitleTune) { now = t; listeners.forEach((f) => f()); }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useTitleTune = () => useSyncExternalStore(subscribe, titleTune);
/** Plays the word's entrance again (the #motion page). */
export let entrance = 0;
export const replayEntrance = () => { entrance++; };
