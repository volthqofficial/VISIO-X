(function (VX) {
  var KEY = "visiox-theme";

  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function readSaved() {
    try {
      var value = window.localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch {
      return null;
    }
  }

  function apply(theme, source) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themeSource = source;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#F4F6F8" : "#090D12");
  }

  VX.theme = {
    current: function () {
      return document.documentElement.dataset.theme === "light" ? "light" : "dark";
    },
    preference: function () {
      return readSaved() || "system";
    },
    set: function (theme) {
      try {
        if (theme === "system") window.localStorage.removeItem(KEY);
        else if (theme === "light" || theme === "dark") window.localStorage.setItem(KEY, theme);
      } catch {
        /* storage can be blocked */
      }
      var saved = readSaved();
      apply(saved || systemTheme(), saved ? "saved" : "system");
      if (VX.onTheme) VX.onTheme(VX.theme.current());
    },
    start: function () {
      var saved = readSaved();
      apply(saved || systemTheme(), saved ? "saved" : "system");
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
        if (!readSaved()) apply(systemTheme(), "system");
        if (VX.onTheme) VX.onTheme(VX.theme.current());
      });
    },
  };
})(window.VisioX = window.VisioX || {});
