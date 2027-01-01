// What a visitor keeps in this browser: calls and their results, and a top ten. Storage can be full, blocked or edited by hand,
// so reading falls back and writing never throws.
import { useMemo, useSyncExternalStore } from "react";

const text = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const parse = (json) => {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

export const load = (key, fallback) => parse(text(key)) ?? fallback;

// Did it work?
export const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const unsaved = new Map(); // what the browser wouldn't take, as text: good until the page is closed
const shown = new Set(); // whoever shows something saved, to be told when it changes here; for other tabs there's an event
const watch = (tell) => {
  shown.add(tell);
  addEventListener("storage", tell);
  return () => {
    shown.delete(tell);
    removeEventListener("storage", tell);
  };
};

// Something saved, always as it is now, whichever part of the page or other tab changed it: [value, change, lost].
// value: what `read` makes of it, undefined until the page is ready, as the server can't know it.
// change(f): f gets the value of this moment, so two tabs don't undo each other's changes.
// lost: the browser won't keep it.
export function useSaved(key, read) {
  const now = () => unsaved.get(key) ?? text(key);
  const saved = useSyncExternalStore(watch, now, () => undefined);
  const value = useMemo(() => (saved === undefined ? undefined : read(parse(saved))), [saved, read]);
  const change = (f) => {
    const next = f(read(parse(now())));
    if (save(key, next)) unsaved.delete(key);
    else unsaved.set(key, JSON.stringify(next));
    shown.forEach((tell) => tell());
  };
  return [value, change, unsaved.has(key)];
}
