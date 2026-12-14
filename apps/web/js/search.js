(function (VX) {
  function mockLabel() {
    var span = document.createElement("span");
    span.className = "mock-label";
    span.dataset.testid = "mock-data";
    span.textContent = "MOCK DATA";
    return span;
  }

  function suggestion(item, selected, index) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "vx-suggestion";
    button.dataset.testid = "search-result";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", selected ? "true" : "false");
    button.style.animationDelay = (index * 0.015) + "s";

    var thumb = document.createElement("span");
    thumb.className = "vx-suggestion__thumb vx-suggestion__thumb--fallback";
    thumb.textContent = item.title.slice(0, 1);
    button.appendChild(thumb);

    var body = document.createElement("span");
    body.className = "vx-suggestion__body";
    var word = document.createElement("span");
    word.className = "vx-suggestion__word";
    word.textContent = item.title;
    var meta = document.createElement("span");
    meta.className = "vx-suggestion__meta";
    var metaText = document.createElement("span");
    metaText.textContent = item.category + " · " + item.country_name;
    meta.appendChild(metaText);
    meta.appendChild(mockLabel());
    body.appendChild(word);
    body.appendChild(meta);
    button.appendChild(body);

    var chevron = document.createElement("span");
    chevron.className = "vx-suggestion__chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "›";
    button.appendChild(chevron);

    button.addEventListener("click", function () { VX.selectPlace(item.id); });
    return button;
  }

  function card(item) {
    var button = document.createElement("button");
    button.type = "button";
    var title = document.createElement("strong");
    title.textContent = item.title;
    button.appendChild(title);
    button.appendChild(document.createTextNode(item.category + " · " + item.country_name));
    button.appendChild(mockLabel());
    button.addEventListener("click", function () { VX.selectPlace(item.id); });
    return button;
  }

  function setOpen(open) {
    var box = document.getElementById("search-suggestions");
    var input = document.getElementById("search-input");
    if (open) box.classList.add("is-open");
    else box.classList.remove("is-open");
    input.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function render(state) {
    var feed = document.getElementById("discovery-feed");
    var detail = document.getElementById("place-detail");
    var list = document.getElementById("search-results");
    var title = document.getElementById("sheet-title");
    var selected = state.selectedId ? VX.data.place(state.selectedId) : null;
    feed.dataset.context = state.discovery;
    feed.hidden = Boolean(selected);
    detail.hidden = !selected;

    if (title) {
      if (selected) title.textContent = selected.title;
      else if (state.discovery === "LOCAL") title.textContent = "Nearby";
      else title.textContent = "Around the world";
    }

    if (!selected) {
      feed.innerHTML = "";
      var head = document.createElement("div");
      head.className = "feed-head";
      var heading = document.createElement("h2");
      heading.textContent = state.discovery === "LOCAL" ? "Nearby" : "Around the world";
      head.appendChild(heading);
      head.appendChild(mockLabel());
      feed.appendChild(head);
      var items = document.createElement("ul");
      (state.feed || []).forEach(function (item) {
        var li = document.createElement("li");
        li.appendChild(card(item));
        items.appendChild(li);
      });
      feed.appendChild(items);
    }

    list.innerHTML = "";
    if (state.query && state.query.trim().length >= 1 && state.discovery !== "GLOBAL" && state.discovery !== "LOCAL") {
      state.results.forEach(function (item, index) {
        list.appendChild(suggestion(item, item.id === state.selectedId, index));
      });
      setOpen(true);
    } else if (!state.query) {
      setOpen(false);
    }

    if (selected) {
      detail.innerHTML = "";
      var header = document.createElement("header");
      var placeTitle = document.createElement("h2");
      placeTitle.textContent = selected.title;
      header.appendChild(placeTitle);
      header.appendChild(mockLabel());
      detail.appendChild(header);
      var summary = document.createElement("p");
      summary.textContent = selected.summary;
      detail.appendChild(summary);
      var meta = document.createElement("p");
      meta.textContent = selected.country_name + " · " + selected.provenance.attribution;
      detail.appendChild(meta);
    }
  }

  VX.search = {
    render: render,
    setOpen: setOpen,
    start: function () {
      var input = document.getElementById("search-input");
      var clear = document.getElementById("search-clear");
      var form = document.getElementById("search-form");
      var timer = 0;
      form.addEventListener("submit", function (event) { event.preventDefault(); });
      clear.addEventListener("click", function () {
        input.value = "";
        clear.hidden = true;
        VX.runSearch("");
        input.focus();
      });
      input.addEventListener("input", function () {
        window.clearTimeout(timer);
        var query = input.value;
        clear.hidden = query.length === 0;
        if (query.trim().length < 1) {
          VX.runSearch("");
          return;
        }
        timer = window.setTimeout(function () { VX.runSearch(query); }, 140);
      });
    },
  };
})(window.VisioX = window.VisioX || {});