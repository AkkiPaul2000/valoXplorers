// "What if you don't trust the bookmakers?" The match page's factors with some of them switched off.
import { logit, sigmoid } from "./model.js";

// factors: prediction.factors in order, each with the points (swing) it moved team 1's chance from where the
// one before left it, starting at 50%. off: keys to leave out. Returns every factor with the chance before
// (from) and after (to) it, and the chance at the end.
//
// Points don't add up once one is gone, log-odds do: a rating edge is worth fewer points on top of a big lead.
// The bookmakers' price isn't added but pooled with everything before it, so that share is taken again. What
// stays rough is the map step, whose exact maths isn't re-run.
export function walk(factors, off = []) {
  let chance = 0.5; // with every factor on…
  let all = 0; // …the same in log-odds
  let kept = 0; // and without the ones switched off
  const steps = factors.map((f) => {
    const before = all;
    const from = sigmoid(kept);
    chance = Math.min(1, Math.max(0, chance + f.swing)); // a decided score is 100%, give or take a rounding error
    all = logit(chance);
    if (!off.includes(f.key)) kept = all + (kept - before) * (1 - (f.share ?? 0));
    return { ...f, from, to: sigmoid(kept) };
  });
  return { steps, p: sigmoid(kept) };
}
