// focus.js — a focus session timer that feeds the heartbeat and keeps a streak.
// Time is tracked by absolute timestamps so it stays accurate under tab
// throttling, and the running session resumes if the tab is reopened.

import { $, pad2 } from "./util.js";
import { store } from "./store.js";
import { toast } from "./toast.js";
import { setPulseRunning } from "./pulse.js";

const RUN_KEY = "pulse:focus-run";

let timeEl, metaEl, ringEl, toggleBtn, resetBtn, focusEl;
let state = "idle"; // idle | running | paused
let totalMs = 25 * 60000;
let remainingMs = totalMs;
let endsAt = 0;
let ticker = 0;
let myToken = null; // identifies this tab's session so it credits exactly once

const newToken = () =>
  (crypto.randomUUID && crypto.randomUUID()) || "t" + Date.now() + Math.random().toString(36).slice(2);

const todayStr = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function yesterdayStr(base = new Date()) {
  const d = new Date(base);
  d.setDate(d.getDate() - 1);
  return todayStr(d);
}

function runRead() {
  try {
    return JSON.parse(localStorage.getItem(RUN_KEY) || "null");
  } catch {
    return null;
  }
}
function runWrite(v) {
  try {
    v ? localStorage.setItem(RUN_KEY, JSON.stringify(v)) : localStorage.removeItem(RUN_KEY);
  } catch {}
}

/** Roll the "today" bucket over at midnight without losing the streak. */
function freshFocus() {
  const f = store.focus;
  const today = todayStr();
  if (f.date !== today) {
    store.setFocus({ date: today, todaySeconds: 0 });
  }
  return store.focus;
}

function setIcon(btn, id, label) {
  btn.querySelector("use").setAttribute("href", `#i-${id}`);
  btn.setAttribute("aria-label", label);
  btn.title = label;
}

function renderIdleMeta() {
  const f = store.focus;
  const mins = Math.round((f.todaySeconds || 0) / 60);
  // A streak only counts if the last session was today or yesterday; otherwise
  // it is already broken and should not be shown as if it were alive.
  const alive = f.lastFocusDate === todayStr() || f.lastFocusDate === yesterdayStr();
  const streak = alive ? f.streak || 0 : 0;
  const parts = [];
  parts.push(mins > 0 ? `${mins}m today` : "Focus session");
  if (streak > 0) parts.push(`${streak} day streak`);
  metaEl.textContent = parts.join(" · ");
}

function render() {
  const shown = state === "idle" ? totalMs : remainingMs;
  const s = Math.max(0, Math.round(shown / 1000));
  timeEl.textContent = `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  const progress = totalMs > 0 ? (1 - remainingMs / totalMs) * 100 : 0;
  ringEl.style.setProperty("--p", state === "idle" ? 0 : Math.min(100, Math.max(0, progress)));

  focusEl.classList.toggle("is-running", state === "running");
  resetBtn.hidden = state === "idle";

  if (state === "running") {
    setIcon(toggleBtn, "pause", "Pause focus session");
    metaEl.textContent = "Stay with it";
  } else if (state === "paused") {
    setIcon(toggleBtn, "play", "Resume focus session");
    metaEl.textContent = "Paused";
  } else {
    setIcon(toggleBtn, "play", "Start focus session");
    renderIdleMeta();
  }
}

function tick() {
  if (state !== "running") return;
  remainingMs = endsAt - Date.now();
  if (remainingMs <= 0) {
    remainingMs = 0;
    complete();
    return;
  }
  render();
}

function loop(on) {
  clearInterval(ticker);
  if (on) ticker = setInterval(tick, 250);
}

function start() {
  totalMs = (store.settings.focusMinutes || 25) * 60000;
  remainingMs = totalMs;
  endsAt = Date.now() + remainingMs;
  state = "running";
  myToken = newToken();
  runWrite({ endsAt, totalMs, startedAt: Date.now(), id: myToken });
  setPulseRunning(true);
  loop(true);
  render();
}

function resume() {
  endsAt = Date.now() + remainingMs;
  state = "running";
  if (!myToken) myToken = newToken();
  runWrite({ endsAt, totalMs, startedAt: Date.now(), id: myToken });
  setPulseRunning(true);
  loop(true);
  render();
}

function pause() {
  remainingMs = endsAt - Date.now();
  state = "paused";
  runWrite(null);
  setPulseRunning(false);
  loop(false);
  render();
}

function reset() {
  state = "idle";
  totalMs = (store.settings.focusMinutes || 25) * 60000;
  remainingMs = totalMs;
  runWrite(null);
  setPulseRunning(false);
  loop(false);
  render();
}

function creditSession(durationMs, when = new Date()) {
  const f = freshFocus();
  const day = todayStr(when);
  let streak = f.streak || 0;
  if (f.lastFocusDate === day) {
    /* already counted that day */
  } else if (f.lastFocusDate === yesterdayStr(when)) {
    streak += 1;
  } else {
    streak = 1;
  }
  // Only add minutes to today's bucket if the session actually ended today.
  const addSecs = day === todayStr() ? Math.round(durationMs / 1000) : 0;
  store.setFocus({
    todaySeconds: (f.todaySeconds || 0) + addSecs,
    date: f.date,
    streak,
    lastFocusDate: day,
    totalSessions: (f.totalSessions || 0) + 1,
  });
}

function complete() {
  loop(false);
  state = "idle";
  setPulseRunning(false);
  // Claim the session before crediting so a second open tab cannot double-count.
  const run = runRead();
  const mine = !!run && run.id === myToken;
  runWrite(null);
  myToken = null;
  remainingMs = totalMs;
  if (mine) {
    creditSession(totalMs);
    chime();
    render();
    toast(`Focus complete · ${store.focus.streak} day streak`, { iconId: "check" });
  } else {
    render();
  }
}

function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ac = new Ctx();
    const now = ac.currentTime;
    [0, 0.16].forEach((offset, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = i === 0 ? 587.33 : 880; // D5 → A5
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.06, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.5);
      osc.connect(gain).connect(ac.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.55);
    });
    setTimeout(() => ac.close(), 1200);
  } catch {}
}

function onToggle() {
  if (state === "running") pause();
  else if (state === "paused") resume();
  else start();
}

export function toggleFocus() {
  onToggle();
}

export function resetFocus() {
  reset();
}

export function initFocus() {
  focusEl = $("#focus");
  timeEl = $("#focus-time");
  metaEl = $("#focus-meta");
  ringEl = $("#focus-ring");
  toggleBtn = $("#focus-toggle");
  resetBtn = $("#focus-reset");

  toggleBtn.addEventListener("click", onToggle);
  resetBtn.addEventListener("click", reset);
  store.on("focus", () => {
    if (state === "idle") renderIdleMeta();
  });
  // Reflect a changed session length in the idle display right away.
  store.on("settings", () => {
    if (state === "idle") {
      totalMs = (store.settings.focusMinutes || 25) * 60000;
      remainingMs = totalMs;
      render();
    }
  });

  freshFocus();
  totalMs = (store.settings.focusMinutes || 25) * 60000;
  remainingMs = totalMs;

  // Resume or settle a session that was running when the tab closed.
  const run = runRead();
  if (run && run.endsAt) {
    totalMs = run.totalMs || totalMs;
    if (run.endsAt > Date.now()) {
      remainingMs = run.endsAt - Date.now();
      endsAt = run.endsAt;
      state = "running";
      myToken = run.id || newToken(); // adopt the existing session id
      setPulseRunning(true);
      loop(true);
    } else {
      // It finished while we were away. Claim it, then credit once, bucketed by
      // the real end time (not the reopen time).
      const stamp = new Date(run.endsAt);
      runWrite(null);
      creditSession(run.totalMs || totalMs, stamp);
      remainingMs = totalMs;
    }
  }

  render();
}
