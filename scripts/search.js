// search.js — web search + URL navigation with a switchable engine.

import { $, h, icon, looksLikeURL, normalizeURL } from "./util.js";
import { store, ENGINES } from "./store.js";

let form, input, switchBtn, glyphEl, labelEl, menu;

function currentEngine() {
  return ENGINES[store.settings.engine] || ENGINES.google;
}

function renderSwitch() {
  const e = currentEngine();
  glyphEl.textContent = e.glyph;
  labelEl.textContent = e.name;
  switchBtn.title = `Search with ${e.name}`;
}

function submit(evt) {
  evt.preventDefault();
  const q = input.value.trim();
  if (!q) return;
  if (looksLikeURL(q)) {
    window.location.href = normalizeURL(q);
    return;
  }
  window.location.href = currentEngine().url + encodeURIComponent(q);
}

function closeMenu() {
  if (!menu) return;
  menu.remove();
  menu = null;
  switchBtn.setAttribute("aria-expanded", "false");
  document.removeEventListener("click", onOutside, true);
  document.removeEventListener("keydown", onMenuKey, true);
}

function onOutside(e) {
  if (menu && !menu.contains(e.target) && e.target !== switchBtn && !switchBtn.contains(e.target)) {
    closeMenu();
  }
}

function onMenuKey(e) {
  if (e.key === "Escape") {
    closeMenu();
    switchBtn.focus();
  }
}

function openMenu() {
  if (menu) {
    closeMenu();
    return;
  }
  menu = h("div", { class: "menu engine-menu", role: "menu" });
  for (const [id, e] of Object.entries(ENGINES)) {
    const active = id === store.settings.engine;
    const item = h(
      "button",
      {
        class: "menu-item",
        type: "button",
        role: "menuitemradio",
        "aria-checked": active ? "true" : "false",
        dataset: { active: String(active) },
        onClick: () => {
          store.setSettings({ engine: id });
          closeMenu();
          input.focus();
        },
      },
      [
        h("span", { class: "glyph" }, e.glyph),
        h("span", {}, e.name),
        icon("check", "check"),
      ],
    );
    menu.append(item);
  }
  const sb = $(".searchbar");
  menu.style.top = switchBtn.offsetTop + switchBtn.offsetHeight + 10 + "px";
  menu.style.left = switchBtn.offsetLeft + "px";
  sb.append(menu);
  switchBtn.setAttribute("aria-expanded", "true");
  menu.querySelector(".menu-item")?.focus();
  setTimeout(() => {
    document.addEventListener("click", onOutside, true);
    document.addEventListener("keydown", onMenuKey, true);
  }, 0);
}

export function focusSearch() {
  input.focus();
  input.select();
}

export function initSearch() {
  form = $("#search-form");
  input = $("#search-input");
  switchBtn = $("#engine-switch");
  glyphEl = $("#engine-glyph");
  labelEl = $("#engine-label");

  form.addEventListener("submit", submit);
  switchBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openMenu();
  });

  store.on("settings", renderSwitch);
}
