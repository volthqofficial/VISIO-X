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
  var basemap = "satellite";
  var userGesture = false;
  var terrainOn = false;
  var quakeData = { type: "FeatureCollection", features: [] };
  var routeOn = false;
  var routeCoords = null;
  var quakeOn = false;
  var stars = [];
  var starFrame = 0;
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var stableBearing = 0;
  var stablePitch = 0;
  var stableRoll = 0;
  var stableZoom = 1.5;
  var stableCenter = { lng: 0, lat: 20 };
  var lastDisc = null;

  var GLOBE_SKY = {
    "sky-color": "#02060c",
    "horizon-color": "#8ec5ff",
    "fog-color": "#0a1c30",
    "fog-ground-blend": 0.06,
    "horizon-fog-blend": 0.5,
    "sky-horizon-blend": 0.75,
    "atmosphere-blend": 0.9,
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

  function finitePoint(point) {
    return !!point && isFinite(point.x) && isFinite(point.y);
  }

  function globeDisc() {
    if (!map) return lastDisc;
    var canvas = map.getCanvas();
    var center = map.project(map.getCenter());
    if (!finitePoint(center)) return lastDisc;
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
      if (!finitePoint(edge) || !finitePoint(inner)) continue;
      var outer = Math.hypot(edge.x - center.x, edge.y - center.y);
      var innerD = Math.hypot(inner.x - center.x, inner.y - center.y);
      if (!isFinite(outer) || !isFinite(innerD)) continue;
      if (outer - innerD < 0.8) hi = mid;
      else {
        lo = mid;
        radius = outer;
      }
    }
    /* A pitched pan toward a pole used to collapse this radius to a few
       dozen pixels and mask the whole sphere away. Keep the last disc
       that actually covered the globe. */
    if (!radius || radius < 96) return lastDisc || {
      x: center.x,
      y: center.y,
      r: Math.min(canvas.clientWidth, canvas.clientHeight) * 0.42,
    };
    lastDisc = { x: center.x, y: center.y, r: radius };
    return lastDisc;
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
  //
  // A pitched pan also adds log2(cos lat) to zoom in that same update. Near a
  // pole that drops zoom by a couple of levels at once, the disc mask shrinks
  // to a dot, and the sphere reads as blank until tiles reload. A bad inertia
  // sample then jumps pitch to 0 and the center back toward the Americas in
  // one frame. Hold zoom, pitch, and center to the previous frame when the
  // step is too big for a finger to have moved.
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
    var keptPitch = patch.pitch !== undefined ? patch.pitch : proposedPitch;
    // A finger tilt moves a few degrees a frame. One sample that flattens
    // the globe is the snap back to a top-down view, so leave pitch alone.
    if (stablePitch > 12 && keptPitch < 8 && stablePitch - keptPitch > 10) {
      keptPitch = stablePitch;
      patch.pitch = keptPitch;
    }
    var proposedZoom = typeof next.zoom === "number" && isFinite(next.zoom) ? next.zoom : stableZoom;
    var zoomStep = proposedZoom - stableZoom;
    if (userGesture && zoomStep < -1.4) proposedZoom = stableZoom - 1.4;
    if (proposedZoom < 0.5) proposedZoom = 0.5;
    if (Math.abs(proposedZoom - next.zoom) > 0.001) patch.zoom = proposedZoom;
    var center = next.center;
    var proposedLng = center && typeof center.lng === "number" && isFinite(center.lng) ? center.lng : stableCenter.lng;
    var proposedLat = center && typeof center.lat === "number" && isFinite(center.lat) ? center.lat : stableCenter.lat;
    var latStep = proposedLat - stableCenter.lat;
    var lngStep = shortestAngle(proposedLng, stableCenter.lng);
    var keptLat = proposedLat;
    var keptLng = proposedLng;
    if (userGesture) {
      var zoom = stableZoom || 1;
      var maxLat = zoom >= 6 ? Math.max(0.45, 10 / Math.pow(2, zoom - 5)) : 18;
      var maxLng = zoom >= 6 ? Math.max(0.7, 16 / Math.pow(2, zoom - 5)) : 28;
      if (Math.abs(latStep) > maxLat || Math.abs(lngStep) > maxLng) {
        keptLat = stableCenter.lat;
        keptLng = stableCenter.lng;
      }
    }
    if (Math.abs(keptLat) > 85) keptLat = keptLat < 0 ? -85 : 85;
    if (Math.abs(keptLat - proposedLat) > 0.01 || Math.abs(shortestAngle(keptLng, proposedLng)) > 0.01) {
      patch.center = new maplibregl.LngLat(keptLng, keptLat);
    }
    stableBearing = keptBearing;
    stablePitch = keptPitch;
    stableRoll = patch.roll !== undefined ? patch.roll : proposedRoll;
    stableZoom = patch.zoom !== undefined ? patch.zoom : proposedZoom;
    stableCenter = { lng: keptLng, lat: keptLat };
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

  function readBasemap() {
    return VX.data && VX.data.basemap ? VX.data.basemap() : "satellite";
  }

  function tileXY(z, x, y, px, py, size) {
    var n = Math.pow(2, z);
    var lng = ((x + (px + 0.5) / size) / n) * 360 - 180;
    var merc = Math.PI * (1 - 2 * (y + (py + 0.5) / size) / n);
    var lat = Math.atan(Math.sinh(merc)) * 180 / Math.PI;
    return { lat: lat, lng: lng };
  }

  function emptyTile() {
    var canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, 256, 256);
    return canvas;
  }

  function canvasBytes(canvas) {
    return new Promise(function (resolve) {
      if (canvas.convertToBlob) {
        canvas.convertToBlob({ type: "image/png" }).then(function (blob) {
          return blob.arrayBuffer();
        }).then(resolve).catch(function () { resolve(new ArrayBuffer(0)); });
        return;
      }
      if (!canvas.toBlob) {
        resolve(new ArrayBuffer(0));
        return;
      }
      canvas.toBlob(function (blob) {
        if (!blob) {
          resolve(new ArrayBuffer(0));
          return;
        }
        blob.arrayBuffer().then(resolve).catch(function () { resolve(new ArrayBuffer(0)); });
      }, "image/png");
    });
  }

  var nightCache = {};
  var emptyNight = null;

  function nightStamp() {
    return new Date().toISOString().slice(0, 16);
  }

  function processNightTile(bitmap, z, x, y) {
    var size = 256;
    var canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(size, size) : document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return emptyTile();
    ctx.drawImage(bitmap, 0, 0, size, size);
    var image = ctx.getImageData(0, 0, size, size);
    var pixels = image.data;
    var sun = sunPoint(new Date());
    var py;
    var px;
    for (py = 0; py < size; py += 1) {
      for (px = 0; px < size; px += 1) {
        var geo = tileXY(z, x, y, px, py, size);
        var elev = Math.asin(Math.max(-1, Math.min(1, solarSin(geo.lat, geo.lng, sun)))) * 180 / Math.PI;
        var night = Math.max(0, Math.min(1, (1.6 - elev) / 5.2));
        var i = (py * size + px) * 4;
        if (night <= 0.02) {
          pixels[i + 3] = 0;
          continue;
        }
        var lum = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        if (lum < 102) {
          pixels[i + 3] = 0;
          continue;
        }
        var t = Math.max(0, Math.min(1, (lum - 102) / 110));
        t = t * t;
        pixels[i] = 255;
        pixels[i + 1] = Math.round(176 + t * 68);
        pixels[i + 2] = Math.round(58 + t * 152);
        pixels[i + 3] = Math.round(night * (70 + t * 185));
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function registerNightProtocol() {
    if (!window.maplibregl || !maplibregl.addProtocol || registerNightProtocol.done) return;
    registerNightProtocol.done = true;
    maplibregl.addProtocol("nightlights", function (params) {
      var url = params && params.url ? String(params.url) : "";
      var path = url.replace(/^nightlights:\/\//, "").split("?")[0];
      var parts = path.split("/");
      var z = Number(parts[0]);
      var y = Number(parts[1]);
      var x = Number(parts[2]);
      var key = nightStamp() + ":" + z + "/" + y + "/" + x;
      if (nightCache[key]) return nightCache[key];
      var job = Promise.resolve().then(function () {
        if (!isFinite(z) || !isFinite(x) || !isFinite(y) || z < 0 || z > 8) {
          if (!emptyNight) emptyNight = canvasBytes(emptyTile());
          return emptyNight;
        }
        var tile = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/" + z + "/" + y + "/" + x + ".png";
        return fetch(tile, { mode: "cors" }).then(function (response) {
          if (!response.ok) throw new Error("night tile");
          return response.blob();
        }).then(function (blob) {
          return createImageBitmap(blob);
        }).then(function (bitmap) {
          return canvasBytes(processNightTile(bitmap, z, x, y));
        }).catch(function () {
          if (!emptyNight) emptyNight = canvasBytes(emptyTile());
          return emptyNight;
        });
      });
      nightCache[key] = job.then(function (data) { return { data: data }; });
      return nightCache[key];
    });
  }

  function sunPoint(date) {
    var rad = Math.PI / 180;
    var start = Date.UTC(date.getUTCFullYear(), 0, 0);
    var day = (date.getTime() - start) / 86400000;
    var gamma = (2 * Math.PI / 365) * (day - 1 + (date.getUTCHours() - 12) / 24);
    var eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
    var decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    var minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
    var lng = -15 * ((minutes + eqtime) / 60 - 12);
    if (lng < -180) lng += 360;
    if (lng > 180) lng -= 360;
    return { lat: decl / rad, lng: lng };
  }

  function solarSin(lat, lng, sun) {
    var rad = Math.PI / 180;
    return Math.sin(lat * rad) * Math.sin(sun.lat * rad) + Math.cos(lat * rad) * Math.cos(sun.lat * rad) * Math.cos((lng - sun.lng) * rad);
  }

  var shadeCache = "";
  var shadeStamp = "";
  function nightShadeUrl(date) {
    var when = date || new Date();
    var stamp = when.toISOString().slice(0, 16);
    if (shadeCache && shadeStamp === stamp) return shadeCache;
    var sun = sunPoint(when);
    var canvas = document.createElement("canvas");
    canvas.width = 1440;
    canvas.height = 720;
    var ctx = canvas.getContext("2d");
    if (!ctx) return "";
    var image = ctx.createImageData(canvas.width, canvas.height);
    var pixels = image.data;
    for (var y = 0; y < canvas.height; y += 1) {
      var lat = 90 - (y + 0.5) / canvas.height * 180;
      for (var x = 0; x < canvas.width; x += 1) {
        var lng = (x + 0.5) / canvas.width * 360 - 180;
        var elev = Math.asin(Math.max(-1, Math.min(1, solarSin(lat, lng, sun)))) * 180 / Math.PI;
        var t = Math.max(0, Math.min(1, (8 - elev) / 16));
        var opacity = t <= 0 ? 0 : t * t * (3 - 2 * t) * 0.64;
        var i = (y * canvas.width + x) * 4;
        pixels[i] = 8;
        pixels[i + 1] = 18;
        pixels[i + 2] = 36;
        pixels[i + 3] = Math.round(opacity * 255);
      }
    }
    ctx.putImageData(image, 0, 0);
    shadeCache = canvas.toDataURL("image/png");
    shadeStamp = stamp;
    return shadeCache;
  }

  function ensureNightLayers() {
    if (!map || basemap !== "satellite" || map.getLayer("night-shade-soft")) return;
    var coordinates = [[-180, 85.0511], [180, 85.0511], [180, -85.0511], [-180, -85.0511]];
    var url = nightShadeUrl(new Date());
    if (!url) return;
    if (map.getSource("night-soft")) map.getSource("night-soft").updateImage({ url: url, coordinates: coordinates });
    else map.addSource("night-soft", { type: "image", url: url, coordinates: coordinates });
    var before = map.getLayer("night-lights") ? "night-lights" : (map.getLayer("labels") ? "labels" : undefined);
    map.addLayer({
      id: "night-shade-soft",
      type: "raster",
      source: "night-soft",
      paint: { "raster-opacity": 1, "raster-fade-duration": 0, "raster-resampling": "linear" },
    }, before);
  }

  function syncNight() {
    if (!map) return;
    var hide = document.documentElement.getAttribute("data-theme") === "light" || basemap !== "satellite";
    try {
      if (basemap === "satellite" && map.getSource("night")) ensureNightLayers();
      window.setTimeout(function () {
        if (!map || !map.getSource("night-soft")) return;
        try {
          map.getSource("night-soft").updateImage({
            url: nightShadeUrl(new Date()),
            coordinates: [[-180, 85.0511], [180, 85.0511], [180, -85.0511], [-180, -85.0511]],
          });
        } catch { /* style can reload while the shade updates */ }
      }, 0);
      if (map.getLayer("night-shade-soft")) map.setLayoutProperty("night-shade-soft", "visibility", hide ? "none" : "visible");
      if (map.getLayer("night-lights")) map.setLayoutProperty("night-lights", "visibility", hide ? "none" : "visible");
      if (map.getLayer("night-shade")) map.setLayoutProperty("night-shade", "visibility", "none");
      paintSky();
    } catch { /* style can reload while the terminator updates */ }
  }

  function ensureBuildings() {
    if (!map || basemap === "satellite" || !map.getSource("openmaptiles")) return;
    if (map.getLayer("building-3d")) return;
    try {
      map.addLayer({
        id: "building-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": document.documentElement.getAttribute("data-theme") === "light" ? "#d9cfc0" : "#2a3340",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 12],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
          "fill-extrusion-opacity": 0.85,
        },
      });
    } catch { /* buildings stay flat if the source is missing */ }
  }

  function restoreRoute() {
    if (!routeOn || !map || !routeCoords || routeCoords.length < 2) return;
    try {
      var data = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: routeCoords } };
      if (map.getSource("route")) map.getSource("route").setData(data);
      else map.addSource("route", { type: "geojson", data: data });
      if (!map.getLayer("route-glow")) {
        map.addLayer({
          id: "route-glow",
          type: "line",
          source: "route",
          paint: { "line-color": "#5ec8ff", "line-width": 10, "line-opacity": 0.35, "line-blur": 1.4 },
        });
      }
      if (!map.getLayer("route-line")) {
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          paint: { "line-color": "#7ad7ff", "line-width": 4, "line-opacity": 0.95 },
        });
      }
    } catch { /* route redraws after the next style load */ }
  }

  function applyTerrain() {
    if (!map || !map.setTerrain) return;
    try {
      if (!map.getSource("terrain")) return;
      var want = map.getPitch() >= 5;
      if (!want) {
        if (terrainOn || (map.getTerrain && map.getTerrain())) map.setTerrain(null);
        terrainOn = false;
        return;
      }
      if (terrainOn && map.getTerrain && map.getTerrain()) return;
      map.setTerrain({ source: "terrain", exaggeration: 1.35 });
      terrainOn = true;
    } catch {
      terrainOn = false;
      try { map.setTerrain(null); } catch { /* terrain stays off */ }
    }
  }

  function paintSky() {
    if (!map) return;
    var water = color("--vx-map-water", "#07090c");
    if (projection === "globe") {
      var sky = {
        "sky-color": GLOBE_SKY["sky-color"],
        "horizon-color": GLOBE_SKY["horizon-color"],
        "fog-color": GLOBE_SKY["fog-color"],
        "fog-ground-blend": GLOBE_SKY["fog-ground-blend"],
        "horizon-fog-blend": GLOBE_SKY["horizon-fog-blend"],
        "sky-horizon-blend": GLOBE_SKY["sky-horizon-blend"],
        "atmosphere-blend": GLOBE_SKY["atmosphere-blend"],
      };
      try {
        var sun = sunPoint(new Date());
        var center = map.getCenter();
        var elev = Math.asin(Math.max(-1, Math.min(1, solarSin(center.lat, center.lng, sun)))) * 180 / Math.PI;
        var day = Math.max(0, Math.min(1, (elev + 6) / 12));
        var r = Math.round(26 + day * 116);
        var g = Math.round(58 + day * 139);
        var b = Math.round(92 + day * 163);
        sky["horizon-color"] = "rgb(" + r + "," + g + "," + b + ")";
        sky["atmosphere-blend"] = 0.72 + day * 0.18;
      } catch { /* keep the default globe sky */ }
      map.setSky(sky);
    } else {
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
    markBasemap();
    setStars(projection === "globe");
    if (quakeOn) ensureQuakes();
    ensureBuildings();
    restoreRoute();
  }

  function markBasemap() {
    var node = document.getElementById("map");
    if (node) node.dataset.basemap = basemap;
    ["satellite", "explore", "minimal"].forEach(function (mode) {
      var button = document.getElementById("mode-" + mode);
      if (button) button.setAttribute("aria-pressed", mode === basemap ? "true" : "false");
    });
    var note = document.querySelector("[data-testid='dev-basemap-note']");
    if (!note) return;
    if (basemap === "explore") note.textContent = "Explore map © OpenFreeMap, OpenMapTiles, OpenStreetMap.";
    else if (basemap === "minimal") note.textContent = "Minimal map © OpenFreeMap, OpenMapTiles, OpenStreetMap.";
    else note.textContent = "Satellite imagery © Esri, Maxar, Earthstar Geographics. Labels © OpenFreeMap. Terrain from AWS Terrain Tiles. Night lights from NASA GIBS.";
  }

  function ensureQuakes() {
    if (!map) return;
    if (!map.isStyleLoaded()) {
      map.once("idle", ensureQuakes);
      return;
    }
    if (!map.getSource("quakes")) map.addSource("quakes", { type: "geojson", data: quakeData });
    else map.getSource("quakes").setData(quakeData);
    if (!map.getLayer("quakes")) {
      map.addLayer({
        id: "quakes",
        type: "circle",
        source: "quakes",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["coalesce", ["get", "mag"], 2.5], 2, 3.5, 5, 7, 7, 12],
          "circle-color": "#F59E0B",
          "circle-opacity": 0.95,
          "circle-stroke-width": ["interpolate", ["linear"], ["coalesce", ["get", "mag"], 2.5], 2, 4, 7, 9],
          "circle-stroke-color": "rgba(245, 158, 11, 0.38)",
          "circle-stroke-opacity": 0.9,
        },
      });
    }
  }

  VX.map = {
    raw: null,
    start: function (state) {
      stableZoom = state.zoom;
      stableCenter = { lng: state.center[0], lat: state.center[1] };
      registerNightProtocol();
      basemap = readBasemap();
      map = new maplibregl.Map({
        container: "map",
        style: VX.data.style(basemap),
        center: state.center,
        zoom: state.zoom,
        bearing: 0,
        pitch: 0,
        minZoom: 0.5,
        bearingSnap: 0,
        pitchWithRotate: false,
        fadeDuration: 0,
        transformCameraUpdate: guardCamera,
        attributionControl: { compact: true },
        maplibreLogo: false,
        canvasContextAttributes: { preserveDrawingBuffer: true, alpha: true, failIfMajorPerformanceCaveat: false },
      });
      VX.map.raw = map;
      projection = readSavedView();
      if (basemap === "explore") {
        map.once("load", function () { VX.map.setBasemap("explore", false); });
      }
      function collapseAttribution() {
        var node = document.querySelector(".maplibregl-ctrl-attrib");
        if (!node) return;
        node.classList.add("maplibregl-compact");
        node.classList.remove("maplibregl-compact-show");
        node.removeAttribute("open");
      }
      function lockPageScroll() {
        if (document.body.scrollTop) document.body.scrollTop = 0;
        if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0;
      }
      window.addEventListener("scroll", lockPageScroll, true);
      window.addEventListener("pointerdown", lockPageScroll, true);
      window.setTimeout(lockPageScroll, 0);
      window.setTimeout(lockPageScroll, 400);
      map.on("load", function () {
        lockPageScroll();
        var loadedCenter = map.getCenter();
        stableBearing = map.getBearing() || 0;
        stablePitch = map.getPitch() || 0;
        stableRoll = map.getRoll ? map.getRoll() || 0 : 0;
        stableZoom = map.getZoom();
        stableCenter = { lng: loadedCenter.lng, lat: loadedCenter.lat };
        terrainOn = false;
        commitProjection();
        applyTerrain();
        syncNight();
        ensureBuildings();
        restoreRoute();
        collapseAttribution();
        orientStars();
        setReady(true);
      });
      map.on("movestart", function (event) {
        if (event && event.originalEvent) userGesture = true;
      });
      map.on("move", orientStars);
      map.on("zoomend", syncNight);
      map.on("moveend", function () {
        userGesture = false;
        if (!map) return;
        var center = map.getCenter();
        stableBearing = map.getBearing() || 0;
        stablePitch = map.getPitch() || 0;
        stableRoll = map.getRoll ? map.getRoll() || 0 : 0;
        stableZoom = map.getZoom();
        stableCenter = { lng: center.lng, lat: center.lat };
        paintSky();
      });
      map.on("rotate", orientStars);
      map.on("pitch", function () {
        orientStars();
        applyTerrain();
      });
      map.on("resize", collapseAttribution);
      window.setInterval(syncNight, 60000);
      map.on("click", function (event) {
        if (document.body.dataset.sectionOpen === "1") return;
        var original = event && event.originalEvent;
        var target = original && original.target;
        if (target && target.closest && target.closest(".marker, .maplibregl-marker")) return;
        var liveIds = ["quakes", "geocore-eonet-circles", "geocore-gdacs-circles", "geocore-firms-circles", "geocore-openaq-circles", "geocore-ocm-circles", "geocore-tomtom-circles"].filter(function (id) {
          return !!map.getLayer(id);
        });
        if (liveIds.length) {
          var hits = [];
          try { hits = map.queryRenderedFeatures(event.point, { layers: liveIds }); } catch { hits = []; }
          if (hits.length && VX.selectLivePlace) {
            VX.selectLivePlace(hits[0]);
            return;
          }
        }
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
        map.flyTo({
          center: state.center,
          zoom: state.zoom,
          bearing: map.getBearing(),
          pitch: map.getPitch(),
          speed: 0.85,
          curve: 1.4,
          essential: false,
        });
        if (state.animate) VX.patch({ animate: false });
      }
      if (!previous || previous.results !== state.results || previous.selectedId !== state.selectedId) renderPlaces(state);
      if (!previous || previous.userLocation !== state.userLocation) renderUser(state);
    },
    syncTheme: function () {
      if (!map) return;
      if (basemap === "explore" || basemap === "minimal") {
        VX.map.setBasemap(basemap, false);
        return;
      }
      var water = color("--vx-map-water", "#07090c");
      try {
        if (map.getLayer("background")) map.setPaintProperty("background", "background-color", water);
      } catch { /* style is between reloads */ }
      syncNight();
    },
    setTilt: function (on) {
      if (!map) return;
      var pitch = on ? 55 : 0;
      var reduce = reducedMotion.matches || document.documentElement.getAttribute("data-motion") === "off";
      if (reduce) map.jumpTo({ pitch: pitch });
      else map.easeTo({ pitch: pitch, duration: 700, essential: true });
    },
    restyle: function () {
      if (!map) return;
      var canvas = map.getCanvas();
      var reduce = reducedMotion.matches || document.documentElement.getAttribute("data-motion") === "off";
      var token = (canvas._vxStyle || 0) + 1;
      canvas._vxStyle = token;
      function swap() {
        if (!map || canvas._vxStyle !== token) return;
        applyBasemapStyle(function () {
          if (!map || canvas._vxStyle !== token) return;
          map.once("style.load", function () {
            if (canvas._vxStyle !== token) return;
            commitProjection();
            applyTerrain();
            syncNight();
            ensureBuildings();
            restoreRoute();
            if (quakeOn) ensureQuakes();
            if (!reduce) window.requestAnimationFrame(function () { canvas.style.opacity = "1"; });
          });
        });
      }
      if (reduce) {
        swap();
        return;
      }
      canvas.style.transition = "opacity 0.6s cubic-bezier(0.32, 0.72, 0, 1)";
      canvas.style.opacity = "0.01";
      window.setTimeout(swap, 300);
      window.setTimeout(function () {
        if (canvas._vxStyle === token) canvas.style.opacity = "1";
      }, 1600);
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
    setBasemap: function (mode, animate) {
      var next = mode === "explore" || mode === "minimal" || mode === "palantir" ? (mode === "palantir" ? "minimal" : mode) : "satellite";
      basemap = next;
      try { window.localStorage.setItem("visiox-basemap", basemap); } catch { /* storage blocked */ }
      markBasemap();
      if (!map) return;
      if (animate === false) {
        applyBasemapStyle(function () {
          map.once("style.load", function () {
            commitProjection();
            applyTerrain();
            syncNight();
            ensureBuildings();
            restoreRoute();
            if (quakeOn) ensureQuakes();
          });
        });
        return;
      }
      VX.map.restyle();
    },
    showRoute: function (coordinates) {
      if (!map || !coordinates || coordinates.length < 2) return;
      routeOn = true;
      routeCoords = coordinates.slice();
      function draw() {
        if (!map) return;
        if (!map.isStyleLoaded()) {
          map.once("idle", draw);
          return;
        }
        try {
          restoreRoute();
          var bounds = coordinates.reduce(function (box, point) {
            return box.extend(point);
          }, new maplibregl.LngLatBounds(coordinates[0], coordinates[0]));
          map.fitBounds(bounds, { padding: 56, duration: 900, maxZoom: 15, essential: true });
        } catch { /* style can reload while the route draws */ }
      }
      draw();
    },
    clearRoute: function () {
      routeOn = false;
      routeCoords = null;
      if (!map) return;
      try {
        if (map.getLayer("route-line")) map.removeLayer("route-line");
        if (map.getLayer("route-glow")) map.removeLayer("route-glow");
        if (map.getSource("route")) map.removeSource("route");
      } catch { /* style may have reloaded */ }
    },
  };

  function applyBasemapStyle(done) {
    if (!map) return;
    map.setStyle(VX.data.style(basemap));
    if (done) done();
  }
})(window.VisioX = window.VisioX || {});
