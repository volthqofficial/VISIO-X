(function (VX) {
  var previous = null;
  var quakeNote = null;

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  VX.motion = {
    enter: function (el) {
      if (!el) return;
      if (el._vxHide) {
        window.clearTimeout(el._vxHide.timer);
        el.removeEventListener("transitionend", el._vxHide.onEnd);
        el._vxHide = null;
      }
      el.hidden = false;
      el.classList.add("vx-pop");
      el.classList.remove("is-leaving");
      if (el.classList.contains("is-in")) return;
      el.classList.remove("is-in");
      /* iOS Safari drops a transition that starts in the same turn as
         display:none being cleared. Two frames, with a reflow in each,
         lets the 0.34s opacity/transform run. */
      void el.offsetWidth;
      var stamp = (el._vxEnter || 0) + 1;
      el._vxEnter = stamp;
      window.requestAnimationFrame(function () {
        if (el._vxEnter !== stamp) return;
        void el.offsetWidth;
        window.requestAnimationFrame(function () {
          if (el._vxEnter !== stamp) return;
          el.classList.add("is-in");
        });
      });
    },
    leave: function (el, done) {
      if (!el || el.hidden) {
        if (done) done();
        return;
      }
      el._vxEnter = (el._vxEnter || 0) + 1;
      if (el.classList.contains("is-leaving")) return;
      if (el._vxHide) {
        window.clearTimeout(el._vxHide.timer);
        el.removeEventListener("transitionend", el._vxHide.onEnd);
      }
      el.classList.remove("is-in");
      el.classList.add("is-leaving");
      var finished = false;
      var timer = 0;
      function finish() {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        el.removeEventListener("transitionend", onEnd);
        el.hidden = true;
        el.classList.remove("is-leaving");
        el._vxHide = null;
        if (done) done();
      }
      function onEnd(event) {
        if (event.target !== el || event.propertyName !== "opacity") return;
        finish();
      }
      el.addEventListener("transitionend", onEnd);
      timer = window.setTimeout(finish, reducedMotion() ? 120 : (el.id === "layer-panel" ? 520 : 420));
      el._vxHide = { timer: timer, onEnd: onEnd };
    },
  };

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
    var show = state.permission === "UNKNOWN" && !state.promptDismissed;
    var open = prompt.classList.contains("is-in") && !prompt.classList.contains("is-leaving");
    if (show) {
      if (!open) VX.motion.enter(prompt);
    } else if (!prompt.hidden && !prompt.classList.contains("is-leaving")) {
      VX.motion.leave(prompt);
    }
    document.getElementById("permission-state").textContent = state.permission;
  }

  function syncYou() {
    var appearance = document.getElementById("appearance-value");
    if (appearance) {
      var preference = VX.theme.preference ? VX.theme.preference() : "system";
      appearance.textContent = preference === "light" ? "Light" : preference === "dark" ? "Dark" : "System";
    }
    var mapButton = document.getElementById("you-map-view");
    var mapValue = document.getElementById("map-view-value");
    var stage = document.getElementById("stage");
    if (mapButton && stage) {
      var globe = stage.dataset.projection !== "mercator";
      mapButton.setAttribute("aria-checked", globe ? "true" : "false");
      if (mapValue) mapValue.textContent = globe ? "Globe" : "Standard";
    }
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

  VX.runSearch = function (query, options) {
    var trimmed = query.trim();
    var pickFirst = options && options.pickFirst;
    if (trimmed && VX.activity && VX.activity.record) VX.activity.record("search");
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
      if (!results.length) setStatus("empty", "No places match that search.");
      else setStatus(null, "");
      if (pickFirst && results.length) {
        var input = document.getElementById("search-input");
        if (input) input.blur();
        VX.selectPlace(results[0].id);
      }
    }).catch(function (error) {
      VX.patch({ query: trimmed, results: [], discovery: "SEARCH" });
      setStatus(error.code === "offline" ? "offline" : "error", error.message || "Search is unavailable.");
    });
  };

  VX.selectPlace = function (id) {
    var item = VX.data.place(id);
    if (!item) return;
    if (VX.activity && VX.activity.record) VX.activity.record("place");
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
    if (VX.search && VX.search.setOpen) VX.search.setOpen(false);
    var input = document.getElementById("search-input");
    if (input) input.blur();
    setStatus(null, "");
  };

  VX.selectLivePlace = function (feature) {
    if (!feature) return;
    var props = feature.properties || {};
    var coords = feature.geometry && feature.geometry.coordinates ? feature.geometry.coordinates : null;
    if (!coords && feature.lngLat) coords = [feature.lngLat.lng, feature.lngLat.lat];
    if (!coords) return;
    var title = props.title || props.name || props.place || props.eventname || "Live point";
    var item = VX.data.remember({
      id: "vx:place:live:" + (props.id || title) + ":" + Number(coords[0]).toFixed(4) + "," + Number(coords[1]).toFixed(4),
      title: title,
      category: props.provider || props.category || "Live",
      center: [Number(coords[0]), Number(coords[1])],
      country_code: "",
      country_name: props.country || "",
      summary: title,
      provenance: {
        provider: props.provider || "live",
        licence: "Provider feed",
        attribution: props.provider || "Live map point",
        retrieved_at: new Date().toISOString(),
        freshness: "live",
        coverage: "view",
        is_mock: false,
      },
    });
    VX.selectPlace(item.id);
  };

  VX.closePlace = function () {
    var state = VX.getState();
    if (VX.clearRoute) VX.clearRoute();
    VX.patch({
      selectedId: null,
      discovery: state.query ? "SEARCH" : (state.permission === "GRANTED" ? "LOCAL" : "GLOBAL"),
    });
  };

  function routeOrigin() {
    var state = VX.getState();
    if (state.permission === "GRANTED" && state.userLocation) {
      return { lat: state.userLocation[1], lon: state.userLocation[0] };
    }
    return { lat: 18.4655, lon: -66.1057 };
  }

  VX.requestDirections = function (place) {
    if (!place || !place.center) return;
    var keys = window.VISIOX_KEYS || {};
    var key = keys.TOMTOM_API_KEY ? String(keys.TOMTOM_API_KEY) : "";
    var from = routeOrigin();
    var toLat = Number(place.center[1]);
    var toLon = Number(place.center[0]);
    if (!key || !isFinite(toLat) || !isFinite(toLon)) {
      if (VX.search && VX.search.setRoute) VX.search.setRoute(place.id, "Directions are unavailable.");
      return;
    }
    if (VX.search && VX.search.setRoute) VX.search.setRoute(place.id, "Finding a route.");
    var url = "https://api.tomtom.com/routing/1/calculateRoute/" + from.lat + "," + from.lon + ":" + toLat + "," + toLon + "/json?key=" + encodeURIComponent(key);
    fetch(url).then(function (response) {
      if (!response.ok) throw new Error("route");
      return response.json();
    }).then(function (body) {
      var route = body && body.routes && body.routes[0];
      var points = route && route.legs && route.legs[0] && route.legs[0].points;
      if (!route || !points || !points.length) throw new Error("route");
      var coordinates = points.map(function (point) { return [point.longitude, point.latitude]; });
      if (VX.map && VX.map.showRoute) VX.map.showRoute(coordinates);
      var summary = route.summary || {};
      var meters = Number(summary.lengthInMeters) || 0;
      var seconds = Number(summary.travelTimeInSeconds) || 0;
      var distance = meters >= 1000 ? (meters / 1000).toFixed(meters >= 10000 ? 0 : 1) + " km" : Math.round(meters) + " m";
      var minutes = Math.max(1, Math.round(seconds / 60));
      var eta = minutes >= 60 ? Math.floor(minutes / 60) + " h " + (minutes % 60) + " min" : minutes + " min";
      if (VX.search && VX.search.setRoute) VX.search.setRoute(place.id, eta + " · " + distance);
    }).catch(function () {
      if (VX.map && VX.map.clearRoute) VX.map.clearRoute();
      if (VX.search && VX.search.setRoute) VX.search.setRoute(place.id, "No driving route from the default origin.");
    });
  };

  VX.clearRoute = function () {
    if (VX.map && VX.map.clearRoute) VX.map.clearRoute();
    var selected = VX.getState().selectedId;
    if (VX.search && VX.search.setRoute) VX.search.setRoute(selected, "");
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
      if (quakeNote) quakeNote.remove();
      return;
    }
    if (VX.activity && VX.activity.record) VX.activity.record("layer");
    map.dataset.earthquakes = "loading";
    button.setAttribute("aria-pressed", "true");
    VX.data.earthquakes().then(function (geojson) {
      VX.patch({ layers: ["basemap", "usgs-earthquakes"] });
      VX.map.showQuakes(geojson.features || []);
      map.dataset.earthquakes = "ready";
      var note = document.createElement("p");
      note.id = "quake-credit";
      note.textContent = "Credit: U.S. Geological Survey. U.S. public domain.";
      document.getElementById("layer-panel").appendChild(note);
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
    syncYou();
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
  VX.onTheme = function () {
    if (VX.map && VX.map.syncTheme) VX.map.syncTheme();
    else if (VX.map) VX.map.restyle();
    syncYou();
  };
  VX.subscribe(render);
  render();
  if (VX.getState().permission !== "GRANTED") VX.loadDiscovery("GLOBAL");
  if (VX.geocore && VX.geocore.connect) VX.geocore.connect();

  function sampleLayers(panel) {
    var start = performance.now();
    var last = start;
    var frames = [];
    var opacities = [];
    function tick(now) {
      frames.push(Math.round(now - last));
      last = now;
      opacities.push(window.getComputedStyle(panel).opacity);
      if (now - start < 420) window.requestAnimationFrame(tick);
      else {
        window.__visioxLayerMotion = {
          frames: frames.length,
          distinctOpacities: opacities.filter(function (value, index) { return opacities.indexOf(value) === index; }).length,
          duration: window.getComputedStyle(panel).transitionDuration,
          timing: window.getComputedStyle(panel).transitionTimingFunction,
        };
      }
    }
    window.requestAnimationFrame(tick);
  }

  function fadeBackdrop(open) {
    var el = document.getElementById("layer-backdrop");
    if (!el) return;
    if (el._vxHide) {
      window.clearTimeout(el._vxHide.timer);
      el.removeEventListener("transitionend", el._vxHide.onEnd);
      el._vxHide = null;
    }
    if (open) {
      el.hidden = false;
      el.classList.remove("is-leaving");
      if (el.classList.contains("is-in")) return;
      el.classList.remove("is-in");
      void el.offsetWidth;
      var stamp = (el._vxEnter || 0) + 1;
      el._vxEnter = stamp;
      window.requestAnimationFrame(function () {
        if (el._vxEnter !== stamp) return;
        void el.offsetWidth;
        window.requestAnimationFrame(function () {
          if (el._vxEnter !== stamp) return;
          el.classList.add("is-in");
        });
      });
      return;
    }
    if (el.hidden) return;
    el._vxEnter = (el._vxEnter || 0) + 1;
    el.classList.remove("is-in");
    el.classList.add("is-leaving");
    var finished = false;
    var timer = 0;
    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      el.removeEventListener("transitionend", onEnd);
      el.hidden = true;
      el.classList.remove("is-leaving");
      el._vxHide = null;
    }
    function onEnd(event) {
      if (event.target !== el || event.propertyName !== "opacity") return;
      finish();
    }
    el.addEventListener("transitionend", onEnd);
    timer = window.setTimeout(finish, reducedMotion() ? 120 : 600);
    el._vxHide = { timer: timer, onEnd: onEnd };
  }

  function setLayersOpen(open) {
    var panel = document.getElementById("layer-panel");
    var button = document.getElementById("layers-button");
    if (open) {
      VX.motion.enter(panel);
      fadeBackdrop(true);
      button.setAttribute("aria-expanded", "true");
      sampleLayers(panel);
    } else {
      VX.motion.leave(panel, function () {
        button.setAttribute("aria-expanded", "false");
      });
      fadeBackdrop(false);
    }
  }

  document.getElementById("layers-button").addEventListener("click", function () {
    var panel = document.getElementById("layer-panel");
    var open = panel.classList.contains("is-in") && !panel.classList.contains("is-leaving");
    setLayersOpen(!open);
  });
  document.getElementById("layers-close").addEventListener("click", function () { setLayersOpen(false); });
  document.getElementById("layer-backdrop").addEventListener("click", function () { setLayersOpen(false); });
  document.querySelectorAll(".map-mode-card").forEach(function (button) {
    button.addEventListener("click", function () {
      var mode = button.getAttribute("data-basemap");
      if (VX.map && VX.map.setBasemap) VX.map.setBasemap(mode, true);
    });
  });
  document.getElementById("view-globe").addEventListener("click", function () {
    VX.map.setProjection("globe", true);
    window.setTimeout(syncYou, 220);
  });
  document.getElementById("view-mercator").addEventListener("click", function () {
    VX.map.setProjection("mercator", true);
    window.setTimeout(syncYou, 220);
  });
  document.getElementById("pitch-toggle").addEventListener("click", function () {
    var button = document.getElementById("pitch-toggle");
    var on = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.textContent = on ? "2D" : "3D";
    button.setAttribute("aria-label", on ? "2D view" : "3D view");
    if (VX.map && VX.map.setTilt) VX.map.setTilt(on);
  });
  document.getElementById("layer-usgs").addEventListener("click", toggleQuakes);
  document.querySelectorAll("[data-live-layer]").forEach(function (button) {
    button.addEventListener("click", function () {
      var provider = button.getAttribute("data-live-layer");
      var on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", on ? "true" : "false");
      if (VX.geocore && VX.geocore.setLayer) VX.geocore.setLayer(provider, on);
    });
  });
  VX.setAvatar = function (url) {
    ["you-avatar-img", "you-hero-img"].forEach(function (id) {
      var img = document.getElementById(id);
      if (!img) return;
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
  if (VX.profile) VX.profile.start();
  document.getElementById("you-map-view").addEventListener("click", function () {
    var globe = document.getElementById("stage").dataset.projection !== "mercator";
    VX.map.setProjection(globe ? "mercator" : "globe", true);
    window.setTimeout(syncYou, 220);
  });
  document.getElementById("section-close").addEventListener("click", function () {
    if (window.VisioAppSettings && window.VisioAppSettings.isOpen && window.VisioAppSettings.isOpen()) {
      window.VisioAppSettings.close();
      return;
    }
    VX.patch({ section: "MAP" });
  });
  document.getElementById("location-close").addEventListener("click", function () {
    VX.location.skip();
  });
})(window.VisioX = window.VisioX || {});
