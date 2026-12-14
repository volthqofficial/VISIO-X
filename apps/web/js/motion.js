(function (VX) {
  function reduced() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function show(el) {
    if (!el) return;
    if (!el.hidden && el.classList.contains("is-shown")) return;
    el.hidden = false;
    el.classList.add("vx-pop");
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { el.classList.add("is-shown"); });
    });
  }

  function hide(el) {
    if (!el || el.hidden) return;
    el.classList.remove("is-shown");
    var finish = function () {
      if (el.classList.contains("is-shown")) return;
      el.hidden = true;
    };
    var onEnd = function (event) {
      if (event.target !== el || event.propertyName !== "opacity") return;
      el.removeEventListener("transitionend", onEnd);
      finish();
    };
    el.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, reduced() ? 180 : 520);
  }

  function clearPress() {
    document.querySelectorAll(".is-pressed").forEach(function (node) {
      node.classList.remove("is-pressed");
    });
  }

  VX.pop = { show: show, hide: hide, reduced: reduced };

  document.addEventListener("pointerdown", function (event) {
    var el = event.target.closest("button, .explore-card");
    if (!el || el.disabled || el.classList.contains("sheet-handle")) return;
    el.classList.add("is-pressed");
  });
  document.addEventListener("pointerup", clearPress);
  document.addEventListener("pointercancel", clearPress);
})(window.VisioX = window.VisioX || {});