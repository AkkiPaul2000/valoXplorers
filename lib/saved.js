// What a visitor keeps in this browser: Pick'em calls and their results. Storage can be full, blocked or edited by hand,
// so reading falls back and writing never throws.
export const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

export const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
