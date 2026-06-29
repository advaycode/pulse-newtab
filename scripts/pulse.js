// pulse.js — the page's heartbeat.
// A single-lead ECG trace that scrolls in real time and fires one beat on every
// whole second, so the spike crosses the right edge exactly as the clock ticks.
// A running focus session raises the amplitude and fills under the curve.

import { $, reducedMotion, cssVar } from "./util.js";

let canvas, ctx, wrap;
let W = 0, H = 0, dpr = 1;
let raf = 0;
let energy = 1; // current amplitude multiplier
let targetEnergy = 1; // eased toward
let running = false;

const BEAT_SEC = 1; // one beat per second, locked to the wall clock
const BEATS_VISIBLE = 4.6;

// Periodic gaussian (wraps across the [0,1) beat so the trace is seamless).
function bump(t, center, width, amp) {
  let d = Math.abs(t - center);
  d = Math.min(d, 1 - d);
  return amp * Math.exp(-(d * d) / (2 * width * width));
}

// One ECG cycle, R-spike anchored at phase 0 → lands on each whole second.
function ecg(t) {
  return (
    bump(t, 0.0, 0.012, 1.0) +   // R
    bump(t, 0.97, 0.008, -0.16) + // Q
    bump(t, 0.045, 0.013, -0.3) + // S
    bump(t, 0.3, 0.045, 0.34) +   // T
    bump(t, 0.74, 0.03, 0.14)     // P
  );
}

function resize() {
  const rect = wrap.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(1, Math.round(rect.width));
  H = Math.max(1, Math.round(rect.height));
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Re-arm a one-shot listener so a move to a different-density monitor
  // (which fires no resize event) still triggers a crisp re-render.
  window
    .matchMedia(`(resolution: ${dpr}dppx)`)
    .addEventListener?.("change", resize, { once: true });
  if (reducedMotion()) drawStatic();
}

function trace(nowSec) {
  const center = H * 0.5;
  const amp = H * 0.3 * energy;
  const speed = W / (BEAT_SEC * BEATS_VISIBLE);
  const step = 2;

  ctx.clearRect(0, 0, W, H);

  const points = [];
  for (let x = 0; x <= W; x += step) {
    const tAbs = nowSec - (W - x) / speed;
    let frac = tAbs % BEAT_SEC;
    if (frac < 0) frac += BEAT_SEC;
    const y = center - ecg(frac / BEAT_SEC) * amp;
    points.push([x, y]);
  }

  const accent = cssVar("--accent") || "#ff6b61";
  const bright = cssVar("--accent-bright") || "#ff8579";

  // Under-curve fill while focusing.
  if (energy > 1.04) {
    ctx.beginPath();
    ctx.moveTo(0, center);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(W, center);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, 0, W, 0);
    fill.addColorStop(0, hexToRgba(accent, 0));
    fill.addColorStop(1, hexToRgba(accent, 0.12));
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // The trace itself, fading in from the left.
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, "rgba(255,107,97,0)");
  grad.addColorStop(0.18, hexToRgba(accent, 0.35));
  grad.addColorStop(1, accent);
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();

  // Leading cursor dot at "now".
  const last = points[points.length - 1];
  if (last) {
    ctx.beginPath();
    ctx.arc(last[0], last[1], 3, 0, Math.PI * 2);
    ctx.fillStyle = bright;
    ctx.shadowColor = bright;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawStatic() {
  // Reduced motion: one calm, centered cycle, no animation.
  energy = running ? 1.25 : 1;
  trace(0.5); // 0.5 keeps the R spike mid-canvas
}

function frame() {
  targetEnergy = running ? 1.28 : 1;
  energy += (targetEnergy - energy) * 0.08;
  trace(Date.now() / 1000);
  raf = requestAnimationFrame(frame);
}

function start() {
  if (raf || reducedMotion()) return;
  raf = requestAnimationFrame(frame);
}
function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
}

/** Called by the focus widget so the heartbeat reacts to a running session. */
export function setPulseRunning(on) {
  running = on;
  if (reducedMotion()) drawStatic();
}

export function initPulse() {
  wrap = $(".pulse-wrap");
  canvas = $("#pulse");
  if (!canvas) return;
  ctx = canvas.getContext("2d");

  resize();
  new ResizeObserver(resize).observe(wrap);

  if (reducedMotion()) {
    drawStatic();
  } else {
    start();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });
  // Re-evaluate if the user toggles reduced motion live.
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", () => {
    stop();
    if (reducedMotion()) drawStatic();
    else start();
  });
}

function hexToRgba(hex, a) {
  const m = hex.replace("#", "");
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const n = parseInt(v, 16);
  if (Number.isNaN(n)) return `rgba(255,107,97,${a})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
