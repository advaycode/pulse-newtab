// store.js — the local database.
// A tiny reactive layer over localStorage. Every widget reads from here and
// subscribes to the slices it cares about. Nothing else touches localStorage.

const NS = "pulse";
const KEYS = {
  settings: `${NS}:settings`,
  links: `${NS}:links`,
  focus: `${NS}:focus`,
  accentVars: `${NS}:accentVars`,
};

export const ACCENTS = {
  coral: { name: "Coral", base: "#ff6b61", bright: "#ff8579", deep: "#e0544b", ink: "#1a0f0e" },
  amber: { name: "Amber", base: "#f6a93b", bright: "#ffc061", deep: "#d98a1f", ink: "#241803" },
  teal: { name: "Teal", base: "#2fb7a8", bright: "#4fd6c6", deep: "#1f9183", ink: "#03201d" },
  sky: { name: "Sky", base: "#4d9fff", bright: "#74b6ff", deep: "#2f7fe0", ink: "#031323" },
  rose: { name: "Rose", base: "#f56eb3", bright: "#ff8ec9", deep: "#d8519a", ink: "#240615" },
};

export const ENGINES = {
  google: { name: "Google", glyph: "G", url: "https://www.google.com/search?q=" },
  ddg: { name: "DuckDuckGo", glyph: "D", url: "https://duckduckgo.com/?q=" },
  bing: { name: "Bing", glyph: "B", url: "https://www.bing.com/search?q=" },
  brave: { name: "Brave", glyph: "Br", url: "https://search.brave.com/search?q=" },
  youtube: { name: "YouTube", glyph: "Yt", url: "https://www.youtube.com/results?search_query=" },
  kagi: { name: "Kagi", glyph: "K", url: "https://kagi.com/search?q=" },
};

const DEFAULT_SETTINGS = {
  name: "",
  theme: "auto", // auto | dark | light
  accent: "coral",
  engine: "google",
  units: "c", // c | f
  clock24: false,
  showSeconds: true,
  showWeather: true,
  showSignal: true,
  focusMinutes: 25,
};

const DEFAULT_LINKS = [
  { id: "seed-gh", label: "GitHub", url: "https://github.com" },
  { id: "seed-yt", label: "YouTube", url: "https://youtube.com" },
  { id: "seed-gmail", label: "Gmail", url: "https://mail.google.com" },
  { id: "seed-maps", label: "Maps", url: "https://maps.google.com" },
  { id: "seed-wiki", label: "Wikipedia", url: "https://wikipedia.org" },
  { id: "seed-cal", label: "Calendar", url: "https://calendar.google.com" },
];

const DEFAULT_FOCUS = {
  todaySeconds: 0,
  date: "", // YYYY-MM-DD bucket for todaySeconds
  streak: 0,
  lastFocusDate: "", // YYYY-MM-DD of last completed session
  totalSessions: 0,
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    return parsed;
  } catch {
    return structuredClone(fallback);
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // quota / private mode — app still works in-memory this session.
  }
}

// In-memory mirror so reads are cheap and resilient if storage is blocked.
const state = {
  settings: { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) },
  links: sanitizeLinks(read(KEYS.links, DEFAULT_LINKS)),
  focus: { ...DEFAULT_FOCUS, ...read(KEYS.focus, {}) },
};

// Persisted/synced data is untrusted: enforce http(s) here too, not just in the
// editor, so a poisoned localStorage value can never render a javascript:/data: href.
function isHttpUrl(u) {
  try {
    const p = new URL(u).protocol;
    return p === "http:" || p === "https:";
  } catch {
    return false;
  }
}

function sanitizeLinks(arr) {
  if (!Array.isArray(arr)) return structuredClone(DEFAULT_LINKS);
  return arr
    .filter((l) => l && typeof l.url === "string" && isHttpUrl(l.url))
    .map((l) => ({
      id: String(l.id || ("k" + Math.random().toString(36).slice(2))),
      label: String(l.label || "").slice(0, 40),
      url: String(l.url).slice(0, 2048),
    }));
}

const subs = new Map(); // slice -> Set<fn>

function emit(slice) {
  const set = subs.get(slice);
  if (set) for (const fn of set) fn(state[slice]);
}

export const store = {
  /** Subscribe to a slice ("settings" | "links" | "focus"); fires immediately. */
  on(slice, fn) {
    if (!subs.has(slice)) subs.set(slice, new Set());
    subs.get(slice).add(fn);
    fn(state[slice]);
    return () => subs.get(slice)?.delete(fn);
  },

  get settings() {
    return state.settings;
  },
  get links() {
    return state.links;
  },
  get focus() {
    return state.focus;
  },

  setSettings(patch) {
    state.settings = { ...state.settings, ...patch };
    write(KEYS.settings, state.settings);
    emit("settings");
  },

  setLinks(links) {
    state.links = sanitizeLinks(links);
    write(KEYS.links, state.links);
    emit("links");
  },

  setFocus(patch) {
    state.focus = { ...state.focus, ...patch };
    write(KEYS.focus, state.focus);
    emit("focus");
  },

  /** Persist the resolved accent CSS vars so the no-flash boot can replay them. */
  saveAccentVars(vars) {
    write(KEYS.accentVars, vars);
  },

  resetAll() {
    for (const k of Object.values(KEYS)) {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
    state.settings = structuredClone(DEFAULT_SETTINGS);
    state.links = structuredClone(DEFAULT_LINKS);
    state.focus = structuredClone(DEFAULT_FOCUS);
    emit("settings");
    emit("links");
    emit("focus");
  },
};

// Keep tabs in sync if pulse is open in more than one window.
window.addEventListener("storage", (e) => {
  if (e.key === KEYS.settings) {
    state.settings = { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) };
    emit("settings");
  } else if (e.key === KEYS.links) {
    state.links = sanitizeLinks(read(KEYS.links, DEFAULT_LINKS));
    emit("links");
  } else if (e.key === KEYS.focus) {
    state.focus = { ...DEFAULT_FOCUS, ...read(KEYS.focus, {}) };
    emit("focus");
  }
});
