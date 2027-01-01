// Text the way a search compares it, by its letters and digits alone: "KRÜ" and "kru" are the same, and "geng" finds Gen.G.
export const plain = (text) =>
  (text ?? "")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
