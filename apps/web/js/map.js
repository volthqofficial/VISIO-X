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

  function dot(fill, label, placeId) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "marker";
    button.style.background = fill;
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
      var fill = item.id === state.selectedId ? color("--vx-map-selected", "#E6C35C") : color("--vx-map-user-location", "#3DDC97");
      var marker = new maplibregl.Marker({ element: dot(fill, item.title, item.id) })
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
      element: dot(color("--vx-map-user-location", "#3DDC97"), "Your location"),
    }).setLngLat(state.userLocation).addTo(map);
  }

  VX.map = {
    start: function (state) {
      map = new maplibregl.Map({
        container: "map",
        style: VX.data.style(),
        center: state.center,
        zoom: state.zoom,
        attributionControl: true,
        maplibreLogo: false,
        canvasContextAttributes: { preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
      });
      map.on("load", function () {
        map.setProjection({ type: "globe" });
        setReady(true);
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
      document.getElementById("zoom-in").addEventListener("click", function () { map.zoomIn(); });
      document.getElementById("zoom-out").addEventListener("click", function () { map.zoomOut(); });
    },
    sync: function (state, previous) {
      if (!map) return;
      var moved = !previous || previous.center[0] !== state.center[0] || previous.center[1] !== state.center[1] || previous.zoom !== state.zoom;
      if (moved && (state.animate || state.mapMode !== "MANUAL")) {
        map.flyTo({ center: state.center, zoom: state.zoom, essential: true });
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
        var marker = new maplibregl.Marker({
          element: dot(VX.data.quakeColor(Number(mag) || 0), "Magnitude " + mag),
        }).setLngLat([coords[0], coords[1]]).addTo(map);
        quakeMarkers.push(marker);
      });
    },
    hideQuakes: function () { clear(quakeMarkers); },
  };
})(window.VisioX = window.VisioX || {});
