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
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  function navStep(now) {
    var indicator = document.getElementById("nav-indicator");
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
    indicator.style.transform = "translate3d(" + navX + "%,0,0)";
    if (Math.abs(navX - navTarget) < 0.4 && Math.abs(navV) < 8) {
      navX = navTarget;
      navV = 0;
      indicator.style.transform = "translate3d(" + navX + "%,0,0)";
      navFrame = 0;
      return;
    }
    navFrame = window.requestAnimationFrame(navStep);
  }

  function slideTo(index) {
    navTarget = index * 100;
    if (reduced.matches) {
      navX = navTarget;
      navV = 0;
      document.getElementById("nav-indicator").style.transform = "translate3d(" + navX + "%,0,0)";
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
    shell.dataset.layout = layout;
    document.body.dataset.layout = layout;
    if (layout === "desktop") {
      panel.appendChild(content);
      panel.appendChild(nav);
      sheet.hidden = true;
    } else {
      sheetBody.appendChild(content);
      sheet.appendChild(nav);
      sheet.hidden = false;
    }
    if (VX.sheet) VX.sheet.remeasure();
    if (VX.map) VX.map.resize();
  }

  function show(section) {
    var active = String(section || "MAP").toLowerCase();
    SECTIONS.forEach(function (name) {
      var node = document.querySelector('[data-view-section="' + name + '"]');
      if (!node) return;
      node.hidden = name !== active;
    });
    document.querySelectorAll("#primary-nav button").forEach(function (button) {
      var current = button.dataset.section === section;
      if (current) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    document.body.dataset.view = section;
    document.getElementById("content").dataset.section = section;
    if (section !== shown) {
      shown = section;
      var index = ["MAP", "MARKETPLACE", "SERVICES", "YOU"].indexOf(section);
      if (index < 0) index = 0;
      slideTo(index);
    }
  }

  VX.navigation = {
    show: show,
    start: function () {
      document.querySelectorAll("#primary-nav button").forEach(function (button) {
        button.addEventListener("click", function () {
          var section = button.dataset.section;
          var patch = { section: section };
          if (section !== "MAP" && document.body.dataset.layout !== "desktop") patch.sheet = "EXPANDED";
          VX.patch(patch);
        });
      });
      place(layoutName(window.innerWidth));
      window.addEventListener("resize", function () {
        place(layoutName(window.innerWidth));
      });
    },
  };
})(window.VisioX = window.VisioX || {});
