(function (VX) {
  function finish(permission, position) {
    var patch = { permission: permission, promptDismissed: true };
    if (permission === "GRANTED" && position) {
      patch.userLocation = [position.coords.longitude, position.coords.latitude];
      patch.center = patch.userLocation.slice();
      patch.zoom = VX.USER_ZOOM;
      patch.mapMode = "USER_LOCATION";
      patch.discovery = "LOCAL";
      patch.selectedId = null;
      patch.query = "";
      patch.results = [];
    }
    if (permission === "DENIED" || permission === "RESTRICTED") {
      patch.userLocation = null;
      patch.center = VX.GLOBAL_VIEW.center.slice();
      patch.zoom = VX.GLOBAL_VIEW.zoom;
      patch.mapMode = "GLOBAL";
      patch.discovery = "GLOBAL";
    }
    VX.patch(patch);
    if (permission === "GRANTED") VX.loadDiscovery("LOCAL", patch.userLocation);
    if (permission === "DENIED" || permission === "RESTRICTED") VX.loadDiscovery("GLOBAL");
  }

  function request() {
    if (!navigator.geolocation) {
      finish("RESTRICTED");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (position) { finish("GRANTED", position); },
      function (error) { finish(error && error.code === 1 ? "DENIED" : "RESTRICTED"); },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 },
    );
  }

  VX.location = {
    request: request,
    skip: function () {
      VX.patch({ promptDismissed: true, permission: "UNKNOWN" });
      VX.loadDiscovery("GLOBAL");
    },
    start: function () {
      document.getElementById("location-allow").addEventListener("click", request);
      document.getElementById("locate").addEventListener("click", request);
      document.getElementById("location-skip").addEventListener("click", VX.location.skip);
      document.getElementById("location-rerequest").addEventListener("click", request);
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: "geolocation" }).then(function (status) {
          if (status.state === "granted") request();
        }).catch(function () { /* permissions API unavailable */ });
      }
    },
  };
})(window.VisioX = window.VisioX || {});
