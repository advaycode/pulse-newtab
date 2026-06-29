// clock.js — the centerpiece: live time, a time-of-day greeting, and the date.

import { $, pad2 } from "./util.js";
import { store } from "./store.js";

let clockEl, greetEl, dateEl;
let prev = {};

const dateFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

function greetingFor(hour, name) {
  let base;
  if (hour >= 5 && hour < 12) base = "Good morning";
  else if (hour >= 12 && hour < 17) base = "Good afternoon";
  else if (hour >= 17 && hour < 22) base = "Good evening";
  else base = "Good night";
  return name ? { base, name } : { base, name: null };
}

function buildClock(d, s) {
  const frag = document.createDocumentFragment();
  let h = d.getHours();
  let meridiem = "";
  if (!s.clock24) {
    meridiem = h >= 12 ? "pm" : "am";
    h = h % 12 || 12;
  }
  const hh = document.createElement("span");
  hh.textContent = s.clock24 ? pad2(h) : String(h);
  const sep = document.createElement("span");
  sep.className = "sep";
  sep.textContent = ":";
  const mm = document.createElement("span");
  mm.textContent = pad2(d.getMinutes());
  frag.append(hh, sep, mm);

  if (s.showSeconds) {
    const secs = document.createElement("span");
    secs.className = "secs";
    secs.textContent = ":" + pad2(d.getSeconds());
    frag.append(secs);
  }
  if (meridiem) {
    const mer = document.createElement("span");
    mer.className = "meridiem";
    mer.textContent = meridiem;
    frag.append(mer);
  }
  return frag;
}

function tick() {
  const s = store.settings;
  const d = new Date();

  // Time — rebuild only the parts that change.
  const stamp = `${d.getHours()}:${d.getMinutes()}:${s.showSeconds ? d.getSeconds() : "x"}:${s.clock24}`;
  if (stamp !== prev.stamp) {
    prev.stamp = stamp;
    clockEl.replaceChildren(buildClock(d, s));
    const readable = d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
      hour12: !s.clock24,
    });
    clockEl.setAttribute("aria-label", readable);
  }

  // Greeting — changes a few times a day.
  const g = greetingFor(d.getHours(), s.name.trim());
  const gKey = `${g.base}|${g.name || ""}`;
  if (gKey !== prev.gKey) {
    prev.gKey = gKey;
    greetEl.replaceChildren(
      document.createTextNode(g.base + (g.name ? ", " : ".")),
    );
    if (g.name) {
      const span = document.createElement("span");
      span.className = "name";
      span.textContent = g.name;
      greetEl.append(span, document.createTextNode("."));
    }
  }

  // Date — changes once a day.
  const dateStr = dateFmt.format(d);
  if (dateStr !== prev.dateStr) {
    prev.dateStr = dateStr;
    dateEl.textContent = dateStr;
  }
}

export function initClock() {
  clockEl = $("#clock");
  greetEl = $("#greeting");
  dateEl = $("#date");

  store.on("settings", () => {
    prev = {}; // force a full re-render when format settings change
    tick();
  });

  tick();
  // Align the first interval to the next whole second, then run every second.
  const delay = 1000 - (Date.now() % 1000);
  setTimeout(() => {
    tick();
    setInterval(tick, 1000);
  }, delay);

  // Catch up instantly when returning to the tab.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
}
