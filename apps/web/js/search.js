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
    if (!item.provenance || item.provenance.is_mock !== false) meta.appendChild(mockLabel());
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

  var exploreBuilt = false;

  function say(text) {
    var live = document.getElementById("shell-announcer");
    if (live) live.textContent = text;
  }

  function exploreCard(item) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "explore-card";
    var media = document.createElement("span");
    media.className = "explore-card__media";
    media.setAttribute("aria-hidden", "true");
    media.style.background = item.gradient;
    if (item.date) {
      var badge = document.createElement("span");
      badge.className = "explore-card__date";
      var day = document.createElement("strong");
      day.textContent = item.date.day;
      var month = document.createElement("span");
      month.textContent = item.date.month;
      badge.appendChild(day);
      badge.appendChild(month);
      media.appendChild(badge);
    } else {
      var mark = document.createElement("span");
      mark.className = "explore-card__mark";
      mark.textContent = item.name.slice(0, 1);
      media.appendChild(mark);
    }
    button.appendChild(media);
    var name = document.createElement("span");
    name.className = "explore-card__name";
    name.textContent = item.name;
    button.appendChild(name);
    if (item.rating) {
      var rating = document.createElement("span");
      rating.className = "explore-card__line";
      rating.textContent = item.rating + " rating";
      button.appendChild(rating);
    }
    var meta = document.createElement("span");
    meta.className = "explore-card__line";
    meta.textContent = item.category + " · " + item.price;
    button.appendChild(meta);
    var hours = document.createElement("span");
    hours.className = "explore-card__line";
    hours.textContent = item.open ? "Open" : "Closed";
    button.appendChild(hours);
    button.addEventListener("click", function () {
      say(item.live ? item.name : item.name + " is sample mock data. No listing is connected.");
    });
    return button;
  }

  function buildExplore(feed) {
    feed.innerHTML = "";
    (VX.data.explore ? VX.data.explore() : []).forEach(function (section) {
      var block = document.createElement("section");
      block.className = "explore-section";
      block.dataset.explore = section.id;
      var head = document.createElement("div");
      head.className = "explore-section__head";
      var heading = document.createElement("h2");
      heading.textContent = section.title;
      head.appendChild(heading);
      head.appendChild(mockLabel());
      block.appendChild(head);
      if (section.note) {
        var note = document.createElement("p");
        note.className = "explore-note";
        note.textContent = section.note;
        block.appendChild(note);
      }
      var row = document.createElement("div");
      row.className = "explore-row";
      section.cards.forEach(function (item) { row.appendChild(exploreCard(item)); });
      block.appendChild(row);
      var all = document.createElement("button");
      all.type = "button";
      all.className = "see-all";
      all.textContent = "See all";
      all.addEventListener("click", function () {
        say(section.title + ". See all is not connected.");
      });
      block.appendChild(all);
      feed.appendChild(block);
    });
    exploreBuilt = true;
    feed.dataset.live = "0";
  }

  function setMockTag(show) {
    var tag = document.getElementById("sheet-mock");
    if (!tag) return;
    tag.hidden = !show;
    tag.style.display = show ? "" : "none";
  }

  function syncMockTag(state) {
    var feed = document.getElementById("discovery-feed");
    if (!feed) return;
    var searching = state.query && state.query.trim().length >= 1 && state.discovery !== "GLOBAL" && state.discovery !== "LOCAL";
    if (searching) {
      setMockTag(!(state.results.length > 0 && state.results.every(function (item) {
        return item.provenance && item.provenance.is_mock === false;
      })));
      return;
    }
    if (state.selectedId && VX.data && VX.data.place) {
      var selected = VX.data.place(state.selectedId);
      if (selected && selected.provenance && selected.provenance.is_mock === false) {
        setMockTag(false);
        return;
      }
    }
    setMockTag(feed.dataset.live !== "1");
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
    feed.hidden = Boolean(selected) || state.discovery === "SEARCH";
    detail.hidden = !selected;

    if (title) {
      if (selected) title.textContent = selected.title;
      else if (state.discovery === "LOCAL") title.textContent = "Nearby";
      else title.textContent = "Around the world";
    }

    if (!selected && !exploreBuilt) buildExplore(feed);

    list.innerHTML = "";
    if (state.query && state.query.trim().length >= 1 && state.discovery !== "GLOBAL" && state.discovery !== "LOCAL") {
      state.results.forEach(function (item, index) {
        list.appendChild(suggestion(item, item.id === state.selectedId, index));
      });
      setOpen(!state.selectedId);
    } else if (!state.query) {
      setOpen(false);
    }

    if (selected) {
      renderPlace(detail, selected);
    }
    syncMockTag(state);
  }

  var placeTicket = 0;
  var routeState = null;

  function coordText(center) {
    if (!center || center.length < 2) return "";
    var lat = Number(center[1]);
    var lon = Number(center[0]);
    if (!isFinite(lat) || !isFinite(lon)) return "";
    return lat.toFixed(4) + ", " + lon.toFixed(4);
  }

  function hidePhotos(strip) {
    if (!strip) return;
    strip.hidden = true;
    strip.innerHTML = "";
  }

  function addPhoto(strip, url, alt) {
    if (!strip || !url) return;
    var img = document.createElement("img");
    img.alt = alt || "";
    img.decoding = "async";
    img.onload = function () { strip.hidden = false; };
    img.onerror = function () {
      img.remove();
      if (!strip.querySelector("img")) hidePhotos(strip);
    };
    img.src = url;
    strip.appendChild(img);
  }

  function wikiSummary(title) {
    return fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(String(title).replace(/ /g, "_")), { mode: "cors" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .catch(function () { return null; });
  }

  function loadPhotos(place, strip, ticket) {
    hidePhotos(strip);
    var title = place && place.title ? String(place.title) : "";
    var country = place && place.country_name ? String(place.country_name) : "";
    var wiki = title
      ? wikiSummary(title).then(function (body) {
        if (ticket !== placeTicket) return null;
        var src = body && body.type !== "disambiguation" && body.thumbnail && body.thumbnail.source;
        if (src) {
          addPhoto(strip, src, title);
          return src;
        }
        if (!country) return null;
        return wikiSummary(title + ", " + country).then(function (next) {
          if (ticket !== placeTicket) return null;
          var alt = next && next.thumbnail && next.thumbnail.source;
          if (alt) addPhoto(strip, alt, title);
          return alt;
        });
      })
      : Promise.resolve();
    var keys = window.VISIOX_KEYS || {};
    var token = keys.MAPILLARY_CLIENT_TOKEN ? String(keys.MAPILLARY_CLIENT_TOKEN) : "";
    var mapillary = Promise.resolve();
    if (token && place && place.center) {
      var lon = Number(place.center[0]);
      var lat = Number(place.center[1]);
      var d = 0.004;
      var bbox = [lon - d, lat - d, lon + d, lat + d].join(",");
      mapillary = fetch("https://graph.mapillary.com/images?access_token=" + encodeURIComponent(token) + "&fields=id,thumb_1024_url,computed_geometry&bbox=" + bbox + "&limit=4", { mode: "cors" })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (body) {
          if (ticket !== placeTicket) return;
          ((body && body.data) || []).forEach(function (row) {
            if (row && row.thumb_1024_url) addPhoto(strip, row.thumb_1024_url, title);
          });
        }).catch(function () { /* Mapillary is optional when the token is missing or offline */ });
    }
    return Promise.all([wiki, mapillary]).then(function () {
      if (ticket !== placeTicket) return;
      if (!strip.querySelector("img")) hidePhotos(strip);
    });
  }

  function renderPlace(detail, selected) {
    var ticket = placeTicket + 1;
    placeTicket = ticket;
    detail.innerHTML = "";
    var header = document.createElement("header");
    var titles = document.createElement("div");
    var placeTitle = document.createElement("h2");
    placeTitle.textContent = selected.title;
    titles.appendChild(placeTitle);
    var subtitle = document.createElement("p");
    subtitle.className = "place-kicker";
    subtitle.textContent = [selected.category, selected.country_name].filter(Boolean).join(" · ");
    titles.appendChild(subtitle);
    header.appendChild(titles);
    if (!selected.provenance || selected.provenance.is_mock !== false) header.appendChild(mockLabel());
    var close = document.createElement("button");
    close.type = "button";
    close.className = "place-close";
    close.setAttribute("aria-label", "Close place");
    close.dataset.testid = "place-close";
    close.textContent = "×";
    close.addEventListener("click", function () {
      if (VX.closePlace) VX.closePlace();
    });
    header.appendChild(close);
    detail.appendChild(header);
    var coords = document.createElement("p");
    coords.className = "place-coords";
    coords.dataset.testid = "place-coords";
    coords.textContent = coordText(selected.center);
    detail.appendChild(coords);
    if (selected.summary) {
      var summary = document.createElement("p");
      summary.textContent = selected.summary;
      detail.appendChild(summary);
    }
    var photos = document.createElement("div");
    photos.className = "place-photos";
    photos.dataset.testid = "place-photos";
    photos.hidden = true;
    detail.appendChild(photos);
    var route = document.createElement("p");
    route.className = "place-route";
    route.dataset.testid = "place-route";
    if (routeState && routeState.id === selected.id && routeState.text) {
      route.hidden = false;
      route.textContent = routeState.text;
    } else {
      route.hidden = true;
    }
    detail.appendChild(route);
    var actions = document.createElement("div");
    actions.className = "place-actions";
    var directions = document.createElement("button");
    directions.type = "button";
    directions.dataset.testid = "place-directions";
    directions.textContent = "Directions";
    directions.addEventListener("click", function () {
      if (VX.requestDirections) VX.requestDirections(selected);
    });
    actions.appendChild(directions);
    var clear = document.createElement("button");
    clear.type = "button";
    clear.dataset.testid = "place-clear-route";
    clear.textContent = "Clear route";
    clear.hidden = !(routeState && routeState.id === selected.id);
    clear.addEventListener("click", function () {
      if (VX.clearRoute) VX.clearRoute();
    });
    actions.appendChild(clear);
    detail.appendChild(actions);
    loadPhotos(selected, photos, ticket);
  }

  VX.search = {
    render: render,
    setRoute: function (id, text) {
      routeState = text ? { id: id, text: text } : null;
      if (VX.getState) render(VX.getState());
    },
    setOpen: setOpen,
    showLive: function (cards) {
      var feed = document.getElementById("discovery-feed");
      if (!feed || !cards || !cards.length) return;
      exploreBuilt = true;
      feed.dataset.live = "1";
      setMockTag(false);
      feed.innerHTML = "";
      var block = document.createElement("section");
      block.className = "explore-section";
      block.dataset.explore = "live";
      var head = document.createElement("div");
      head.className = "explore-section__head";
      var heading = document.createElement("h2");
      heading.textContent = "Around you";
      head.appendChild(heading);
      block.appendChild(head);
      var row = document.createElement("div");
      row.className = "explore-row";
      cards.forEach(function (item) {
        item.live = true;
        row.appendChild(exploreCard(item));
      });
      block.appendChild(row);
      feed.appendChild(block);
    },
    start: function () {
      var input = document.getElementById("search-input");
      var clear = document.getElementById("search-clear");
      var form = document.getElementById("search-form");
      var timer = 0;
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        window.clearTimeout(timer);
        VX.runSearch(input.value, { pickFirst: true });
      });
      input.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") return;
        event.preventDefault();
        window.clearTimeout(timer);
        VX.runSearch(input.value, { pickFirst: true });
      });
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