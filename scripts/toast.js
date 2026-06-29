// toast.js — small, non-blocking notifications with optional undo action.

import { $, h, icon } from "./util.js";

const root = $("#toaster");

/**
 * Show a toast.
 * @param {string} message
 * @param {{ action?: string, onAction?: Function, duration?: number, iconId?: string }} opts
 */
export function toast(message, opts = {}) {
  const { action, onAction, duration = 4200, iconId = "check" } = opts;
  const node = h("div", { class: "toast", role: "status" }, [
    h("span", { class: "toast-accent" }, [icon(iconId)]),
    h("span", {}, message),
  ]);

  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    node.classList.add("out");
    node.addEventListener("animationend", () => node.remove(), { once: true });
    // Fallback removal in case the animation event is missed.
    setTimeout(() => node.remove(), 400);
  };

  if (action && typeof onAction === "function") {
    node.append(
      h("button", {
        type: "button",
        onClick: () => {
          onAction();
          dismiss();
        },
      }, action)
    );
  }

  root.append(node);
  timer = setTimeout(dismiss, duration);
  return dismiss;
}
