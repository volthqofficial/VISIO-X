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

  VX.map = {
    start: function (state) {
      map = new maplibregl.Map({
        container: "map",
        style: VX.data.style(),
        center: state.center,
        zoom: state.zoom,
        attributionControl: { compact: true },
        maplibreLogo: false,
        canvasContextAttributes: { preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
      });
      function collapseAttribution() {
        var node = document.querySelector(".maplibregl-ctrl-attrib");
        if (!node) return;
        node.classList.add("maplibregl-compact");
        node.classList.remove("maplibregl-compact-show");
        node.removeAttribute("open");
      }
      map.on("load", function () {
        map.setProjection({ type: "globe" });
        collapseAttribution();
        setReady(true);
      });
      map.on("resize", collapseAttribution);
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
      map.once("style.load", function () { map.setProjection({ type: "globe" }); });
    },
    resize: function () { if (map) map.resize(); },
    showQuakes: function (features) {
      clear(quakeMarkers);
      if (!map) return;
      features.forEach(function (feature) {
        var coords = feature.geometry && feature.geometry.coordinates;
        var mag = feature.properties && feature.properties.mag;
        if (!coords) return;
        var magnitude = Number(mag) || 2.5;
        var size = Math.round(Math.max(8, Math.min(28, 4 + magnitude * 3)));
        var element = dot(VX.data.quakeColor(), "Magnitude " + magnitude, "", size);
        element.className = "marker marker-quake";
        element.style.boxShadow = "0 0 0 4px rgba(245, 165, 36, 0.18), 0 0 12px rgba(245, 165, 36, 0.55)";
        var marker = new maplibregl.Marker({ element: element }).setLngLat([coords[0], coords[1]]).addTo(map);
        quakeMarkers.push(marker);
      });
    },
    hideQuakes: function () { clear(quakeMarkers); },
  };
})(window.VisioX = window.VisioX || {});
