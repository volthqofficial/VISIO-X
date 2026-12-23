/* Gateway client. The URL is a local setting, defaulting to the GEO CORE port.
 * Keys never live in this page. If the gateway is down, callers keep mock data.
 * Queries follow the live map center and bounds, and refresh after the map settles.
 * If the gateway is unreachable, the providers the page uses are called directly
 * from the browser with the keys in js/keys.js (public by founder decision). */
(function (VX) {
  var DEFAULT_URL = "http://localhost:8787";
  var APP_MS = 10000;
  var CACHE_MS = 10 * 60 * 1000;
  var LIVE_LAYERS = ["eonet", "gdacs", "firms", "openaq", "ocm", "tomtom"];
  var LAYER_COLOR = {
    eonet: "#EF4444",
    gdacs: "#EC4899",
    firms: "#F97316",
    openaq: "#A855F7",
    ocm: "#10B981",
    tomtom: "#06B6D4",
  };
  var memory = {};
  var pending = {};
  var bound = false;
  var live = false;
  var generation = 0;
  var moveTimer = 0;
  var enabled = {};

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

  var direct = false;

  function get(path, ms) {
    if (direct) return directGet(path, ms);
    return fetch(url() + path, { signal: AbortSignal.timeout(ms || APP_MS) }).then(function (response) {
      return response.json().then(function (body) {
        body._http = response.status;
        return body;
      });
    });
  }

  /* Direct browser calls. Each adapter mirrors the GEO CORE gateway adapter and
   * returns the same { provider, ok, data, attribution, status } shape. */
  function key(name) {
    var keys = window.VISIOX_KEYS || {};
    return keys[name] ? String(keys[name]) : "";
  }

  function body(provider, ok, attribution, data, status) {
    return {
      provider: provider,
      ok: !!ok,
      is_mock: false,
      fetched_at: new Date().toISOString(),
      attribution: attribution,
      data: data,
      status: status,
      direct: true,
    };
  }

  function grab(target, ms, options) {
    var opts = options || {};
    opts.signal = AbortSignal.timeout(ms || APP_MS);
    return fetch(target, opts).then(function (response) {
      return response.text().then(function (text) {
        var json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        return { status: response.status, ok: response.ok, text: text, json: json };
      });
    });
  }

  function num(value) {
    var n = Number(value);
    return isFinite(n) ? n : NaN;
  }

  function clampBox(q, maxArea) {
    var west = Math.min(q.west, q.east);
    var east = Math.max(q.west, q.east);
    var south = Math.min(q.south, q.north);
    var north = Math.max(q.south, q.north);
    var width = east - west;
    var height = north - south;
    if (!(width > 0) || !(height > 0) || width * height >= maxArea) {
      var half = Math.sqrt(maxArea * 0.81) / 2;
      west = q.lon - half;
      east = q.lon + half;
      south = q.lat - half;
      north = q.lat + half;
    }
    return { west: west, south: south, east: east, north: north };
  }

  function viewFromQuery(params) {
    var lat = num(params.get("lat"));
    var lon = num(params.get("lon"));
    var point = { lat: finite(lat) ? lat : 18.4655, lon: finite(lon) ? lon : -66.1057 };
    var parts = String(params.get("bbox") || "").split(",").map(Number);
    if (parts.length === 4 && parts.every(finite)) {
      point.west = parts[0]; point.south = parts[1]; point.east = parts[2]; point.north = parts[3];
    } else {
      point.west = point.lon - 0.6; point.south = point.lat - 0.6; point.east = point.lon + 0.6; point.north = point.lat + 0.6;
    }
    point.text = params.get("q") || "";
    return point;
  }

  function eonetFeatures(events) {
    var features = [];
    events.forEach(function (event) {
      var geo = event.geometry && event.geometry[0];
      if (!geo || geo.type !== "Point") return;
      features.push({ type: "Feature", geometry: { type: "Point", coordinates: geo.coordinates }, properties: { title: event.title, provider: "eonet" } });
    });
    return features;
  }

  var DIRECT = {
    eonet: function (q, ms) {
      var attribution = "NASA Earth Observatory Natural Event Tracker (EONET).";
      var bbox = [q.west, q.south, q.east, q.north].join(",");
      return grab("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=15&bbox=" + encodeURIComponent(bbox), ms).then(function (res) {
        var events = (res.json && res.json.events) || [];
        if (res.ok && !events.length) {
          return grab("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=10", ms).then(function (all) {
            var list = (all.json && all.json.events) || [];
            var f = eonetFeatures(list);
            return body("eonet", all.ok, attribution, { type: "FeatureCollection", features: f, items: list.map(function (e) { return { title: e.title }; }), count: f.length }, all.status);
          });
        }
        var features = eonetFeatures(events);
        return body("eonet", res.ok, attribution, { type: "FeatureCollection", features: features, items: events.map(function (e) { return { title: e.title }; }), count: features.length }, res.status);
      });
    },
    gdacs: function (q, ms) {
      var attribution = "Global Disaster Alert and Coordination System (GDACS).";
      return grab("https://www.gdacs.org/gdacsapi/api/events/geteventlist/events4app?eventlist=EQ,TC,FL,VO,WF,DR", ms).then(function (res) {
        var raw = res.json && Array.isArray(res.json.features) ? res.json.features : [];
        var features = raw.slice(0, 25).map(function (feature) {
          var props = feature.properties || {};
          var coords = feature.geometry && feature.geometry.coordinates;
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: Array.isArray(coords) ? [Number(coords[0]), Number(coords[1])] : [] },
            properties: { title: props.name || props.eventname || props.description || "GDACS event", provider: "gdacs" },
          };
        }).filter(function (feature) { return feature.geometry.coordinates.length === 2 && feature.geometry.coordinates.every(finite); });
        return body("gdacs", res.ok, attribution, { type: "FeatureCollection", features: features, items: features.map(function (f) { return { title: f.properties.title }; }), count: features.length }, res.status);
      });
    },
    firms: function (q, ms) {
      var attribution = "NASA FIRMS (Fire Information for Resource Management System).";
      var k = key("NASA_FIRMS_MAP_KEY");
      if (!k) return Promise.resolve(body("firms", false, attribution, { items: [] }, 0));
      var box = clampBox(q, 16);
      var area = [box.west, box.south, box.east, box.north].join(",");
      return grab("https://firms.modaps.eosdis.nasa.gov/api/area/csv/" + encodeURIComponent(k) + "/VIIRS_SNPP_NRT/" + area + "/1", ms).then(function (res) {
        var lines = res.text.trim().split(/\r?\n/).filter(Boolean);
        var head = (lines[0] || "").split(",");
        var items = lines.slice(1, 26).map(function (line) {
          var cols = line.split(",");
          var row = {};
          head.forEach(function (name, i) { row[name.trim()] = cols[i]; });
          return row;
        });
        var features = items.filter(function (row) { return finite(num(row.latitude)); }).map(function (row) {
          return { type: "Feature", geometry: { type: "Point", coordinates: [num(row.longitude), num(row.latitude)] }, properties: { title: "Active fire", provider: "firms" } };
        });
        return body("firms", res.ok, attribution, { type: "FeatureCollection", features: features, items: items, count: features.length }, res.status);
      });
    },
    openaq: function (q, ms) {
      var attribution = "OpenAQ (CC BY 4.0).";
      var k = key("OPENAQ_API_KEY");
      if (!k) return Promise.resolve(body("openaq", false, attribution, { items: [] }, 0));
      return grab("https://api.openaq.org/v3/locations?coordinates=" + q.lat + "," + q.lon + "&radius=25000&limit=10", ms, { headers: { "X-API-Key": k } }).then(function (res) {
        var items = (res.json && res.json.results) || [];
        var features = items.filter(function (row) { return row.coordinates; }).map(function (row) {
          var point = row.coordinates;
          var lon = point.longitude != null ? point.longitude : point.lon;
          var lat = point.latitude != null ? point.latitude : point.lat;
          return { type: "Feature", geometry: { type: "Point", coordinates: [num(lon), num(lat)] }, properties: { title: row.name || "Air quality", provider: "openaq" } };
        }).filter(function (f) { return f.geometry.coordinates.every(finite); });
        return body("openaq", res.ok, attribution, { type: "FeatureCollection", features: features, items: items, count: items.length }, res.status);
      });
    },
    ocm: function (q, ms) {
      var attribution = "Open Charge Map (ODbL).";
      var k = key("OCM_API_KEY");
      if (!k) return Promise.resolve(body("ocm", false, attribution, { items: [] }, 0));
      return grab("https://api.openchargemap.io/v3/poi/?output=json&latitude=" + q.lat + "&longitude=" + q.lon + "&distance=15&distanceunit=KM&maxresults=15&compact=true&verbose=false", ms, { headers: { "X-API-Key": k } }).then(function (res) {
        var items = Array.isArray(res.json) ? res.json : [];
        var features = items.filter(function (row) { return row.AddressInfo; }).map(function (row) {
          return { type: "Feature", geometry: { type: "Point", coordinates: [row.AddressInfo.Longitude, row.AddressInfo.Latitude] }, properties: { title: row.AddressInfo.Title || "Charging station", provider: "ocm" } };
        });
        return body("ocm", res.ok, attribution, { type: "FeatureCollection", features: features, count: features.length }, res.status);
      });
    },
    tomtom: function (q, ms) {
      var attribution = "TomTom Traffic and Search.";
      var k = key("TOMTOM_API_KEY");
      if (!k) return Promise.resolve(body("tomtom", false, attribution, { items: [] }, 0));
      k = encodeURIComponent(k);
      return Promise.all([
        grab("https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=" + q.lat + "," + q.lon + "&unit=KMPH&key=" + k, ms),
        grab("https://api.tomtom.com/search/2/nearbySearch/.json?lat=" + q.lat + "&lon=" + q.lon + "&radius=4000&limit=8&key=" + k, ms),
      ]).then(function (pair) {
        var flow = pair[0];
        var near = pair[1];
        var places = near.ok ? ((near.json && near.json.results) || []) : [];
        var features = places.filter(function (row) { return row.position; }).map(function (row) {
          return { type: "Feature", geometry: { type: "Point", coordinates: [row.position.lon, row.position.lat] }, properties: { title: row.poi ? row.poi.name : "Place", provider: "tomtom" } };
        });
        var segment = flow.ok && flow.json && flow.json.flowSegmentData;
        if (segment && segment.coordinates && segment.coordinates.coordinate && segment.coordinates.coordinate.length) {
          var line = segment.coordinates.coordinate.map(function (c) { return [c.longitude, c.latitude]; });
          features.unshift({ type: "Feature", geometry: { type: "Point", coordinates: line[0] }, properties: { title: "Traffic flow", provider: "tomtom", speed: segment.currentSpeed } });
        }
        var ok = flow.ok && near.ok;
        var status = ok ? 200 : (flow.status >= 400 ? flow.status : near.status);
        return body("tomtom", ok, attribution, { type: "FeatureCollection", features: features, count: features.length }, status);
      });
    },
    "usgs-earthquakes": function (q, ms) {
      var attribution = "U.S. Geological Survey Earthquake Hazards Program. U.S. public domain.";
      return grab("https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=" + q.lat + "&longitude=" + q.lon + "&maxradiuskm=800&limit=25&orderby=time", ms).then(function (res) {
        var features = (res.json && res.json.features) || [];
        return body("usgs-earthquakes", res.ok, attribution, { type: "FeatureCollection", features: features, count: features.length }, res.status);
      });
    },
    geonames: function (q, ms) {
      var attribution = "GeoNames (www.geonames.org), CC BY 4.0.";
      var user = key("GEONAMES_USERNAME");
      if (!user) return Promise.resolve(body("geonames", false, attribution, { items: [] }, 0));
      user = encodeURIComponent(user);
      var target = q.text
        ? "https://secure.geonames.org/searchJSON?q=" + encodeURIComponent(q.text) + "&maxRows=8&style=MEDIUM&username=" + user
        : "https://secure.geonames.org/findNearbyPlaceNameJSON?lat=" + q.lat + "&lng=" + q.lon + "&username=" + user;
      return grab(target, ms).then(function (res) {
        var denied = res.json && res.json.status && res.json.status.message;
        var items = (res.json && res.json.geonames) || [];
        var features = items.filter(function (place) { return place.lng != null && place.lat != null; }).map(function (place) {
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [Number(place.lng), Number(place.lat)] },
            properties: { title: place.name, provider: "geonames", country: place.countryName || "", category: place.fcodeName || place.fclName || "Place", id: place.geonameId },
          };
        });
        var ok = res.ok && !denied;
        return body("geonames", ok, attribution, { type: "FeatureCollection", features: features, items: items, count: items.length }, denied ? 401 : res.status);
      });
    },
  };

  function directGet(path, ms) {
    var parsed = new URL(path, "http://direct.invalid");
    var match = parsed.pathname.match(/^\/p\/([a-z0-9-]+)$/);
    var adapter = match && DIRECT[match[1]];
    if (!adapter) return Promise.reject(new Error("no direct adapter"));
    return adapter(viewFromQuery(parsed.searchParams), ms || APP_MS).catch(function () {
      return body(match[1], false, "", { items: [], features: [] }, 0);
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
          "circle-opacity-transition": { duration: 280, delay: 0 },
          "circle-stroke-width": 1,
          "circle-stroke-color": "rgba(255,255,255,0.45)",
        },
      });
    } else {
      raw.setPaintProperty(layerId, "circle-opacity", 0.9);
    }
  }

  function trafficUrl() {
    var keys = window.VISIOX_KEYS || {};
    var key = keys.TOMTOM_API_KEY ? String(keys.TOMTOM_API_KEY) : "";
    return "https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=" + encodeURIComponent(key);
  }

  function showTraffic() {
    var raw = VX.map && VX.map.raw;
    if (!raw || !raw.isStyleLoaded || !raw.isStyleLoaded()) {
      if (raw) raw.once("idle", showTraffic);
      return;
    }
    try {
      if (!raw.getSource("tomtom-flow")) {
        raw.addSource("tomtom-flow", {
          type: "raster",
          tiles: [trafficUrl()],
          tileSize: 256,
          maxzoom: 22,
          attribution: "Traffic © TomTom",
        });
      }
      if (!raw.getLayer("tomtom-flow")) {
        raw.addLayer({
          id: "tomtom-flow",
          type: "raster",
          source: "tomtom-flow",
          paint: { "raster-opacity": 0.9, "raster-fade-duration": 180 },
        });
      }
    } catch { /* traffic tiles stay off if the style is not ready */ }
  }

  function clearTraffic() {
    var raw = VX.map && VX.map.raw;
    if (!raw) return;
    try {
      if (raw.getLayer("tomtom-flow")) raw.removeLayer("tomtom-flow");
      if (raw.getSource("tomtom-flow")) raw.removeSource("tomtom-flow");
    } catch { /* style may have reloaded */ }
  }

  function clearLayer(provider) {
    delete pending[provider];
    var raw = VX.map && VX.map.raw;
    if (!raw) return;
    var sourceId = "geocore-" + provider;
    var layerId = sourceId + "-circles";
    try {
      if (raw.getLayer(layerId)) raw.setPaintProperty(layerId, "circle-opacity", 0);
      window.setTimeout(function () {
        if (enabled[provider]) return;
        try {
          if (raw.getLayer(layerId)) raw.removeLayer(layerId);
          if (raw.getSource(sourceId)) raw.removeSource(sourceId);
        } catch { /* style may have reloaded */ }
      }, 280);
    } catch { /* one layer cannot block the others */ }
  }

  function flush() {
    var raw = VX.map && VX.map.raw;
    if (!raw) return;
    if (raw.isStyleLoaded && !raw.isStyleLoaded()) {
      raw.once("idle", flush);
      return;
    }
    Object.keys(pending).forEach(function (provider) {
      if (!enabled[provider]) return;
      try { paint(raw, provider, pending[provider]); } catch { /* one layer cannot block the others */ }
    });
  }

  function draw(provider, body) {
    try {
      if (!enabled[provider]) return;
      var points = pointsFrom(body);
      if (!points.length) return;
      pending[provider] = { type: "FeatureCollection", features: points };
      var raw = VX.map && VX.map.raw;
      if (!raw) return;
      if (raw.isStyleLoaded && !raw.isStyleLoaded()) {
        raw.once("idle", flush);
        return;
      }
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
    raw.on("style.load", function () {
      flush();
      if (enabled.tomtom) showTraffic();
    });
    raw.on("idle", flush);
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
    setLayer: function (provider, on) {
      if (LIVE_LAYERS.indexOf(provider) === -1) return;
      enabled[provider] = !!on;
      if (!on) {
        clearLayer(provider);
        if (provider === "tomtom") clearTraffic();
        return;
      }
      if (provider === "tomtom") showTraffic();
      var cached = recall(cacheKey(provider, view()));
      if (cached) {
        draw(provider, cached);
        return;
      }
      if (!live) return;
      get("/p/" + provider + "?" + queryFor(view()), APP_MS).then(function (body) {
        remember(cacheKey(provider, view()), body);
        if (body) draw(provider, body);
      }).catch(function () { /* the toggle stays on and the next refresh can fill it */ });
    },
    connect: function () {
      bindMap();
      function startDirect() {
        direct = true;
        mark("up");
        live = true;
        return refresh().then(function () {
          var drawn = Object.keys(pending).length > 0 || Object.keys(memory).length > 0;
          var liveRow = !!document.querySelector('[data-explore="live"]');
          if (!drawn && !liveRow) {
            live = false;
            mark("down");
          }
          return drawn || liveRow;
        });
      }
      return this.health().then(function (up) {
        direct = false;
        mark(up ? "up" : "down");
        live = !!up;
        if (!up) return startDirect();
        return refresh();
      }).catch(function () {
        return startDirect();
      });
    },
  };
})(window.VisioX = window.VisioX || {});
