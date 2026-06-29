// util.js — tiny DOM + formatting helpers shared across modules.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Create an element with props (attrs/dataset/events) and children. */
export function h(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(props)) {
    if (val == null || val === false) continue;
    if (key === "class") node.className = val;
    else if (key === "dataset") Object.assign(node.dataset, val);
    else if (key === "style" && typeof val === "object") Object.assign(node.style, val);
    else if (key.startsWith("on") && typeof val === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === "html") node.innerHTML = val;
    else if (val === true) node.setAttribute(key, "");
    else node.setAttribute(key, val);
  }
  for (const child of [].concat(children)) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Inline-sprite icon as an <svg> element. */
export function icon(id, cls) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  if (cls) svg.setAttribute("class", cls);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", `#i-${id}`);
  svg.append(use);
  return svg;
}

/** HTML-escape a string for safe text insertion. */
export function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const pad2 = (n) => String(n).padStart(2, "0");
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function debounce(fn, ms = 180) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const isMac = () =>
  /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);

/** Heuristic: does this query look like a URL/host to navigate to? */
export function looksLikeURL(raw) {
  const q = raw.trim();
  if (!q || /\s/.test(q)) return false;
  if (/^https?:\/\//i.test(q)) return true;
  if (/^localhost(:\d+)?(\/|$)/i.test(q)) return true;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(q) && /\.[a-z]{2,}$/i.test(q.split("/")[0])) {
    return true;
  }
  return false;
}

export function normalizeURL(raw) {
  const q = raw.trim();
  if (/^https?:\/\//i.test(q)) return q;
  return "https://" + q;
}

/** Best-effort hostname from a possibly-bare URL. */
export function hostOf(url) {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : "https://" + url).hostname;
  } catch {
    return "";
  }
}

/** DuckDuckGo favicon service (privacy-friendly), letter fallback handled in UI. */
export function faviconURL(url) {
  const host = hostOf(url);
  return host ? `https://icons.duckduckgo.com/ip3/${host}.ico` : "";
}

/** Collision-free id without external deps (counter + perf clock). */
let _uidSeq = 0;
export function uid() {
  _uidSeq = (_uidSeq + 1) % 1e6;
  const t = Math.floor(performance.now() * 1000);
  return "k" + t.toString(36) + _uidSeq.toString(36);
}

/** Read a CSS custom property off :root. */
export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Make the main app inert (untabbable, aria-hidden) while any modal overlay is
 * open, and restore it when the last one closes. Reads the DOM so it self-counts
 * across stacked overlays — call it at the end of every overlay open/close.
 */
export function syncInert() {
  const app = document.querySelector(".app");
  if (!app) return;
  const modalOpen = !!document.querySelector(".palette, .drawer, .dialog");
  app.inert = modalOpen;
  if (modalOpen) app.setAttribute("aria-hidden", "true");
  else app.removeAttribute("aria-hidden");
}
