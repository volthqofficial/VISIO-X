(function (VX) {
  var SPRING = { stiffness: 420, damping: 34, mass: 1 };
  var sheet = null;
  var PEEK = 84;
  var ORDER = ["COLLAPSED", "HALF", "EXPANDED"];
  var LABEL = { COLLAPSED: "Collapsed", HALF: "Half", EXPANDED: "Expanded" };
  var height = PEEK;
  var motion = { position: PEEK, velocity: 0 };
  var dragVelocity = 0;
  var lastMoveY = 0;
  var lastMoveT = 0;
  var frame = 0;
  var last = 0;
  var dragging = false;
  var gesture = "resize";
  var originY = 0;
  var originHeight = 0;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  window.__visioxSheetFrames = window.__visioxSheetFrames || [];

  function measurePeek() {
    if (!sheet) return PEEK;
    var peek = sheet.querySelector(".sheet-peek");
    var nav = document.getElementById("primary-nav");
    var next = (peek ? peek.offsetHeight : 56) + (nav && sheet.contains(nav) ? nav.offsetHeight : 0);
    PEEK = Math.max(108, next);
    sheet.dataset.collapsed = String(PEEK);
    return PEEK;
  }
  function expanded() {
    var bottom = 8;
    if (sheet) {
      var parsed = parseFloat(window.getComputedStyle(sheet).bottom);
      if (!isNaN(parsed)) bottom = parsed;
    }
    return Math.max(half() + 80, Math.round(window.innerHeight - bottom - 10));
  }
  function half() { return Math.max(PEEK + 80, Math.round(window.innerHeight * 0.46)); }
  function targetFor(position) {
    if (position === "EXPANDED") return expanded();
    if (position === "HALF") return half();
    return PEEK;
  }
  function nearest(value) {
    var biased = value + (dragVelocity > 0.45 ? 90 : dragVelocity < -0.45 ? -90 : 0);
    var options = [
      { position: "COLLAPSED", height: PEEK },
      { position: "HALF", height: half() },
      { position: "EXPANDED", height: expanded() },
    ];
    return options.reduce(function (best, item) {
      return Math.abs(item.height - biased) < Math.abs(best.height - biased) ? item : best;
    });
  }
  function apply(value) {
    height = value;
    sheet.style.height = value + "px";
    sheet.dataset.height = String(Math.round(value));
  }
  function step(now) {
    var dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    var target = targetFor(VX.getState().sheet);
    if (reduced.matches) {
      motion.position = target;
      motion.velocity = 0;
    } else {
      var accel = (-SPRING.stiffness * (motion.position - target) - SPRING.damping * motion.velocity) / SPRING.mass;
      motion.velocity += accel * dt;
      motion.position += motion.velocity * dt;
    }
    apply(motion.position);
    if (Math.abs(motion.position - target) < 0.6 && Math.abs(motion.velocity) < 8) {
      motion.position = target;
      motion.velocity = 0;
      apply(target);
      frame = 0;
      return;
    }
    frame = window.requestAnimationFrame(step);
  }
  function springTo(position) {
    VX.patch({ sheet: position });
    if (frame) window.cancelAnimationFrame(frame);
    last = 0;
    frame = window.requestAnimationFrame(step);
  }
  var lastSample = 0;
  function record(now) {
    var frames = window.__visioxSheetFrames;
    if (!lastSample) {
      lastSample = now;
      return;
    }
    var delta = now - lastSample;
    lastSample = now;
    if (delta > 0 && delta < 1000) frames.push(delta);
    if (frames.length > 300) frames.splice(0, frames.length - 300);
  }
  function move(clientY) {
    var now = performance.now();
    var previousY = lastMoveY || clientY;
    if (lastMoveT) dragVelocity = (previousY - clientY) / Math.max(now - lastMoveT, 1);
    lastMoveY = clientY;
    lastMoveT = now;
    var body = document.getElementById("sheet-body");
    var atTop = !body || body.scrollTop <= 1;
    var dy = clientY - previousY;
    if (gesture === "scroll" && body) {
      body.scrollTop = Math.max(0, body.scrollTop - dy);
      if (body.scrollTop <= 0 && dy > 0) {
        gesture = "resize";
        originY = clientY;
        originHeight = height;
      } else {
        record(now);
        return;
      }
    }
    if (gesture === "resize" && body && !atTop && clientY > originY + 2) {
      gesture = "scroll";
      body.scrollTop = Math.max(0, body.scrollTop - dy);
      record(now);
      return;
    }
    var next = Math.min(expanded(), Math.max(PEEK, originHeight + (originY - clientY)));
    motion.position = next;
    apply(next);
    record(now);
  }
  function onMove(event) {
    if (!dragging) return;
    move(event.clientY);
  }
  function onUp() {
    if (!dragging) return;
    dragging = false;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("mouseup", onUp);
    springTo(nearest(height).position);
  }
  function onDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (dragging) {
      originY = event.clientY;
      originHeight = height;
      return;
    }
    dragging = true;
    gesture = "resize";
    originY = event.clientY;
    originHeight = height;
    lastSample = 0;
    lastMoveY = event.clientY;
    lastMoveT = 0;
    dragVelocity = 0;
    if (frame) window.cancelAnimationFrame(frame);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("mouseup", onUp);
  }

  function setAria(position) {
    var handle = document.getElementById("sheet-handle");
    if (!handle) return;
    var index = Math.max(0, ORDER.indexOf(position));
    handle.setAttribute("aria-valuenow", String(index));
    handle.setAttribute("aria-valuetext", LABEL[position] || "Collapsed");
  }

  function onKey(event) {
    var index = ORDER.indexOf(VX.getState().sheet);
    if (index < 0) index = 0;
    var next = "";
    if (event.key === "ArrowUp" || event.key === "ArrowRight") next = ORDER[Math.min(ORDER.length - 1, index + 1)];
    else if (event.key === "ArrowDown" || event.key === "ArrowLeft") next = ORDER[Math.max(0, index - 1)];
    else if (event.key === "Enter" || event.key === " ") next = ORDER[(index + 1) % ORDER.length];
    else if (event.key === "Home") next = "COLLAPSED";
    else if (event.key === "End") next = "EXPANDED";
    if (!next) return;
    event.preventDefault();
    dragVelocity = 0;
    springTo(next);
  }

  function animate() {
    if (frame) window.cancelAnimationFrame(frame);
    last = 0;
    frame = window.requestAnimationFrame(step);
  }

  VX.sheet = {
    remeasure: function () {
      if (!sheet) return;
      measurePeek();
      if (!dragging && VX.getState && VX.getState().sheet === "COLLAPSED") {
        motion.position = PEEK;
        apply(PEEK);
      }
    },
    start: function () {
      sheet = document.getElementById("sheet");
      measurePeek();
      apply(PEEK);
      var handle = document.getElementById("sheet-handle");
      var peek = sheet.querySelector(".sheet-peek");
      peek.addEventListener("pointerdown", onDown);
      peek.addEventListener("mousedown", onDown);
      handle.addEventListener("keydown", onKey);
      document.getElementById("reset-sheet").addEventListener("click", function () { springTo("COLLAPSED"); });
      setAria("COLLAPSED");
    },
    sync: function (position) {
      sheet.dataset.position = position;
      document.body.dataset.sheet = position;
      setAria(position);
      if (dragging) return;
      if (Math.abs(height - targetFor(position)) < 1) return;
      animate();
    },
  };
})(window.VisioX = window.VisioX || {});
