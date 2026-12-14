(function (VX) {
  var previous = null;
  var quakeNote = null;

  function announce(text) {
    var node = document.getElementById("shell-announcer");
    if (node) node.textContent = text;
  }

  function setStatus(kind, message) {
    var node = document.getElementById("status");
    if (!kind) {
      node.hidden = true;
      node.textContent = "";
      VX.patch({ status: null });
      return;
    }
    node.hidden = false;
    node.className = "status status-" + kind;
    node.textContent = "";
    var label = document.createElement("span");
    label.className = "status-label";
    label.textContent = kind === "loading" ? "Loading" : kind === "empty" ? "Empty" : kind === "offline" ? "Offline" : "Unavailable";
    node.appendChild(label);
    node.appendChild(document.createTextNode(message));
    announce(label.textContent + ". " + message);
    VX.patch({ status: kind });
  }

  function syncMapAttrs(state) {
    var map = document.getElementById("map");
    map.dataset.permission = state.permission;
    map.dataset.mapMode = state.mapMode;
    map.dataset.discovery = state.discovery;
    map.dataset.mapCenter = state.center[0].toFixed(4) + "," + state.center[1].toFixed(4);
    map.dataset.mapZoom = state.zoom.toFixed(2);
    if (!map.dataset.earthquakes) map.dataset.earthquakes = "off";
  }

  function syncPrompt(state) {
    var prompt = document.getElementById("location-prompt");
    var open = state.permission === "UNKNOWN" && !state.promptDismissed;
    if (open) VX.pop.show(prompt);
    else VX.pop.hide(prompt);
    var permission = document.getElementById("permission-state");
    if (permission) permission.textContent = state.permission;
    document.querySelectorAll("[data-quake-switch]").forEach(function (node) {
      var on = state.layers.indexOf("usgs-earthquakes") !== -1;
      node.setAttribute("aria-checked", on ? "true" : "false");
    });
    document.querySelectorAll("[data-appearance]").forEach(function (node) {
      node.setAttribute("aria-pressed", node.getAttribute("data-appearance") === VX.theme.preference() ? "true" : "false");
    });
  }

  VX.loadDiscovery = function (context, center) {
    if (!VX.getState().query) setStatus("loading", "Loading places.");
    VX.data.discovery(context, center).then(function (feed) {
      if (VX.getState().query) return;
      VX.patch({ feed: feed, discovery: context, results: [] });
      setStatus(null, "");
    }).catch(function (error) {
      setStatus(error.code === "offline" ? "offline" : "error", error.message);
    });
  };

  VX.runSearch = function (query) {
    var trimmed = query.trim();
    if (!trimmed) {
      var state = VX.getState();
      VX.patch({ query: "", selectedId: null, results: [], discovery: state.permission === "GRANTED" ? "LOCAL" : "GLOBAL" });
      VX.loadDiscovery(VX.getState().discovery, state.userLocation);
      return;
    }
    setStatus("loading", "Searching.");
    VX.data.search(trimmed).then(function (results) {
      VX.patch({
        query: trimmed,
        results: results,
        selectedId: null,
        discovery: "SEARCH",
      });
      if (!results.length) setStatus("empty", "Nothing in the development catalog matches that search.");
      else setStatus(null, "");
    }).catch(function (error) {
      VX.patch({ query: trimmed, results: [], discovery: "SEARCH" });
      setStatus(error.code === "offline" ? "offline" : "error", error.message || "Search is unavailable.");
    });
  };

  VX.selectPlace = function (id) {
    var item = VX.data.place(id);
    if (!item) return;
    var state = VX.getState();
    VX.patch({
      selectedId: id,
      discovery: "SELECTED_LOCATION",
      mapMode: "MANUAL",
      center: item.center.slice(),
      zoom: Math.max(state.zoom, VX.PLACE_ZOOM),
      animate: true,
      sheet: "HALF",
      results: state.results.some(function (result) { return result.id === id; }) ? state.results : [item],
    });
    setStatus(null, "");
  };

  function toggleQuakes() {
    var map = document.getElementById("map");
    var button = document.getElementById("layer-usgs");
    var on = VX.getState().layers.indexOf("usgs-earthquakes") !== -1;
    if (on) {
      VX.patch({ layers: ["basemap"] });
      VX.map.hideQuakes();
      map.dataset.earthquakes = "off";
      button.setAttribute("aria-pressed", "false");
      if (quakeNote) quakeNote.hidden = true;
      return;
    }
    map.dataset.earthquakes = "loading";
    button.setAttribute("aria-pressed", "true");
    VX.data.earthquakes().then(function (geojson) {
      VX.patch({ layers: ["basemap", "usgs-earthquakes"] });
      VX.map.showQuakes(geojson.features || []);
      map.dataset.earthquakes = "ready";
      var note = document.getElementById("quake-credit");
      if (note) note.hidden = false;
      quakeNote = note;
      announce("Earthquake layer ready.");
    }).catch(function (error) {
      map.dataset.earthquakes = "error";
      button.setAttribute("aria-pressed", "false");
      setStatus(error.code === "offline" ? "offline" : "error", error.message || "The earthquake feed is unavailable.");
    });
  }

  function render() {
    var state = VX.getState();
    syncMapAttrs(state);
    syncPrompt(state);
    VX.navigation.show(state.section);
    VX.sheet.sync(state.sheet);
    VX.search.render(state);
    VX.map.sync(state, previous);
    previous = {
      center: state.center.slice(),
      zoom: state.zoom,
      results: state.results,
      selectedId: state.selectedId,
      userLocation: state.userLocation,
      mapMode: state.mapMode,
    };
  }

  VX.theme.start();
  VX.sheet.start();
  VX.navigation.start();
  VX.search.start();
  VX.location.start();
  VX.map.start(VX.getState());
  VX.onTheme = function () { VX.map.restyle(); };
  VX.subscribe(render);
  render();
  if (VX.getState().permission !== "GRANTED") VX.loadDiscovery("GLOBAL");

  document.getElementById("layers-button").addEventListener("click", function () {
    var panel = document.getElementById("layer-panel");
    var button = document.getElementById("layers-button");
    var open = panel.hidden || !panel.classList.contains("is-shown");
    if (open) VX.pop.show(panel);
    else VX.pop.hide(panel);
    button.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.querySelectorAll("[data-appearance]").forEach(function (button) {
    button.addEventListener("click", function () {
      var choice = button.getAttribute("data-appearance");
      if (choice === "system") VX.theme.followSystem();
      else VX.theme.set(choice);
    });
  });
  document.querySelectorAll("[data-map-choice]").forEach(function (button) {
    if (button.id === "view-globe" || button.id === "view-mercator") return;
    button.addEventListener("click", function () {
      VX.map.setProjection(button.getAttribute("data-map-choice"), true);
    });
  });
  document.querySelectorAll("[data-quake-switch]").forEach(function (button) {
    if (button.id === "layer-usgs") return;
    button.addEventListener("click", toggleQuakes);
  });
  document.getElementById("view-globe").addEventListener("click", function () {
    VX.map.setProjection("globe", true);
  });
  document.getElementById("view-mercator").addEventListener("click", function () {
    VX.map.setProjection("mercator", true);
  });
  document.getElementById("layer-usgs").addEventListener("click", toggleQuakes);
  VX.setAvatar = function (url) {
    document.querySelectorAll(".vx-avatar img").forEach(function (img) {
      if (!url) {
        img.hidden = true;
        img.removeAttribute("src");
        return;
      }
      img.alt = "";
      img.onload = function () { img.hidden = false; };
      img.onerror = function () { img.hidden = true; };
      img.src = url;
    });
  };
})(window.VisioX = window.VisioX || {});
