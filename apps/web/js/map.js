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

  function wrapLng(value) {
    var lng = value;
    while (lng > 180) lng -= 360;
    while (lng < -180) lng += 360;
    return lng;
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
    if (zoomStep < -0.85) proposedZoom = stableZoom - 0.85;
    if (proposedZoom < 0.5) proposedZoom = 0.5;
    if (Math.abs(proposedZoom - next.zoom) > 0.001) patch.zoom = proposedZoom;
    var center = next.center;
    var proposedLng = center && typeof center.lng === "number" && isFinite(center.lng) ? center.lng : stableCenter.lng;
    var proposedLat = center && typeof center.lat === "number" && isFinite(center.lat) ? center.lat : stableCenter.lat;
    var latStep = proposedLat - stableCenter.lat;
    var lngStep = shortestAngle(proposedLng, stableCenter.lng);
    var keptLat = proposedLat;
    var keptLng = proposedLng;
    if (Math.abs(latStep) > 16) keptLat = stableCenter.lat + (latStep < 0 ? -16 : 16);
    if (Math.abs(lngStep) > 24) keptLng = wrapLng(stableCenter.lng + (lngStep < 0 ? -24 : 24));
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

  function nightPolygon(date) {
    var sun = sunPoint(date || new Date());
    var ring = [];
    var lat1 = sun.lat * Math.PI / 180;
    var lng1 = sun.lng * Math.PI / 180;
    for (var i = 0; i <= 72; i += 1) {
      var bearing = (i / 72) * Math.PI * 2;
      var lat2 = Math.asin(Math.sin(lat1) * Math.cos(Math.PI / 2) + Math.cos(lat1) * Math.sin(Math.PI / 2) * Math.cos(bearing));
      var lng2 = lng1 + Math.atan2(Math.sin(bearing) * Math.sin(Math.PI / 2) * Math.cos(lat1), Math.cos(Math.PI / 2) - Math.sin(lat1) * Math.sin(lat2));
      ring.push([((lng2 * 180 / Math.PI + 540) % 360) - 180, lat2 * 180 / Math.PI]);
    }
    return { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }] };
  }

  function isNight(lat, lng, sun) {
    var rad = Math.PI / 180;
    var p1 = lat * rad;
    var p2 = sun.lat * rad;
    var dl = (lng - sun.lng) * rad;
    var cos = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
    return cos < 0;
  }

  var lightsBuilt = false;
  function maskNightLights() {
    if (!map || lightsBuilt || document.documentElement.getAttribute("data-theme") === "light") return;
    lightsBuilt = true;
    var z = 1;
    var n = 2;
    var canvas = document.createElement("canvas");
    canvas.width = 256 * n;
    canvas.height = 256 * n;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var pending = n * n;
    var sun = sunPoint(new Date());
    function finishOne() {
      pending -= 1;
      if (pending > 0 || !map) return;
      var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var pixels = image.data;
      for (var y = 0; y < canvas.height; y += 1) {
        var merc = Math.PI * (1 - 2 * (y + 0.5) / canvas.height);
        var lat = Math.atan(Math.sinh(merc)) * 180 / Math.PI;
        for (var x = 0; x < canvas.width; x += 1) {
          var lng = (x + 0.5) / canvas.width * 360 - 180;
          var i = (y * canvas.width + x) * 4;
          if (!isNight(lat, lng, sun) || pixels[i] + pixels[i + 1] + pixels[i + 2] < 28) pixels[i + 3] = 0;
        }
      }
      ctx.putImageData(image, 0, 0);
      var flat = document.createElement("canvas");
      flat.width = 360;
      flat.height = 180;
      var flatCtx = flat.getContext("2d");
      if (!flatCtx) return;
      var out = flatCtx.createImageData(flat.width, flat.height);
      for (var fy = 0; fy < flat.height; fy += 1) {
        var flatLat = 85.0511 - (fy + 0.5) / flat.height * 170.1022;
        var mercY = (1 - Math.log(Math.tan(Math.PI / 4 + flatLat * Math.PI / 360)) / Math.PI) / 2;
          var sampleY = Math.max(0, Math.min(canvas.height - 1, Math.floor(mercY * canvas.height)));
        for (var fx = 0; fx < flat.width; fx += 1) {
          var sampleX = Math.floor((fx + 0.5) / flat.width * canvas.width);
          var si = (sampleY * canvas.width + sampleX) * 4;
          var di = (fy * flat.width + fx) * 4;
          out.data[di] = pixels[si];
          out.data[di + 1] = pixels[si + 1];
          out.data[di + 2] = pixels[si + 2];
          out.data[di + 3] = pixels[si + 3];
        }
      }
      flatCtx.putImageData(out, 0, 0);
      var url = flat.toDataURL("image/png");
      var shade = document.createElement("canvas");
      shade.width = 360;
      shade.height = 180;
      var shadeCtx = shade.getContext("2d");
      if (shadeCtx) {
        var shadeImage = shadeCtx.createImageData(shade.width, shade.height);
        for (var sy = 0; sy < shade.height; sy += 1) {
          var shadeLat = 85.0511 - (sy + 0.5) / shade.height * 170.1022;
          for (var sx = 0; sx < shade.width; sx += 1) {
            var shadeLng = (sx + 0.5) / shade.width * 360 - 180;
            var shadeIndex = (sy * shade.width + sx) * 4;
            var rad = Math.PI / 180;
            var cos = Math.sin(shadeLat * rad) * Math.sin(sun.lat * rad) + Math.cos(shadeLat * rad) * Math.cos(sun.lat * rad) * Math.cos((shadeLng - sun.lng) * rad);
            var night = Math.max(0, Math.min(1, (0.08 - cos) / 0.22));
            shadeImage.data[shadeIndex] = 2;
            shadeImage.data[shadeIndex + 1] = 6;
            shadeImage.data[shadeIndex + 2] = 23;
            shadeImage.data[shadeIndex + 3] = Math.round(night * 150);
          }
        }
        shadeCtx.putImageData(shadeImage, 0, 0);
      }
      var shadeUrl = shade.toDataURL("image/png");
      var coordinates = [[-180, 85.0511], [180, 85.0511], [180, -85.0511], [-180, -85.0511]];
      try {
        if (map.getSource("lights-mask")) map.getSource("lights-mask").updateImage({ url: url, coordinates: coordinates });
        else {
          map.addSource("lights-mask", { type: "image", url: url, coordinates: coordinates });
          map.addLayer({ id: "night-lights-mask", type: "raster", source: "lights-mask", paint: { "raster-opacity": 0.95, "raster-fade-duration": 0 } });
        }
        if (map.getSource("night-mask")) map.getSource("night-mask").updateImage({ url: shadeUrl, coordinates: coordinates });
        else {
          map.addSource("night-mask", { type: "image", url: shadeUrl, coordinates: coordinates });
          map.addLayer({ id: "night-shade-mask", type: "raster", source: "night-mask", paint: { "raster-opacity": 1, "raster-fade-duration": 0 } }, "night-lights-mask");
        }
        if (map.getLayer("night-lights")) map.setLayoutProperty("night-lights", "visibility", "none");
        if (map.getLayer("night-shade")) map.setLayoutProperty("night-shade", "visibility", "none");
        var hideNow = document.documentElement.getAttribute("data-theme") === "light" || map.getZoom() > 6;
        if (map.getLayer("night-lights-mask")) map.setLayoutProperty("night-lights-mask", "visibility", hideNow ? "none" : "visible");
        if (map.getLayer("night-shade-mask")) map.setLayoutProperty("night-shade-mask", "visibility", hideNow ? "none" : "visible");
      } catch { /* the style may have changed while tiles arrived */ }
    }
    for (var ty = 0; ty < n; ty += 1) {
      for (var tx = 0; tx < n; tx += 1) {
        (function (tileX, tileY) {
          var img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = function () {
            ctx.drawImage(img, tileX * 256, tileY * 256);
            finishOne();
          };
          img.onerror = finishOne;
          img.src = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/" + z + "/" + tileY + "/" + tileX + ".png";
        })(tx, ty);
      }
    }
  }

  function syncNight() {
    if (!map || !map.getSource("night")) return;
    var light = document.documentElement.getAttribute("data-theme") === "light";
    var close = map.getZoom() > 6;
    var hide = light || close;
    try {
      map.getSource("night").setData(nightPolygon(new Date()));
      if (map.getLayer("night-shade")) map.setLayoutProperty("night-shade", "visibility", "none");
      if (map.getLayer("night-lights")) map.setLayoutProperty("night-lights", "visibility", "none");
      if (map.getLayer("night-lights-mask")) map.setLayoutProperty("night-lights-mask", "visibility", hide ? "none" : "visible");
      if (map.getLayer("night-shade-mask")) map.setLayoutProperty("night-shade-mask", "visibility", hide ? "none" : "visible");
      if (!hide) window.setTimeout(maskNightLights, 20000);
    } catch { /* style can reload while the terminator updates */ }
  }

  function applyTerrain() {
    if (!map || !map.setTerrain) return;
    try {
      if (!map.getSource("terrain")) return;
      if (map.getPitch() < 5) {
        if (map.getTerrain && map.getTerrain()) map.setTerrain(null);
        return;
      }
      map.setTerrain({ source: "terrain", exaggeration: 1.35 });
    } catch {
      try { map.setTerrain(null); } catch { /* terrain stays off */ }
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
      map = new maplibregl.Map({
        container: "map",
        style: VX.data.style(),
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
        commitProjection();
        applyTerrain();
        syncNight();
        collapseAttribution();
        orientStars();
        setReady(true);
      });
      map.on("move", orientStars);
      map.on("zoomend", syncNight);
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
        map.setStyle(VX.data.style());
        map.once("style.load", function () {
          if (canvas._vxStyle !== token) return;
          lightsBuilt = false;
          commitProjection();
          applyTerrain();
          syncNight();
          if (quakeOn) ensureQuakes();
          if (!reduce) window.requestAnimationFrame(function () { canvas.style.opacity = "1"; });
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
  };
})(window.VisioX = window.VisioX || {});
