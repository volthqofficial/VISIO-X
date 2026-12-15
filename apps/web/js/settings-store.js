/* settings-store.js — VISIO-X · preferences on this device.
 * Loaded in <head> before first paint so Appearance can apply with no flash.
 * Exposes window.VisioSettings. Nothing here talks to a server.
 */
(function (global) {
  "use strict";
  if (global.VisioSettings) return;

  var KEY = "visiox-settings-v1";
  var SCHEMA = 1;
  var APP_VERSION = "0.1.0";

  var RULES = {
    "appearance.theme": ["auto", "light", "dark"],
    "appearance.density": ["comfortable", "compact"],
    "appearance.animations": "boolean",
    "appearance.language": ["auto", "en", "es"],
    "personalization.accent": "color-or-null",
    "developer.mode": "boolean",
    "developer.debugLogs": "boolean",
  };

  function defaults() {
    return {
      schema: SCHEMA,
      appearance: { theme: "auto", density: "comfortable", animations: true, language: "auto" },
      personalization: { accent: null },
      developer: { mode: false, debugLogs: false },
    };
  }

  var data = defaults();
  var listeners = [];
  var persistent = true;

  function isValid(path, value) {
    var rule = RULES[path];
    if (!rule) return false;
    if (rule === "boolean") return typeof value === "boolean";
    if (rule === "color-or-null") return value === null || /^#[0-9a-f]{6}$/i.test(String(value));
    return rule.indexOf(value) !== -1;
  }

  function readPath(obj, path) {
    var parts = path.split(".");
    var cur = obj;
    var i;
    for (i = 0; i < parts.length; i += 1) {
      if (!cur || typeof cur !== "object") return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function writePath(obj, path, value) {
    var parts = path.split(".");
    var cur = obj;
    var i;
    for (i = 0; i < parts.length - 1; i += 1) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function sanitize(raw) {
    var clean = defaults();
    if (!raw || typeof raw !== "object") return clean;
    Object.keys(RULES).forEach(function (path) {
      var value = readPath(raw, path);
      if (value !== undefined && isValid(path, value)) writePath(clean, path, value);
    });
    return clean;
  }

  function load() {
    var had = false;
    try {
      var raw = global.localStorage.getItem(KEY);
      had = !!raw;
      data = raw ? sanitize(JSON.parse(raw)) : defaults();
    } catch {
      data = defaults();
      persistent = false;
      return;
    }
    if (!had) migrateLegacyTheme();
  }

  function migrateLegacyTheme() {
    try {
      var old = global.localStorage.getItem("visiox-theme");
      if (old === "light" || old === "dark") {
        data.appearance.theme = old;
        save();
      }
    } catch { /* storage blocked */ }
  }

  function save() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(data));
      persistent = true;
    } catch {
      persistent = false;
    }
  }

  function notify(path) {
    listeners.slice().forEach(function (fn) {
      try { fn(path, api.getAll()); } catch { /* a bad listener must not break others */ }
    });
  }

  var api = {
    KEY: KEY,
    SCHEMA: SCHEMA,
    APP_VERSION: APP_VERSION,
    get: function (path) {
      var value = readPath(data, path);
      return (value && typeof value === "object") ? JSON.parse(JSON.stringify(value)) : value;
    },
    getAll: function () { return JSON.parse(JSON.stringify(data)); },
    set: function (path, value) {
      if (!isValid(path, value)) return false;
      if (readPath(data, path) === value) return true;
      writePath(data, path, value);
      save();
      notify(path);
      return true;
    },
    reset: function () {
      data = defaults();
      save();
      notify("*");
    },
    isPersistent: function () { return persistent; },
    subscribe: function (fn) {
      if (typeof fn !== "function") return function () {};
      listeners.push(fn);
      return function () {
        var index = listeners.indexOf(fn);
        if (index !== -1) listeners.splice(index, 1);
      };
    },
    debugLog: [],
  };

  load();

  global.addEventListener("storage", function (event) {
    if (event.key !== KEY) return;
    load();
    notify("*");
  });

  function capture(kind, message) {
    if (!data.developer.debugLogs) return;
    api.debugLog.push({ time: new Date().toISOString(), kind: kind, message: String(message).slice(0, 500) });
    if (api.debugLog.length > 100) api.debugLog.shift();
  }
  global.addEventListener("error", function (event) {
    capture("error", (event && (event.message || (event.error && event.error.message))) || "Unknown error");
  });
  global.addEventListener("unhandledrejection", function (event) {
    var reason = event && event.reason;
    capture("promise", (reason && reason.message) || reason || "Unhandled rejection");
  });

  global.VisioSettings = api;
})(window);
