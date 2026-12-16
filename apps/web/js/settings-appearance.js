/* settings-appearance.js — VISIO-X · System Appearance.
 * Loaded in <head> after the stylesheets and settings-store.js.
 * VISIO-X paints from html[data-theme="light"|"dark"], so this sets that
 * attribute to the resolved theme. Auto follows the system. Light and Dark
 * work on file:// because they do not depend on rewriting the CSSOM.
 */
(function (global) {
  "use strict";
  if (global.VisioAppearance) return;

  var root = document.documentElement;
  var store = global.VisioSettings;
  var osDark = global.matchMedia ? global.matchMedia("(prefers-color-scheme: dark)") : null;
  var SCHEME_RE = /\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi;
  var tracked = [];
  var seen = new Set();
  var cssomBlocked = false;
  var lastResolved = "";
  var themeFade = null;

  function setting(path, fallback) {
    var value = store ? store.get(path) : undefined;
    return value === undefined ? fallback : value;
  }

  function collect(rules) {
    var i;
    for (i = 0; i < rules.length; i += 1) {
      var rule = rules[i];
      if (rule.media && rule.cssRules && !seen.has(rule)) {
        var text = rule.media.mediaText;
        if (/prefers-color-scheme/i.test(text)) {
          tracked.push({ rule: rule, original: text });
          seen.add(rule);
        }
      }
      if (rule.cssRules) collect(rule.cssRules);
    }
  }

  function scanStyleSheets() {
    var sheets = document.styleSheets;
    var i;
    for (i = 0; i < sheets.length; i += 1) {
      var rules = null;
      try { rules = sheets[i].cssRules; } catch { cssomBlocked = true; continue; }
      if (rules) collect(rules);
    }
  }

  function rewriteMediaRules(forced) {
    var i;
    for (i = 0; i < tracked.length; i += 1) {
      var item = tracked[i];
      var next = item.original;
      if (forced) {
        var simple = item.original.replace(SCHEME_RE, "").trim() === "";
        if (simple) next = item.original.toLowerCase().indexOf(forced) !== -1 ? "all" : "not all";
        else {
          next = item.original.replace(SCHEME_RE, function (_match, value) {
            return value.toLowerCase() === forced ? "(min-width: 0px)" : "(max-width: -1px)";
          });
        }
      }
      if (item.rule.media.mediaText !== next) {
        try { item.rule.media.mediaText = next; } catch { /* ignore a single bad rule */ }
      }
    }
  }

  function resolvedTheme() {
    var pref = setting("appearance.theme", "auto");
    if (pref === "light" || pref === "dark") return pref;
    return osDark && osDark.matches ? "dark" : "light";
  }

  function resolvedLanguage() {
    var pref = setting("appearance.language", "auto");
    return pref === "auto" ? "en" : pref;
  }

  function motionOn() {
    if (!setting("appearance.animations", true)) return false;
    return !(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function writeTheme(theme, forced) {
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-theme-resolved", theme);
    root.setAttribute("data-theme-source", forced ? "saved" : "system");
    root.style.colorScheme = theme;
    root.setAttribute("data-density", setting("appearance.density", "comfortable"));
    if (setting("appearance.animations", true)) root.removeAttribute("data-motion");
    else root.setAttribute("data-motion", "off");
    root.setAttribute("lang", resolvedLanguage());
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#F4F6F8" : "#090D12");
  }

  function crossfade(write, done) {
    if (themeFade && themeFade.skipTransition) {
      try { themeFade.skipTransition(); } catch { /* a theme change can interrupt the previous fade */ }
    }
    themeFade = null;
    if (!motionOn()) {
      write();
      done();
      return;
    }
    if (typeof document.startViewTransition === "function") {
      try {
        themeFade = document.startViewTransition(write);
        global.VisioAppearance.pending = themeFade;
        var settle = function () {
          if (global.VisioAppearance.pending === themeFade) global.VisioAppearance.pending = null;
          done();
        };
        themeFade.finished.then(settle, settle);
        return;
      } catch { /* View Transitions can throw if one is already running */ }
    }
    root.classList.add("vx-theme-fade");
    global.requestAnimationFrame(function () {
      write();
      done();
      global.setTimeout(function () { root.classList.remove("vx-theme-fade"); }, 520);
    });
  }

  function apply() {
    scanStyleSheets();
    var pref = setting("appearance.theme", "auto");
    var forced = pref === "light" || pref === "dark" ? pref : null;
    if (!cssomBlocked) rewriteMediaRules(forced);
    var theme = resolvedTheme();
    var changing = !!(lastResolved && lastResolved !== theme);
    function notify() {
      if (changing && global.VisioX && global.VisioX.onTheme) global.VisioX.onTheme(theme);
    }
    if (!changing) {
      writeTheme(theme, forced);
      lastResolved = theme;
      return;
    }
    lastResolved = theme;
    crossfade(function () { writeTheme(theme, forced); }, notify);
  }

  global.VisioAppearance = {
    apply: apply,
    pending: null,
    resolvedTheme: resolvedTheme,
    manualThemeSupported: function () { return true; },
  };

  apply();

  if (store) store.subscribe(function (path) {
    if (path === "*" || /^(appearance|personalization)\./.test(path)) apply();
  });
  if (osDark) {
    var onOsChange = function () { if (setting("appearance.theme", "auto") === "auto") apply(); };
    if (osDark.addEventListener) osDark.addEventListener("change", onOsChange);
    else if (osDark.addListener) osDark.addListener(onOsChange);
  }
  document.addEventListener("DOMContentLoaded", apply, { once: true });
  global.addEventListener("load", apply, { once: true });
})(window);
