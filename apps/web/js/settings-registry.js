/* settings-registry.js — VISIO-X · what Settings contains.
 * Rows that need a server stay locked and read "Requires backend".
 * Benchmark, experiment, and news rows are not included.
 */
(function (global) {
  "use strict";
  if (global.VisioSettingsRegistry) return;

  function lock(id, status) { return { type: "locked", id: id, status: status }; }

  function debugLogHtml(ui) {
    var settings = global.VisioSettings;
    if (!settings || !settings.get("developer.debugLogs")) {
      return ui.rowText("debugLog", '<span class="settings-row-desc">' + ui.esc(ui.t("debug.off")) + "</span>");
    }
    var lines = settings.debugLog.map(function (entry) {
      return new Date(entry.time).toLocaleString() + " [" + entry.kind + "] " + entry.message;
    });
    return ui.rowText("debugLog") + ui.pre(lines.length ? lines.join("\n") : ui.t("debug.empty"));
  }

  function environmentHtml(ui) {
    var settings = global.VisioSettings;
    return ui.rowText("environment") + ui.pre([
      "protocol: " + global.location.protocol,
      "host: " + (global.location.host || "(file)"),
      "online: " + navigator.onLine,
      "viewport: " + global.innerWidth + "x" + global.innerHeight,
      "theme: " + document.documentElement.getAttribute("data-theme-resolved"),
      "indexedDB: " + (typeof indexedDB !== "undefined"),
      "settings persisted: " + (settings ? settings.isPersistent() : false),
      "userAgent: " + navigator.userAgent,
    ].join("\n"));
  }

  function storageUsageHtml(ui) {
    var dataApi = global.VisioSettingsData;
    setTimeout(function () {
      if (!dataApi) return;
      dataApi.usage().then(function (usage) {
        var node = document.getElementById("settings-usage");
        if (!node) return;
        var format = dataApi.formatBytes;
        var t = ui.t;
        var parts = [
          t("usage.profile") + ": " + format(usage.groups.profile),
          t("usage.settings") + ": " + format(usage.groups.settings),
          t("usage.activity") + ": " + format(usage.groups.activity),
          t("usage.other") + ": " + format(usage.groups.other),
        ];
        if (usage.estimate) parts.push(t("usage.browser") + ": " + format(usage.estimate.usage) + " / " + format(usage.estimate.quota));
        node.textContent = parts.join(" · ");
      });
    }, 0);
    return ui.rowText("storageUsage", '<span class="settings-row-desc" id="settings-usage">' + ui.esc(ui.t("doc.loading")) + "</span>");
  }

  function localKeysHtml(ui) {
    var dataApi = global.VisioSettingsData;
    var lines = dataApi ? dataApi.localKeys().map(function (entry) { return entry.key + "  " + dataApi.formatBytes(entry.bytes); }) : [];
    return ui.rowText("localStorage") + ui.pre(lines.join("\n") || "-");
  }

  var categories = [
    { id: "appearance", groups: [
      { title: "grp.system", items: [
        { type: "theme", setting: "appearance.theme", options: ["light", "auto", "dark"] },
        { type: "choice", setting: "appearance.density", options: ["comfortable", "compact"] },
        { type: "toggle", setting: "appearance.animations" },
        { type: "choice", setting: "appearance.language", options: ["auto", "en", "es"] },
      ] },
    ] },
    { id: "security", groups: [
      { note: "note.noAccounts", items: [
        lock("password", "backend"), lock("twoFactor", "backend"), lock("sessions", "backend"),
        lock("signOutAll", "backend"), lock("loginHistory", "backend"),
      ] },
    ] },
    { id: "notifications", groups: [
      { note: "note.noNotifications", items: [
        lock("mapAlerts", "backend"), lock("quakeAlerts", "backend"),
        lock("emailNotifications", "backend"), lock("inAppNotifications", "backend"),
      ] },
    ] },
    { id: "account", groups: [
      { items: [
        { type: "action", id: "displayName", run: function (ui) { ui.editDisplayName(); } },
        { type: "info", id: "accountType", value: function (t) { return t("val.localProfile"); } },
        lock("username", "backend"), lock("email", "backend"), lock("password", "backend"),
        lock("deleteAccount", "backend"),
      ] },
    ] },
    { id: "integrations", groups: [
      { note: "note.integrations", items: [
        lock("dataProviders", "backend"), lock("apiKeys", "backend"),
        lock("thirdPartyApps", "backend"), lock("permissions", "backend"),
      ] },
    ] },
    { id: "connectors", groups: [
      { note: "note.connectors", items: [
        lock("availableConnectors", "backend"), lock("connectedProviders", "backend"),
        lock("connectorConfig", "backend"), lock("connectorPermissions", "backend"),
        lock("connectorStatus", "backend"),
      ] },
    ] },
    { id: "data", groups: [
      { items: [
        { type: "action", id: "export", run: function (ui) { ui.exportData(); } },
        { type: "action", id: "import", run: function (ui) { ui.importData(); } },
        { type: "custom", id: "storageUsage", render: storageUsageHtml },
        { type: "action", id: "clearCache", danger: true, run: function (ui) { ui.clearCache(); } },
        { type: "action", id: "resetPrefs", danger: true, run: function (ui) { ui.resetPreferences(); } },
      ] },
    ] },
    { id: "billing", groups: [
      { note: "note.billing", items: [
        { type: "info", id: "currentPlan", value: function (t) { return t("val.free"); } },
        lock("upgrade", "backend"), lock("paymentMethods", "backend"), lock("billingHistory", "backend"),
        lock("invoices", "backend"), lock("cancelSubscription", "backend"),
      ] },
    ] },
    { id: "developer", groups: [
      { items: [{ type: "toggle", setting: "developer.mode" }] },
      { title: "grp.devTools", when: "developer.mode", items: [
        { type: "toggle", setting: "developer.debugLogs" },
        { type: "custom", id: "debugLog", render: debugLogHtml },
        { type: "custom", id: "environment", render: environmentHtml },
        { type: "custom", id: "localStorage", render: localKeysHtml },
        lock("apiConfig", "backend"),
      ] },
    ] },
    { id: "about", groups: [
      { items: [
        { type: "info", id: "version", value: function () {
          var version = global.VisioSettings ? global.VisioSettings.APP_VERSION : "0.1.0";
          return "V" + version.split(".").slice(0, 2).join(".") + " (" + version + ")";
        } },
        { type: "action", id: "onDevice", run: function (ui) { ui.showText("item.onDevice", ui.t("about.local")); } },
        { type: "info", id: "licenses", value: function (t) { return t("val.noThirdParty"); } },
        lock("support", "planned"),
      ] },
    ] },
  ];

  global.VisioSettingsRegistry = {
    categories: categories,
    get: function (id) {
      var i;
      for (i = 0; i < categories.length; i += 1) if (categories[i].id === id) return categories[i];
      return null;
    },
    allLocked: function (category) {
      return category.groups.every(function (group) {
        return group.items.every(function (item) { return item.type === "locked" || item.type === "info"; });
      });
    },
  };
})(window);
