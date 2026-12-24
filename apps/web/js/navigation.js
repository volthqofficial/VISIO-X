(function (VX) {
  var SECTIONS = ["map", "marketplace", "services", "you"];
  var currentLayout = "";

  function layoutName(width) {
    if (width >= 1100) return "desktop";
    if (width >= 768) return "tablet";
    return "phone";
  }

  var navX = 0;
  var navV = 0;
  var navTarget = 0;
  var navFrame = 0;
  var navLast = 0;
  var shown = "";
  var hostToken = 0;
  var viewToken = 0;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var SECTION_INDEX = { MAP: 0, MARKETPLACE: 1, SERVICES: 2, YOU: 3 };
  var EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

  function motionOn() {
    if (document.documentElement.getAttribute("data-motion") === "off") return false;
    return !reduced.matches;
  }

  function phoneLayout() {
    return document.body.dataset.layout !== "desktop";
  }

  function syncTabPad() {
    var nav = document.getElementById("primary-nav");
    if (!nav) return;
    document.documentElement.style.setProperty("--vx-tab-clearance", (nav.offsetHeight + 18) + "px");
  }

  function navStep(now) {
    var dt = navLast ? Math.min((now - navLast) / 1000, 1 / 30) : 1 / 60;
    navLast = now;
    if (reduced.matches) {
      navX = navTarget;
      navV = 0;
    } else {
      var accel = (-520 * (navX - navTarget) - 36 * navV);
      navV += accel * dt;
      navX += navV * dt;
    }
    applyIndicator();
    if (Math.abs(navX - navTarget) < 0.4 && Math.abs(navV) < 8) {
      navX = navTarget;
      navV = 0;
      applyIndicator();
      navFrame = 0;
      return;
    }
    navFrame = window.requestAnimationFrame(navStep);
  }

  function applyIndicator() {
    var indicator = document.getElementById("nav-indicator");
    if (!indicator) return;
    indicator.style.transform = "translate3d(" + navX + "px,0,0)";
  }

  function measureTab(index) {
    var nav = document.getElementById("primary-nav");
    var indicator = document.getElementById("nav-indicator");
    if (!nav || !indicator) return false;
    var buttons = nav.querySelectorAll("button");
    var button = buttons[index];
    if (!button || !button.offsetWidth) return false;
    indicator.style.width = button.offsetWidth + "px";
    navTarget = button.offsetLeft;
    return true;
  }

  function slideTo(index, immediate) {
    if (!measureTab(index)) return;
    if (immediate || !motionOn()) {
      navX = navTarget;
      navV = 0;
      if (navFrame) window.cancelAnimationFrame(navFrame);
      navFrame = 0;
      applyIndicator();
      return;
    }
    if (navFrame) window.cancelAnimationFrame(navFrame);
    navLast = 0;
    navFrame = window.requestAnimationFrame(navStep);
  }

  function place(layout) {
    if (layout === currentLayout) return;
    currentLayout = layout;
    var shell = document.getElementById("main");
    var panel = document.getElementById("panel");
    var sheetBody = document.getElementById("sheet-body");
    var content = document.getElementById("content");
    var sheet = document.getElementById("sheet");
    var nav = document.getElementById("primary-nav");
    var host = document.getElementById("section-host");
    var stage = document.getElementById("stage");
    shell.dataset.layout = layout;
    document.body.dataset.layout = layout;
    if (layout === "desktop") {
      panel.appendChild(content);
      if (host) panel.appendChild(host);
      panel.appendChild(nav);
      sheet.hidden = true;
    } else {
      sheetBody.appendChild(content);
      if (host && stage) stage.appendChild(host);
      sheet.appendChild(nav);
      sheet.hidden = false;
      if (VX.motion && !sheet.classList.contains("is-in")) VX.motion.enter(sheet);
    }
    syncTabPad();
    if (shown) {
      var currentIndex = SECTION_INDEX[shown];
      if (currentIndex >= 0) slideTo(currentIndex, true);
    }
    if (VX.sheet) VX.sheet.remeasure();
    if (VX.map) VX.map.resize();
  }

  function viewNode(name) {
    return document.querySelector('[data-view-section="' + name + '"]');
  }

  function clearViewMotion(node) {
    if (!node) return;
    node.style.transition = "";
    node.style.transform = "";
    node.style.opacity = "";
  }

  function showInstant(active) {
    SECTIONS.forEach(function (name) {
      var node = viewNode(name);
      if (!node) return;
      clearViewMotion(node);
      node.hidden = name !== active;
    });
  }

  function crossfade(fromName, toName, dir) {
    var next = viewNode(toName);
    var prev = viewNode(fromName);
    if (!next) return;
    viewToken += 1;
    var token = viewToken;
    SECTIONS.forEach(function (name) {
      if (name === fromName || name === toName) return;
      var other = viewNode(name);
      if (other) {
        other.hidden = true;
        clearViewMotion(other);
      }
    });
    next.hidden = false;
    if (!motionOn() || !prev || prev === next) {
      if (prev && prev !== next) prev.hidden = true;
      clearViewMotion(next);
      return;
    }
    var fromX = dir >= 0 ? 32 : -32;
    next.style.transition = "none";
    next.style.transform = "translate3d(" + fromX + "px,0,0)";
    next.style.opacity = "0";
    void next.offsetWidth;
    var timing = "transform 0.46s " + EASE + ", opacity 0.42s " + EASE;
    next.style.transition = timing;
    next.style.transform = "translate3d(0,0,0)";
    next.style.opacity = "1";
    prev.style.transition = timing;
    prev.style.transform = "translate3d(" + (-fromX) + "px,0,0)";
    prev.style.opacity = "0";
    var hidePrev = function () {
      if (token !== viewToken) return;
      var live = String(document.body.dataset.view || "").toLowerCase();
      if (fromName === live) return;
      prev.hidden = true;
      clearViewMotion(prev);
    };
    function onEnd(event) {
      if (event.target !== prev) return;
      if (event.propertyName !== "opacity" && event.propertyName !== "transform") return;
      prev.removeEventListener("transitionend", onEnd);
      hidePrev();
    }
    prev.addEventListener("transitionend", onEnd);
    window.setTimeout(hidePrev, 560);
  }

  function openHost() {
    var host = document.getElementById("section-host");
    if (!host) return;
    var token = ++hostToken;
    host.hidden = false;
    document.body.dataset.sectionOpen = "1";
    if (!motionOn() || !phoneLayout()) {
      host.classList.add("is-open");
      return;
    }
    host.classList.remove("is-open");
    void host.offsetWidth;
    window.requestAnimationFrame(function () {
      if (token !== hostToken) return;
      void host.offsetWidth;
      window.requestAnimationFrame(function () {
        if (token !== hostToken) return;
        host.classList.add("is-open");
      });
    });
  }

  function closeHost() {
    var host = document.getElementById("section-host");
    if (!host) return;
    var token = ++hostToken;
    host.classList.remove("is-open");
    function finish() {
      if (token !== hostToken) return;
      if (document.body.dataset.view !== "MAP") return;
      host.hidden = true;
      document.body.dataset.sectionOpen = "0";
    }
    if (!motionOn() || !phoneLayout() || host.hidden) {
      finish();
      return;
    }
    function onEnd(event) {
      if (event.target !== host || event.propertyName !== "transform") return;
      host.removeEventListener("transitionend", onEnd);
      finish();
    }
    host.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, 560);
  }

  function show(section) {
    var active = String(section || "MAP").toLowerCase();
    var previous = shown;
    var changed = section !== shown;
    document.querySelectorAll("#primary-nav button").forEach(function (button) {
      var current = button.dataset.section === section;
      if (current) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    document.body.dataset.view = section;
    document.getElementById("content").dataset.section = section;
    if (changed) {
      var fromIndex = SECTION_INDEX[previous];
      if (fromIndex === undefined) fromIndex = 0;
      var index = SECTION_INDEX[section];
      if (index === undefined) index = 0;
      slideTo(index, !previous);
      if (previous && VX.activity && VX.activity.record) VX.activity.record("section");
      if (previous === "YOU" && section !== "YOU" && window.VisioSettingsTransitions && window.VisioSettingsTransitions.cancel) {
        window.VisioSettingsTransitions.cancel();
      }
      var wasMap = !previous || previous === "MAP";
      var toMap = section === "MAP";
      var host = document.getElementById("section-host");
      if (!phoneLayout()) {
        showInstant(active);
        if (host) {
          host.hidden = toMap;
          host.classList.toggle("is-open", !toMap);
        }
        document.body.dataset.sectionOpen = toMap ? "0" : "1";
      } else if (!previous && toMap) {
        showInstant(active);
        document.body.dataset.sectionOpen = "0";
      } else if (toMap) {
        showInstant(active);
        closeHost();
      } else if (wasMap) {
        showInstant(active);
        openHost();
      } else {
        crossfade(String(previous).toLowerCase(), active, index >= fromIndex ? 1 : -1);
        if (host && host.hidden) openHost();
        else document.body.dataset.sectionOpen = "1";
      }
      shown = section;
    }
    var search = document.getElementById("top-search");
    var controls = document.getElementById("map-controls");
    var chromeHidden = section !== "MAP";
    if (search) search.setAttribute("aria-hidden", chromeHidden ? "true" : "false");
    if (controls) controls.setAttribute("aria-hidden", chromeHidden ? "true" : "false");
    syncTabPad();
  }

  VX.navigation = {
    show: show,
    start: function () {
      document.querySelectorAll("#primary-nav button").forEach(function (button) {
        button.addEventListener("click", function () {
          VX.patch({ section: button.dataset.section });
        });
      });
      place(layoutName(window.innerWidth));
      window.addEventListener("resize", function () {
        place(layoutName(window.innerWidth));
      });
    },
  };
})(window.VisioX = window.VisioX || {});
