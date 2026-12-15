/* settings-data.js — VISIO-X · Data & Storage.
 * Local only. Exposes window.VisioSettingsData.
 * A backup holds visiox-* localStorage keys. It does not invent server data.
 */
(function (global) {
  "use strict";
  if (global.VisioSettingsData) return;

  var FORMAT = "visio-x-backup";
  var FORMAT_VERSION = 1;

  function isAppKey(key) {
    return !!key && key.indexOf("visiox-") === 0;
  }

  function bytesOf(str) {
    try { return new Blob([str]).size; } catch { return String(str).length * 2; }
  }

  function localKeys() {
    var out = [];
    try {
      var i;
      for (i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        out.push({ key: key, bytes: bytesOf(key) + bytesOf(localStorage.getItem(key) || "") });
      }
    } catch { /* storage blocked */ }
    return out.sort(function (a, b) { return b.bytes - a.bytes; });
  }

  function buildBackup() {
    var storage = {};
    localKeys().forEach(function (entry) {
      if (isAppKey(entry.key)) storage[entry.key] = localStorage.getItem(entry.key);
    });
    return Promise.resolve({
      format: FORMAT,
      formatVersion: FORMAT_VERSION,
      appVersion: global.VisioSettings ? global.VisioSettings.APP_VERSION : "unknown",
      exportedAt: new Date().toISOString(),
      localStorage: storage,
      codeProjects: [],
    });
  }

  function download(text, filename) {
    var blob = new Blob([text], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); link.remove(); }, 1000);
  }

  function exportAll() {
    return buildBackup().then(function (backup) {
      var stamp = backup.exportedAt.slice(0, 10);
      download(JSON.stringify(backup, null, 2), "visio-x-backup-" + stamp + ".json");
      return { keys: Object.keys(backup.localStorage).length, projects: 0 };
    });
  }

  function validateBackup(text) {
    var backup;
    try { backup = JSON.parse(text); } catch { return { ok: false, error: "invalidJson" }; }
    if (!backup || backup.format !== FORMAT) return { ok: false, error: "notBackup" };
    if (backup.formatVersion !== FORMAT_VERSION) return { ok: false, error: "version" };
    if (!backup.localStorage || typeof backup.localStorage !== "object") return { ok: false, error: "notBackup" };
    if (!Array.isArray(backup.codeProjects)) return { ok: false, error: "notBackup" };
    var keys = Object.keys(backup.localStorage).filter(function (key) {
      return isAppKey(key) && typeof backup.localStorage[key] === "string";
    });
    return { ok: true, backup: backup, keys: keys, projects: [] };
  }

  function applyBackup(checked) {
    checked.keys.forEach(function (key) { localStorage.setItem(key, checked.backup.localStorage[key]); });
    return Promise.resolve({ keys: checked.keys.length, projects: 0 });
  }

  function pickFile() {
    return new Promise(function (resolve) {
      var input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.style.position = "fixed";
      input.style.left = "-9999px";
      document.body.appendChild(input);
      input.onchange = function () {
        var file = input.files && input.files[0];
        input.remove();
        if (!file) return resolve(null);
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || "")); };
        reader.onerror = function () { resolve(null); };
        reader.readAsText(file);
      };
      input.click();
    });
  }

  function usage() {
    var groups = { profile: 0, settings: 0, activity: 0, other: 0 };
    localKeys().forEach(function (entry) {
      if (entry.key === "visiox-profile") groups.profile += entry.bytes;
      else if (entry.key === "visiox-settings-v1") groups.settings += entry.bytes;
      else if (entry.key === "visiox-activity-v1") groups.activity += entry.bytes;
      else groups.other += entry.bytes;
    });
    var estimate = (navigator.storage && navigator.storage.estimate)
      ? navigator.storage.estimate().catch(function () { return null; })
      : Promise.resolve(null);
    return estimate.then(function (quota) {
      return {
        groups: groups,
        estimate: quota && quota.quota ? { usage: quota.usage || 0, quota: quota.quota } : null,
      };
    });
  }

  function clearCache() {
    var removed = [];
    try {
      if (sessionStorage.length) {
        sessionStorage.clear();
        removed.push("sessionStorage");
      }
    } catch { /* storage blocked */ }
    return removed;
  }

  function resetPreferences() {
    if (global.VisioSettings) global.VisioSettings.reset();
  }

  function formatBytes(n) {
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  }

  global.VisioSettingsData = {
    exportAll: exportAll,
    buildBackup: buildBackup,
    validateBackup: validateBackup,
    applyBackup: applyBackup,
    pickFile: pickFile,
    usage: usage,
    clearCache: clearCache,
    resetPreferences: resetPreferences,
    localKeys: localKeys,
    formatBytes: formatBytes,
  };
})(window);
