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

  function matches(item, query) {
    var tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    var haystack = (item.title + " " + item.category + " " + item.country_name).toLowerCase();
    return tokens.every(function (token) { return haystack.indexOf(token) !== -1; });
  }

  function sample(id, name, category, rating, icon, date) {
    return {
      id: "vx:explore:mock:" + id,
      name: name,
      category: category,
      rating: rating,
      hours: "Hours not connected",
      icon: icon,
      date: date || null,
      is_mock: true,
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
      { id: "trending", title: "Trending", is_mock: true, cards: [
        sample("cafe", "Sample Cafe", "Cafe", "4.6", "cup"),
        sample("bakery", "Sample Bakery", "Bakery", "4.4", "cup"),
        sample("gallery", "Sample Gallery", "Gallery", "4.7", "pin"),
      ] },
      { id: "sights", title: "Signature sights", is_mock: true, cards: [
        sample("tower", "Sample Tower", "Sight", "4.8", "pin"),
        sample("bridge", "Sample Bridge", "Sight", "4.5", "pin"),
        sample("garden", "Sample Garden", "Park", "4.6", "pin"),
      ] },
      { id: "stay", title: "Where to stay", is_mock: true, cards: [
        sample("inn", "Sample Inn", "Stay", "4.3", "bed"),
        sample("house", "Sample House", "Stay", "4.5", "bed"),
        sample("lodge", "Sample Lodge", "Stay", "4.2", "bed"),
      ] },
      { id: "events", title: "Mark your calendars", is_mock: true, cards: [
        sample("night", "Sample Night", "Event", "4.1", "cal", { month: "Dec", day: "20" }),
        sample("market", "Sample Market", "Event", "4.0", "cal", { month: "Jan", day: "4" }),
      ] },
      { id: "guides", title: "Guides", is_mock: true, cards: [
        sample("walk", "Sample Walk", "Guide", "4.7", "book"),
        sample("route", "Sample Route", "Guide", "4.5", "book"),
      ] },
    ];

  VX.data = {
    explore: function () { return EXPLORE; },
    catalog: PLACES,
    search: function (query) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return Promise.reject(offline());
      }
      if (VX.failSearch) return Promise.reject(failed("Search failed."));
      return Promise.resolve(PLACES.filter(function (item) { return matches(item, query); }));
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
      return PLACES.filter(function (item) { return item.id === id; })[0] || null;
    },
    style: function () {
      var water = css("--vx-map-water") || "#07090c";
      var land = css("--vx-map-land") || "#15191e";
      var line = css("--vx-map-coastline") || "#3a414a";
      var label = css("--vx-map-label") || "#8b939c";
      return {
        version: 8,
        name: "VISIO-X development",
        glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
        sources: {
          demotiles: {
            type: "vector",
            tiles: ["https://demotiles.maplibre.org/tiles/{z}/{x}/{y}.pbf"],
            maxzoom: 6,
            attribution: "Natural Earth (public domain). Development tiles from MapLibre demotiles — not for production. Production uses self-hosted Protomaps PMTiles under OSM ODbL.",
          },
        },
        sky: {
          "sky-color": "#000000",
          "horizon-color": "#16191d",
          "fog-color": water,
          "fog-ground-blend": 0.12,
          "horizon-fog-blend": 0.2,
          "sky-horizon-blend": 0.35,
          "atmosphere-blend": 0.15,
        },
        layers: [
          { id: "background", type: "background", paint: { "background-color": water } },
          { id: "land", type: "fill", source: "demotiles", "source-layer": "countries", paint: { "fill-color": land } },
          { id: "coast", type: "line", source: "demotiles", "source-layer": "countries", paint: { "line-color": line, "line-width": 0.75 } },
          {
            id: "names",
            type: "symbol",
            source: "demotiles",
            "source-layer": "countries",
            minzoom: 3,
            layout: {
              "text-field": ["coalesce", ["get", "name"], ["get", "NAME"]],
              "text-font": ["Open Sans Semibold"],
              "text-size": 11,
              "text-max-width": 8,
            },
            paint: {
              "text-color": label,
              "text-halo-color": water,
              "text-halo-width": 1,
            },
          },
        ],
      };
    },
    quakeColor: function () {
      return css("--vx-map-earthquake-minor") || "#F5A524";
    },
    earthquakes: function () {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.reject(offline());
      return fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson").then(function (response) {
        if (!response.ok) throw failed("The earthquake feed did not respond.");
        return response.json();
      });
    },
  };

  function css(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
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
