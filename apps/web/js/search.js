(function (VX) {
  function mockLabel() {
    var span = document.createElement("span");
    span.className = "mock-label";
    span.dataset.testid = "mock-data";
    span.textContent = "MOCK DATA";
    return span;
  }

  function card(item, selected, testid) {
    var button = document.createElement("button");
    button.type = "button";
    if (testid) button.dataset.testid = testid;
    if (testid === "search-result") {
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", selected ? "true" : "false");
    }
    var title = document.createElement("strong");
    title.textContent = item.title;
    button.appendChild(title);
    button.appendChild(document.createTextNode(" " + item.category + " · " + item.country_name));
    button.appendChild(mockLabel());
    button.addEventListener("click", function () { VX.selectPlace(item.id); });
    return button;
  }

  function render(state) {
    var feed = document.getElementById("discovery-feed");
    var results = document.getElementById("search-results");
    var detail = document.getElementById("place-detail");
    var selected = state.selectedId ? VX.data.place(state.selectedId) : null;
    feed.dataset.context = state.discovery;
    feed.hidden = state.discovery === "SEARCH" || Boolean(selected && state.discovery === "SELECTED_LOCATION");
    results.hidden = state.discovery !== "SEARCH" && !(selected && state.results.length);
    detail.hidden = !selected;

    if (state.discovery !== "SEARCH") {
      feed.innerHTML = "";
      var head = document.createElement("div");
      head.className = "feed-head";
      var heading = document.createElement("h2");
      heading.textContent = state.discovery === "LOCAL" ? "Nearby" : "Around the world";
      head.appendChild(heading);
      head.appendChild(mockLabel());
      feed.appendChild(head);
      var list = document.createElement("ul");
      (state.feed || []).forEach(function (item) {
        var li = document.createElement("li");
        li.appendChild(card(item, item.id === state.selectedId, ""));
        list.appendChild(li);
      });
      feed.appendChild(list);
    }

    if (!results.hidden) {
      results.innerHTML = "";
      var resultHead = document.createElement("h2");
      resultHead.textContent = "Results";
      results.appendChild(resultHead);
      var resultList = document.createElement("div");
      resultList.setAttribute("role", "listbox");
      resultList.setAttribute("aria-label", "Search results");
      state.results.forEach(function (item) {
        resultList.appendChild(card(item, item.id === state.selectedId, "search-result"));
      });
      results.appendChild(resultList);
    }

    if (selected) {
      detail.innerHTML = "";
      var header = document.createElement("header");
      var title = document.createElement("h2");
      title.textContent = selected.title;
      header.appendChild(title);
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
    start: function () {
      var input = document.getElementById("search-input");
      var timer = 0;
      input.addEventListener("input", function () {
        window.clearTimeout(timer);
        var query = input.value;
        timer = window.setTimeout(function () { VX.runSearch(query); }, 180);
      });
    },
  };
})(window.VisioX = window.VisioX || {});
