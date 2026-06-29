# pulse

A calm, customizable browser new-tab page with a heartbeat. Vanilla HTML, CSS, and JavaScript. No framework, no build step, no tracking.

**Live:** https://advaycode.github.io/pulse-newtab/

![pulse new-tab page, dark theme](assets/screenshot-dark.png)

## Why

Every new tab is a tiny moment of attention. Most new-tab pages either do nothing or bury you in widgets. `pulse` aims for the middle: a quiet surface you are happy to see fifty times a day, with exactly the tools you actually use, and one small thing that makes it feel alive. The "pulse" is a single-lead ECG trace that scrolls in real time and fires one beat on every whole second, so the spike crosses the screen at the exact moment the clock ticks over. When you start a focus session, the heartbeat picks up.

## Features

- **Living clock** with a time-of-day greeting and the date. 12 or 24 hour, optional seconds.
- **The pulse** : a clock-synced ECG canvas. It honors `prefers-reduced-motion` by going still.
- **Instant search** with a switchable engine (Google, DuckDuckGo, Bing, Brave, YouTube, Kagi). Type a URL and it navigates instead. Press `/` to jump to the box.
- **Speed-dial links** you can add, edit, delete, and drag to reorder. Real site favicons with a clean letter fallback. URLs are sanitized (no `javascript:` payloads).
- **Live weather** from the [Open-Meteo](https://open-meteo.com) API (no key). It estimates your city from your IP so a fresh tab never forces a location prompt; you can opt in to precise GPS from the weather popover.
- **Focus timer** with a streak. Sessions are tracked by real timestamps, survive a tab reopen, roll over at midnight, and log a daily total. A soft chime marks completion.
- **Command palette** (`Ctrl`/`Cmd` + `K`): fuzzy-search every action, accent, search engine, and saved link. Fully keyboard driven.
- **Settings drawer**: name, theme (auto / dark / light), five accents, default engine, units, clock format, and which widgets show.
- **Themes** that respect your OS by default, with a warm coral accent locked across the whole page. No flash on load.

Everything you change is saved to `localStorage` and restored instantly. There is no account and no server.

## Keyboard

| Key | Action |
| --- | --- |
| `/` | Focus the search box |
| `Ctrl` / `Cmd` + `K` | Open the command palette |
| `↑` `↓` | Move through palette results |
| `Enter` | Run the selected command (or submit a search) |
| `Esc` | Close any overlay |

## Screenshots

| Light theme | Command palette | Settings |
| --- | --- | --- |
| ![light theme](assets/screenshot-light.png) | ![command palette](assets/screenshot-palette.png) | ![settings drawer](assets/screenshot-settings.png) |

## Run it locally

It is a static site, so any static server works. Because it uses ES modules, open it over `http://`, not `file://`.

```bash
git clone https://github.com/advaycode/pulse-newtab.git
cd pulse-newtab
python -m http.server 8777
# then open http://127.0.0.1:8777
```

## Use it as your actual new tab

**Chrome / Edge (as an extension, recommended):**

1. Go to `chrome://extensions`, turn on Developer mode.
2. Click "Load unpacked" and select this folder. The included `manifest.json` overrides the new-tab page.

**Any browser (via a redirect extension):**

Install a "new tab redirect" extension and point it at the live URL above. Firefox users can use an add-on such as "New Tab Override".

## How it is built

No framework, no bundler, no dependencies to install. Plain ES modules, one small reactive store over `localStorage`, and a few well-scoped files:

```
index.html            shell + inlined Phosphor icon sprite + no-flash theme boot
styles/tokens.css     design tokens: themes, the single accent, radii, motion
styles/main.css       layout + every component
scripts/
  store.js            the local "database": reactive localStorage, one source of truth
  util.js             DOM + formatting helpers
  toast.js            non-blocking notifications with undo
  clock.js            time, greeting, date
  pulse.js            the clock-synced ECG canvas
  search.js           search + URL detection + engine switch
  links.js            speed-dial CRUD, drag-reorder, URL sanitization
  weather.js          Open-Meteo + IP fallback + details popover
  focus.js            focus timer, streak, cross-navigation resume
  palette.js          the Ctrl/Cmd-K command palette
  settings.js         the preferences drawer + theme/accent application
  main.js             bootstrap + global keyboard layer
```

Design notes: colors are tuned for contrast on both themes, motion is limited to `transform` and `opacity` with reduced-motion fallbacks, and the icon set is a single Phosphor weight inlined as an SVG sprite so the page loads instantly and works offline.

## Privacy

Your settings, links, and focus history live only in your browser's `localStorage`. The page makes two kinds of outbound request: the weather API (and an IP-based city estimate) from [Open-Meteo](https://open-meteo.com) and [ipapi](https://ipapi.co), and favicon images from [DuckDuckGo](https://duckduckgo.com). Turn the weather widget off in settings to stop the weather and location calls entirely.

## Credits

- Icons: [Phosphor Icons](https://phosphoricons.com)
- Type: [General Sans](https://www.fontshare.com/fonts/general-sans) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/)
- Weather: [Open-Meteo](https://open-meteo.com)

## License

[MIT](LICENSE) © 2026 Advay
