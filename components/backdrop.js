"use client";
// The site's background: a CSS field of dots (.backdrop) in which this canvas swells some of them into a figure
// for the section you're in: two fronts colliding on Matches, a target on Pick'em, a bell curve on Model.
// Changing section morphs one figure into the next, dots grow under the pointer and a press sends out a ripple.
// With reduced motion the figure holds still.
import { useEffect, useRef } from "react";
import { useSection } from "./widgets";

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin } = Math;
const wave = (x) => 0.5 + 0.5 * sin(x);
const bump = (d, width) => exp(-((d / width) ** 2));
const inside = (edge) => min(1, max(0, edge * 9)); // 1 inside, 0 outside, soft in between

// How big a dot is (0–1) at u, v (−1…1, v up) after t seconds.
const FIGURES = {
  // A spinning galaxy.
  "/": (u, v, t) => inside(1 - hypot(u, v)) * wave(9 * hypot(u, v) - 3 * atan2(v, u) - 0.9 * t),
  // Two fronts pushing each other around.
  "/matches": (u, v, t) => {
    const front = 0.16 * sin(4 * v + 1.6 * t) + 0.09 * sin(11 * v - 2.3 * t);
    return inside(1 - hypot(u, v)) * max(bump(u - front, 0.1), 0.72 * wave(15 * abs(u - front) + 2.4 * t));
  },
  // A bracket: eight lines meet in pairs until one is left, with a pulse running to the final.
  "/events": (u, v, t) => {
    const round = floor((u + 1) * 2);
    if (round < 0 || round > 3 || abs(v) > 1) return 0;
    const slots = 8 >> round;
    const at = ((v + 1) / 2) * slots;
    const line = bump((at - floor(at) - 0.5) / slots, 0.032);
    const joint = round < 3 && (u + 1) * 2 - round > 0.86 && abs(((v + 1) / 4) * slots - floor(((v + 1) / 4) * slots) - 0.5) < 0.27 ? 0.9 : 0;
    return max(line, joint) * (0.5 + 0.5 * wave(3.4 * u - 1.9 * t));
  },
  // A target, closing in.
  "/pickem": (u, v, t) => inside(1 - hypot(u, v)) * wave(19 * hypot(u, v) + 1.8 * t),
  // Word getting round, in waves from the corner.
  "/news": (u, v, t) => (u > -1 && v > -1 ? inside(2 - hypot(u + 1, v + 1)) * wave(9 * hypot(u + 1, v + 1) - 2.1 * t) : 0),
  // A crest with its stripes running down.
  "/teams": (u, v, t) => {
    const half = 0.8 * (v > 0.05 ? 1 : max(0, 1 - ((0.05 - v) / 1.02) ** 2) ** 0.75);
    const edge = min(0.92 - v, half - abs(u));
    return edge > 0 ? inside(edge) * max(bump(edge, 0.09), 0.8 * wave(10 * (v + 0.6 * abs(u)) + 1.5 * t)) : 0;
  },
  // A six-axis radar with a sweep.
  "/players": (u, v, t) => {
    const r = hypot(u, v) * cos(((((atan2(v, u) + 2 * PI) % (PI / 3)) + PI / 3) % (PI / 3)) - PI / 6) * 1.12;
    const web = max(bump(r - 0.96, 0.045), 0.7 * bump(r - 0.64, 0.04), 0.7 * bump(r - 0.32, 0.04));
    const behind = (((atan2(v, u) + 0.8 * t) % (2 * PI)) + 2 * PI) % (2 * PI);
    return max(web, r < 0.96 ? 0.85 * exp(-1.5 * behind) : 0);
  },
  // A podium, breathing.
  "/rankings": (u, v, t) => {
    const step = floor(((u + 1) / 2) * 3);
    const top = [0.05, 0.62, -0.28][step] + 0.05 * sin(1.3 * t + 2 * step);
    return abs(u) < 1 && v > -0.95 ? inside(top - v) * (0.5 + 0.5 * bump(top - v, 0.4)) : 0;
  },
  // A bell curve whose mean wanders.
  "/model": (u, v, t) => {
    const height = -0.85 + 1.7 * bump(u - 0.16 * sin(0.6 * t), 0.44);
    return abs(u) < 1.05 && v > -0.95 ? inside(height - v) * (0.42 + 0.58 * bump(height - v, 0.3)) : 0;
  },
};
const figure = (section) => FIGURES[section] ?? FIGURES["/"];

export function DotField() {
  const ref = useRef(null);
  const section = useSection();
  const wanted = useRef(section);
  useEffect(() => {
    wanted.current = section;
  }, [section]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const style = getComputedStyle(canvas);
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: -999, y: -999 };
    let ripples = [];
    let [w, h, gap, frame] = [0, 0, 0, 0];
    let last = 0;
    let t = 0;
    let from = figure(wanted.current);
    let to = from;
    let k = 1; // 0 → 1 while one figure becomes the next
    let dirty = true; // something besides the figure needs a redraw

    const touch = () => {
      dirty = true;
    };
    const fit = () => {
      const dpr = min(1.5, devicePixelRatio); // sharp enough for round dots, and nearly half the pixels of a 2x canvas
      [w, h] = [innerWidth, innerHeight];
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gap = parseFloat(style.getPropertyValue("--gap")); // the CSS field's spacing, so figures sit on its dots
      dirty = true;
    };

    const draw = (now) => {
      frame = requestAnimationFrame(draw);
      const wait = still.matches ? 400 : 32; // 30 frames a second is plenty for a backdrop
      if (now - last < wait && !(still.matches && dirty)) return;

      // The figure sits by the page title, level with the content's right edge, and drifts off as you scroll.
      const R = min(205, max(118, w * 0.16));
      const cx = w / 2 + min(w / 2 - 16, 604) - R;
      const cy = 132 + R - scrollY * 0.45;
      if (cy + 1.12 * R < 0 && !dirty) return; // scrolled past, pointer at rest: nothing moves

      const dt = min(0.1, (now - last) / 1000);
      last = now;
      if (!still.matches) t += dt;
      const next = figure(wanted.current);
      if (next !== to) [from, to, k] = [to, next, 0];
      k = still.matches ? 1 : min(1, k + dt / 0.9);
      const blend = k * k * (3 - 2 * k);
      ripples = ripples.filter((r) => now - r.at < 1100);
      dirty = ripples.length > 0;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = style.color;
      ctx.beginPath();
      for (let y = gap / 2; y < h; y += gap) {
        for (let x = gap / 2; x < w; x += gap) {
          const u = (x - cx) / R;
          const v = (cy - y) / R;
          let size = 0;
          if (abs(u) < 1.12 && abs(v) < 1.12) size = (blend < 1 ? from(u, v, t) * (1 - blend) : 0) + to(u, v, t) * blend;
          const near = hypot(x - pointer.x, y - pointer.y);
          if (near < 150) size += 0.62 * (1 - near / 150) ** 2;
          for (const r of ripples) {
            const age = (now - r.at) / 1100;
            size += 0.6 * (1 - age) * bump(hypot(x - r.x, y - r.y) - age * 460, 34);
          }
          if (size < 0.12) continue; // the CSS field already shows a dot this small
          const radius = gap * 0.44 * min(1, size);
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, 2 * PI);
        }
      }
      ctx.fill();
    };

    const move = (e) => {
      if (e.pointerType !== "mouse" || still.matches) return;
      // Not as one destructuring: the production minifier turns that into [-999, -999] = …, and the build fails.
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      dirty = true;
    };
    const press = (e) => {
      if (!still.matches) ripples = [...ripples.slice(-3), { x: e.clientX, y: e.clientY, at: performance.now() }];
      dirty = true;
    };
    fit();
    frame = requestAnimationFrame(draw);
    addEventListener("resize", fit);
    addEventListener("scroll", touch, { passive: true });
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", press, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", fit);
      removeEventListener("scroll", touch);
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", press);
    };
  }, []);

  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
