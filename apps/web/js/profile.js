(function (VX) {
  var KEY = "visiox-profile";
  var profile = { name: "Guest", avatar: null, createdAt: Date.now() };

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;
      if (typeof data.name === "string" && data.name.trim()) profile.name = data.name.trim();
      if (typeof data.avatar === "string" || data.avatar === null) profile.avatar = data.avatar;
      if (typeof data.createdAt === "number") profile.createdAt = data.createdAt;
    } catch {
      profile.name = "Guest";
    }
  }

  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* storage blocked */ }
  }

  function memberSince() {
    try {
      return new Date(profile.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    } catch {
      return "";
    }
  }

  function say(text) {
    var live = document.getElementById("shell-announcer");
    if (live) live.textContent = text;
  }

  function applyAvatar() {
    if (VX.setAvatar) VX.setAvatar(profile.avatar);
  }

  VX.profile = {
    start: function () {
      load();
      var stored = null;
      try { stored = window.localStorage.getItem(KEY); } catch { stored = "blocked"; }
      if (!stored) save();
      var input = document.getElementById("profile-name-input");
      var member = document.getElementById("profile-member");
      if (input) input.value = profile.name || "Guest";
      if (member) member.textContent = "Member since " + memberSince();
      applyAvatar();

      if (input) {
        input.addEventListener("input", function () {
          profile.name = input.value.trim() || "Guest";
          save();
        });
        input.addEventListener("blur", function () {
          if (!input.value.trim()) {
            profile.name = "Guest";
            input.value = "Guest";
            save();
          }
        });
        input.addEventListener("keydown", function (event) {
          if (event.key === "Enter") {
            event.preventDefault();
            input.blur();
          }
        });
      }

      var avatar = document.getElementById("profile-avatar-btn");
      if (avatar) avatar.addEventListener("click", function () {
        var picker = document.createElement("input");
        picker.type = "file";
        picker.accept = "image/*";
        picker.style.position = "fixed";
        picker.style.left = "-9999px";
        document.body.appendChild(picker);
        function finish() { picker.remove(); }
        picker.addEventListener("change", function () {
          var file = picker.files && picker.files[0];
          if (file && file.size > 2 * 1024 * 1024) say("Image too large. Maximum 2MB.");
          else if (file) {
            var reader = new FileReader();
            reader.onload = function () {
              profile.avatar = String(reader.result || "");
              save();
              applyAvatar();
            };
            reader.readAsDataURL(file);
          }
          finish();
        });
        picker.addEventListener("cancel", finish);
        picker.click();
      });

      var account = document.getElementById("account-center-btn");
      var soon = document.getElementById("account-soon");
      if (account) account.addEventListener("click", function () {
        if (soon) soon.hidden = false;
        say("VIREO-X Account Center. Coming soon.");
      });

      var settings = document.getElementById("open-settings");
      if (settings) settings.addEventListener("click", function () {
        if (window.VisioAppSettings) window.VisioAppSettings.open(document.getElementById("view-you"));
      });

      VX.activity.record("open");
    },
    refresh: function () {
      var profilePane = document.getElementById("you-profile");
      var settingsPane = document.getElementById("you-settings");
      if (profilePane) profilePane.hidden = false;
      if (settingsPane && !(window.VisioAppSettings && window.VisioAppSettings.isOpen())) settingsPane.hidden = true;
      var input = document.getElementById("profile-name-input");
      if (input && document.activeElement !== input) input.value = profile.name || "Guest";
      var member = document.getElementById("profile-member");
      if (member) member.textContent = "Member since " + memberSince();
      applyAvatar();
      VX.activity.paint();
    },
  };

  var ACTIVITY_KEY = "visiox-activity-v1";
  var opened = false;

  function isoDay(date) {
    var month = date.getMonth() + 1;
    var day = date.getDate();
    return date.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
  }

  function readActivity() {
    try {
      var raw = window.localStorage.getItem(ACTIVITY_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (!data || typeof data !== "object" || !data.days) return { days: {} };
      return data;
    } catch {
      return { days: {} };
    }
  }

  function writeActivity(data) {
    try { window.localStorage.setItem(ACTIVITY_KEY, JSON.stringify(data)); } catch { /* storage blocked */ }
  }

  function weekSlots(now) {
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var weekday = today.getDay();
    var monday = new Date(today);
    monday.setDate(today.getDate() + (weekday === 0 ? -6 : 1 - weekday));
    var labels = ["M", "T", "W", "T", "F", "S", "S"];
    var slots = [];
    var index;
    for (index = 0; index < 7; index += 1) {
      var date = new Date(monday);
      date.setDate(monday.getDate() + index);
      slots.push({
        label: labels[index],
        key: isoDay(date),
        today: date.getTime() === today.getTime(),
      });
    }
    return slots;
  }

  VX.activity = {
    record: function (kind) {
      if (kind === "open") {
        if (opened) return;
        opened = true;
      }
      var data = readActivity();
      var key = isoDay(new Date());
      var count = Number(data.days[key]) || 0;
      data.days[key] = count + 1;
      var cutoff = Date.now() - 21 * 24 * 60 * 60 * 1000;
      Object.keys(data.days).forEach(function (day) {
        var parts = day.split("-");
        var stamp = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getTime();
        if (stamp < cutoff) delete data.days[day];
      });
      writeActivity(data);
      VX.activity.paint();
    },
    paint: function () {
      var root = document.getElementById("week-days");
      var countNode = document.getElementById("week-count");
      if (!root) return;
      var data = readActivity();
      var slots = weekSlots(new Date());
      var max = 1;
      var total = 0;
      slots.forEach(function (slot) {
        var count = Number(data.days[slot.key]) || 0;
        slot.count = count;
        total += count;
        if (count > max) max = count;
      });
      root.innerHTML = "";
      slots.forEach(function (slot) {
        var day = document.createElement("div");
        day.className = "week-day" + (slot.today ? " is-today" : "");
        var bar = document.createElement("span");
        bar.className = "week-bar" + (slot.count ? "" : " is-flat");
        bar.style.height = (slot.count ? Math.max(8, Math.round((slot.count / max) * 48)) : 4) + "px";
        var label = document.createElement("span");
        label.className = "week-day__label";
        label.textContent = slot.label;
        day.appendChild(bar);
        day.appendChild(label);
        root.appendChild(day);
      });
      if (countNode) countNode.textContent = total + (total === 1 ? " action" : " actions");
    },
  };

  window.VisioProfile = {
    refresh: function () { if (VX.profile) VX.profile.refresh(); },
    toast: function (message) { say(message); },
  };
})(window.VisioX = window.VisioX || {});