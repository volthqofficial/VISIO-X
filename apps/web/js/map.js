(function (VX) {
  var map = null;
  var markers = [];
  var quakeMarkers = [];
  var userMarker = null;

  function color(name, fallback) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  function setReady(value) {
    var node = document.getElementById("map");
    if (node) node.dataset.mapReady = value ? "true" : "false";
  }

  function clear(list) {
    list.forEach(function (marker) { marker.remove(); });
    list.length = 0;
  }

  function dot(fill, label, placeId, size) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "marker";
    button.style.background = fill;
    if (size) {
      button.style.width = size + "px";
      button.style.height = size + "px";
    }
    button.setAttribute("aria-label", label);
    if (placeId) {
      button.dataset.testid = "place-marker";
      button.dataset.placeId = placeId;
      button.addEventListener("click", function (event) {
        event.stopPropagation();
        if (VX.selectPlace) VX.selectPlace(placeId);
      });
    }
    return button;
  }

  function renderPlaces(state) {
    clear(markers);
    if (!map) return;
    state.results.forEach(function (item) {
      var selected = item.id === state.selectedId;
      var fill = selected ? color("--vx-map-selected", "#f4f6f8") : "#8b939c";
      var marker = new maplibregl.Marker({ element: dot(fill, item.title, item.id, selected ? 12 : 8) })
        .setLngLat(item.center)
        .addTo(map);
      markers.push(marker);
    });
  }

  function renderUser(state) {
    if (userMarker) userMarker.remove();
    userMarker = null;
    if (!map || !state.userLocation) return;
    userMarker = new maplibregl.Marker({
      element: dot(color("--vx-map-user-location", "#d7dbe0"), "Your location", "", 12),
    }).setLngLat(state.userLocation).addTo(map);
  }

  var projection = "globe";
  var quakeData = { type: "FeatureCollection", features: [] };
  var quakeOn = false;
  var stars = [];
  var starFrame = 0;
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var stableBearing = 0;
  var stablePitch = 0;
  var stableRoll = 0;

  var GLOBE_SKY = {
    "sky-color": "#000000",
    "horizon-color": "#14181c",
    "fog-color": "#07090c",
    "fog-ground-blend": 0.1,
    "horizon-fog-blend": 0.18,
    "sky-horizon-blend": 0.3,
    "atmosphere-blend": 0.12,
  };
  var FLAT_SKY = {
    "sky-color": "#07090c",
    "horizon-color": "#07090c",
    "fog-color": "#07090c",
    "fog-ground-blend": 0,
    "horizon-fog-blend": 0,
    "sky-horizon-blend": 0,
    "atmosphere-blend": 0,
  };

  function readSavedView() {
    try {
      var saved = window.localStorage.getItem("visiox-map-view");
      return saved === "mercator" ? "mercator" : "globe";
    } catch {
      return "globe";
    }
  }

  function seedStars(width, height) {
    stars = [];
    var count = Math.round((width * height) / 9000);
    var i;
    for (i = 0; i < count; i += 1) {
      var n = Math.sin(i * 12.9898) * 43758.5453;
      var n2 = Math.sin(i * 78.233) * 24634.6345;
      stars.push({
        x: (n - Math.floor(n)),
        y: (n2 - Math.floor(n2)),
        r: 0.4 + ((i * 17) % 10) / 10,
        phase: (i % 20) / 3,
        alpha: 0.35 + ((i * 13) % 8) / 16,
      });
    }
  }

  function globeDisc() {
    if (!map) return null;
    var canvas = map.getCanvas();
    var center = map.project(map.getCenter());
    var lng = map.getCenter().lng;
    var lat = map.getCenter().lat;
    var lo = 1;
    var hi = 170;
    var radius = 0;
    var step;
    for (step = 0; step < 16; step += 1) {
      var mid = (lo + hi) / 2;
      var edge = map.project([lng + mid, lat]);
      var inner = map.project([lng + mid * 0.96, lat]);
      var outer = Math.hypot(edge.x - center.x, edge.y - center.y);
      var innerD = Math.hypot(inner.x - center.x, inner.y - center.y);
      if (outer - innerD < 0.8) hi = mid;
      else {
        lo = mid;
        radius = outer;
      }
    }
    if (!radius) radius = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.42;
    return { x: center.x, y: center.y, r: radius };
  }

  function shortestAngle(next, prev) {
    var delta = next - prev;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    return delta;
  }

  function cameraAngle() {
    if (!map) return 0;
    var bearing = map.getBearing() || 0;
    var roll = map.getRoll ? map.getRoll() || 0 : 0;
    return bearing + roll;
  }

  function orientStars() {
    var canvas = document.getElementById("starfield");
    if (!canvas || !map) return;
    var angle = cameraAngle();
    canvas.style.transform = "rotate(" + angle + "deg)";
    canvas.dataset.bearing = String(Math.round(angle * 10) / 10);
  }

  // MapLibre's gesture end snaps a globe back to bearing 0 in one frame
  // (bearingSnap, plus a bad sample when a finger lifts). Keep the bearing
  // the gesture already showed. A real north reset can still easeTo over
  // many small frames. Pitch and rotate share one update: the larger axis wins
  // so a twist does not also tilt, and a tilt does not also spin.
  function guardCamera(next) {
    if (!next) return {};
    try {
    var proposedBearing = typeof next.bearing === "number" ? next.bearing : stableBearing;
    var proposedPitch = typeof next.pitch === "number" ? next.pitch : stablePitch;
    var proposedRoll = typeof next.roll === "number" ? next.roll : stableRoll;
    var patch = {};
    var bearingDelta = shortestAngle(proposedBearing, stableBearing);
    var pitchDelta = proposedPitch - stablePitch;
    if (Math.abs(bearingDelta) > 0.8 && Math.abs(pitchDelta) > 0.8) {
      if (Math.abs(bearingDelta) >= Math.abs(pitchDelta)) patch.pitch = stablePitch;
      else patch.bearing = stableBearing;
    }
    var keptBearing = patch.bearing !== undefined ? patch.bearing : proposedBearing;
    bearingDelta = shortestAngle(keptBearing, stableBearing);
    var snappedNorth = Math.abs(keptBearing) < 0.75 && Math.abs(stableBearing) > 4 && Math.abs(bearingDelta) > 4;
    if (snappedNorth || Math.abs(bearingDelta) > 48) {
      patch.bearing = stableBearing;
      keptBearing = stableBearing;
    }
    var rollDelta = shortestAngle(proposedRoll, stableRoll);
    var snappedRoll = Math.abs(proposedRoll) < 0.75 && Math.abs(stableRoll) > 4 && Math.abs(rollDelta) > 4;
    if (snappedRoll || Math.abs(rollDelta) > 48) patch.roll = stableRoll;
    stableBearing = keptBearing;
    stablePitch = patch.pitch !== undefined ? patch.pitch : proposedPitch;
    stableRoll = patch.roll !== undefined ? patch.roll : proposedRoll;
    return patch;
    } catch {
      return {};
    }
  }

  function drawStars(now) {
    var canvas = document.getElementById("starfield");
    if (!canvas || canvas.hidden || !map) return;
    var stage = document.getElementById("stage");
    var width = stage.clientWidth;
    var height = stage.clientHeight;
    var ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      seedStars(width, height);
    }
    var ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    applyGlobeMask();
    var i;
    for (i = 0; i < stars.length; i += 1) {
      var star = stars[i];
      var x = star.x * width;
      var y = star.y * height;
      var twinkle = reducedMotion.matches ? 1 : 0.72 + 0.28 * Math.sin(now * 0.00035 + star.phase);
      ctx.globalAlpha = star.alpha * twinkle;
      ctx.fillStyle = "#f4f1ea";
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    orientStars();
  }

  function starLoop(now) {
    drawStars(now || performance.now());
    if (projection === "globe" && !reducedMotion.matches) {
      starFrame = window.requestAnimationFrame(starLoop);
    } else {
      starFrame = 0;
    }
  }

  function applyGlobeMask() {
    if (!map) return;
    var canvas = map.getCanvas();
    if (projection !== "globe") {
      canvas.style.webkitMaskImage = "none";
      canvas.style.maskImage = "none";
      return;
    }
    var disc = globeDisc();
    if (!disc) return;
    var mask = "radial-gradient(circle at " + disc.x + "px " + disc.y + "px, #000 0 " + disc.r + "px, transparent " + (disc.r + 1.5) + "px)";
    canvas.style.webkitMaskImage = mask;
    canvas.style.maskImage = mask;
  }

  function setStars(on) {
    var canvas = document.getElementById("starfield");
    var stage = document.getElementById("stage");
    if (!canvas || !stage) return;
    canvas.hidden = !on;
    stage.dataset.stars = on ? "on" : "off";
    if (starFrame) {
      window.cancelAnimationFrame(starFrame);
      starFrame = 0;
    }
    if (on) starLoop(performance.now());
    else {
      var ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function paintSky() {
    if (!map) return;
    var water = color("--vx-map-water", "#07090c");
    if (projection === "globe") map.setSky(GLOBE_SKY);
    else {
      FLAT_SKY["sky-color"] = water;
      FLAT_SKY["horizon-color"] = water;
      FLAT_SKY["fog-color"] = water;
      map.setSky(FLAT_SKY);
    }
  }

  function markProjection() {
    var type = projection === "mercator" ? "mercator" : "globe";
    var node = document.getElementById("map");
    var stage = document.getElementById("stage");
    if (node) node.dataset.projection = type;
    if (stage) stage.dataset.projection = type;
    var globe = document.getElementById("view-globe");
    var flat = document.getElementById("view-mercator");
    if (globe) globe.setAttribute("aria-pressed", type === "globe" ? "true" : "false");
    if (flat) flat.setAttribute("aria-pressed", type === "mercator" ? "true" : "false");
  }

  function commitProjection() {
    if (!map) return;
    map.setProjection({ type: projection === "mercator" ? "mercator" : "globe" });
    paintSky();
    markProjection();
    setStars(projection === "globe");
    if (quakeOn) ensureQuakes();
  }

  function ensureQuakes() {
    if (!map || !map.isStyleLoaded()) return;
    if (!map.getSource("quakes")) map.addSource("quakes", { type: "geojson", data: quakeData });
    else map.getSource("quakes").setData(quakeData);
    if (!map.getLayer("quakes")) {
      map.addLayer({
        id: "quakes",
        type: "circle",
        source: "quakes",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["coalesce", ["get", "mag"], 2.5], 2, 3.5, 5, 7, 7, 12],
          "circle-color": "#F5A524",
          "circle-opacity": 0.95,
          "circle-stroke-width": ["interpolate", ["linear"], ["coalesce", ["get", "mag"], 2.5], 2, 4, 7, 9],
          "circle-stroke-color": "rgba(245, 165, 36, 0.38)",
          "circle-stroke-opacity": 0.9,
        },
      });
    }
  }

  VX.map = {
    raw: null,
    start: function (state) {
      map = new maplibregl.Map({
        container: "map",
        style: VX.data.style(),
        center: state.center,
        zoom: state.zoom,
        bearing: 0,
        pitch: 0,
        bearingSnap: 0,
        pitchWithRotate: false,
        transformCameraUpdate: guardCamera,
        attributionControl: { compact: true },
        maplibreLogo: false,
        canvasContextAttributes: { preserveDrawingBuffer: true, alpha: true, failIfMajorPerformanceCaveat: false },
      });
      VX.map.raw = map;
      projection = readSavedView();
      function collapseAttribution() {
        var node = document.querySelector(".maplibregl-ctrl-attrib");
        if (!node) return;
        node.classList.add("maplibregl-compact");
        node.classList.remove("maplibregl-compact-show");
        node.removeAttribute("open");
      }
      map.on("load", function () {
        stableBearing = map.getBearing() || 0;
        stablePitch = map.getPitch() || 0;
        stableRoll = map.getRoll ? map.getRoll() || 0 : 0;
        commitProjection();
        collapseAttribution();
        orientStars();
        setReady(true);
      });
      map.on("move", orientStars);
      map.on("rotate", orientStars);
      map.on("pitch", orientStars);
      map.on("resize", collapseAttribution);
      map.on("click", function (event) {
        if (document.body.dataset.sectionOpen === "1") return;
        var original = event && event.originalEvent;
        var target = original && original.target;
        if (target && target.closest && target.closest(".marker, .maplibregl-marker")) return;
        if (!VX.getState || VX.getState().sheet !== "EXPANDED") return;
        if (VX.sheet && VX.sheet.collapse) VX.sheet.collapse();
      });
      map.on("dragend", function () {
        var center = map.getCenter();
        VX.patch({
          mapMode: "MANUAL",
          center: [center.lng, center.lat],
          zoom: map.getZoom(),
          animate: false,
        });
      });
    },
    sync: function (state, previous) {
      if (!map) return;
      var moved = !previous || previous.center[0] !== state.center[0] || previous.center[1] !== state.center[1] || previous.zoom !== state.zoom;
      if (moved && (state.animate || state.mapMode !== "MANUAL")) {
        map.flyTo({ center: state.center, zoom: state.zoom, speed: 0.85, curve: 1.4, essential: false });
        if (state.animate) VX.patch({ animate: false });
      }
      if (!previous || previous.results !== state.results || previous.selectedId !== state.selectedId) renderPlaces(state);
      if (!previous || previous.userLocation !== state.userLocation) renderUser(state);
    },
    restyle: function () {
      if (!map) return;
      map.setStyle(VX.data.style());
      map.once("style.load", function () {
        commitProjection();
        if (quakeOn) ensureQuakes();
      });
    },
    setProjection: function (type, animate) {
      var next = type === "mercator" ? "mercator" : "globe";
      if (next === projection && map) {
        commitProjection();
        return;
      }
      projection = next;
      try { window.localStorage.setItem("visiox-map-view", projection); } catch { /* storage blocked */ }
      if (!map) return;
      if (!animate || reducedMotion.matches) {
        commitProjection();
        return;
      }
      var canvas = map.getCanvas();
      canvas.style.transition = "opacity 0.36s cubic-bezier(0.16, 1, 0.3, 1)";
      canvas.style.opacity = "0.15";
      window.setTimeout(function () {
        commitProjection();
        canvas.style.opacity = "1";
      }, 160);
    },
    resize: function () { if (map) map.resize(); },
    showQuakes: function (features) {
      clear(quakeMarkers);
      quakeOn = true;
      quakeData = { type: "FeatureCollection", features: features || [] };
      ensureQuakes();
    },
    hideQuakes: function () {
      quakeOn = false;
      quakeData = { type: "FeatureCollection", features: [] };
      if (map && map.getSource("quakes")) map.getSource("quakes").setData(quakeData);
      if (map && map.getLayer("quakes")) map.removeLayer("quakes");
    },
    quakeCount: function () { return quakeData.features.length; },
  };
})(window.VisioX = window.VisioX || {});
