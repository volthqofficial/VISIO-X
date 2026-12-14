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
    },
  };
})(window.VisioX = window.VisioX || {});