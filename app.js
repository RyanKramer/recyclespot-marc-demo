// RecycleSpot.org Circular-Economy Prototype — Interactive Controller
(function () {
  const D = window.RECYCLESPOT_DATA;

  const state = {
    view: "home",
    heroAction: "all",
    dirQuery: "",
    dirAction: "all",
    dirCounty: "all",
    dirZip: "",
    dirRadius: 999,
    dirServices: [],
    dirCost: "all",
    dirSort: "action",
    dirViewMode: "list",
    eventCategory: "all",
    newsCategory: "all",
    curbFilter: "all",
    moderationQueue: [],
    activeModalResource: null
  };

  const actionMap = Object.fromEntries(D.actions.map((a) => [a.id, a]));
  const eventCatMap = Object.fromEntries(D.eventCategories.map((c) => [c.id, c]));

  // Utility: Toast notification
  window.showToast = function (msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => t.classList.remove("show"), 3400);
  };

  // Utility: Haversine distance in miles
  function haversineMiles(lat1, lng1, lat2, lng2) {
    const R = 3958.8;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getZipCoord(zip) {
    const clean = (zip || "").trim();
    if (!clean) return null;
    if (D.zipCoords[clean]) return D.zipCoords[clean];
    // Prefix fallback for other MO/KS KC zips
    if (clean.startsWith("641") || clean.startsWith("640")) {
      return { lat: 39.099, lng: -94.578, city: "Kansas City Metro (MO)", county: "Jackson, MO" };
    }
    if (clean.startsWith("662") || clean.startsWith("660") || clean.startsWith("661")) {
      return { lat: 38.982, lng: -94.670, city: "Kansas City Metro (KS)", county: "Johnson, KS" };
    }
    return null;
  }

  // Navigation & Views
  function closeAllDropdowns() {
    document.querySelectorAll(".dropdown-menu.open").forEach((m) => m.classList.remove("open"));
    document.querySelectorAll(".nav-trigger[aria-expanded='true']").forEach((b) =>
      b.setAttribute("aria-expanded", "false")
    );
  }

  function setView(viewName, scrollToId) {
    state.view = viewName;
    closeAllDropdowns();
    document.querySelectorAll(".view-section").forEach((s) => s.classList.remove("active"));
    const target = document.getElementById("view-" + viewName);
    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-trigger").forEach((b) => {
      b.classList.toggle("active", b.dataset.navView === viewName);
    });

    if (viewName === "search") renderDirectory();
    if (viewName === "events") renderEventsHub();
    if (viewName === "resources") renderResourcesView();

    if (scrollToId) {
      setTimeout(() => {
        const el = document.getElementById(scrollToId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  // Render Action Badges
  function renderActionBadge(actionId) {
    const a = actionMap[actionId];
    if (!a) return "";
    return '<span class="badge" style="background:' + a.bg + ';color:' + a.color + ';">' + a.label + "</span>";
  }

  // ==================== HOMEPAGE ====================
  function initHomepage() {
    // Quick chips
    const chipsWrap = document.getElementById("heroQuickChips");
    chipsWrap.innerHTML = D.quickCategories
      .map(
        (c) =>
          '<button type="button" class="chip" data-quick-cat="' +
          c.id +
          '">' +
          c.label +
          "</button>"
      )
      .join("");

    chipsWrap.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quick-cat]");
      if (!btn) return;
      state.dirQuery = btn.dataset.quickCat.split(" ")[0];
      state.dirAction = state.heroAction;
      document.getElementById("dirSearchInput").value = state.dirQuery;
      setView("search");
    });

    // Hero action pills
    document.getElementById("heroActionPills").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-hero-action]");
      if (!btn) return;
      state.heroAction = btn.dataset.heroAction;
      document.querySelectorAll("#heroActionPills .action-pill").forEach((p) =>
        p.classList.toggle("active", p === btn)
      );
    });

    // Hero live autocomplete
    const input = document.getElementById("heroItemInput");
    const list = document.getElementById("heroAutocomplete");

    function updateAutocomplete() {
      const q = input.value.trim().toLowerCase();
      if (!q) {
        list.classList.remove("open");
        return;
      }
      const matches = D.taxonomyItems.filter(
        (t) =>
          t.term.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.actions.some((a) => a.includes(q))
      );
      if (!matches.length) {
        list.classList.remove("open");
        return;
      }
      list.innerHTML = matches
        .slice(0, 7)
        .map(
          (t) =>
            '<div class="autocomplete-item" role="option" data-term="' +
            t.term.replace(/"/g, "&quot;") +
            '"><div><strong>' +
            t.term +
            "</strong><small>" +
            t.category +
            " • Taxonomy " +
            t.tid +
            '</small></div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">' +
            t.actions.slice(0, 3).map(renderActionBadge).join("") +
            "</div></div>"
        )
        .join("");
      list.classList.add("open");
    }

    input.addEventListener("input", updateAutocomplete);
    list.addEventListener("click", (e) => {
      const item = e.target.closest(".autocomplete-item");
      if (!item) return;
      input.value = item.dataset.term;
      list.classList.remove("open");
      triggerHeroSearch();
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".autocomplete-wrap")) list.classList.remove("open");
    });

    // Hero submit
    function triggerHeroSearch() {
      state.dirQuery = input.value.trim();
      state.dirAction = state.heroAction;
      state.dirZip = document.getElementById("heroZipInput").value.trim();
      document.getElementById("dirSearchInput").value = state.dirQuery;
      document.getElementById("dirZipInput").value = state.dirZip;
      if (state.dirZip) {
        state.dirSort = "distance";
        document.getElementById("dirSortSelect").value = "distance";
      }
      setView("search");
    }
    document.getElementById("heroSearchForm").addEventListener("submit", (e) => {
      e.preventDefault();
      triggerHeroSearch();
    });

    // Spotlight Action Cards (first 5 circular actions)
    const icons = { repair: "🔧", borrow: "🤝", share: "♻️", rent: "📅", donate: "💚" };
    const cardWrap = document.getElementById("homeActionCards");
    cardWrap.innerHTML = D.actions
      .slice(0, 5)
      .map((a) => {
        const count = D.resources.filter((r) => r.actions.includes(a.id)).length;
        return (
          '<button class="action-card" data-jump-action="' +
          a.id +
          '"><div class="action-icon-badge" style="background:' +
          a.bg +
          ";color:" +
          a.color +
          ';">' +
          (icons[a.id] || "↻") +
          "</div><h3>" +
          a.label +
          "</h3><p>" +
          a.desc +
          '</p><div class="action-card-meta">' +
          count +
          " KC Metro Resources →</div></button>"
        );
      })
      .join("");

    // Featured Events & News on Homepage
    document.getElementById("homeEventsList").innerHTML = D.events
      .slice(0, 3)
      .map(renderEventCard)
      .join("");
    document.getElementById("homeNewsList").innerHTML = D.news
      .slice(0, 3)
      .map(renderNewsCard)
      .join("");
  }

  // ==================== DIRECTORY / SEARCH ====================
  function getFilteredResources() {
    const q = state.dirQuery.trim().toLowerCase();
    const zipCoord = getZipCoord(state.dirZip);
    const zipStatus = document.getElementById("zipStatusMsg");
    if (state.dirZip.length === 5) {
      zipStatus.textContent = zipCoord
        ? "✓ Distances from " + zipCoord.city + " (" + state.dirZip + ")"
        : "ZIP not in 9-county MARC list — showing metro results";
    } else {
      zipStatus.textContent = "";
    }

    let list = D.resources.map((r) => {
      const dist = zipCoord ? haversineMiles(zipCoord.lat, zipCoord.lng, r.lat, r.lng) : null;
      return { ...r, _dist: dist };
    });

    list = list.filter((r) => {
      if (state.dirAction !== "all" && !r.actions.includes(state.dirAction)) return false;
      if (state.dirCounty !== "all" && r.county !== state.dirCounty) return false;
      if (state.dirCost !== "all" && r.cost !== state.dirCost) return false;
      if (state.dirServices.length && !state.dirServices.every((s) => r.services.includes(s)))
        return false;
      if (zipCoord && state.dirRadius < 999 && r._dist > state.dirRadius) return false;
      if (q) {
        const hay = [
          r.name,
          r.summary,
          r.city,
          r.county,
          ...r.categories,
          ...r.items,
          ...r.actions
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.dirSort === "action") {
      list.sort((a, b) => {
        const pa = Math.min(...a.actions.map((id) => actionMap[id]?.priority || 99));
        const pb = Math.min(...b.actions.map((id) => actionMap[id]?.priority || 99));
        return pa - pb || a.name.localeCompare(b.name);
      });
    } else if (state.dirSort === "distance" && zipCoord) {
      list.sort((a, b) => (a._dist ?? 999) - (b._dist ?? 999));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }

  function renderDirectory() {
    // Action Tabs with live counts (ignoring only current action tab filter)
    const savedAction = state.dirAction;
    state.dirAction = "all";
    const baseFiltered = getFilteredResources();
    state.dirAction = savedAction;

    const tabsHtml =
      '<button class="action-tab ' +
      (state.dirAction === "all" ? "active" : "") +
      '" data-dir-action="all">All <span class="count">' +
      baseFiltered.length +
      "</span></button>" +
      D.actions
        .map((a) => {
          const c = baseFiltered.filter((r) => r.actions.includes(a.id)).length;
          return (
            '<button class="action-tab ' +
            (state.dirAction === a.id ? "active" : "") +
            '" data-dir-action="' +
            a.id +
            '">' +
            a.label +
            ' <span class="count">' +
            c +
            "</span></button>"
          );
        })
        .join("");
    document.getElementById("dirActionTabs").innerHTML = tabsHtml;

    const filtered = getFilteredResources();
    document.getElementById("resultsCount").textContent =
      "Showing " + filtered.length + " Kansas City Metro " + (filtered.length === 1 ? "Resource" : "Resources");

    // List View
    const resWrap = document.getElementById("resourceResults");
    if (!filtered.length) {
      resWrap.innerHTML =
        '<div class="resource-card" style="text-align:center;padding:36px;"><h3>No matching resources found</h3><p style="color:var(--ink-muted);">Try broadening your ZIP radius, switching to All Actions, or clearing filters.</p></div>';
    } else {
      resWrap.innerHTML = filtered
        .map(
          (r) =>
            '<article class="resource-card"><div class="resource-top"><div><div class="resource-badges">' +
            r.actions.map(renderActionBadge).join("") +
            '<span class="badge badge-service">' +
            r.cost +
            '</span></div><h3 class="resource-title">' +
            r.name +
            "</h3></div>" +
            (r._dist !== null
              ? '<span class="badge" style="background:var(--bg-sage);color:var(--green-dark);font-family:var(--font-mono);">' +
                r._dist.toFixed(1) +
                " mi</span>"
              : "") +
            '</div><div class="resource-meta"><span>📍 ' +
            r.address +
            " (" +
            r.county +
            ")</span><span>🕒 " +
            r.hours +
            '</span></div><p style="margin:6px 0 10px;font-size:0.9rem;">' +
            r.summary +
            '</p><div class="resource-footer"><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            r.services.map((s) => '<span class="badge badge-service">' + s + "</span>").join("") +
            '</div><button class="btn btn-outline btn-sm" data-open-resource="' +
            r.id +
            '">View Details &amp; Accepted Items →</button></div></article>'
        )
        .join("");
    }

    // Map View
    renderKcMap(filtered);
  }

  function renderKcMap(resources) {
    const svg = document.getElementById("kcMapSvg");
    // Bounds: lat 38.52..39.36, lng -95.00..-93.92
    const minLat = 38.52, maxLat = 39.36, minLng = -95.00, maxLng = -93.92;
    const proj = (lat, lng) => ({
      x: 40 + ((lng - minLng) / (maxLng - minLng)) * 720,
      y: 410 - ((lat - minLat) / (maxLat - minLat)) * 380
    });
    const stateLineX = proj(39.0, -94.608).x;
    const riverStart = proj(39.12, -94.95);
    const riverMid = proj(39.115, -94.60);
    const riverEnd = proj(39.19, -93.95);

    let markup =
      '<rect x="0" y="0" width="800" height="440" fill="#EFF6F1" />' +
      '<line x1="' + stateLineX + '" y1="15" x2="' + stateLineX + '" y2="425" stroke="#B5C8BC" stroke-width="2" stroke-dasharray="6,5" />' +
      '<text x="' + (stateLineX - 80) + '" y="32" fill="#475850" font-size="12" font-weight="700" font-family="Plus Jakarta Sans">KANSAS (4 Counties)</text>' +
      '<text x="' + (stateLineX + 16) + '" y="32" fill="#475850" font-size="12" font-weight="700" font-family="Plus Jakarta Sans">MISSOURI (5 Counties)</text>' +
      '<path d="M ' + riverStart.x + " " + riverStart.y + " Q " + riverMid.x + " " + riverMid.y + " " + riverEnd.x + " " + riverEnd.y + '" fill="none" stroke="#9AC6D1" stroke-width="8" stroke-linecap="round" opacity="0.65" />' +
      '<text x="530" y="135" fill="#16697A" font-size="11" font-style="italic" font-weight="600">Missouri River</text>';

    resources.forEach((r) => {
      const p = proj(r.lat, r.lng);
      const primaryColor = actionMap[r.actions[0]]?.color || "#1F6E43";
      markup +=
        '<g class="map-pin" data-open-resource="' + r.id + '">' +
        '<circle class="pin-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="8" fill="' + primaryColor + '" stroke="#FFFFFF" stroke-width="2.5"><title>' +
        r.name + " (" + r.county + ")" +
        "</title></circle>" +
        '<text x="' + (p.x + 11).toFixed(1) + '" y="' + (p.y + 4).toFixed(1) + '" font-size="10.5" font-weight="600" fill="#18241E" font-family="DM Sans">' +
        r.name.slice(0, 26) + (r.name.length > 26 ? "…" : "") +
        "</text></g>";
    });

    svg.innerHTML = markup;
  }

  // ==================== EVENTS & NEWS ====================
  function renderEventCard(ev) {
    const cat = eventCatMap[ev.category] || { label: ev.category, bg: "#E6F4EC", color: "#1F6E43" };
    const [y, m, d] = ev.date.split("-");
    const months = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return (
      '<article class="event-card"><div class="event-card-row"><div class="date-box"><div class="month">' +
      months[parseInt(m, 10)] +
      '</div><div class="day">' +
      parseInt(d, 10) +
      '</div></div><div style="flex:1;"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;"><button class="badge" style="border:none;cursor:pointer;background:' +
      cat.bg +
      ";color:" +
      cat.color +
      ';" data-jump-event-cat="' +
      ev.category +
      '">' +
      cat.label +
      '</button><span style="font-size:0.78rem;color:var(--ink-muted);">' +
      ev.county +
      " • " +
      ev.cost +
      '</span></div><h3 style="font-size:1.05rem;color:var(--green-dark);margin:0 0 4px;">' +
      ev.title +
      '</h3><div style="font-size:0.82rem;color:var(--ink-muted);margin-bottom:6px;">🕒 ' +
      ev.dateDisplay +
      " • " +
      ev.time +
      " | 📍 " +
      ev.location +
      '</div><p style="margin:0 0 10px;font-size:0.88rem;">' +
      ev.summary +
      '</p><button class="btn btn-outline btn-sm" data-download-ics="' +
      ev.id +
      '">📅 Add to Calendar (.ics)</button></div></div></article>'
    );
  }

  function renderNewsCard(n) {
    const catObj = D.newsCategories.find((c) => c.id === n.category);
    return (
      '<article class="news-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><span class="badge" style="background:var(--bg-sage);color:var(--green-dark);">' +
      (catObj ? catObj.label : n.category) +
      '</span><span style="font-size:0.76rem;color:var(--ink-muted);">' +
      n.date +
      " • " +
      n.readTime +
      '</span></div><h3 style="font-size:1.02rem;color:var(--green-dark);margin:0 0 6px;">' +
      n.title +
      '</h3><p style="margin:0;font-size:0.86rem;color:var(--ink-muted);">' +
      n.summary +
      "</p></article>"
    );
  }

  function renderEventsHub() {
    const pills =
      '<button class="action-tab ' +
      (state.eventCategory === "all" ? "active" : "") +
      '" data-jump-event-cat="all">All Event Categories <span class="count">' +
      D.events.length +
      "</span></button>" +
      D.eventCategories
        .map((c) => {
          const count = D.events.filter((e) => e.category === c.id).length;
          return (
            '<button class="action-tab ' +
            (state.eventCategory === c.id ? "active" : "") +
            '" data-jump-event-cat="' +
            c.id +
            '">' +
            c.label +
            ' <span class="count">' +
            count +
            "</span></button>"
          );
        })
        .join("");
    document.getElementById("eventCatPills").innerHTML = pills;

    // Category landing banner
    const banner = document.getElementById("eventCategoryBanner");
    if (state.eventCategory !== "all" && eventCatMap[state.eventCategory]) {
      const c = eventCatMap[state.eventCategory];
      banner.style.display = "flex";
      document.getElementById("catBreadcrumb").textContent = "Home / Events & News / " + c.label;
      document.getElementById("catBannerTitle").textContent = c.label + " — Category Landing Page";
      document.getElementById("catBannerDesc").textContent = c.desc;
      document.getElementById("catDrupalPath").textContent = "/events/" + c.id;
    } else {
      banner.style.display = "none";
    }

    document.getElementById("viewsEmbedCode").textContent =
      "[views:events_by_category:" + state.eventCategory + "]";

    const evs =
      state.eventCategory === "all"
        ? D.events
        : D.events.filter((e) => e.category === state.eventCategory);
    document.getElementById("eventsHubList").innerHTML = evs.map(renderEventCard).join("");

    const news =
      state.newsCategory === "all"
        ? D.news
        : D.news.filter((n) => n.category === state.newsCategory);
    document.getElementById("newsHubList").innerHTML = news.map(renderNewsCard).join("");
  }

  function downloadIcs(eventId) {
    const ev = D.events.find((e) => e.id === eventId);
    if (!ev) return;
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//RecycleSpot.org//MARC SWMD//EN",
      "BEGIN:VEVENT",
      "UID:" + ev.id + "@recyclespot.org",
      "DTSTART:" + ev.startIso,
      "DTEND:" + ev.endIso,
      "SUMMARY:" + ev.title,
      "LOCATION:" + ev.location,
      "DESCRIPTION:" + ev.summary,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = ev.id + "-recyclespot.ics";
    a.click();
    window.showToast("Downloaded calendar invite (.ics) for " + ev.title);
  }

  // ==================== RECYCLE RIGHT & SERVICES ====================
  function renderResourcesView() {
    const items =
      state.curbFilter === "all"
        ? D.curbsideGuide
        : D.curbsideGuide.filter((c) => c.status === state.curbFilter);
    const labels = { yes: "✅ Curbside Yes", dropoff: "📍 Special Drop-Off", no: "🚫 Keep Out" };
    document.getElementById("curbsideGrid").innerHTML = items
      .map(
        (c) =>
          '<div class="curbside-item"><div><strong>' +
          c.item +
          '</strong><div style="font-size:0.82rem;color:var(--ink-muted);margin-top:2px;">' +
          c.note +
          '</div></div><span class="badge status-' +
          c.status +
          '">' +
          labels[c.status] +
          "</span></div>"
      )
      .join("");

    document.getElementById("countyGrid").innerHTML = D.counties
      .map(
        (ct) =>
          '<div class="county-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><h3 style="margin:0;font-size:1rem;color:var(--green-dark);">' +
          ct.id +
          '</h3><span class="badge badge-service">' +
          ct.state +
          '</span></div><div style="font-size:0.82rem;color:var(--ink-muted);margin-bottom:8px;"><strong>HHW:</strong> ' +
          ct.hhw +
          "<br/><strong>Contact:</strong> " +
          ct.phone +
          '</div><button class="btn btn-outline btn-sm" data-jump-county="' +
          ct.id +
          '">Filter Directory →</button></div>'
      )
      .join("");
  }

  // ==================== RESOURCE MODAL ====================
  function openResourceModal(resId) {
    const r = D.resources.find((x) => x.id === resId);
    if (!r) return;
    state.activeModalResource = r;
    document.getElementById("modalBadges").innerHTML =
      r.actions.map(renderActionBadge).join("") +
      '<span class="badge badge-service">' + r.cost + "</span>";
    document.getElementById("modalTitle").textContent = r.name;
    document.getElementById("modalAddress").textContent = "📍 " + r.address + " • " + r.county;
    document.getElementById("modalSummary").textContent = r.summary;
    document.getElementById("modalHours").textContent = r.hours;
    document.getElementById("modalCost").textContent = r.costDetail;
    document.getElementById("modalPhone").textContent = r.phone;
    document.getElementById("modalDrupal").textContent = r.drupalNode + " • " + r.county;
    document.getElementById("modalItems").innerHTML = r.items
      .map((i) => '<span class="code-chip">' + i + "</span>")
      .join("");
    document.getElementById("correctionForm").style.display = "none";
    document.getElementById("resourceModal").classList.add("open");
  }

  function renderModerationQueue() {
    const q = state.moderationQueue;
    const badge = document.getElementById("moderationBadge");
    badge.style.display = q.length ? "inline-block" : "none";
    badge.textContent = q.length;
    document.getElementById("queueCountLabel").textContent = q.length;
    const wrap = document.getElementById("moderationQueueList");
    if (!q.length) return;
    wrap.innerHTML = q
      .map(
        (item) =>
          '<div style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;background:var(--bg-paper);"><strong>' +
          item.resourceName +
          '</strong> <span class="badge badge-service">' +
          item.type +
          '</span><div style="margin-top:4px;">' +
          item.note +
          '</div><div style="font-size:0.74rem;color:var(--ink-muted);margin-top:4px;">Status: Pending MARC Staff Review • ' +
          item.time +
          "</div></div>"
      )
      .join("");
  }

  // ==================== INITIALIZE ALL LISTENERS ====================
  function init() {
    // Populate selects
    const countySel = document.getElementById("dirCountySelect");
    D.counties.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.id;
      countySel.appendChild(opt);
    });
    const newsSel = document.getElementById("newsCatSelect");
    D.newsCategories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.label;
      newsSel.appendChild(opt);
    });

    initHomepage();

    // Mobile menu
    const mobileMenuBtn = document.getElementById("mobile-menu-btn");
    const mainNavEl = document.getElementById("main-nav");
    function setMobileMenu(open) {
      if (!mobileMenuBtn || !mainNavEl) return;
      mainNavEl.classList.toggle("is-open", open);
      mobileMenuBtn.classList.toggle("is-open", open);
      mobileMenuBtn.setAttribute("aria-expanded", String(open));
      mobileMenuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      const lbl = mobileMenuBtn.querySelector(".mobile-menu-label");
      if (lbl) lbl.textContent = open ? "Close" : "Menu";
      if (!open) closeAllDropdowns();
    }
    if (mobileMenuBtn && mainNavEl) {
      mobileMenuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setMobileMenu(!mainNavEl.classList.contains("is-open"));
      });
      mainNavEl.addEventListener("click", (e) => {
        if (e.target.closest("[data-dropdown]")) return;
        if (e.target.closest("button, a")) setMobileMenu(false);
      });
      window.addEventListener("resize", () => {
        if (window.innerWidth > 720 && mainNavEl.classList.contains("is-open")) setMobileMenu(false);
      });
    }

    // Dropdown menu toggle
    document.querySelectorAll("[data-dropdown]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const menu = document.getElementById(btn.dataset.dropdown);
        const isOpen = menu.classList.contains("open");
        closeAllDropdowns();
        if (!isOpen) {
          menu.classList.add("open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".nav-item")) closeAllDropdowns();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (mainNavEl && mainNavEl.classList.contains("is-open")) {
          setMobileMenu(false);
          mobileMenuBtn.focus();
        }
        closeAllDropdowns();
        document.getElementById("resourceModal").classList.remove("open");
        document.getElementById("drupalDrawer").classList.remove("open");
      }
    });

    // Global delegated clicks
    document.body.addEventListener("click", (e) => {
      const navBtn = e.target.closest("[data-nav-view]");
      if (navBtn) {
        e.preventDefault();
        setView(navBtn.dataset.navView, navBtn.dataset.scrollTo);
        return;
      }
      const actionBtn = e.target.closest("[data-jump-action]");
      if (actionBtn) {
        e.preventDefault();
        state.dirAction = actionBtn.dataset.jumpAction;
        setView("search");
        return;
      }
      const dirTab = e.target.closest("[data-dir-action]");
      if (dirTab) {
        state.dirAction = dirTab.dataset.dirAction;
        renderDirectory();
        return;
      }
      const evCatBtn = e.target.closest("[data-jump-event-cat]");
      if (evCatBtn) {
        e.preventDefault();
        state.eventCategory = evCatBtn.dataset.jumpEventCat;
        setView("events");
        return;
      }
      const countyBtn = e.target.closest("[data-jump-county]");
      if (countyBtn) {
        state.dirCounty = countyBtn.dataset.jumpCounty;
        document.getElementById("dirCountySelect").value = state.dirCounty;
        setView("search");
        return;
      }
      const openRes = e.target.closest("[data-open-resource]");
      if (openRes) {
        openResourceModal(openRes.dataset.openResource);
        return;
      }
      const icsBtn = e.target.closest("[data-download-ics]");
      if (icsBtn) {
        downloadIcs(icsBtn.dataset.downloadIcs);
        return;
      }
      const curbBtn = e.target.closest("[data-curb-filter]");
      if (curbBtn) {
        state.curbFilter = curbBtn.dataset.curbFilter;
        document.querySelectorAll("[data-curb-filter]").forEach((b) =>
          b.classList.toggle("active", b === curbBtn)
        );
        renderResourcesView();
      }
    });

    // Directory filter controls
    document.getElementById("dirSearchInput").addEventListener("input", (e) => {
      state.dirQuery = e.target.value;
      renderDirectory();
    });
    document.getElementById("dirZipInput").addEventListener("input", (e) => {
      state.dirZip = e.target.value.replace(/\D/g, "").slice(0, 5);
      e.target.value = state.dirZip;
      renderDirectory();
    });
    document.getElementById("dirRadiusSelect").addEventListener("change", (e) => {
      state.dirRadius = parseInt(e.target.value, 10);
      renderDirectory();
    });
    document.getElementById("dirCountySelect").addEventListener("change", (e) => {
      state.dirCounty = e.target.value;
      renderDirectory();
    });
    document.getElementById("dirCostSelect").addEventListener("change", (e) => {
      state.dirCost = e.target.value;
      renderDirectory();
    });
    document.getElementById("dirSortSelect").addEventListener("change", (e) => {
      state.dirSort = e.target.value;
      renderDirectory();
    });
    document.querySelectorAll(".service-filter").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.dirServices = Array.from(document.querySelectorAll(".service-filter:checked")).map(
          (x) => x.value
        );
        renderDirectory();
      });
    });
    document.getElementById("clearFiltersBtn").addEventListener("click", () => {
      state.dirQuery = "";
      state.dirAction = "all";
      state.dirCounty = "all";
      state.dirZip = "";
      state.dirRadius = 999;
      state.dirServices = [];
      state.dirCost = "all";
      document.getElementById("dirSearchInput").value = "";
      document.getElementById("dirZipInput").value = "";
      document.getElementById("dirRadiusSelect").value = "999";
      document.getElementById("dirCountySelect").value = "all";
      document.getElementById("dirCostSelect").value = "all";
      document.querySelectorAll(".service-filter").forEach((cb) => (cb.checked = false));
      renderDirectory();
    });

    // List / Map Toggle
    document.getElementById("viewModeListBtn").addEventListener("click", () => {
      document.getElementById("kcMapPanel").classList.remove("active");
      document.getElementById("resourceResults").style.display = "grid";
      document.getElementById("viewModeListBtn").className = "btn btn-primary btn-sm";
      document.getElementById("viewModeMapBtn").className = "btn btn-outline btn-sm";
    });
    document.getElementById("viewModeMapBtn").addEventListener("click", () => {
      document.getElementById("kcMapPanel").classList.add("active");
      document.getElementById("resourceResults").style.display = "none";
      document.getElementById("viewModeMapBtn").className = "btn btn-primary btn-sm";
      document.getElementById("viewModeListBtn").className = "btn btn-outline btn-sm";
    });

    // News filter
    newsSel.addEventListener("change", (e) => {
      state.newsCategory = e.target.value;
      renderEventsHub();
    });

    // Modal & Correction Form
    document.getElementById("closeResourceModal").addEventListener("click", () => {
      document.getElementById("resourceModal").classList.remove("open");
    });
    document.getElementById("resourceModal").addEventListener("click", (e) => {
      if (e.target.id === "resourceModal") e.target.classList.remove("open");
    });
    document.getElementById("toggleCorrectionBtn").addEventListener("click", () => {
      const f = document.getElementById("correctionForm");
      f.style.display = f.style.display === "none" ? "block" : "none";
    });
    document.getElementById("correctionForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = document.getElementById("corrNote").value.trim();
      if (!note || !state.activeModalResource) return;
      state.moderationQueue.unshift({
        resourceName: state.activeModalResource.name,
        type: document.getElementById("corrType").value,
        note,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      });
      renderModerationQueue();
      document.getElementById("corrNote").value = "";
      document.getElementById("correctionForm").style.display = "none";
      window.showToast("Correction queued for MARC staff review (see Drupal Staff Preview)");
    });

    // Drupal Staff Drawer
    const openDrawer = (e) => {
      if (e) e.preventDefault();
      document.getElementById("drupalDrawer").classList.add("open");
    };
    document.getElementById("openDrupalDrawerBtn").addEventListener("click", openDrawer);
    document.getElementById("footerOpenDrawer").addEventListener("click", openDrawer);
    document.getElementById("closeDrupalDrawer").addEventListener("click", () => {
      document.getElementById("drupalDrawer").classList.remove("open");
    });
    document.getElementById("drupalDrawer").addEventListener("click", (e) => {
      if (e.target.id === "drupalDrawer") e.target.classList.remove("open");
    });
    document.querySelectorAll(".drawer-tab").forEach((t) => {
      t.addEventListener("click", () => {
        document.querySelectorAll(".drawer-tab").forEach((x) => x.classList.toggle("active", x === t));
        document.querySelectorAll(".drawer-pane").forEach((p) => (p.style.display = "none"));
        document.getElementById("drawer-tab-" + t.dataset.drawerTab).style.display = "block";
      });
    });

    // Live Add Drupal Node Form
    document.getElementById("addDrupalNodeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("newLocName").value.trim();
      const action = document.getElementById("newLocAction").value;
      const county = document.getElementById("newLocCounty").value;
      const item = document.getElementById("newLocItem").value.trim();
      if (!name) return;
      const newRes = {
        id: "res-custom-" + Date.now(),
        name,
        actions: [action],
        categories: ["Tools & Hardware"],
        items: [item],
        county,
        city: county,
        zip: "64105",
        address: "Community Partner Location, " + county,
        lat: 39.08 + (Math.random() - 0.5) * 0.12,
        lng: -94.58 + (Math.random() - 0.5) * 0.14,
        services: ["Residential"],
        cost: "Free",
        costDetail: "Added via Drupal Staff Editorial Preview",
        hours: "Sat 9:00 AM – 2:00 PM",
        phone: "(816) 555-0100",
        website: "https://recyclespot.org",
        summary: "Newly published circular-economy resource node managed directly via Drupal Taxonomy without developer code.",
        drupalNode: "node/" + (4900 + D.resources.length)
      };
      D.resources.unshift(newRes);
      document.getElementById("newLocName").value = "";
      document.getElementById("drupalDrawer").classList.remove("open");
      state.dirAction = action;
      setView("search");
      window.showToast("Published '" + name + "' live into the RecycleSpot directory!");
    });

    // WCAG 2.2 AA Toolbar
    const a11yBar = document.getElementById("a11yToolbar");
    const a11yToggle = document.getElementById("toggleA11yBtn");
    a11yToggle.addEventListener("click", () => {
      const open = a11yBar.classList.toggle("open");
      a11yToggle.classList.toggle("active", open);
      a11yToggle.setAttribute("aria-expanded", String(open));
    });
    document.querySelectorAll("[data-font]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.body.classList.remove("a11y-large", "a11y-xlarge");
        if (btn.dataset.font === "large") document.body.classList.add("a11y-large");
        if (btn.dataset.font === "xlarge") document.body.classList.add("a11y-xlarge");
        document.querySelectorAll("[data-font]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });
    document.getElementById("a11yContrastBtn").addEventListener("click", (e) => {
      const on = document.body.classList.toggle("a11y-high-contrast");
      e.target.classList.toggle("active", on);
      e.target.setAttribute("aria-pressed", String(on));
    });
    document.getElementById("a11yFocusBtn").addEventListener("click", (e) => {
      const on = document.body.classList.toggle("a11y-focus-rings");
      e.target.classList.toggle("active", on);
      e.target.setAttribute("aria-pressed", String(on));
    });
    document.getElementById("a11yMotionBtn").addEventListener("click", (e) => {
      const on = document.body.classList.toggle("a11y-reduced-motion");
      e.target.classList.toggle("active", on);
      e.target.setAttribute("aria-pressed", String(on));
    });
    document.getElementById("a11yResetBtn").addEventListener("click", () => {
      document.body.classList.remove("a11y-large", "a11y-xlarge", "a11y-high-contrast", "a11y-focus-rings", "a11y-reduced-motion");
      document.querySelectorAll(".a11y-btn").forEach((b) => b.classList.remove("active"));
      document.querySelector("[data-font='normal']").classList.add("active");
    });
  }

  init();

  // === Wave 3B Polish: KC Metro Drop-Off Matcher + Driving/Hours Drawer + WCAG 2.1 AA Toolbar ===
  const KC_DROPOFF_SITES = [
    {
      id: "kc-jackson-hhw",
      name: "KCMO Household Hazardous Waste Facility — Deramus Ave",
      county: "Jackson, MO",
      address: "4707 Deramus Ave, Kansas City, MO 64120",
      categories: ["Household Hazardous Waste", "Electronics"],
      openToday: true,
      freeDropoff: true,
      hours: "Wed–Fri 9:00 AM–6:00 PM · Sat 9:00 AM–4:00 PM (Open Today)",
      driving: "Just north of I-435 & Front St exit (Exit 57); follow Deramus Ave east past the industrial corridor. Drive-through unloading lane.",
      residency: "Free for Kansas City, MO residents & participating MARC HHW communities (bring photo ID).",
      items: ["Latex & oil-based paints", "Motor oil & antifreeze", "Household batteries & CFL bulbs", "Lawn & garden chemicals"],
      phone: "(816) 513-8400"
    },
    {
      id: "kc-jackson-ripple",
      name: "Ripple Glass & Bridging The Gap Recycling Center — Red Bridge",
      county: "Jackson, MO",
      address: "5200 E. Red Bridge Rd, Kansas City, MO 64137",
      categories: ["Glass & Paper", "Electronics", "Textiles & Clothing"],
      openToday: true,
      freeDropoff: true,
      hours: "Wed–Sat 9:00 AM–5:00 PM (Open Today)",
      driving: "Off I-435 & Holmes/Red Bridge Rd; clearly signed purple Ripple Glass bins and staffed drive-up bay.",
      residency: "Open to all Kansas City metro residents (MO & KS) at no charge.",
      items: ["Glass bottles & jars (all colors)", "Corrugated cardboard & paper", "Clean textiles & shoes", "Small consumer electronics"],
      phone: "(816) 561-1087"
    },
    {
      id: "kc-johnson-hhw",
      name: "Johnson County Household Hazardous Waste & Reuse Center",
      county: "Johnson, KS",
      address: "5901 Lamar Ave, Mission, KS 66202",
      categories: ["Household Hazardous Waste", "Appliances"],
      openToday: true,
      freeDropoff: true,
      hours: "Mon–Thu 8:00 AM–4:00 PM · Sat 8:00 AM–2:00 PM (Open Today)",
      driving: "2 blocks south of Shawnee Mission Pkwy & Lamar Ave (minutes from I-35). Appointment recommended for large loads.",
      residency: "Free for Johnson County, KS residents; free Swap Shop shelf open to all visitors.",
      items: ["Paint, stains & solvents", "Aerosols & propane cylinders", "Mercury thermometers", "Small appliances & cords"],
      phone: "(913) 715-6907"
    },
    {
      id: "kc-johnson-restore",
      name: "Habitat ReStore — Overland Park & Olathe Drop-Off",
      county: "Johnson, KS",
      address: "11200 W. 87th St Pkwy, Overland Park, KS 66214",
      categories: ["Tools & Hardware", "Appliances"],
      openToday: true,
      freeDropoff: true,
      hours: "Tue–Sat 9:00 AM–5:30 PM (Open Today)",
      driving: "East of I-35 on 87th St Pkwy; dedicated rear donation dock with staff assistance.",
      residency: "Open to all MO & KS metro donors; tax receipts provided on site.",
      items: ["Working major & small appliances", "Hand & power tools", "Cabinets, doors & lumber", "Lighting fixtures"],
      phone: "(913) 648-6001"
    },
    {
      id: "kc-clay-liberty",
      name: "Clay County Northland Recycling & E-Waste Drop-Off — Liberty",
      county: "Clay, MO",
      address: "1000 S. Commercial St, Liberty, MO 64068",
      categories: ["Electronics", "Glass & Paper", "Appliances"],
      openToday: true,
      freeDropoff: true,
      hours: "Wed–Sat 8:30 AM–4:30 PM (Open Today)",
      driving: "Just off MO-291 & I-35 Exit 16 in Liberty; level paved lot for easy trunk unloading.",
      residency: "Free drop-off for Clay County & Northland residents (small CRT TV fee may apply).",
      items: ["Laptops, desktops & printers", "Cardboard, mixed paper & glass", "Scrap metal & microwave ovens", "Power cords & chargers"],
      phone: "(816) 439-4500"
    },
    {
      id: "kc-clay-gladstone",
      name: "Northland Tool Share & Textile Drop-Off Hub — Gladstone",
      county: "Clay, MO",
      address: "6901 N. Oak Trafficway, Gladstone, MO 64118",
      categories: ["Tools & Hardware", "Textiles & Clothing"],
      openToday: false,
      freeDropoff: true,
      hours: "Thu–Sat 10:00 AM–6:00 PM (Closed Today)",
      driving: "Located on N. Oak Trafficway just north of MO-152; free surface parking in front.",
      residency: "Open to all KC metro residents; free donation drop-off.",
      items: ["Garden tools & mowers", "Clean clothing & linens", "Craft & sewing supplies", "Bikes & sports gear"],
      phone: "(816) 555-0194"
    },
    {
      id: "kc-platte-parkville",
      name: "Platte County Community Recycling & Yard Drop-Off — Parkville",
      county: "Platte, MO",
      address: "8800 NW 63rd St, Parkville, MO 64152",
      categories: ["Glass & Paper", "Electronics", "Tools & Hardware"],
      openToday: true,
      freeDropoff: true,
      hours: "Daily 8:00 AM–6:00 PM (Self-Serve Open Today)",
      driving: "Near I-435 & MO-45 corridor; well-marked color-coded bays for glass, paper, and metal.",
      residency: "Free for Platte County & Northland residents.",
      items: ["Glass bottles & aluminum cans", "Cardboard & office paper", "Clean scrap metal", "Small corded electronics"],
      phone: "(816) 858-3419"
    },
    {
      id: "kc-wyandotte-kck",
      name: "Unified Government Recycling & HHW Center — Kansas City, KS",
      county: "Wyandotte, KS",
      address: "2443 S. 88th St, Kansas City, KS 66111",
      categories: ["Household Hazardous Waste", "Glass & Paper", "Electronics"],
      openToday: true,
      freeDropoff: true,
      hours: "Wed–Sat 8:00 AM–4:00 PM (Open Today)",
      driving: "South of I-70 & 88th St; drive-through municipal bays with bilingual EN/ES staff signage.",
      residency: "Free for Wyandotte County / KCK residents with proof of address.",
      items: ["Household paints & cleaners", "Auto batteries & motor oil", "Cardboard, glass & plastics #1–#2", "Computers & cell phones"],
      phone: "(913) 573-5311"
    },
    {
      id: "kc-wyandotte-reuse",
      name: "Strawberry Hill Creative Reuse & Textile Exchange",
      county: "Wyandotte, KS",
      address: "518 N. 6th St, Kansas City, KS 66101",
      categories: ["Textiles & Clothing", "Tools & Hardware"],
      openToday: false,
      freeDropoff: false,
      hours: "Fri–Sun 11:00 AM–5:00 PM ($5 bulky-load sorting fee; small bags free)",
      driving: "Minutes from I-70 & Central Ave exit in Strawberry Hill; street parking on N. 6th St.",
      residency: "Open to all MO & KS metro residents.",
      items: ["Fabric bolts & yarn", "Clean coats & shoes", "Art frames & classroom supplies", "Small hand tools"],
      phone: "(913) 555-0182"
    },
    {
      id: "kc-cass-harrisonville",
      name: "Cass County Recycling & Appliance Drop-Off — Harrisonville",
      county: "Cass, MO",
      address: "2200 N. Commercial St, Harrisonville, MO 64701",
      categories: ["Appliances", "Glass & Paper", "Electronics"],
      openToday: true,
      freeDropoff: true,
      hours: "Wed–Sat 8:30 AM–4:30 PM (Open Today)",
      driving: "Just off I-49 / US-71 at Commercial St exit; wide turnaround for pickup trucks & trailers.",
      residency: "Free for Cass County residents (small fee for refrigerant-containing AC units).",
      items: ["Washers, dryers & stoves", "Cardboard & mixed paper", "Glass & tin cans", "Computers & small electronics"],
      phone: "(816) 380-8100"
    },
    {
      id: "kc-cass-belton",
      name: "Belton Regional HHW & Paint Collection Event Site",
      county: "Cass, MO",
      address: "700 Seabee Rd, Belton, MO 64012",
      categories: ["Household Hazardous Waste", "Textiles & Clothing"],
      openToday: false,
      freeDropoff: true,
      hours: "1st & 3rd Saturday, 8:00 AM–12:00 PM (Seasonal MARC Mobile Site)",
      driving: "Off I-49 & MO-58 in Belton; follow yellow MARC HHW directional signs.",
      residency: "Free for residents of participating MARC SWMD communities.",
      items: ["Paints, stains & thinners", "Pesticides & pool chemicals", "Clean bundled textiles", "Rechargeable batteries"],
      phone: "(816) 701-8226"
    },
    {
      id: "kc-jackson-scraps",
      name: "ScrapsKC & Urban Reuse Drop-Off — Crossroads",
      county: "Jackson, MO",
      address: "3269 Roanoke Rd, Kansas City, MO 64111",
      categories: ["Textiles & Clothing", "Tools & Hardware"],
      openToday: true,
      freeDropoff: true,
      hours: "Wed–Sat 10:00 AM–5:00 PM (Open Today)",
      driving: "Just west of Southwest Trafficway & 31st St; marked donation door on Roanoke Rd.",
      residency: "Open to all MO & KS metro residents.",
      items: ["Art, craft & office supplies", "Fabric, buttons & yarn", "Clean hardware & fasteners", "Teacher & maker materials"],
      phone: "(816) 522-4323"
    }
  ];

  let matcherCounty = "all";
  let activeDropoffSite = null;

  function renderDropoffMatcher() {
    const grid = document.getElementById("matcher-results-grid");
    if (!grid) return;
    const cat = document.getElementById("matcher-category-select").value;
    const openToday = document.getElementById("matcher-open-today").checked;
    const freeOnly = document.getElementById("matcher-free-only").checked;

    const filtered = KC_DROPOFF_SITES.filter((s) => {
      if (matcherCounty !== "all" && s.county !== matcherCounty) return false;
      if (cat !== "all" && !s.categories.includes(cat)) return false;
      if (openToday && !s.openToday) return false;
      if (freeOnly && !s.freeDropoff) return false;
      return true;
    });

    const badge = document.getElementById("matcher-count-badge");
    if (badge) badge.textContent = `Showing ${filtered.length} of ${KC_DROPOFF_SITES.length} Drop-Off Sites`;

    if (!filtered.length) {
      grid.innerHTML = '<div class="matcher-card"><h3>No drop-off sites match those exact filters</h3><p class="matcher-card__meta">Try unchecking "Open Today" or selecting "All 6 Counties" to see nearby MARC regional drop-off centers.</p></div>';
      return;
    }

    grid.innerHTML = filtered.map((s) => `
      <article class="matcher-card">
        <div class="matcher-card__badges">
          <span class="badge" style="background:#E5F3F6;color:#114B57;">${s.county}</span>
          <span class="badge" style="background:${s.freeDropoff ? "#E6F4EC" : "#FDF3DF"};color:${s.freeDropoff ? "#14532D" : "#7C4D00"};">${s.freeDropoff ? "Free Drop-Off" : "Low-Fee Site"}</span>
          ${s.openToday ? '<span class="badge" style="background:#DCFCE7;color:#166534;">Open Today</span>' : ""}
        </div>
        <h3>${s.name}</h3>
        <p class="matcher-card__meta">${s.address}</p>
        <p class="matcher-card__hours">${s.hours}</p>
        <div class="matcher-card__foot">
          <button type="button" class="btn btn-outline btn-sm" data-open-dropoff="${s.id}">Driving &amp; Hours Details →</button>
        </div>
      </article>
    `).join("");
  }

  function openDropoffDrawer(siteId) {
    const s = KC_DROPOFF_SITES.find((x) => x.id === siteId);
    if (!s) return;
    activeDropoffSite = s;
    document.getElementById("dropoff-drawer-county").textContent = `${s.county} · ${s.freeDropoff ? "Free Drop-Off" : "Low-Fee Site"}`;
    document.getElementById("dropoff-drawer-title").textContent = s.name;
    document.getElementById("dropoff-drawer-addr").textContent = `${s.address} · ${s.phone}`;
    document.getElementById("dropoff-copy-status").textContent = "";
    document.getElementById("dropoff-drawer-body").innerHTML = `
      <div class="dropoff-box">
        <h3>Hours &amp; Today’s Availability</h3>
        <p><strong>${s.hours}</strong></p>
      </div>
      <div class="dropoff-box">
        <h3>Driving Directions &amp; Unloading Access</h3>
        <p>${s.driving}</p>
      </div>
      <div class="dropoff-box">
        <h3>MO / KS Residency &amp; Fee Policy</h3>
        <p>${s.residency} <em>(Illustrative MARC RecycleSpot record)</em></p>
      </div>
      <div class="dropoff-box">
        <h3>Accepted Materials</h3>
        <ul>${s.items.map((it) => "<li>" + it + "</li>").join("")}</ul>
      </div>
    `;
    document.getElementById("dropoff-drawer-backdrop").hidden = false;
  }

  function closeDropoffDrawer() {
    const bd = document.getElementById("dropoff-drawer-backdrop");
    if (bd) bd.hidden = true;
  }

  document.getElementById("matcher-county-pills")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".matcher-pill");
    if (!btn) return;
    matcherCounty = btn.getAttribute("data-m-county");
    document.querySelectorAll(".matcher-pill").forEach((b) => b.classList.toggle("active", b === btn));
    renderDropoffMatcher();
  });
  ["matcher-category-select", "matcher-open-today", "matcher-free-only"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderDropoffMatcher);
  });
  document.getElementById("matcher-results-grid")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open-dropoff]");
    if (!btn) return;
    openDropoffDrawer(btn.getAttribute("data-open-dropoff"));
  });
  document.getElementById("close-dropoff-drawer")?.addEventListener("click", closeDropoffDrawer);
  document.getElementById("dropoff-drawer-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "dropoff-drawer-backdrop") closeDropoffDrawer();
  });
  document.addEventListener("keydown", (e) => {
    const bd = document.getElementById("dropoff-drawer-backdrop");
    if (e.key === "Escape" && bd && !bd.hidden) closeDropoffDrawer();
  });
  document.getElementById("btn-copy-dropoff")?.addEventListener("click", () => {
    if (!activeDropoffSite) return;
    const summary = `${activeDropoffSite.name} — ${activeDropoffSite.address} | ${activeDropoffSite.hours} | ${activeDropoffSite.driving}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    document.getElementById("dropoff-copy-status").textContent = "Copied directions & hours!";
  });
  renderDropoffMatcher();

  // Persistent WCAG 2.1 AA Toolbar
  document.querySelectorAll("[data-a11y-font]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.documentElement.setAttribute("data-a11y-font", btn.dataset.a11yFont);
      document.querySelectorAll("[data-a11y-font]").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
    });
  });
  function wireRcToggle(id, cls) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", () => {
      const on = document.documentElement.classList.toggle(cls);
      el.setAttribute("aria-pressed", String(on));
    });
  }
  wireRcToggle("a11y-contrast", "a11y-high-contrast");
  wireRcToggle("a11y-focus", "a11y-enhanced-focus");
  wireRcToggle("a11y-motion", "a11y-reduce-motion");
  document.getElementById("a11y-reset")?.addEventListener("click", () => {
    document.documentElement.removeAttribute("data-a11y-font");
    document.documentElement.classList.remove("a11y-high-contrast", "a11y-enhanced-focus", "a11y-reduce-motion");
    document.querySelectorAll("[data-a11y-font]").forEach((b) => {
      const active = b.dataset.a11yFont === "100";
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    ["a11y-contrast", "a11y-focus", "a11y-motion"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute("aria-pressed", "false");
    });
  });

})();


// --- Quality-bar polish: keyboard tabs, accessible form validation, dialog focus trap ---
(function initRfpQualityPolish() {
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tablist"] [role="tab"]'));
  tabs.forEach(function (tab, idx) {
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
      else if (e.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); next.click(); next.focus(); }
    });
  });

  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  document.querySelectorAll('form').forEach(function (form) {
    if (form.querySelector('[required]') && !form.hasAttribute('data-qb-bound')) {
      form.setAttribute('novalidate', '');
      form.setAttribute('data-qb-bound', '1');
      var sum = document.createElement('div');
      sum.className = 'form-error-summary';
      sum.setAttribute('role', 'alert');
      sum.setAttribute('tabindex', '-1');
      sum.hidden = true;
      form.insertBefore(sum, form.firstChild);
      form.addEventListener('submit', function (e) {
        var isEs = document.documentElement.lang === 'es';
        var req = Array.prototype.slice.call(form.querySelectorAll('[required]'));
        var errs = [];
        form.querySelectorAll('.field-error-msg').forEach(function (el) { el.remove(); });
        req.forEach(function (field) {
          field.removeAttribute('aria-invalid');
          var val = (field.value || '').trim();
          var invalid = !val || (field.type === 'email' && !emailRe.test(val));
          if (invalid) {
            field.setAttribute('aria-invalid', 'true');
            var errId = (field.id || 'f') + '-err';
            var lbl = field.id ? form.querySelector('label[for="' + field.id + '"]') : null;
            var name = lbl ? lbl.textContent.replace(/\*/g, '').trim() : (field.name || (isEs ? 'Este campo' : 'This field'));
            var msg = isEs ? (name + ' es obligatorio.') : (name + ' is required.');
            var sp = document.createElement('span');
            sp.id = errId; sp.className = 'field-error-msg'; sp.textContent = msg;
            field.setAttribute('aria-describedby', errId);
            field.insertAdjacentElement('afterend', sp);
            errs.push({ id: field.id, msg: msg });
          }
        });
        if (errs.length) {
          e.preventDefault(); e.stopImmediatePropagation();
          var head = isEs ? ('Por favor complete ' + errs.length + ' campo(s) obligatorio(s):') : ('Please fix ' + errs.length + ' required field(s):');
          sum.innerHTML = '<strong>' + head + '</strong><ul>' + errs.map(function (er) { return '<li><a href="#' + er.id + '">' + er.msg + '</a></li>'; }).join('') + '</ul>';
          sum.hidden = false; sum.focus();
        } else { sum.hidden = true; sum.innerHTML = ''; }
      }, true);
    }
  });

  document.addEventListener('keydown', function (e) {
    var dlg = document.querySelector('[role="dialog"]:not([hidden])');
    if (!dlg || getComputedStyle(dlg).display === 'none') return;
    if (e.key === 'Tab') {
      var focusables = Array.prototype.slice.call(dlg.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        .filter(function (el) { return el.offsetParent !== null; });
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();
