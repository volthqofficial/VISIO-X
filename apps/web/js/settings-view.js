/* settings-view.js — VISIO-X · Settings screens inside YOU.
 * Renders into #you-settings so the profile listeners stay on the page.
 * Exposes window.VisioAppSettings.
 */
(function (global) {
  "use strict";
  if (global.VisioAppSettings) return;

  var section = null;
  var screen = null;
  var boundEl = null;
  var themePrev = null;
  var themeEclipseTimer = 0;
  var themeDrag = null;
  var themeSnapping = false;
  var SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"></circle><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"></path></svg>';
  var MOON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.6 15.2A9.2 9.2 0 0 1 8.8 3.4a.6.6 0 0 0-.7-.7 10.2 10.2 0 1 0 12.8 12.8.6.6 0 0 0-.3-.3z"></path></svg>';
  var CHEV = '<svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"></polyline></svg>';
  var BACK = '<svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"></polyline></svg>';
  var ICONS = {
    appearance: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>',
    security: '<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
    notifications: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 10-12 0c0 7-3 7-3 7h18s-3 0-3-7"></path><path d="M13.7 21a2 2 0 01-3.4 0"></path></svg>',
    account: '<svg viewBox="0 0 24 24"><path d="M20 21a8 8 0 10-16 0"></path><circle cx="12" cy="8" r="4"></circle></svg>',
    integrations: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 007.5.5l2-2a5 5 0 00-7-7l-1.2 1.2"></path><path d="M14 11a5 5 0 00-7.5-.5l-2 2a5 5 0 007 7l1.2-1.2"></path></svg>',
    connectors: '<svg viewBox="0 0 24 24"><path d="M8 8V4M16 8V4M7 8h10v4a5 5 0 01-10 0V8zM12 17v3"></path></svg>',
    data: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="8" ry="3"></ellipse><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"></path></svg>',
    billing: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M2 10h20"></path></svg>',
    developer: '<svg viewBox="0 0 24 24"><polyline points="8 8 4 12 8 16"></polyline><polyline points="16 8 20 12 16 16"></polyline><line x1="13" y1="6" x2="11" y2="18"></line></svg>',
    about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v6M12 8h.01"></path></svg>',
  };
  var HOME_GROUPS = [
    ["appearance", "security", "notifications"],
    ["account", "integrations", "connectors"],
    ["data", "billing"],
    ["developer", "about"],
  ];

  function t(key, vars) { return global.VisioI18n ? global.VisioI18n.t(key, vars) : key; }
  function reg() { return global.VisioSettingsRegistry; }
  function store() { return global.VisioSettings; }
  function dataApi() { return global.VisioSettingsData; }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function toast(message) {
    if (global.VisioProfile && global.VisioProfile.toast) global.VisioProfile.toast(message);
  }
  function itemKey(item) { return item.setting || item.id; }
  function pane() {
    if (!section) return null;
    return section.querySelector("#you-settings") || section;
  }

  function rowText(key, extra) {
    var desc = t("desc." + key);
    return '<span class="settings-row-text"><span class="settings-row-label">' + esc(t("item." + key)) + "</span>" +
      (desc !== "desc." + key ? '<span class="settings-row-desc">' + esc(desc) + "</span>" : "") +
      (extra || "") + "</span>";
  }

  function themeToggleHtml(item, current) {
    var value = current === "light" || current === "dark" || current === "auto" ? current : "auto";
    var index = value === "light" ? 0 : value === "auto" ? 1 : 2;
    function labelBtn(option) {
      var on = option === value;
      return '<button type="button" class="theme-toggle__label' + (on ? " is-on" : "") +
        '" aria-pressed="' + on + '" data-setting="' + esc(item.setting) + '" data-value="' + esc(option) +
        '" data-fid="' + esc(item.setting + ":label:" + option) + '">' + esc(t("val." + option)) +
        (option === "auto"
          ? '<span class="theme-toggle__sys theme-toggle__sys--light">' + esc(t("val.light")) + "</span>" +
            '<span class="theme-toggle__sys theme-toggle__sys--dark">' + esc(t("val.dark")) + "</span>"
          : "") +
        "</button>";
    }
    return '<div class="settings-row settings-row--stack settings-row--theme">' + rowText(itemKey(item)) +
      '<div class="theme-toggle" role="slider" tabindex="0" aria-label="' + esc(t("item." + itemKey(item))) +
      '" aria-valuemin="0" aria-valuemax="2" aria-valuenow="' + index + '" aria-valuetext="' + esc(t("val." + value)) +
      '" aria-orientation="horizontal" data-active="' + esc(value) + '" data-fid="' + esc(item.setting) + '">' +
      '<span class="theme-toggle__bg theme-toggle__bg--light" aria-hidden="true"></span>' +
      '<span class="theme-toggle__bg theme-toggle__bg--dark" aria-hidden="true"></span>' +
      '<span class="theme-toggle__sheen" aria-hidden="true"></span>' +
      '<span class="theme-toggle__track-icon theme-toggle__track-icon--sun" aria-hidden="true">' + SUN_SVG + "</span>" +
      '<span class="theme-toggle__track-icon theme-toggle__track-icon--moon" aria-hidden="true">' + MOON_SVG + "</span>" +
      '<span class="theme-toggle__knob" aria-hidden="true">' +
      '<span class="theme-toggle__icon theme-toggle__icon--sun">' + SUN_SVG + "</span>" +
      '<span class="theme-toggle__icon theme-toggle__icon--moon">' + MOON_SVG + "</span>" +
      '<span class="theme-toggle__icon theme-toggle__icon--eclipse"></span></span></div>' +
      '<div class="theme-toggle__labels">' + labelBtn("light") + labelBtn("auto") + labelBtn("dark") + "</div></div>";
  }

  function themeOrder() { return ["light", "auto", "dark"]; }
  function themeKnobRange(toggle) {
    var rect = toggle.getBoundingClientRect();
    var knob = toggle.querySelector(".theme-toggle__knob");
    var width = knob ? knob.offsetWidth : rect.width / 2;
    return { min: 6, max: rect.width - width - 6, rect: rect, kw: width };
  }
  function themeProgressFromClientX(toggle, clientX) {
    var range = themeKnobRange(toggle);
    if (range.max <= range.min) return 0.5;
    var left = clientX - range.rect.left - range.kw / 2;
    return Math.max(0, Math.min(1, (left - range.min) / (range.max - range.min)));
  }
  function themeValueFromProgress(progress) {
    return progress < 0.25 ? "light" : progress < 0.75 ? "auto" : "dark";
  }
  function themeApplyDragVisual(toggle, progress) {
    var knob = toggle.querySelector(".theme-toggle__knob");
    var range = themeKnobRange(toggle);
    if (!knob) return;
    var x = progress * (range.max - range.min);
    knob.style.transform = "translate3d(" + x + "px, 0, 0)";
  }
  function themeClearDragVisual(toggle) {
    var knob = toggle.querySelector(".theme-toggle__knob");
    if (!knob || !knob.style.transform) return;
    var parent = knob.parentElement || toggle;
    var x = knob.getBoundingClientRect().left - parent.getBoundingClientRect().left - 6;
    knob.style.transition = "none";
    knob.style.transform = "translate3d(" + x + "px, 0, 0)";
    void knob.offsetWidth;
    knob.style.transition = "";
    knob.style.transform = "";
  }
  function onThemePointerDown(event) {
    if (!screen) return;
    var toggle = event.target && event.target.closest ? event.target.closest(".theme-toggle") : null;
    if (!toggle || !section.contains(toggle)) return;
    if (event.button !== undefined && event.button !== 0) return;
    var settings = store();
    if (!settings) return;
    var startValue = toggle.getAttribute("data-active") || "auto";
    themeDrag = {
      toggle: toggle,
      pointerId: event.pointerId,
      startX: event.clientX,
      startValue: startValue,
      progress: themeOrder().indexOf(startValue) / 2,
      moved: false,
    };
    toggle.classList.add("is-dragging");
    try { toggle.setPointerCapture(event.pointerId); } catch { /* capture optional */ }
  }
  function onThemePointerMove(event) {
    if (!themeDrag || event.pointerId !== themeDrag.pointerId) return;
    if (!themeDrag.moved && Math.abs(event.clientX - themeDrag.startX) < 6) return;
    themeDrag.moved = true;
    themeDrag.progress = themeProgressFromClientX(themeDrag.toggle, event.clientX);
    themeApplyDragVisual(themeDrag.toggle, themeDrag.progress);
    if (event.preventDefault) event.preventDefault();
  }
  function onThemePointerUp(event) {
    if (!themeDrag || event.pointerId !== themeDrag.pointerId) return;
    var drag = themeDrag;
    themeDrag = null;
    drag.toggle.classList.remove("is-dragging");
    var settings = store();
    if (!settings) { themeClearDragVisual(drag.toggle); return; }
    var target = themeValueFromProgress(drag.moved ? drag.progress : themeProgressFromClientX(drag.toggle, event.clientX));
    if (target !== settings.get("appearance.theme")) {
      themeSnapping = true;
      settings.set("appearance.theme", target);
      themeSnapping = false;
    }
    themeClearDragVisual(drag.toggle);
    drag.toggle.setAttribute("data-active", target);
  }
  function onThemePointerCancel(event) {
    if (!themeDrag || event.pointerId !== themeDrag.pointerId) return;
    var toggle = themeDrag.toggle;
    themeDrag = null;
    toggle.classList.remove("is-dragging");
    themeClearDragVisual(toggle);
  }

  function rowHtml(item) {
    var key = itemKey(item);
    var settings = store();
    if (item.type === "theme") return themeToggleHtml(item, settings ? settings.get(item.setting) : "auto");
    if (item.type === "choice") {
      var current = settings ? settings.get(item.setting) : null;
      var activeIndex = item.options.indexOf(current);
      if (activeIndex < 0) activeIndex = 0;
      var buttons = item.options.map(function (value) {
        var on = value === current;
        return '<button type="button" role="radio" aria-checked="' + on + '" class="settings-seg' + (on ? " is-on" : "") +
          '" data-setting="' + esc(item.setting) + '" data-value="' + esc(value) + '" data-fid="' + esc(item.setting + ":" + value) + '">' +
          esc(t("val." + value)) + "</button>";
      }).join("");
      return '<div class="settings-row settings-row--stack">' + rowText(key) +
        '<div class="settings-segmented" role="radiogroup" aria-label="' + esc(t("item." + key)) + '" style="--seg-count:' + item.options.length + '">' +
        '<span class="settings-segmented-indicator" aria-hidden="true" style="transform:translateX(' + (activeIndex * 100) + '%)"></span>' +
        buttons + "</div></div>";
    }
    if (item.type === "toggle") {
      var on = !!(settings && settings.get(item.setting));
      return '<button type="button" class="settings-row" role="switch" aria-checked="' + on + '" data-toggle="' +
        esc(item.setting) + '" data-fid="' + esc(item.setting) + '">' + rowText(key) +
        '<span class="settings-switch' + (on ? " is-on" : "") + '" aria-hidden="true"></span></button>';
    }
    if (item.type === "action") {
      return '<button type="button" class="settings-row' + (item.danger ? " settings-row--danger" : "") + '" data-action="' +
        esc(item.id) + '" data-fid="' + esc(item.id) + '">' + rowText(key) + '<span class="settings-chevron">' + CHEV + "</span></button>";
    }
    if (item.type === "info") {
      return '<div class="settings-row">' + rowText(key) + '<span class="settings-value">' + esc(item.value(t)) + "</span></div>";
    }
    if (item.type === "locked") {
      return '<div class="settings-row is-locked" aria-disabled="true">' + rowText(key) +
        '<span class="settings-badge settings-badge--' + esc(item.status) + '">' + esc(t("status." + item.status)) + "</span></div>";
    }
    if (item.type === "custom") return '<div class="settings-row settings-row--stack" data-custom="' + esc(item.id) + '">' + item.render(ui) + "</div>";
    return "";
  }

  function header(titleKey, backTo) {
    return '<div class="settings-header"><button type="button" class="settings-back" data-nav="' + backTo + '" aria-label="' +
      esc(t("settings.back")) + '">' + BACK + "<span>" + esc(t("settings.back")) + "</span></button>" +
      '<h2 class="settings-title" tabindex="-1">' + esc(t(titleKey)) + "</h2></div>";
  }
  function navRow(category) {
    var hint = reg().allLocked(category) ? '<span class="settings-row-desc">' + esc(t("status.backend")) + "</span>" : "";
    var icon = ICONS[category.id] ? '<span class="settings-icon settings-icon--' + esc(category.id) + '" aria-hidden="true">' + ICONS[category.id] + "</span>" : "";
    return '<button type="button" class="settings-row settings-row--nav" data-nav="' + esc(category.id) + '" data-fid="cat:' + esc(category.id) + '">' +
      icon + '<span class="settings-row-text"><span class="settings-row-label">' + esc(t("cat." + category.id)) + "</span>" + hint +
      '</span><span class="settings-chevron" aria-hidden="true">' + CHEV + "</span></button>";
  }
  function homeHtml() {
    var byId = {};
    reg().categories.forEach(function (category) { byId[category.id] = category; });
    return header("settings.title", "profile") + HOME_GROUPS.map(function (ids) {
      var rows = ids.map(function (id) { return byId[id] ? navRow(byId[id]) : ""; }).join("");
      return rows ? '<div class="settings-group"><div class="settings-list settings-list--nav">' + rows + "</div></div>" : "";
    }).join("");
  }
  function groupMarkup(group, index) {
    return '<div class="settings-group" data-group="' + index + '"' + (group.when ? ' data-when="' + esc(group.when) + '"' : "") + ">" +
      (group.title ? '<h3 class="settings-group-title">' + esc(t(group.title)) + "</h3>" : "") +
      '<div class="settings-list">' + group.items.map(rowHtml).join("") + "</div>" +
      (group.note ? '<p class="settings-note">' + esc(t(group.note)) + "</p>" : "") + "</div>";
  }
  function categoryHtml(category) {
    var settings = store();
    return header("cat." + category.id, "home") + category.groups.map(function (group, index) {
      if (group.when && !(settings && settings.get(group.when))) return "";
      return groupMarkup(group, index);
    }).join("");
  }
  function docHtml(doc) {
    return header(doc.titleKey, doc.back) + '<pre class="settings-doc">' + esc(doc.localText || "") + "</pre>";
  }

  function render(target) {
    if (target) section = target;
    ensureBound();
    if (!section || !screen) return;
    var box = pane();
    if (!box) return;
    var focusId = document.activeElement && document.activeElement.getAttribute("data-fid");
    var html;
    if (screen === "home") html = homeHtml();
    else if (typeof screen === "object") html = docHtml(screen);
    else html = categoryHtml(reg().get(screen) || reg().categories[0]);
    box.hidden = false;
    box.innerHTML = '<div class="settings-view" data-screen="' + esc(typeof screen === "object" ? "doc" : screen) + '">' + html + "</div>";
    var profile = section.querySelector("#you-profile");
    if (profile) profile.hidden = true;
    themePrev = (store() && store().get("appearance.theme")) || "auto";
    var again = focusId && section.querySelector('[data-fid="' + focusId.replace(/"/g, "") + '"]');
    if (again) again.focus();
  }

  function scrollToTop() {
    var node = section;
    while (node && node !== document.body) {
      if (node.scrollTop > 0) node.scrollTop = 0;
      node = node.parentElement;
    }
  }
  function focusTitle() {
    var title = section && section.querySelector(".settings-title");
    if (!title || !title.focus) return;
    try { title.focus({ preventScroll: true }); } catch { title.focus(); }
  }
  function go(next) {
    var tx = global.VisioSettingsTransitions;
    if (!tx || typeof tx.navigate !== "function") {
      screen = next;
      render();
      scrollToTop();
      focusTitle();
      return;
    }
    tx.navigate({
      getFrom: function () { return screen; },
      to: next,
      getSection: function () { return section; },
      apply: function (dest) { screen = dest; render(); },
      afterSwap: function () { focusTitle(); scrollToTop(); },
    });
  }

  function revealProfile() {
    var profile = section && section.querySelector("#you-profile");
    var box = section && section.querySelector("#you-settings");
    if (profile) profile.hidden = false;
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
    }
    if (global.VisioProfile && global.VisioProfile.refresh) global.VisioProfile.refresh();
  }

  function onClick(event) {
    if (!screen) return;
    var el = event.target.closest("[data-nav],[data-setting],[data-toggle],[data-action]");
    if (!el || !section.contains(el)) return;
    var settings = store();
    if (el.hasAttribute("data-nav")) {
      var to = el.getAttribute("data-nav");
      if (to === "profile") return close();
      return go(to);
    }
    if (el.hasAttribute("data-setting") && settings) return settings.set(el.getAttribute("data-setting"), el.getAttribute("data-value"));
    if (el.hasAttribute("data-toggle") && settings) {
      var path = el.getAttribute("data-toggle");
      return settings.set(path, !settings.get(path));
    }
    var category = reg().get(screen);
    if (!category) return;
    var id = el.getAttribute("data-action");
    category.groups.forEach(function (group) {
      group.items.forEach(function (item) { if (item.type === "action" && item.id === id) item.run(ui); });
    });
  }
  function onKeyDown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    var order = themeOrder();
    var slider = event.target && event.target.closest ? event.target.closest(".theme-toggle") : null;
    if (!slider || !section.contains(slider)) return;
    var current = order.indexOf(slider.getAttribute("data-active"));
    if (current < 0) current = 1;
    var next = current;
    if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
    else if (event.key === "ArrowRight") next = Math.min(2, current + 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 2;
    if (next === current) return;
    event.preventDefault();
    var settings = store();
    if (settings) settings.set("appearance.theme", order[next]);
  }
  function ensureBound() {
    if (!section || boundEl === section) return;
    if (boundEl) {
      boundEl.removeEventListener("click", onClick);
      boundEl.removeEventListener("keydown", onKeyDown);
      boundEl.removeEventListener("pointerdown", onThemePointerDown);
    }
    boundEl = section;
    boundEl.addEventListener("click", onClick);
    boundEl.addEventListener("keydown", onKeyDown);
    boundEl.addEventListener("pointerdown", onThemePointerDown);
    if (!ensureBound.dragBound) {
      ensureBound.dragBound = true;
      global.addEventListener("pointermove", onThemePointerMove, { passive: false });
      global.addEventListener("pointerup", onThemePointerUp);
      global.addEventListener("pointercancel", onThemePointerCancel);
    }
  }

  function cssAttr(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }
  function patchControl(path) {
    var settings = store();
    if (!settings || !section) return false;
    var value = settings.get(path);
    if (path === "appearance.theme") {
      var toggle = section.querySelector(".theme-toggle");
      if (!toggle) return true;
      if (!themeDrag && !themeSnapping) themeClearDragVisual(toggle);
      var prev = themePrev !== null ? themePrev : toggle.getAttribute("data-active");
      var jumping = (prev === "light" && value === "dark") || (prev === "dark" && value === "light");
      if (jumping) {
        toggle.classList.add("is-eclipsing");
        if (themeEclipseTimer) global.clearTimeout(themeEclipseTimer);
        themeEclipseTimer = global.setTimeout(function () { toggle.classList.remove("is-eclipsing"); }, 400);
      }
      themePrev = value;
      var order = themeOrder();
      var index = order.indexOf(String(value));
      function paintTheme() {
        toggle.setAttribute("data-active", String(value));
        toggle.setAttribute("aria-valuenow", index < 0 ? 1 : index);
        toggle.setAttribute("aria-valuetext", t("val." + value));
        var labels = section.querySelectorAll(".theme-toggle__label");
        var i;
        for (i = 0; i < labels.length; i += 1) {
          var selected = labels[i].getAttribute("data-value") === String(value);
          labels[i].classList.toggle("is-on", selected);
          labels[i].setAttribute("aria-pressed", selected ? "true" : "false");
        }
      }
      /* The view-transition snapshot is taken before ready. Moving the
         knob after that lets its transform spring on the live control. */
      var pending = global.VisioAppearance && global.VisioAppearance.pending;
      if (pending && pending.ready && typeof pending.ready.then === "function") pending.ready.then(paintTheme, paintTheme);
      else paintTheme();
      return true;
    }
    var switchEl = section.querySelector('[data-toggle="' + cssAttr(path) + '"]');
    var choices = section.querySelectorAll('[data-setting="' + cssAttr(path) + '"]');
    if (!switchEl && !choices.length) return path === "developer.mode" || path === "developer.debugLogs" || path.indexOf("appearance.") === 0;
    if (switchEl) {
      var on = !!value;
      switchEl.setAttribute("aria-checked", on ? "true" : "false");
      var knob = switchEl.querySelector(".settings-switch");
      if (knob) knob.classList.toggle("is-on", on);
    }
    var c;
    for (c = 0; c < choices.length; c += 1) {
      var choiceOn = choices[c].getAttribute("data-value") === String(value);
      choices[c].classList.toggle("is-on", choiceOn);
      choices[c].setAttribute("aria-checked", choiceOn ? "true" : "false");
    }
    if (choices.length) {
      var indicator = choices[0].parentElement && choices[0].parentElement.querySelector(".settings-segmented-indicator");
      if (indicator) {
        var active = 0;
        for (c = 0; c < choices.length; c += 1) if (choices[c].classList.contains("is-on")) { active = c; break; }
        indicator.style.transform = "translateX(" + (active * 100) + "%)";
      }
    }
    if (path === "developer.mode") render();
    if (path === "developer.debugLogs") render();
    return true;
  }

  if (store()) store().subscribe(function (path) {
    if (!screen) return;
    if (!path || path === "*" || path === "appearance.language") { render(); return; }
    if (!patchControl(path)) render();
  });

  var ui = {
    editDisplayName: function () {
      close(function () {
        var input = document.getElementById("profile-name-input");
        if (input) { input.focus(); input.select(); }
      });
    },
    exportData: function () {
      dataApi().exportAll().then(function (result) { toast(t("toast.exported", result)); })
        .catch(function () { toast(t("toast.exportFailed")); });
    },
    importData: function () {
      dataApi().pickFile().then(function (text) {
        if (text === null) return;
        var checked = dataApi().validateBackup(text);
        if (!checked.ok) return toast(t("toast.import." + checked.error));
        if (!global.confirm(t("confirm.import", { keys: checked.keys.length }))) return;
        return dataApi().applyBackup(checked).then(function () {
          toast(t("toast.imported"));
          setTimeout(function () { global.location.reload(); }, 900);
        });
      }).catch(function () { toast(t("toast.importFailed")); });
    },
    clearCache: function () {
      if (!global.confirm(t("confirm.clearCache"))) return;
      var removed = dataApi().clearCache();
      toast(t(removed.length ? "toast.cacheCleared" : "toast.cacheEmpty"));
      render();
    },
    resetPreferences: function () {
      if (!global.confirm(t("confirm.reset"))) return;
      dataApi().resetPreferences();
      toast(t("toast.reset"));
      render();
    },
    rowText: rowText,
    pre: function (text) { return '<pre class="settings-doc">' + esc(text) + "</pre>"; },
    esc: esc,
    t: t,
    showText: function (titleKey, text) { go({ titleKey: titleKey, localText: text, back: screen }); },
  };

  function open(target) {
    section = target || section;
    ensureBound();
    go("home");
  }
  function close(done) {
    var tx = global.VisioSettingsTransitions;
    if (!screen) { if (done) done(); return; }
    function finish() {
      screen = null;
      revealProfile();
      if (done) done();
    }
    if (tx && typeof tx.exit === "function" && section && section.querySelector(".settings-view")) {
      if (tx.cancel) tx.cancel();
      var settled = false;
      tx.exit(section, function () {
        if (settled) return;
        settled = true;
        finish();
      });
      return;
    }
    if (tx && tx.cancel) tx.cancel();
    finish();
  }

  global.VisioAppSettings = {
    open: open,
    close: close,
    isOpen: function () { return !!screen; },
    render: render,
  };
})(window);
