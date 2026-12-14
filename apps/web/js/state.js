(function (VX) {
  VX.GLOBAL_VIEW = { center: [0, 20], zoom: 1.5 };
  VX.USER_ZOOM = 12;
  VX.PLACE_ZOOM = 8;

  var state = {
    section: "MAP",
    sheet: "COLLAPSED",
    permission: "UNKNOWN",
    promptDismissed: false,
    userLocation: null,
    mapMode: "GLOBAL",
    center: VX.GLOBAL_VIEW.center.slice(),
    zoom: VX.GLOBAL_VIEW.zoom,
    discovery: "GLOBAL",
    query: "",
    results: [],
    selectedId: null,
    layers: ["basemap"],
    status: null,
  };
  var listeners = [];

  VX.getState = function () {
    return state;
  };

  VX.subscribe = function (fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (item) { return item !== fn; });
    };
  };

  VX.patch = function (partial) {
    Object.keys(partial).forEach(function (key) {
      state[key] = partial[key];
    });
    listeners.forEach(function (fn) { fn(state); });
  };
})(window.VisioX = window.VisioX || {});
