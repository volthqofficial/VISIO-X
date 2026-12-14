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
      return document.documentElement.dataset.themeSource === "saved" ? VX.theme.current() : "system";
    },
    followSystem: function () {
      try {
        window.localStorage.removeItem(KEY);
      } catch {
        /* storage can be blocked */
      }
      apply(systemTheme(), "system");
      if (VX.onTheme) VX.onTheme(VX.theme.current());
    },
    set: function (theme) {
      try {
        window.localStorage.setItem(KEY, theme);
      } catch {
        /* storage can be blocked */
      }
      apply(theme, "saved");
      if (VX.onTheme) VX.onTheme(theme);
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
