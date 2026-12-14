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

  function iconSvg(kind) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    var d = "M12 3.5l8 4.5-8 4.5-8-4.5 8-4.5z";
    if (kind === "cup") d = "M6 8h9v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8zM15 9h2.5a2.5 2.5 0 0 1 0 5H15";
    if (kind === "bed") d = "M4 18V8M4 14h16v4M8 14V10h5v4M20 18V11";
    if (kind === "cal") d = "M6 5h12v14H6zM6 9h12M9 3v4M15 3v4";
    if (kind === "book") d = "M6 5h9a3 3 0 0 1 3 3v11H9a3 3 0 0 0-3 3V5z";
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
  }

  function exploreCard(item, index) {
    var card = document.createElement("article");
    card.className = "explore-card";
    var media = document.createElement("div");
    media.className = "explore-card__media";
    var shade = 22 + (index % 4) * 6;
    media.style.background = "linear-gradient(160deg, rgb(" + shade + "," + (shade + 2) + "," + (shade + 4) + "), rgb(12,14,16))";
    if (item.date) {
      var badge = document.createElement("span");
      badge.className = "explore-card__date";
      badge.innerHTML = item.date.month + "<strong>" + item.date.day + "</strong>";
      media.appendChild(badge);
    } else {
      media.appendChild(iconSvg(item.icon));
    }
    card.appendChild(media);
    var name = document.createElement("p");
    name.className = "explore-card__name";
    name.textContent = item.name;
    var rating = document.createElement("p");
    rating.className = "explore-card__meta";
    rating.textContent = item.rating + " · " + item.category;
    var hours = document.createElement("p");
    hours.className = "explore-card__meta";
    hours.textContent = item.hours;
    card.appendChild(name);
    card.appendChild(rating);
    card.appendChild(hours);
    return card;
  }

  function exploreMarkup() {
    var wrap = document.createDocumentFragment();
    var sticky = document.createElement("div");
    sticky.className = "feed-sticky";
    var heading = document.createElement("h2");
    heading.id = "feed-area";
    heading.textContent = "Around the world";
    var chip = document.createElement("span");
    chip.className = "weather-chip";
    chip.textContent = "Weather not connected";
    sticky.appendChild(heading);
    sticky.appendChild(chip);
    wrap.appendChild(sticky);
    VX.data.explore().forEach(function (row) {
      var section = document.createElement("section");
      section.className = "explore-row";
      var head = document.createElement("div");
      head.className = "explore-row__head";
      var title = document.createElement("h3");
      title.textContent = row.title;
      head.appendChild(title);
      head.appendChild(mockLabel());
      section.appendChild(head);
      var scroller = document.createElement("div");
      scroller.className = "explore-scroller";
      scroller.tabIndex = 0;
      scroller.setAttribute("aria-label", row.title);
      row.cards.forEach(function (item, index) { scroller.appendChild(exploreCard(item, index)); });
      section.appendChild(scroller);
      var more = document.createElement("button");
      more.type = "button";
      more.className = "see-all";
      more.disabled = true;
      more.textContent = "See all";
      more.setAttribute("aria-label", "See all, coming soon");
      section.appendChild(more);
      wrap.appendChild(section);
    });
    return wrap;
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
    detail.hidden = !selected;

    if (title) {
      if (selected) title.textContent = selected.title;
      else if (state.discovery === "LOCAL") title.textContent = "Nearby";
      else title.textContent = "Around the world";
    }

    var areaName = selected ? (selected.country_name || selected.title) : (state.discovery === "LOCAL" ? "Nearby" : "Around the world");
    if (!feed.dataset.built) {
      feed.dataset.built = "true";
      feed.appendChild(exploreMarkup());
    }
    var area = document.getElementById("feed-area");
    if (area) area.textContent = areaName;
    feed.hidden = false;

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