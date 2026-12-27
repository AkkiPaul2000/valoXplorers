// "What if you leave one out?" The match page's factors with some of them switched off.
import { logit, sigmoid } from "./model.js";

// factors: prediction.factors in order, each with the points (swing) it moved team 1's chance from where the
// one before left it, starting at 50%. off: keys to leave out. Returns every factor with the chance before
// (from) and after (to) it, and the chance at the end.
//
// Points don't add up once one is gone, log-odds do: a rating edge is worth fewer points on top of a big lead. What stays
// rough is the map step, whose exact maths isn't re-run.
export function walk(factors, off = []) {
  let chance = 0.5; // with every factor on…
  let kept = 0; // …and in log-odds, without the ones switched off
  const steps = factors.map((f) => {
    const [before, from] = [logit(chance), sigmoid(kept)];
    chance = Math.min(1, Math.max(0, chance + f.swing)); // a decided score is 100%, give or take a rounding error
    if (!off.includes(f.key)) kept += logit(chance) - before;
    return { ...f, from, to: sigmoid(kept) };
  });
  return { steps, p: sigmoid(kept) };
}
