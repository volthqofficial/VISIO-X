/* Gateway client. The URL is a local setting, defaulting to the GEO CORE port.
 * Keys never live in this page. If the gateway is down, callers keep mock data.
 * Queries follow the live map center and bounds, and refresh after the map settles. */
(function (VX) {
  var DEFAULT_URL = "http://localhost:8787";
  var APP_MS = 10000;
  var CACHE_MS = 10 * 60 * 1000;
  var LIVE_LAYERS = ["eonet", "gdacs", "firms", "openaq", "ocm", "tomtom"];
  var LAYER_COLOR = {
    eonet: "#7eb6ff",
    gdacs: "#e05a33",
    firms: "#ff7a18",
    openaq: "#3ddc97",
    ocm: "#39a9ff",
    tomtom: "#c084fc",
  };
  var memory = {};
  var pending = {};
  var bound = false;
  var live = false;
  var generation = 0;
  var moveTimer = 0;

  function url() {
    try {
      var stored = window.localStorage.getItem("visiox-geocore-url");
      if (stored && /^https?:\/\//.test(stored)) return stored.replace(/\/$/, "");
    } catch { /* storage blocked */ }
    return DEFAULT_URL;
  }

  function finite(value) {
    return typeof value === "number" && isFinite(value);
  }

  function get(path, ms) {
    return fetch(url() + path, { signal: AbortSignal.timeout(ms || APP_MS) }).then(function (response) {
      return response.json().then(function (body) {
        body._http = response.status;
        return body;
      });
    });
  }

  function view() {
    var raw = VX.map && VX.map.raw;
    if (raw && raw.getCenter) {
      try {
        var center = raw.getCenter();
        if (center && finite(center.lat) && finite(center.lng)) {
          var west = center.lng - 0.6;
          var south = center.lat - 0.6;
          var east = center.lng + 0.6;
          var north = center.lat + 0.6;
          try {
            var bounds = raw.getBounds && raw.getBounds();
            if (bounds && finite(bounds.getWest()) && finite(bounds.getSouth()) && finite(bounds.getEast()) && finite(bounds.getNorth())) {
              west = bounds.getWest();
              south = bounds.getSouth();
              east = bounds.getEast();
              north = bounds.getNorth();
            }
          } catch { /* globe bounds can be unavailable for a frame */ }
          return { lat: center.lat, lon: center.lng, west: west, south: south, east: east, north: north };
        }
      } catch { /* map not ready */ }
    }
    var state = VX.getState && VX.getState();
    var point = state && state.center;
    if (point && point.length === 2 && finite(point[0]) && finite(point[1])) {
      return {
        lat: point[1],
        lon: point[0],
        west: point[0] - 0.6,
        south: point[1] - 0.6,
        east: point[0] + 0.6,
        north: point[1] + 0.6,
      };
    }
    return { lat: 18.4655, lon: -66.1057, west: -66.7057, south: 17.8655, east: -65.5057, north: 19.0655 };
  }

  function queryFor(here) {
    return "lat=" + encodeURIComponent(here.lat) + "&lon=" + encodeURIComponent(here.lon) + "&bbox=" + encodeURIComponent([here.west, here.south, here.east, here.north].join(","));
  }

  function cacheKey(provider, here) {
    return [
      provider,
      here.lat.toFixed(2),
      here.lon.toFixed(2),
      here.west.toFixed(2),
      here.south.toFixed(2),
      here.east.toFixed(2),
      here.north.toFixed(2),
    ].join("|");
  }

  function recall(key) {
    var hit = memory[key];
    if (!hit) return null;
    if (Date.now() > hit.expires) {
      delete memory[key];
      return null;
    }
    return hit.body;
  }

  function remember(key, body) {
    if (body && body.ok) memory[key] = { expires: Date.now() + CACHE_MS, body: body };
  }

  function mark(state) {
    var map = document.getElementById("map");
    if (map) map.dataset.geocore = state;
    if (state === "down") {
      var chip = document.getElementById("weather-chip");
      if (chip && chip.textContent.indexOf("not connected") === -1) chip.textContent = "not connected";
    }
  }

  function dig(value, depth) {
    if (!Array.isArray(value) || depth > 6) return null;
    if (value.length >= 2 && finite(Number(value[0])) && finite(Number(value[1])) && !Array.isArray(value[0])) {
      return [Number(value[0]), Number(value[1])];
    }
    for (var i = 0; i < value.length; i += 1) {
      var found = dig(value[i], depth + 1);
      if (found) return found;
    }
    return null;
  }

  function toPoint(feature) {
    try {
      if (!feature || typeof feature !== "object") return null;
      var props = feature.properties || {};
      var title = props.title || props.name || props.eventname || props.description || feature.title || feature.name || "";
      var geometry = feature.geometry;
      var pair = geometry && geometry.coordinates ? dig(geometry.coordinates, 0) : null;
      var lon = pair ? pair[0] : NaN;
      var lat = pair ? pair[1] : NaN;
      if (!finite(lon) || !finite(lat)) {
        lon = Number(props.longitude != null ? props.longitude : props.lon != null ? props.lon : props.lng);
        lat = Number(props.latitude != null ? props.latitude : props.lat);
      }
      if (!finite(lon) || !finite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: { title: title, provider: props.provider || "" },
      };
    } catch { return null; }
  }

  function pointsFrom(body) {
    var data = body && body.data;
    var points = [];
    var seen = {};
    function add(feature) {
      var point = toPoint(feature);
      if (!point) return;
      var key = point.geometry.coordinates[0].toFixed(4) + "," + point.geometry.coordinates[1].toFixed(4);
      if (seen[key]) return;
      seen[key] = true;
      points.push(point);
    }
    ((data && data.features) || []).forEach(add);
    ((data && data.items) || []).forEach(function (item) {
      if (!item) return;
      add({
        type: "Feature",
        properties: item,
        geometry: item.geometry || null,
      });
    });
    return points;
  }

  function paint(raw, provider, collection) {
    var sourceId = "geocore-" + provider;
    var layerId = sourceId + "-circles";
    if (raw.getSource(sourceId)) raw.getSource(sourceId).setData(collection);
    else raw.addSource(sourceId, { type: "geojson", data: collection });
    if (!raw.getLayer(layerId)) {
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
  }

  function flush() {
    var raw = VX.map && VX.map.raw;
    if (!raw || (raw.isStyleLoaded && !raw.isStyleLoaded())) return;
    Object.keys(pending).forEach(function (provider) {
      try { paint(raw, provider, pending[provider]); } catch { /* one layer cannot block the others */ }
    });
  }

  function draw(provider, body) {
    try {
      var points = pointsFrom(body);
      if (!points.length) return;
      pending[provider] = { type: "FeatureCollection", features: points };
      var raw = VX.map && VX.map.raw;
      if (!raw || (raw.isStyleLoaded && !raw.isStyleLoaded())) return;
      paint(raw, provider, pending[provider]);
    } catch { /* keep the next provider going */ }
  }

  function cardsFrom(provider, body) {
    var data = body && body.data;
    var cards = [];
    var seen = {};
    function add(title) {
      if (!title || seen[title]) return;
      seen[title] = true;
      cards.push({ name: title, category: provider, price: "Live", rating: "", open: true });
    }
    ((data && data.features) || []).forEach(function (feature) {
      var props = feature.properties || {};
      add(props.title || props.name || props.eventname);
    });
    ((data && data.items) || []).forEach(function (item) {
      add(item && (item.title || item.name || item.datasetTitle));
    });
    return cards.slice(0, 8);
  }

  function refreshQuakes() {
    var map = document.getElementById("map");
    if (!map || map.dataset.earthquakes !== "ready" || !VX.data || !VX.data.earthquakes) return;
    VX.data.earthquakes().then(function (geojson) {
      if (map.dataset.earthquakes !== "ready") return;
      if (VX.map && VX.map.showQuakes) VX.map.showQuakes((geojson && geojson.features) || []);
    }).catch(function () { /* the earthquake toggle keeps its own error */ });
  }

  function refresh() {
    if (!live) return Promise.resolve(false);
    var ticket = generation + 1;
    generation = ticket;
    var here = view();
    var query = queryFor(here);
    var cards = [];
    var chain = Promise.resolve();
    LIVE_LAYERS.forEach(function (provider) {
      chain = chain.then(function () {
        if (ticket !== generation) return null;
        var key = cacheKey(provider, here);
        var cached = recall(key);
        if (cached) {
          draw(provider, cached);
          cards = cards.concat(cardsFrom(provider, cached));
          if (cards.length && VX.search && VX.search.showLive) VX.search.showLive(cards.slice(0, 12));
          return null;
        }
        return get("/p/" + provider + "?" + query, APP_MS).then(function (body) {
          if (ticket !== generation) return;
          remember(key, body);
          if (body) draw(provider, body);
          if (body && (body.ok || (body.data && body.data.features && body.data.features.length))) {
            cards = cards.concat(cardsFrom(provider, body));
          }
          if (cards.length && VX.search && VX.search.showLive) VX.search.showLive(cards.slice(0, 12));
        }).catch(function () { /* one provider can fail without dropping the rest */ });
      });
    });
    return chain.then(function () {
      if (ticket === generation) refreshQuakes();
      return true;
    });
  }

  function bindMap() {
    var raw = VX.map && VX.map.raw;
    if (!raw || bound) return;
    bound = true;
    raw.on("style.load", flush);
    raw.on("moveend", function () {
      window.clearTimeout(moveTimer);
      moveTimer = window.setTimeout(refresh, 600);
    });
  }

  VX.geocore = {
    url: url,
    health: function () {
      return get("/health", 2000).then(function (body) { return !!(body && body.ok); }).catch(function () { return false; });
    },
    quakes: function () {
      var here = view();
      return get("/p/usgs-earthquakes?" + queryFor(here), APP_MS).then(function (body) {
        if (!body || !body.ok || !body.data || !body.data.features) throw new Error("gateway");
        return body.data;
      });
    },
    places: function (query) {
      return get("/p/geonames?q=" + encodeURIComponent(query), APP_MS).then(function (body) {
        if (!body || !body.ok || !body.data) throw new Error("gateway");
        var features = body.data.features || [];
        return features.map(function (feature) {
          var props = feature.properties || {};
          var coords = (feature.geometry && feature.geometry.coordinates) || [];
          return {
            id: "vx:place:geonames:" + (props.id || props.title || ""),
            title: props.title || "Place",
            category: props.category || "Place",
            center: [Number(coords[0]), Number(coords[1])],
            country_code: "",
            country_name: props.country || "",
            summary: (props.title || "Place") + (props.country ? ", " + props.country : ""),
            provenance: {
              provider: "geonames",
              licence: "CC BY 4.0",
              attribution: body.attribution || "GeoNames",
              retrieved_at: body.fetched_at || "",
              freshness: "live",
              coverage: "global",
              is_mock: false,
            },
          };
        }).filter(function (item) { return finite(item.center[0]) && finite(item.center[1]); });
      });
    },
    connect: function () {
      bindMap();
      return this.health().then(function (up) {
        mark(up ? "up" : "down");
        live = !!up;
        if (!up) return false;
        return refresh();
      }).catch(function () {
        live = false;
        mark("down");
        return false;
      });
    },
  };
})(window.VisioX = window.VisioX || {});
