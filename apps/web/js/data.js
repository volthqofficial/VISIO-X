(function (VX) {
  var PLACES = [
    place("paris", "Paris", "city", 2.3522, 48.8566, "FR", "France"),
    place("eiffel", "Eiffel Tower", "landmark", 2.2945, 48.8584, "FR", "France"),
    place("tokyo", "Tokyo", "city", 139.6917, 35.6895, "JP", "Japan"),
    place("sydney", "Sydney Opera House", "landmark", 151.2153, -33.8568, "AU", "Australia"),
    place("nairobi", "Nairobi", "city", 36.8219, -1.2921, "KE", "Kenya"),
    place("new-york", "New York", "city", -74.006, 40.7128, "US", "United States"),
    place("reykjavik", "Reykjavik", "city", -21.9426, 64.1466, "IS", "Iceland"),
    place("cairo", "Cairo", "city", 31.2357, 30.0444, "EG", "Egypt"),
    place("rio", "Rio de Janeiro", "city", -43.1729, -22.9068, "BR", "Brazil"),
    place("singapore", "Singapore", "city", 103.8198, 1.3521, "SG", "Singapore"),
    place("cape-town", "Cape Town", "city", 18.4241, -33.9249, "ZA", "South Africa"),
    place("anchorage", "Anchorage", "city", -149.9003, 61.2181, "US", "United States"),
  ];

  function place(key, title, category, lon, lat, country, countryName) {
    return {
      id: "vx:place:mock:" + key,
      title: title,
      category: category,
      center: [lon, lat],
      country_code: country,
      country_name: countryName,
      summary: "Mock highlight. " + title + " is a labeled development place.",
      provenance: {
        provider: "visiox-mock",
        licence: "Development catalog. Not a third-party dataset.",
        attribution: "VISIO-X mock catalog",
        retrieved_at: "2026-12-13T00:00:00.000Z",
        freshness: "static",
        coverage: "development",
        is_mock: true,
      },
    };
  }

  var LIVE_PLACES = {};

  var GRADIENTS = [
    "linear-gradient(160deg, #3a414a 0%, #1a1e24 100%)",
    "linear-gradient(160deg, #4a453c 0%, #221e1a 100%)",
    "linear-gradient(160deg, #2c3838 0%, #15191c 100%)",
    "linear-gradient(160deg, #3c3a44 0%, #1c1b22 100%)",
    "linear-gradient(160deg, #45423a 0%, #201e1a 100%)",
  ];

  function mockCard(name, category, price, rating, open, gradient, date) {
    return {
      name: name,
      category: category,
      price: price,
      rating: rating,
      open: open,
      gradient: gradient,
      date: date || null,
      provenance: {
        provider: "visiox-mock",
        licence: "Development catalog. Not a third-party dataset.",
        attribution: "VISIO-X mock catalog",
        retrieved_at: "2026-12-14T00:00:00.000Z",
        freshness: "static",
        coverage: "development",
        is_mock: true,
      },
    };
  }

  var EXPLORE = [
    {
      id: "trending",
      title: "Trending",
      note: "",
      is_mock: true,
      cards: [
        mockCard("Sample Cafe", "Cafe", "$", "4.6", true, GRADIENTS[0]),
        mockCard("Sample Bakery", "Bakery", "$", "4.4", false, GRADIENTS[1]),
        mockCard("Sample Noodle Bar", "Restaurant", "$$", "4.7", true, GRADIENTS[2]),
      ],
    },
    {
      id: "sights",
      title: "Signature sights",
      note: "",
      is_mock: true,
      cards: [
        mockCard("Sample Tower", "Landmark", "$$", "4.8", true, GRADIENTS[3]),
        mockCard("Sample Gardens", "Park", "Free", "4.5", true, GRADIENTS[4]),
        mockCard("Sample Museum", "Museum", "$$", "4.6", false, GRADIENTS[0]),
      ],
    },
    {
      id: "stay",
      title: "Where to stay",
      note: "Sample prices. No live rates are connected.",
      is_mock: true,
      cards: [
        mockCard("Sample Inn", "Hotel", "$120", "4.3", true, GRADIENTS[1]),
        mockCard("Sample Lodge", "Hotel", "$180", "4.5", true, GRADIENTS[2]),
        mockCard("Sample Rooms", "Guesthouse", "$90", "4.1", true, GRADIENTS[3]),
      ],
    },
    {
      id: "calendar",
      title: "Mark your calendars",
      note: "",
      is_mock: true,
      cards: [
        mockCard("Sample Night Market", "Event", "Free", "4.6", true, GRADIENTS[4], { day: "18", month: "DEC" }),
        mockCard("Sample Concert", "Event", "$$", "4.4", true, GRADIENTS[0], { day: "24", month: "DEC" }),
        mockCard("Sample Fair", "Event", "$", "4.2", false, GRADIENTS[1], { day: "02", month: "JAN" }),
      ],
    },
    {
      id: "guides",
      title: "Guides",
      note: "",
      is_mock: true,
      cards: [
        mockCard("Sample Walking Guide", "Guide", "Free", "4.7", true, GRADIENTS[2]),
        mockCard("Sample Food Guide", "Guide", "Free", "4.5", true, GRADIENTS[3]),
        mockCard("Sample Neighborhood Guide", "Guide", "Free", "4.3", true, GRADIENTS[4]),
      ],
    },
  ];

  VX.data = {
    catalog: PLACES,
    explore: function () { return EXPLORE; },
    search: function (query) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return Promise.reject(offline());
      }
      if (VX.failSearch) return Promise.reject(failed("Search failed."));
      function remember(list) {
        (list || []).forEach(function (item) { LIVE_PLACES[item.id] = item; });
        return list || [];
      }
      function geonames() {
        if (!VX.geocore || !VX.geocore.places) return Promise.resolve([]);
        return VX.geocore.places(query).then(remember).catch(function () { return []; });
      }
      return tomtomSearch(query).then(function (live) {
        if (live && live.length) return remember(live);
        return geonames();
      }).catch(function () { return geonames(); });
    },
    discovery: function (context, center) {
      var delay = Number(VX.discoveryDelayMs) || 0;
      var run = function () {
        if (context === "LOCAL" && center) {
          return PLACES.filter(function (item) {
            return distance(center, item.center) < 80;
          }).slice(0, 8);
        }
        return PLACES.slice(0, 8);
      };
      if (delay > 0) return wait(delay).then(run);
      return Promise.resolve(run());
    },
    place: function (id) {
      return LIVE_PLACES[id] || PLACES.filter(function (item) { return item.id === id; })[0] || null;
    },
    remember: function (item) {
      if (item && item.id) LIVE_PLACES[item.id] = item;
      return item;
    },
    basemap: function () {
      try {
        var saved = window.localStorage.getItem("visiox-basemap");
        if (saved === "palantir") return "minimal";
        if (saved === "explore" || saved === "minimal" || saved === "satellite") return saved;
      } catch { /* storage blocked */ }
      return "satellite";
    },
    style: function (mode) {
      var next = mode || VX.data.basemap();
      if (next === "minimal" || next === "palantir") return minimalStyle();
      if (next === "explore") return exploreFallback();
      return satelliteStyle();
    },
    exploreUrl: function () {
      return themeName() === "light"
        ? "https://tiles.openfreemap.org/styles/liberty"
        : "https://tiles.openfreemap.org/styles/dark";
    },
    withBuildings: function (style) {
      return withBuildings(style);
    },
    quakeColor: function () {
      return css("--vx-map-earthquake-minor") || "#F59E0B";
    },
    earthquakes: function () {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.reject(offline());
      function usgs() {
        return fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson").then(function (response) {
          if (!response.ok) throw failed("The earthquake feed did not respond.");
          return response.json();
        });
      }
      if (!VX.geocore || !VX.geocore.quakes) return usgs();
      return VX.geocore.quakes().catch(function () { return usgs(); });
    },
  };

  function css(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function themeName() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function satelliteStyle() {
    var water = css("--vx-map-water") || "#07090c";
    return {
      version: 8,
      name: "VISIO-X satellite",
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {
        satellite: {
          type: "raster",
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
          tileSize: 256,
          maxzoom: 19,
          attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
        },
        openmaptiles: {
          type: "vector",
          url: "https://tiles.openfreemap.org/planet",
          attribution: "OpenFreeMap © OpenMapTiles © OpenStreetMap",
        },
        terrain: {
          type: "raster-dem",
          tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
          encoding: "terrarium",
          tileSize: 256,
          maxzoom: 15,
          attribution: "Terrain Tiles on AWS, from public elevation data",
        },
        poles: {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: [
              { type: "Feature", properties: { pole: "arctic" }, geometry: { type: "Polygon", coordinates: [[[-180, 84.5], [180, 84.5], [180, 90], [-180, 90], [-180, 84.5]]] } },
              { type: "Feature", properties: { pole: "antarctic" }, geometry: { type: "Polygon", coordinates: [[[-180, -90], [180, -90], [180, -84.5], [-180, -84.5], [-180, -90]]] } },
            ],
          },
        },
        night: {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        },
        nightlights: {
          type: "raster",
          tiles: ["nightlights://{z}/{y}/{x}"],
          tileSize: 256,
          maxzoom: 8,
          attribution: "NASA GIBS VIIRS Black Marble",
        },
      },
      sky: {
        "sky-color": "#061018",
        "horizon-color": "#7eb6ff",
        "fog-color": "#0a1a2c",
        "fog-ground-blend": 0.08,
        "horizon-fog-blend": 0.45,
        "sky-horizon-blend": 0.7,
        "atmosphere-blend": 0.85,
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": water } },
        { id: "satellite", type: "raster", source: "satellite", paint: { "raster-fade-duration": 180 } },
        {
          id: "night-shade",
          type: "fill",
          source: "night",
          layout: { visibility: "none" },
          paint: { "fill-color": "#0A1A33", "fill-opacity": 0.42 },
        },
        {
          id: "night-lights",
          type: "raster",
          source: "nightlights",
          paint: { "raster-opacity": 1, "raster-fade-duration": 0, "raster-resampling": "linear" },
        },
        { id: "label-country", type: "symbol", source: "openmaptiles", "source-layer": "place", filter: ["==", ["get", "class"], "country"], layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 2, 11, 6, 14], "text-max-width": 8 }, paint: { "text-color": "#f7f4ee", "text-halo-color": "rgba(8, 12, 18, 0.78)", "text-halo-width": 1.4 } },
        { id: "label-city", type: "symbol", source: "openmaptiles", "source-layer": "place", filter: ["in", ["get", "class"], ["literal", ["city", "town"]]], minzoom: 3, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 3, 11, 10, 14, 14, 15], "text-max-width": 8 }, paint: { "text-color": "#ffffff", "text-halo-color": "rgba(8, 12, 18, 0.82)", "text-halo-width": 1.3 } },
        { id: "label-road", type: "symbol", source: "openmaptiles", "source-layer": "transportation_name", minzoom: 12, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "symbol-placement": "line", "text-max-angle": 30 }, paint: { "text-color": "#f4f7fb", "text-halo-color": "rgba(8, 12, 18, 0.8)", "text-halo-width": 1.2 } },
        {
          id: "polar-arctic",
          type: "fill",
          source: "poles",
          filter: ["==", ["get", "pole"], "arctic"],
          paint: { "fill-color": "#1c4e78", "fill-opacity": 0.96 },
        },
        {
          id: "polar-antarctic",
          type: "fill",
          source: "poles",
          filter: ["==", ["get", "pole"], "antarctic"],
          paint: { "fill-color": "#e8eef2", "fill-opacity": 0.96 },
        },
      ],
    };
  }

  function vectorSource() {
    return {
      openmaptiles: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution: "OpenFreeMap © OpenMapTiles © OpenStreetMap",
      },
    };
  }

  function buildingLayer(color) {
    return {
      id: "building-3d",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      paint: {
        "fill-extrusion-color": color,
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 12],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
        "fill-extrusion-opacity": 0.85,
      },
    };
  }

  function withBuildings(style) {
    if (!style || !style.layers) return style;
    var copy = JSON.parse(JSON.stringify(style));
    var has = copy.layers.some(function (layer) { return layer.type === "fill-extrusion"; });
    if (!has) copy.layers.push(buildingLayer(themeName() === "light" ? "#d9cfc0" : "#2a3340"));
    return copy;
  }

  function exploreFallback() {
    var light = themeName() === "light";
    var bg = light ? "#f3efe6" : "#2a3340";
    var water = light ? "#7eb6d6" : "#1d4f6e";
    var park = light ? "#b7d7a4" : "#2f6a4e";
    var road = light ? "#ffffff" : "#e6edf4";
    var roadCase = light ? "#d5d0c6" : "#1a222c";
    var label = light ? "#243040" : "#f4f7fb";
    var halo = light ? "#f7f4ee" : "#1c2430";
    return {
      version: 8,
      name: "VISIO-X explore",
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: vectorSource(),
      layers: [
        { id: "background", type: "background", paint: { "background-color": bg } },
        { id: "landcover", type: "fill", source: "openmaptiles", "source-layer": "landcover", paint: { "fill-color": light ? "#d5e4c4" : "#314656", "fill-opacity": 0.85 } },
        { id: "park", type: "fill", source: "openmaptiles", "source-layer": "park", paint: { "fill-color": park, "fill-opacity": 0.92 } },
        { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": water } },
        { id: "road-case", type: "line", source: "openmaptiles", "source-layer": "transportation", paint: { "line-color": roadCase, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.8, 12, 2.4, 16, 6] } },
        { id: "road", type: "line", source: "openmaptiles", "source-layer": "transportation", paint: { "line-color": road, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 12, 1.7, 16, 4.2] } },
        { id: "building", type: "fill", source: "openmaptiles", "source-layer": "building", minzoom: 13, paint: { "fill-color": light ? "#e4d8c8" : "#4a5968", "fill-opacity": 0.95 } },
        buildingLayer(light ? "#d9c4ae" : "#6d7d8d"),
        { id: "place", type: "symbol", source: "openmaptiles", "source-layer": "place", layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 3, 11, 8, 14, 14, 15] }, paint: { "text-color": label, "text-halo-color": halo, "text-halo-width": 1.4 } },
        { id: "road-label", type: "symbol", source: "openmaptiles", "source-layer": "transportation_name", minzoom: 12, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "symbol-placement": "line" }, paint: { "text-color": label, "text-halo-color": halo, "text-halo-width": 1.2 } },
        { id: "poi", type: "symbol", source: "openmaptiles", "source-layer": "poi", minzoom: 14, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": light ? "#3d4a58" : "#d5dee8", "text-halo-color": halo, "text-halo-width": 1.1 } },
      ],
    };
  }

  function minimalStyle() {
    var light = themeName() === "light";
    var bg = light ? "#F4F6F8" : "#12171e";
    var land = light ? "#E7EBF0" : "#1a212b";
    var water = light ? "#D5DCE3" : "#0e141c";
    var road = light ? "#FFFFFF" : "#c5ced8";
    var line = light ? "#8b95a1" : "#7d8b9a";
    var label = light ? "#2c3540" : "#e7eef5";
    return {
      version: 8,
      name: "VISIO-X minimal",
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: vectorSource(),
      layers: [
        { id: "background", type: "background", paint: { "background-color": bg } },
        { id: "landcover", type: "fill", source: "openmaptiles", "source-layer": "landcover", paint: { "fill-color": land, "fill-opacity": 0.9 } },
        { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": water } },
        { id: "boundary", type: "line", source: "openmaptiles", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 4], paint: { "line-color": line, "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.6, 8, 1.3] } },
        { id: "road", type: "line", source: "openmaptiles", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]]], paint: { "line-color": road, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 12, 1.8, 16, 3.6] } },
        { id: "place", type: "symbol", source: "openmaptiles", "source-layer": "place", filter: ["in", ["get", "class"], ["literal", ["country", "city", "town"]]], layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 2, 11, 8, 13, 14, 14] }, paint: { "text-color": label, "text-halo-color": bg, "text-halo-width": 1.3 } },
      ],
    };
  }

  function tomtomSearch(query) {
    var keys = window.VISIOX_KEYS || {};
    var key = keys.TOMTOM_API_KEY ? String(keys.TOMTOM_API_KEY) : "";
    if (!key) return Promise.resolve([]);
    var url = "https://api.tomtom.com/search/2/search/" + encodeURIComponent(query) + ".json?key=" + encodeURIComponent(key) + "&limit=8&typeahead=true";
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error("tomtom");
      return response.json();
    }).then(function (body) {
      return ((body && body.results) || []).map(function (row, index) {
        var address = row.address || {};
        var poi = row.poi || {};
        var title = poi.name || address.municipality || address.freeformAddress || query;
        var region = address.municipality && address.countrySubdivision && address.municipality !== address.countrySubdivision
          ? address.municipality + ", " + address.countrySubdivision
          : (address.countrySubdivision || address.country || address.freeformAddress || "");
        var category = (poi.categories && poi.categories[0]) || row.type || "Place";
        return {
          id: "vx:place:tomtom:" + (row.id || index) + ":" + title,
          title: title,
          category: category,
          center: [Number(row.position && row.position.lon), Number(row.position && row.position.lat)],
          country_code: address.countryCode || "",
          country_name: region,
          summary: address.freeformAddress || title,
          provenance: {
            provider: "tomtom",
            licence: "TomTom Search",
            attribution: "TomTom",
            retrieved_at: new Date().toISOString(),
            freshness: "live",
            coverage: "global",
            is_mock: false,
          },
        };
      }).filter(function (item) { return isFinite(item.center[0]) && isFinite(item.center[1]); });
    });
  }

  function wait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  function offline() {
    var error = new Error("This device is offline.");
    error.code = "offline";
    return error;
  }

  function failed(message) {
    var error = new Error(message);
    error.code = "error";
    return error;
  }

  function distance(a, b) {
    var dx = a[0] - b[0];
    var dy = a[1] - b[1];
    return Math.sqrt(dx * dx + dy * dy);
  }
})(window.VisioX = window.VisioX || {});
