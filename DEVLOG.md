# Devlog

Build notes for `pulse`, a custom new-tab page for the Stardance "Give Your Website a Pulse" mission.

## 2026-06-29 — Concept and design direction

Started from the brief: a custom new-tab page that covers layout, styling, and interactivity, with at least one real feature. A new-tab page is a strange surface to design for. You see it dozens of times a day, often at night, so it has to be calm and glanceable 99% of the time. But the mission is literally called "give your website a pulse," so I wanted one signature that makes it feel alive without being noisy.

The idea I committed to: a single-lead ECG trace, drawn on a canvas, that scrolls in real time and fires one beat on every whole second. It is synced to the system clock, so the spike crosses the right edge at the exact instant the minute/second ticks. It is the page's heartbeat, and it is real (driven by the clock), not decorative filler.

Design decisions:
- Deep ink background, never pure black, with a slow breathing ambient gradient.
- One warm coral accent locked across the whole page (alive, blood-pulse, and notably not the cliched EKG green or AI purple).
- General Sans for UI, JetBrains Mono for the big thin clock. Phosphor icons, one weight, inlined as an SVG sprite so the page loads instantly.
- Dark by default, with auto/light themes that follow the OS and apply before first paint (no flash).

## 2026-06-29 — Architecture

No framework, no build step. Plain ES modules and one rule: a single reactive store (`store.js`) is the only thing that touches `localStorage`. Every widget reads from it and subscribes to the slice it cares about (settings, links, focus). That kept the modules small and independent, and made cross-tab sync a three-line `storage` event handler.

Built the widgets one at a time: clock, the pulse canvas, search with a switchable engine, editable speed-dial links with favicons and drag-reorder, weather, a focus timer, a command palette, and a settings drawer. Each got its own file.

## 2026-06-29 — The real features

The mission asks for at least one real feature. `pulse` ended up with several:
- **Real API:** live weather from Open-Meteo (no key). To avoid a hostile geolocation prompt on every new tab, it estimates your city from your IP first and only asks for precise GPS if you opt in.
- **Persistence:** a `localStorage`-backed store that survives reloads, syncs across tabs, and degrades gracefully if storage is blocked (private mode).
- **A dashboard:** the focus timer tracks sessions by real timestamps, keeps a daily total and a streak, rolls over at midnight, and resumes if you reopen the tab mid-session.
- **A command palette** with fuzzy search over every action, accent, engine, and saved link.

## 2026-06-29 — Verifying it properly

The browser extension I usually drive was not connected, so I wrote a small headless-Chrome harness over the DevTools Protocol (Node built-ins only: `fetch` plus the built-in `WebSocket`). It loads the page, collects every console error and runtime exception, probes the DOM, and captures a screenshot. I ran it across dark, light, mobile (390 wide), and with the palette, settings, and focus states open.

Bugs it caught:
- A typo'd CSS token (`#62htmlfix`) that I removed.
- Favicons were not appearing. The cause was a `loading="lazy"` attribute on a detached `Image()` that was only attached to the DOM in its own load handler, a chicken-and-egg that never resolved. Dropped the lazy attribute and attach-on-load order, and the real GitHub/YouTube/Google favicons came through.
- The keyboard search hint overlapped the links row on narrow screens. Hidden on mobile, where `/` and `Ctrl K` hints are not useful anyway.

End result: zero console errors and zero exceptions across every state.

## 2026-06-29 — Review and ship

Ran a multi-lens code review (correctness, security, accessibility, CSS/cross-browser, and edge cases), then fixed what it confirmed. Wrote the docs, then deployed to GitHub Pages so it is a real URL and not just localhost.
