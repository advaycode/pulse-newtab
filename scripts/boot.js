// boot.js — no-flash theme + accent, applied before first paint.
// Loaded as a CLASSIC script (not a module) so it runs synchronously in <head>,
// and as same-origin "script-src 'self'" so it also works under the MV3
// extension CSP (where inline scripts are blocked).
(function () {
  try {
    var root = document.documentElement;
    var s = JSON.parse(localStorage.getItem("pulse:settings") || "{}");
    var theme = s.theme || "auto";
    if (theme === "auto") {
      theme = window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark";
    }
    root.dataset.theme = theme;
    var av = JSON.parse(localStorage.getItem("pulse:accentVars") || "null");
    if (av) for (var k in av) root.style.setProperty(k, av[k]);
  } catch (e) {}
})();
