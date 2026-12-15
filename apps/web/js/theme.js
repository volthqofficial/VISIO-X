(function (VX) {
  function store() { return window.VisioSettings; }

  VX.theme = {
    current: function () {
      return document.documentElement.dataset.theme === "light" ? "light" : "dark";
    },
    preference: function () {
      var value = store() ? store().get("appearance.theme") : "auto";
      return value === "light" || value === "dark" ? value : "system";
    },
    set: function (theme) {
      var next = theme === "light" || theme === "dark" ? theme : "auto";
      if (store()) store().set("appearance.theme", next);
      else if (window.VisioAppearance) window.VisioAppearance.apply();
    },
    start: function () {
      if (window.VisioAppearance) window.VisioAppearance.apply();
    },
  };
})(window.VisioX = window.VisioX || {});
