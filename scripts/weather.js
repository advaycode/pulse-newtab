// weather.js — live conditions from Open-Meteo (no API key required).
// Location is resolved without nagging: cached coords → IP estimate → optional
// precise geolocation on explicit request. Results are cached for 15 minutes.

import { $, h, icon } from "./util.js";
import { store } from "./store.js";

const WEATHER_KEY = "pulse:weather";
const LOC_KEY = "pulse:loc";
const TTL = 15 * 60 * 1000;

let chip, tempEl, whereEl, iconUse;
let popover = null;
let latest = null;

const WMO = {
  0: ["Clear sky", "sun"],
  1: ["Mainly clear", "cloud-sun"],
  2: ["Partly cloudy", "cloud-sun"],
  3: ["Overcast", "cloud"],
  45: ["Fog", "cloud-fog"],
  48: ["Rime fog", "cloud-fog"],
  51: ["Light drizzle", "cloud-rain"],
  53: ["Drizzle", "cloud-rain"],
  55: ["Heavy drizzle", "cloud-rain"],
  56: ["Freezing drizzle", "cloud-rain"],
  57: ["Freezing drizzle", "cloud-rain"],
  61: ["Light rain", "cloud-rain"],
  63: ["Rain", "cloud-rain"],
  65: ["Heavy rain", "cloud-rain"],
  66: ["Freezing rain", "cloud-rain"],
  67: ["Freezing rain", "cloud-rain"],
  71: ["Light snow", "cloud-snow"],
  73: ["Snow", "cloud-snow"],
  75: ["Heavy snow", "cloud-snow"],
  77: ["Snow grains", "cloud-snow"],
  80: ["Light showers", "cloud-rain"],
  81: ["Showers", "cloud-rain"],
  82: ["Violent showers", "cloud-rain"],
  85: ["Snow showers", "cloud-snow"],
  86: ["Snow showers", "cloud-snow"],
  95: ["Thunderstorm", "cloud-lightning"],
  96: ["Thunderstorm, hail", "cloud-lightning"],
  99: ["Thunderstorm, hail", "cloud-lightning"],
};

function describe(code, isDay) {
  const [label, iconId] = WMO[code] || ["Weather", "cloud"];
  if (code === 0 && !isDay) return [label, "moon"];
  if (code === 1 && !isDay) return ["Mainly clear", "moon"];
  return [label, iconId];
}

async function fetchJSON(url, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function cacheGet(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function cacheSet(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

async function resolveLocation({ precise = false } = {}) {
  if (!precise) {
    const cached = cacheGet(LOC_KEY);
    if (cached && cached.lat != null) return cached;
  }
  if (precise && "geolocation" in navigator) {
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 9000,
          maximumAge: 10 * 60 * 1000,
        }),
      );
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      let city = "Your location";
      try {
        const g = await fetchJSON(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
        );
        city = g.city || g.locality || g.principalSubdivision || city;
      } catch {}
      const loc = { lat, lon, city, precise: true };
      cacheSet(LOC_KEY, loc);
      return loc;
    } catch {
      /* fall through to IP estimate */
    }
  }
  // IP estimate — no permission prompt.
  try {
    const ip = await fetchJSON("https://ipapi.co/json/", 7000);
    if (ip && ip.latitude != null) {
      const loc = { lat: ip.latitude, lon: ip.longitude, city: ip.city || "Nearby", precise: false };
      cacheSet(LOC_KEY, loc);
      return loc;
    }
  } catch {}
  return null;
}

function unitParam() {
  return store.settings.units === "f" ? "fahrenheit" : "celsius";
}

async function load({ precise = false, force = false } = {}) {
  if (!store.settings.showWeather) {
    chip.hidden = true;
    return;
  }
  chip.hidden = false;

  // Instant paint from cache.
  const cached = cacheGet(WEATHER_KEY);
  if (cached && cached.unit === store.settings.units && !force && Date.now() - cached.at < TTL) {
    paint(cached.data);
    return;
  }
  if (cached) paint(cached.data); // show stale immediately, refresh below

  chip.classList.add("is-loading");
  const loc = await resolveLocation({ precise });
  if (!loc) {
    chip.classList.remove("is-loading");
    tempEl.textContent = "--°";
    whereEl.textContent = "Unavailable";
    chip.title = "Weather unavailable. Click to retry.";
    return;
  }
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,apparent_temperature,is_day` +
      `&temperature_unit=${unitParam()}&wind_speed_unit=kmh&timezone=auto`;
    const json = await fetchJSON(url);
    const c = json.current;
    const data = {
      temp: Math.round(c.temperature_2m),
      feels: Math.round(c.apparent_temperature),
      code: c.weather_code,
      humidity: c.relative_humidity_2m,
      wind: Math.round(c.wind_speed_10m),
      isDay: !!c.is_day,
      city: loc.city,
      unit: store.settings.units,
    };
    cacheSet(WEATHER_KEY, { at: Date.now(), unit: store.settings.units, data });
    paint(data);
  } catch {
    chip.classList.remove("is-loading");
    if (!latest) {
      tempEl.textContent = "--°";
      whereEl.textContent = "Offline";
      chip.title = "Could not reach the weather service. Click to retry.";
    } else {
      // We are showing older cached data; mark it so it does not read as live.
      chip.classList.add("is-stale");
      const mins = cached && cached.at ? Math.round((Date.now() - cached.at) / 60000) : null;
      chip.title = `${chip.title} · offline${mins != null ? `, updated ${mins}m ago` : ""}`;
    }
  }
}

function paint(data) {
  latest = data;
  chip.classList.remove("is-loading", "is-stale");
  const [label, iconId] = describe(data.code, data.isDay);
  iconUse.setAttribute("href", `#i-${iconId}`);
  tempEl.textContent = `${data.temp}°`;
  whereEl.textContent = data.city;
  chip.title = `${label} · feels ${data.feels}° · ${data.city}`;
}

function closePopover() {
  if (popover) {
    popover.remove();
    popover = null;
    document.removeEventListener("click", onOutside, true);
    document.removeEventListener("keydown", onPopKey, true);
  }
}
function onOutside(e) {
  if (popover && !popover.contains(e.target) && !chip.contains(e.target)) closePopover();
}
function onPopKey(e) {
  if (e.key === "Escape") {
    closePopover();
    chip.focus();
  }
}

function openPopover() {
  if (popover) {
    closePopover();
    return;
  }
  const d = latest;
  const [label] = d ? describe(d.code, d.isDay) : ["No data"];
  const unit = store.settings.units === "f" ? "°F" : "°C";
  popover = h("div", { class: "menu", role: "dialog", "aria-label": "Weather details", style: { minWidth: "220px" } }, [
    h("div", { class: "menu-item", style: { pointerEvents: "none" } }, [
      d ? icon(describe(d.code, d.isDay)[1], "") : icon("cloud"),
      h("span", {}, d ? `${label}, ${d.temp}${unit}` : "Weather unavailable"),
    ]),
    d && h("div", { class: "menu-item", style: { pointerEvents: "none", color: "var(--ink-2)" } }, [icon("drop"), h("span", {}, `Humidity ${d.humidity}%`)]),
    d && h("div", { class: "menu-item", style: { pointerEvents: "none", color: "var(--ink-2)" } }, [icon("wind"), h("span", {}, `Wind ${d.wind} km/h`)]),
    h("button", { class: "menu-item", type: "button", onClick: () => { closePopover(); load({ precise: true, force: true }); } }, [icon("map-pin"), h("span", {}, "Use precise location")]),
    h("button", { class: "menu-item", type: "button", onClick: () => { closePopover(); load({ force: true }); } }, [icon("arrow-clockwise"), h("span", {}, "Refresh")]),
  ]);
  popover.style.position = "absolute";
  document.body.append(popover);
  const r = chip.getBoundingClientRect();
  popover.style.top = r.bottom + 10 + window.scrollY + "px";
  popover.style.right = window.innerWidth - r.right + "px";
  popover.style.left = "auto";
  setTimeout(() => {
    document.addEventListener("click", onOutside, true);
    document.addEventListener("keydown", onPopKey, true);
  }, 0);
}

export function refreshWeather() {
  load({ force: true });
}

export function requestPreciseWeather() {
  load({ precise: true, force: true });
}

export function initWeather() {
  chip = $("#weather");
  tempEl = $("#weather-temp");
  whereEl = $("#weather-where");
  iconUse = chip.querySelector("use");

  chip.addEventListener("click", openPopover);

  let lastUnits = store.settings.units;
  let lastShow = store.settings.showWeather;
  store.on("settings", (s) => {
    if (s.showWeather !== lastShow) {
      lastShow = s.showWeather;
      load();
    }
    if (s.units !== lastUnits) {
      lastUnits = s.units;
      load({ force: true });
    }
  });

  load();
}
