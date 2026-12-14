(function (VX) {
  var SPRING = { stiffness: 420, damping: 34, mass: 1 };
  var sheet = null;
  var height = 132;
  var motion = { position: 132, velocity: 0 };
  var frame = 0;
  var last = 0;
  var dragging = false;
  var originY = 0;
  var originHeight = 0;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  window.__visioxSheetFrames = window.__visioxSheetFrames || [];

  function expanded() { return Math.round(window.innerHeight * 0.86); }
  function half() { return Math.round(window.innerHeight * 0.46); }
  function targetFor(position) {
    if (position === "EXPANDED") return expanded();
    if (position === "HALF") return half();
    return 132;
  }
  function nearest(value) {
    var options = [
      { position: "COLLAPSED", height: 132 },
      { position: "HALF", height: half() },
      { position: "EXPANDED", height: expanded() },
    ];
    return options.reduce(function (best, item) {
      return Math.abs(item.height - value) < Math.abs(best.height - value) ? item : best;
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
    var next = Math.min(expanded(), Math.max(96, originHeight + (originY - clientY)));
    motion.position = next;
    apply(next);
    record(performance.now());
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
    originY = event.clientY;
    originHeight = height;
    lastSample = 0;
    if (frame) window.cancelAnimationFrame(frame);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("mouseup", onUp);
  }

  function animate() {
    if (frame) window.cancelAnimationFrame(frame);
    last = 0;
    frame = window.requestAnimationFrame(step);
  }

  VX.sheet = {
    start: function () {
      sheet = document.getElementById("sheet");
      apply(132);
      var handle = document.getElementById("sheet-handle");
      handle.addEventListener("pointerdown", onDown);
      handle.addEventListener("mousedown", onDown);
      document.getElementById("detent-collapsed").addEventListener("click", function () { springTo("COLLAPSED"); });
      document.getElementById("detent-half").addEventListener("click", function () { springTo("HALF"); });
      document.getElementById("detent-expanded").addEventListener("click", function () { springTo("EXPANDED"); });
      document.getElementById("reset-sheet").addEventListener("click", function () { springTo("COLLAPSED"); });
    },
    sync: function (position) {
      sheet.dataset.position = position;
      if (dragging) return;
      if (Math.abs(height - targetFor(position)) < 1) return;
      animate();
    },
  };
})(window.VisioX = window.VisioX || {});
