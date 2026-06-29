// links.js — editable speed-dial. Persisted in the local store.
// Supports add / edit / delete, drag-to-reorder, favicons with a letter
// fallback, and strict URL sanitization (no javascript: / data: payloads).

import { $, h, icon, faviconURL, hostOf, uid, syncInert } from "./util.js";
import { store } from "./store.js";
import { toast } from "./toast.js";

let grid;
let dragId = null;

/** Return a safe https(s) URL or null. */
function safeURL(raw) {
  const q = (raw || "").trim();
  if (!q) return null;
  const candidate = /^https?:\/\//i.test(q) ? q : "https://" + q;
  try {
    const u = new URL(candidate);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
  } catch {}
  return null;
}

function letterFor(link) {
  const src = (link.label || hostOf(link.url) || "?").trim();
  return (src[0] || "?").toUpperCase();
}

function faviconNode(link) {
  // Letter first; swap in the real favicon only once it has decoded.
  const wrap = h("span", { class: "link-favicon" }, letterFor(link));
  const src = faviconURL(link.url);
  if (src) {
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.addEventListener("load", () => {
      if (img.naturalWidth > 1) wrap.replaceChildren(img);
    });
    // On error we simply keep the letter fallback.
    img.src = src;
  }
  return wrap;
}

function tile(link) {
  const a = h(
    "a",
    {
      class: "link-tile",
      href: link.url,
      draggable: "true",
      dataset: { id: link.id },
      title: link.label || link.url,
    },
    [
      faviconNode(link),
      h("span", { class: "link-label" }, link.label || hostOf(link.url)),
      h(
        "button",
        {
          class: "link-edit",
          type: "button",
          "aria-label": `Edit ${link.label || hostOf(link.url)}`,
          onClick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            openEditor(link);
          },
        },
        [icon("pencil-simple")],
      ),
    ],
  );
  a.setAttribute("aria-keyshortcuts", "Control+ArrowLeft Control+ArrowRight");

  // Keyboard reorder: a drag alternative for non-pointer users.
  a.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      moveLink(link.id, e.key === "ArrowRight" ? 1 : -1);
    }
  });

  a.addEventListener("dragstart", (e) => {
    dragId = link.id;
    a.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", link.id);
  });
  a.addEventListener("dragend", () => {
    dragId = null;
    clearDropMarks();
    $$tiles().forEach((t) => t.classList.remove("dragging"));
  });
  a.addEventListener("dragover", (e) => {
    if (!dragId || dragId === link.id) return;
    e.preventDefault();
    clearDropMarks();
    const rect = a.getBoundingClientRect();
    const after = e.clientX > rect.left + rect.width / 2;
    a.classList.add(after ? "drop-after" : "drop-before");
  });
  a.addEventListener("drop", (e) => {
    if (!dragId || dragId === link.id) return;
    e.preventDefault();
    const rect = a.getBoundingClientRect();
    const after = e.clientX > rect.left + rect.width / 2;
    reorder(dragId, link.id, after);
    clearDropMarks();
  });

  return a;
}

function addTile() {
  const btn = h(
    "button",
    {
      class: "link-tile link-add",
      type: "button",
      "aria-label": "Add a quick link",
      title: "Add a quick link",
      onClick: () => openEditor(null),
    },
    [h("span", { class: "link-favicon" }, [icon("plus")]), h("span", { class: "link-label" }, "Add")],
  );
  // Allow dropping onto the add tile to move an item to the end.
  btn.addEventListener("dragover", (e) => {
    if (!dragId) return;
    e.preventDefault();
    clearDropMarks();
    btn.classList.add("drop-before");
  });
  btn.addEventListener("drop", (e) => {
    if (!dragId) return;
    e.preventDefault();
    reorderToEnd(dragId);
    clearDropMarks();
  });
  return btn;
}

const $$tiles = () => Array.from(grid.querySelectorAll(".link-tile"));
function clearDropMarks() {
  $$tiles().forEach((t) => t.classList.remove("drop-before", "drop-after"));
}

function reorder(fromId, toId, after) {
  const links = [...store.links];
  const from = links.findIndex((l) => l.id === fromId);
  if (from < 0) return;
  const [moved] = links.splice(from, 1);
  let to = links.findIndex((l) => l.id === toId);
  if (to < 0) return;
  links.splice(after ? to + 1 : to, 0, moved);
  store.setLinks(links);
}

function reorderToEnd(fromId) {
  const links = [...store.links];
  const from = links.findIndex((l) => l.id === fromId);
  if (from < 0) return;
  const [moved] = links.splice(from, 1);
  links.push(moved);
  store.setLinks(links);
}

function moveLink(id, dir) {
  const links = [...store.links];
  const i = links.findIndex((l) => l.id === id);
  if (i < 0) return;
  const j = i + dir;
  if (j < 0 || j >= links.length) return;
  [links[i], links[j]] = [links[j], links[i]];
  store.setLinks(links); // re-renders the grid, replacing the tiles
  requestAnimationFrame(() => {
    grid.querySelector(`.link-tile[data-id="${CSS.escape(id)}"]`)?.focus();
  });
}

function render(links) {
  grid.replaceChildren(...links.map(tile), addTile());
}

/* ---- Editor dialog ---------------------------------------- */
function openEditor(link) {
  const isEdit = !!link;
  const overlays = $("#overlays");
  const prevFocus = document.activeElement;

  const labelInput = h("input", {
    class: "field",
    id: "edit-label",
    type: "text",
    maxlength: "40",
    placeholder: "GitHub",
    value: isEdit ? link.label : "",
  });
  const urlInput = h("input", {
    class: "field",
    id: "edit-url",
    type: "text",
    inputmode: "url",
    placeholder: "github.com",
    value: isEdit ? link.url : "",
  });
  const error = h("p", { class: "search-hint", style: { position: "static", opacity: "1", color: "var(--danger)", textAlign: "left" } });
  error.hidden = true;

  const scrim = h("div", { class: "scrim" });
  const dialog = h("div", { class: "dialog", role: "dialog", "aria-modal": "true", "aria-label": isEdit ? "Edit link" : "Add link" }, [
    h("h2", {}, isEdit ? "Edit link" : "Add a quick link"),
    h("div", { class: "form-field" }, [h("label", { for: "edit-label" }, "Label"), labelInput]),
    h("div", { class: "form-field" }, [h("label", { for: "edit-url" }, "URL"), urlInput, error]),
  ]);

  function close() {
    scrim.remove();
    dialog.remove();
    document.removeEventListener("keydown", onKey, true);
    syncInert();
    prevFocus && prevFocus.focus && prevFocus.focus();
  }

  function save() {
    const url = safeURL(urlInput.value);
    if (!url) {
      error.textContent = "Enter a valid web address (http or https).";
      error.hidden = false;
      urlInput.focus();
      return;
    }
    const label = labelInput.value.trim().slice(0, 40) || hostOf(url).replace(/^www\./, "");
    const links = [...store.links];
    if (isEdit) {
      const i = links.findIndex((l) => l.id === link.id);
      if (i >= 0) links[i] = { ...links[i], label, url };
      store.setLinks(links);
      toast("Link updated");
    } else {
      links.push({ id: uid(), label, url });
      store.setLinks(links);
      toast("Link added");
    }
    close();
  }

  function remove() {
    const removed = link;
    const idx = store.links.findIndex((l) => l.id === link.id);
    store.setLinks(store.links.filter((l) => l.id !== link.id));
    close();
    toast(`Removed ${removed.label || hostOf(removed.url)}`, {
      iconId: "trash",
      action: "Undo",
      onAction: () => {
        const links = [...store.links];
        links.splice(Math.min(idx, links.length), 0, removed);
        store.setLinks(links);
      },
    });
  }

  const actions = h("div", { class: "dialog-actions" }, [
    isEdit
      ? h("button", { class: "btn btn-danger", type: "button", onClick: remove }, [icon("trash"), "Delete"])
      : h("span", { class: "spacer" }),
    h("span", { class: "spacer" }),
    h("button", { class: "btn btn-ghost", type: "button", onClick: close }, "Cancel"),
    h("button", { class: "btn btn-primary", type: "button", onClick: save }, "Save"),
  ]);
  dialog.append(actions);

  function onKey(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "Enter" && (e.target === labelInput || e.target === urlInput)) {
      e.preventDefault();
      save();
    }
  }

  scrim.addEventListener("click", close);
  document.addEventListener("keydown", onKey, true);
  overlays.append(scrim, dialog);
  syncInert();
  (isEdit ? urlInput : labelInput).focus();
}

export function openLinkEditor() {
  openEditor(null);
}

export function initLinks() {
  grid = $("#links");
  store.on("links", render);
}
