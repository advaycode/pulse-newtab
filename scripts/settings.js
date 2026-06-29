// settings.js — the preferences drawer. Also the single owner of theme + accent
// application: whenever settings change (here or from the palette), it repaints.

import { $, h, icon, debounce, syncInert } from "./util.js";
import { store, ACCENTS, ENGINES } from "./store.js";
import { toast } from "./toast.js";
import { resetFocus } from "./focus.js";

let drawer, scrim;
const REPO_URL = "https://github.com/advaycode/pulse-newtab";

function hexToRgba(hex, a) {
  const m = hex.replace("#", "");
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const n = parseInt(v, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function applyTheme(theme) {
  let resolved = theme;
  if (theme === "auto") {
    resolved = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  document.documentElement.dataset.theme = resolved;
}

function applyAccent(id) {
  const a = ACCENTS[id] || ACCENTS.coral;
  const vars = {
    "--accent": a.base,
    "--accent-bright": a.bright,
    "--accent-deep": a.deep,
    "--accent-ink": a.ink,
    "--accent-soft": hexToRgba(a.base, 0.14),
    "--accent-glow": hexToRgba(a.base, 0.26),
  };
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  store.saveAccentVars(vars);
}

/* ---- control builders ------------------------------------- */
function segment(options, current, onPick) {
  const btns = [];
  const group = h("div", { class: "segment", role: "group" });
  for (const o of options) {
    const b = h(
      "button",
      {
        type: "button",
        "aria-pressed": String(o.value === current),
        onClick: () => {
          btns.forEach((x) => x.setAttribute("aria-pressed", "false"));
          b.setAttribute("aria-pressed", "true");
          onPick(o.value);
        },
      },
      o.label,
    );
    btns.push(b);
    group.append(b);
  }
  return group;
}

function toggleRow(title, sub, value, onToggle) {
  const btn = h("button", {
    class: "toggle",
    type: "button",
    role: "switch",
    "aria-pressed": String(!!value),
    "aria-label": title,
    onClick: () => {
      const next = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(next));
      onToggle(next);
    },
  });
  return h("div", { class: "setting-row" }, [
    h("div", { class: "desc" }, [h("span", { class: "t" }, title), sub && h("span", { class: "s" }, sub)]),
    btn,
  ]);
}

function build() {
  const s = store.settings;

  const nameInput = h("input", {
    class: "field",
    type: "text",
    maxlength: "24",
    placeholder: "Your name",
    value: s.name,
    "aria-label": "Your name",
  });
  nameInput.addEventListener("input", debounce(() => store.setSettings({ name: nameInput.value }), 250));

  const swatchBtns = [];
  const accentSwatches = h("div", { class: "swatches", role: "group", "aria-label": "Accent color" });
  for (const [id, a] of Object.entries(ACCENTS)) {
    const btn = h("button", {
      class: "swatch",
      type: "button",
      "aria-pressed": String(s.accent === id),
      "aria-label": a.name,
      title: a.name,
      onClick: () => {
        swatchBtns.forEach((x) => x.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        store.setSettings({ accent: id });
      },
    }, [h("span", { style: { background: a.base } })]);
    swatchBtns.push(btn);
    accentSwatches.append(btn);
  }

  const engineSelect = h(
    "select",
    {
      class: "field",
      "aria-label": "Default search engine",
      style: { height: "40px", cursor: "pointer" },
      onChange: (e) => store.setSettings({ engine: e.target.value }),
    },
    Object.entries(ENGINES).map(([id, e]) =>
      h("option", { value: id, selected: id === s.engine }, e.name),
    ),
  );

  const resetBtn = h("button", { class: "btn btn-danger", type: "button" }, "Reset everything");
  let armed = false;
  resetBtn.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      resetBtn.textContent = "Tap again to confirm";
      setTimeout(() => {
        armed = false;
        resetBtn.textContent = "Reset everything";
      }, 3000);
      return;
    }
    store.resetAll();
    resetFocus(); // stop any running session so it can't re-credit after reset
    close();
    toast("Reset to defaults");
  });

  const body = h("div", { class: "drawer-body" }, [
    h("div", { class: "setting-group" }, [
      h("span", { class: "label" }, "Identity"),
      nameInput,
    ]),

    h("div", { class: "setting-group" }, [
      h("span", { class: "label" }, "Theme"),
      segment(
        [
          { value: "auto", label: "Auto" },
          { value: "dark", label: "Dark" },
          { value: "light", label: "Light" },
        ],
        s.theme,
        (v) => store.setSettings({ theme: v }),
      ),
      h("div", { class: "setting-row" }, [
        h("div", { class: "desc" }, [h("span", { class: "t" }, "Accent"), h("span", { class: "s" }, "Used across the whole page")]),
        accentSwatches,
      ]),
    ]),

    h("div", { class: "setting-group" }, [
      h("span", { class: "label" }, "Search"),
      h("div", { class: "setting-row" }, [
        h("div", { class: "desc" }, [h("span", { class: "t" }, "Default engine")]),
        engineSelect,
      ]),
    ]),

    h("div", { class: "setting-group" }, [
      h("span", { class: "label" }, "Clock & weather"),
      toggleRow("24-hour clock", "Show time as 14:30", s.clock24, (v) => store.setSettings({ clock24: v })),
      toggleRow("Show seconds", "Tick the seconds on the clock", s.showSeconds, (v) => store.setSettings({ showSeconds: v })),
      toggleRow("Show weather", "Live conditions in the top bar", s.showWeather, (v) => store.setSettings({ showWeather: v })),
      h("div", { class: "setting-row" }, [
        h("div", { class: "desc" }, [h("span", { class: "t" }, "Temperature units")]),
        segment(
          [
            { value: "c", label: "°C" },
            { value: "f", label: "°F" },
          ],
          s.units,
          (v) => store.setSettings({ units: v }),
        ),
      ]),
    ]),

    h("div", { class: "setting-group" }, [
      h("span", { class: "label" }, "Focus"),
      h("div", { class: "setting-row" }, [
        h("div", { class: "desc" }, [h("span", { class: "t" }, "Session length")]),
        segment(
          [15, 25, 45, 60].map((n) => ({ value: n, label: `${n}m` })),
          s.focusMinutes,
          (v) => store.setSettings({ focusMinutes: v }),
        ),
      ]),
      toggleRow("Show daily signal", "A short line at the foot of the page", s.showSignal, (v) => store.setSettings({ showSignal: v })),
    ]),
  ]);

  const foot = h("div", { class: "drawer-foot" }, [
    resetBtn,
    h("p", { class: "meta" }, [
      `${store.focus.totalSessions || 0} focus sessions logged · `,
      h("a", { href: REPO_URL, target: "_blank", rel: "noopener" }, "source"),
    ]),
  ]);

  drawer = h("aside", { class: "drawer", role: "dialog", "aria-modal": "true", "aria-label": "Settings" }, [
    h("div", { class: "drawer-head" }, [
      h("h2", {}, "Settings"),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Close settings", onClick: close }, [icon("x")]),
    ]),
    body,
    foot,
  ]);
}

let prevFocus = null;
function onKey(e) {
  if (e.key === "Escape") {
    e.stopPropagation();
    close();
  }
}

export function openSettings() {
  if (drawer) return;
  prevFocus = document.activeElement;
  scrim = h("div", { class: "scrim" });
  build();
  scrim.addEventListener("click", close);
  document.addEventListener("keydown", onKey, true);
  $("#overlays").append(scrim, drawer);
  drawer.querySelector("input, button, select")?.focus();
  syncInert();
}

function close() {
  document.removeEventListener("keydown", onKey, true);
  scrim?.remove();
  drawer?.remove();
  scrim = drawer = null;
  syncInert();
  prevFocus?.focus?.();
}

export function isSettingsOpen() {
  return !!drawer;
}

export function initSettings() {
  // Repaint theme + accent on every settings change (here or from the palette).
  // Drawer controls keep their own pressed-state locally, so no rebuild needed.
  store.on("settings", (s) => {
    applyTheme(s.theme);
    applyAccent(s.accent);
  });

  // Follow the OS when in auto mode.
  window.matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => {
    if (store.settings.theme === "auto") applyTheme("auto");
  });

  $("#open-settings")?.addEventListener("click", openSettings);
}
