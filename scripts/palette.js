// palette.js — a Ctrl/Cmd-K command palette: every action, accent, engine, and
// saved link in one fuzzy-searchable list. Keyboard-first.

import { $, h, icon, isMac, syncInert } from "./util.js";
import { store, ACCENTS, ENGINES } from "./store.js";
import { openSettings } from "./settings.js";
import { openLinkEditor } from "./links.js";
import { toggleFocus, resetFocus } from "./focus.js";
import { refreshWeather, requestPreciseWeather } from "./weather.js";

let scrim, panel, input, list;
let visible = [];
let selected = 0;
let open = false;
let prevFocus = null;

function buildCommands() {
  const s = store.settings;
  const cmds = [];

  cmds.push(
    { section: "Actions", title: "Open settings", sub: "Theme, accent, name, widgets", iconId: "gear-six", keywords: "preferences config options", run: openSettings },
    { section: "Actions", title: "Add a quick link", sub: "Save a new speed-dial tile", iconId: "plus", keywords: "bookmark new tile", run: openLinkEditor },
    { section: "Actions", title: "Start / pause focus", sub: `${s.focusMinutes} minute session`, iconId: "play", keywords: "timer pomodoro work", run: toggleFocus },
    { section: "Actions", title: "Reset focus timer", sub: "Back to a full session", iconId: "arrow-clockwise", keywords: "stop clear", run: resetFocus },
    { section: "Actions", title: "Refresh weather", sub: "Pull the latest conditions", iconId: "cloud", keywords: "forecast temperature", run: refreshWeather },
    { section: "Actions", title: "Use precise location", sub: "Ask for GPS for exact weather", iconId: "map-pin", keywords: "gps geolocation", run: requestPreciseWeather },
  );

  for (const t of ["auto", "dark", "light"]) {
    cmds.push({
      section: "Appearance",
      title: `Theme: ${t[0].toUpperCase()}${t.slice(1)}`,
      sub: s.theme === t ? "Active" : "",
      iconId: t === "light" ? "sun" : t === "dark" ? "moon" : "circle-half",
      keywords: "dark light mode appearance",
      run: () => store.setSettings({ theme: t }),
    });
  }
  for (const [id, a] of Object.entries(ACCENTS)) {
    cmds.push({
      section: "Appearance",
      title: `Accent: ${a.name}`,
      sub: s.accent === id ? "Active" : "",
      iconId: "drop",
      keywords: "color accent theme",
      run: () => store.setSettings({ accent: id }),
    });
  }
  for (const [id, e] of Object.entries(ENGINES)) {
    cmds.push({
      section: "Search engine",
      title: e.name,
      sub: s.engine === id ? "Default" : "",
      iconId: "magnifying-glass",
      keywords: "search engine " + e.name,
      run: () => store.setSettings({ engine: id }),
    });
  }
  for (const l of store.links) {
    cmds.push({
      section: "Open link",
      title: l.label || l.url,
      sub: l.url,
      iconId: "globe",
      keywords: "open go " + l.url,
      run: () => (window.location.href = l.url),
    });
  }
  return cmds;
}

function score(item, q) {
  if (!q) return 1;
  const hay = (item.title + " " + (item.keywords || "")).toLowerCase();
  const idx = hay.indexOf(q);
  if (idx === 0) return 1000;
  if (item.title.toLowerCase().indexOf(q) >= 0) return 800 - item.title.toLowerCase().indexOf(q);
  if (idx > 0) return 600 - idx;
  // subsequence
  let ti = 0;
  for (const ch of q) {
    ti = hay.indexOf(ch, ti);
    if (ti < 0) return -1;
    ti++;
  }
  return 150;
}

function render() {
  const q = input.value.trim().toLowerCase();
  const all = buildCommands();
  const matched = all
    .map((c) => ({ c, sc: score(c, q) }))
    .filter((x) => x.sc >= 0);
  if (q) matched.sort((a, b) => b.sc - a.sc);

  list.replaceChildren();
  visible = [];

  if (!matched.length) {
    input.removeAttribute("aria-activedescendant");
    list.append(h("li", { class: "palette-empty" }, "No matching commands."));
    return;
  }

  const order = ["Actions", "Appearance", "Search engine", "Open link"];
  const groups = q
    ? [["", matched.map((x) => x.c)]] // when searching, show a single ranked list
    : order.map((sec) => [sec, matched.filter((x) => x.c.section === sec).map((x) => x.c)]);

  for (const [sec, items] of groups) {
    if (!items.length) continue;
    if (sec) list.append(h("li", { class: "palette-section" }, sec));
    for (const c of items) {
      const idx = visible.length;
      const li = h(
        "li",
        {
          class: "palette-item",
          role: "option",
          id: `palette-opt-${idx}`,
          "aria-selected": "false",
          onMousemove: () => setSelected(idx),
          onClick: () => execute(idx),
        },
        [
          h("span", { class: "p-icon" }, [icon(c.iconId)]),
          h("span", { class: "p-text" }, [
            h("span", { class: "p-title" }, c.title),
            c.sub && h("span", { class: "p-sub" }, c.sub),
          ]),
        ],
      );
      li.__cmd = c;
      visible.push(li);
      list.append(li);
    }
  }
  setSelected(0);
}

function setSelected(i) {
  if (!visible.length) return;
  selected = (i + visible.length) % visible.length;
  visible.forEach((el, idx) => el.setAttribute("aria-selected", idx === selected ? "true" : "false"));
  visible[selected].scrollIntoView({ block: "nearest" });
  input?.setAttribute("aria-activedescendant", visible[selected].id);
}

function execute(i) {
  const el = visible[i];
  if (!el) return;
  const cmd = el.__cmd;
  closePalette();
  // Defer so the overlay is gone before navigation/dialogs.
  if (cmd) setTimeout(cmd, 0);
}

function openPalette() {
  if (open) return;
  open = true;
  prevFocus = document.activeElement;
  scrim = h("div", { class: "scrim" });
  panel = h("div", { class: "palette", role: "dialog", "aria-modal": "true", "aria-label": "Command palette" }, [
    h("div", { class: "palette-head" }, [
      icon("magnifying-glass"),
      (input = h("input", { class: "palette-input", type: "text", placeholder: "Type a command, accent, or link…", spellcheck: "false", role: "combobox", "aria-expanded": "true", "aria-autocomplete": "list", "aria-label": "Command", "aria-controls": "palette-list" })),
    ]),
    (list = h("ul", { class: "palette-list", id: "palette-list", role: "listbox" })),
    h("div", { class: "palette-foot" }, [
      h("span", { class: "hintset" }, [h("span", { class: "kbd" }, "↑"), h("span", { class: "kbd" }, "↓"), "navigate"]),
      h("span", { class: "hintset" }, [h("span", { class: "kbd" }, "↵"), "run"]),
      h("span", { class: "hintset" }, [h("span", { class: "kbd" }, "esc"), "close"]),
    ]),
  ]);
  scrim.addEventListener("click", closePalette);
  document.body.append(scrim, panel);
  input.addEventListener("input", render);
  input.addEventListener("keydown", onKey);
  render();
  input.focus();
  syncInert();
}

function closePalette() {
  if (!open) return;
  open = false;
  scrim?.remove();
  panel?.remove();
  scrim = panel = input = list = null;
  visible = [];
  syncInert();
  // Restore focus before any deferred command (execute) runs.
  prevFocus?.focus?.();
  prevFocus = null;
}

function onKey(e) {
  if (e.key === "ArrowDown") {
    e.preventDefault();
    setSelected(selected + 1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    setSelected(selected - 1);
  } else if (e.key === "Enter") {
    e.preventDefault();
    execute(selected);
  } else if (e.key === "Escape") {
    e.preventDefault();
    closePalette();
  }
}

export function togglePalette() {
  open ? closePalette() : openPalette();
}

export function isPaletteOpen() {
  return open;
}

export function initPalette() {
  $("#open-palette")?.addEventListener("click", openPalette);
}
