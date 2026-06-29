// main.js — bootstrap. Wires global shortcuts and starts every widget.

import { $, $$, isMac } from "./util.js";
import { store } from "./store.js";
import { initClock } from "./clock.js";
import { initPulse } from "./pulse.js";
import { initSearch, focusSearch } from "./search.js";
import { initLinks } from "./links.js";
import { initWeather } from "./weather.js";
import { initFocus } from "./focus.js";
import { initPalette, togglePalette } from "./palette.js";
import { initSettings } from "./settings.js";

/* ---- Daily signal ----------------------------------------- */
const SIGNALS = [
  ["The best way to predict the future is to invent it.", "Alan Kay"],
  ["Make it work, make it right, make it fast.", "Kent Beck"],
  ["Simplicity is the soul of efficiency.", "Austin Freeman"],
  ["Programs must be written for people to read.", "Harold Abelson"],
  ["First, solve the problem. Then, write the code.", "John Johnson"],
  ["The details are not the details. They make the design.", "Charles Eames"],
  ["Talk is cheap. Show me the code.", "Linus Torvalds"],
  ["Good software, like wine, takes time.", "Joel Spolsky"],
  ["Any sufficiently advanced technology is indistinguishable from magic.", "Arthur C. Clarke"],
  ["Stay hungry, stay foolish.", "Whole Earth Catalog"],
  ["The function of good software is to make the complex appear simple.", "Grady Booch"],
  ["What you do every day matters more than what you do once in a while.", "Gretchen Rubin"],
];

function dayIndex() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const day = Math.floor((now - start) / 86400000);
  return day % SIGNALS.length;
}

function renderSignal() {
  const el = $("#signal");
  if (!el) return;
  if (!store.settings.showSignal) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const [text, who] = SIGNALS[dayIndex()];
  el.replaceChildren(text + " ");
  const dot = document.createElement("span");
  dot.className = "dot-sep";
  dot.textContent = "·";
  const span = document.createElement("span");
  span.className = "who";
  span.textContent = " " + who;
  el.append(dot, span);
}

/* ---- Global keyboard layer -------------------------------- */
function isTyping(e) {
  const t = e.target;
  return (
    t &&
    (t.tagName === "INPUT" ||
      t.tagName === "TEXTAREA" ||
      t.tagName === "SELECT" ||
      t.isContentEditable)
  );
}

function anyOverlayOpen() {
  return !!document.querySelector(".palette, .drawer, .dialog");
}

function onGlobalKey(e) {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && (e.key === "k" || e.key === "K")) {
    e.preventDefault();
    togglePalette();
    return;
  }
  if (e.key === "/" && !mod && !e.altKey && !isTyping(e) && !anyOverlayOpen()) {
    e.preventDefault();
    focusSearch();
  }
}

/* ---- Boot ------------------------------------------------- */
function setShortcutLabels() {
  const label = isMac() ? "⌘" : "Ctrl";
  $$(".cmd-key").forEach((el) => (el.textContent = label));
}

function boot() {
  setShortcutLabels();

  initSettings(); // applies theme + accent first
  initClock();
  initPulse();
  initSearch();
  initLinks();
  initWeather();
  initFocus();
  initPalette();

  renderSignal();
  store.on("settings", renderSignal);

  document.addEventListener("keydown", onGlobalKey);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
