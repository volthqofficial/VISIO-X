(function (VX) {
  var SECTIONS = ["map", "marketplace", "services", "you"];
  var currentLayout = "";

  function layoutName(width) {
    if (width >= 1100) return "desktop";
    if (width >= 768) return "tablet";
    return "phone";
  }

  function place(layout) {
    if (layout === currentLayout) return;
    currentLayout = layout;
    var shell = document.getElementById("main");
    var panel = document.getElementById("panel");
    var stage = document.querySelector(".stage");
    var sheetBody = document.getElementById("sheet-body");
    var content = document.getElementById("content");
    var search = document.getElementById("top-search");
    var nav = document.getElementById("primary-nav");
    var sheet = document.getElementById("sheet");
    shell.dataset.layout = layout;
    document.body.dataset.layout = layout;
    if (layout === "desktop") {
      panel.appendChild(search);
      panel.appendChild(content);
      panel.appendChild(nav);
      sheet.hidden = true;
    } else {
      shell.insertBefore(search, stage);
      sheetBody.appendChild(content);
      shell.appendChild(nav);
      sheet.hidden = false;
    }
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
