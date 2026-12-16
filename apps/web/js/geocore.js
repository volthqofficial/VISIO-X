/* Gateway client. The URL is a local setting, defaulting to the GEO CORE port.
 * Keys never live in this page. If the gateway is down, callers keep mock data. */
(function (VX) {
  var DEFAULT_URL = "http://localhost:8787";
  var LIVE_LAYERS = ["eonet", "gdacs", "firms", "openaq", "ocm", "tomtom"];
  var LAYER_COLOR = {
    eonet: "#7eb6ff",
    gdacs: "#e05a33",
    firms: "#ff7a18",
    openaq: "#3ddc97",
    ocm: "#39a9ff",
    tomtom: "#c084fc",
  };

  function url() {
    try {
      var stored = window.localStorage.getItem("visiox-geocore-url");
      if (stored && /^https?:\/\//.test(stored)) return stored.replace(/\/$/, "");
    } catch { /* storage blocked */ }
    return DEFAULT_URL;
  }

  function get(path, ms) {
    return fetch(url() + path, { signal: AbortSignal.timeout(ms || 4000) }).then(function (response) {
      return response.json().then(function (body) {
        body._http = response.status;
        return body;
      });
    });
  }

  function center() {
    var state = VX.getState && VX.getState();
    var point = state && state.center;
    if (point && point.length === 2) return { lon: point[0], lat: point[1] };
    return { lon: -66.1057, lat: 18.4655 };
  }

  function mark(state) {
    var map = document.getElementById("map");
    if (map) map.dataset.geocore = state;
    if (state === "down") {
      var chip = document.getElementById("weather-chip");
      if (chip && chip.textContent.indexOf("not connected") === -1) chip.textContent = "not connected";
    }
  }

  function draw(provider, body) {
    var raw = VX.map && VX.map.raw;
    var data = body && body.data;
    if (!raw || !data || !data.features || !data.features.length) return;
    var sourceId = "geocore-" + provider;
    var layerId = sourceId + "-circles";
    var collection = { type: "FeatureCollection", features: data.features };
    if (raw.getSource(sourceId)) {
      raw.getSource(sourceId).setData(collection);
      return;
    }
    raw.addSource(sourceId, { type: "geojson", data: collection });
    raw.addLayer({
      id: layerId,
      type: "circle",
      source: sourceId,
      paint: {
        "circle-radius": 5,
        "circle-color": LAYER_COLOR[provider] || "#F5A524",
        "circle-opacity": 0.9,
        "circle-stroke-width": 1,
        "circle-stroke-color": "rgba(255,255,255,0.45)",
      },
    });
  }

  function cardsFrom(provider, body) {
    var data = body && body.data;
    var cards = [];
    var features = (data && data.features) || [];
    var items = (data && data.items) || [];
    features.forEach(function (feature) {
      var title = feature.properties && (feature.properties.title || feature.properties.name);
      if (title) cards.push({ name: title, category: provider, price: "Live", rating: "", open: true });
    });
    items.forEach(function (item) {
      var title = item && (item.title || item.name);
      if (title) cards.push({ name: title, category: provider, price: "Live", rating: "", open: true });
    });
    return cards.slice(0, 8);
  }

  VX.geocore = {
    url: url,
    health: function () {
      return get("/health", 2000).then(function (body) { return !!(body && body.ok); }).catch(function () { return false; });
    },
    quakes: function () {
      var here = center();
      return get("/p/usgs-earthquakes?lat=" + here.lat + "&lon=" + here.lon, 2500).then(function (body) {
        if (!body || !body.ok || !body.data || !body.data.features) throw new Error("gateway");
        return body.data;
      });
    },
    connect: function () {
      return this.health().then(function (up) {
        mark(up ? "up" : "down");
        if (!up) return false;
        var here = center();
        var query = "lat=" + here.lat + "&lon=" + here.lon;
        var cards = [];
        var chain = Promise.resolve();
        LIVE_LAYERS.forEach(function (provider) {
          chain = chain.then(function () {
            return get("/p/" + provider + "?" + query, 4000).then(function (body) {
              try { if (body && body.ok) draw(provider, body); } catch { /* style may still be loading */ }
              cards = cards.concat(cardsFrom(provider, body));
              if (cards.length && VX.search && VX.search.showLive) VX.search.showLive(cards.slice(0, 12));
            }).catch(function () { /* one provider can fail without dropping the rest */ });
          });
        });
        return chain.then(function () { return true; });
      }).catch(function () {
        mark("down");
        return false;
      });
    },
  };
})(window.VisioX = window.VisioX || {});
