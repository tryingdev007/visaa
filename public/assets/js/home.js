/* VISA WORLD homepage: interactive globe + live passport dashboard. */
(function () {
  "use strict";

  var globe = null;
  var features = [];
  var hoverFeature = null;
  var autoRotate = true;
  var searchTimer = null;

  function featureCode(feature) {
    var p = feature.properties || {};
    if (p.ISO_A2 && p.ISO_A2 !== "-99") return p.ISO_A2;
    if (p.ADM0_A3 === "FRA") return "FR";
    if (p.ADM0_A3 === "NOR") return "NO";
    return null;
  }

  function rgba(hex, alpha) {
    var value = hex.replace("#", "");
    var number = parseInt(value, 16);
    return "rgba(" + ((number >> 16) & 255) + "," + ((number >> 8) & 255) + "," + (number & 255) + "," + alpha + ")";
  }

  function polygonColor(feature) {
    var code = featureCode(feature);
    var passport = VisaData.getPassport();
    if (!code || !VisaData.state.rules[passport] || VisaData.state.rules[passport][code] === undefined) {
      return "rgba(72, 88, 116, 0.28)";
    }
    if (code === passport) return "rgba(59, 130, 246, 0.9)";
    var category = VisaData.classify(VisaData.getRequirement(passport, code)).key;
    return rgba(VisaData.categoryColor(category), category === "unknown" ? 0.28 : 0.8);
  }

  function polygonLabel(feature) {
    var code = featureCode(feature);
    if (!code) return "<div class='globe-tooltip'><strong>" + UI.escapeHtml(feature.properties.ADMIN) + "</strong><br><span>No dataset entry</span></div>";
    var info = VisaData.getInfo(VisaData.getPassport(), code);
    return "<div class='globe-tooltip'><strong>" + UI.flag(code) + " " + UI.escapeHtml(VisaData.countryName(code)) + "</strong><br><span style='color:" + VisaData.categoryColor(info.category) + "'>" + UI.escapeHtml(VisaData.categoryName(info.category)) + "</span>" + (info.days ? " · " + info.days + " days" : "") + "</div>";
  }

  function refreshGlobe() {
    if (!globe) return;
    globe.polygonCapColor(function (feature) { return feature === hoverFeature ? "rgba(147, 197, 253, 0.95)" : polygonColor(feature); });
  }

  function resizeGlobe() {
    if (!globe) return;
    var element = document.getElementById("globeViz");
    globe.width(element.clientWidth).height(element.clientHeight);
  }

  function focusCountry(code, openAfter) {
    var country = VisaData.state.countries[code];
    if (globe && country && country.lat !== null && country.lng !== null) {
      globe.controls().autoRotate = false;
      autoRotate = false;
      updateRotateButton();
      globe.pointOfView({ lat: country.lat, lng: country.lng, altitude: 1.45 }, 950);
    }
    if (openAfter) setTimeout(function () { UI.openCountry(code); }, globe ? 500 : 0);
  }

  function updateRotateButton() {
    var button = document.getElementById("rotateToggle");
    button.textContent = autoRotate ? "⟳" : "▷";
    button.title = autoRotate ? "Pause rotation" : "Resume rotation";
  }

  function initGlobe(geo) {
    if (typeof Globe !== "function") throw new Error("Globe library unavailable");
    features = geo.features.filter(function (feature) { return feature.properties.ADMIN !== "Antarctica"; });
    var element = document.getElementById("globeViz");
    globe = new Globe(element)
      .width(element.clientWidth)
      .height(element.clientHeight)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl("https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-dark.jpg")
      .showAtmosphere(true)
      .atmosphereColor("#3b82f6")
      .atmosphereAltitude(0.17)
      .polygonsData(features)
      .polygonAltitude(function (feature) { return feature === hoverFeature ? 0.035 : 0.012; })
      .polygonCapColor(polygonColor)
      .polygonSideColor(function () { return "rgba(6, 13, 25, 0.7)"; })
      .polygonStrokeColor(function () { return "rgba(151, 183, 232, 0.24)"; })
      .polygonLabel(polygonLabel)
      .polygonsTransitionDuration(240)
      .onPolygonHover(function (feature) {
        hoverFeature = feature;
        element.style.cursor = feature ? "pointer" : "grab";
        globe.polygonAltitude(function (item) { return item === hoverFeature ? 0.035 : 0.012; });
        refreshGlobe();
      })
      .onPolygonClick(function (feature) {
        var code = featureCode(feature);
        if (code && VisaData.state.countries[code]) UI.openCountry(code);
        else UI.toast("No visa data is recorded for this territory.");
      });

    globe.controls().autoRotate = autoRotate;
    globe.controls().autoRotateSpeed = 0.42;
    globe.controls().enableDamping = true;
    globe.controls().dampingFactor = 0.08;
    globe.controls().minDistance = 150;
    globe.controls().maxDistance = 520;
    globe.controls().addEventListener("start", function () {
      if (autoRotate) { autoRotate = false; globe.controls().autoRotate = false; updateRotateButton(); }
    });
    globe.pointOfView({ lat: 24, lng: 8, altitude: 2.15 });

    // Inject tooltip styling once.
    if (!document.getElementById("globeTooltipStyle")) {
      var style = document.createElement("style");
      style.id = "globeTooltipStyle";
      style.textContent = ".globe-tooltip{font-family:Inter,sans-serif;font-size:12px;line-height:1.6;color:#eaf2ff}.globe-tooltip span{font-size:11px}";
      document.head.appendChild(style);
    }

    window.addEventListener("resize", resizeGlobe);
    document.getElementById("globeLoading").classList.add("hidden");
    refreshGlobe();
  }

  function updateStats() {
    var passport = VisaData.getPassport();
    var country = VisaData.state.countries[passport];
    var stats = VisaData.getStats(passport);
    var ranking = VisaData.rankPassports();
    var own = ranking.find(function (row) { return row.code === passport; });

    document.getElementById("hpFlag").textContent = UI.flag(passport);
    document.getElementById("hpName").textContent = country.name;
    document.getElementById("hpCode").textContent = passport + " · " + country.name + " passport";
    document.getElementById("hpRank").textContent = own ? "#" + own.rank + " of " + ranking.length : "—";
    document.getElementById("statsTitle").textContent = country.name;
    document.getElementById("statsTotal").textContent = stats.total.toLocaleString() + " destinations";
    UI.animateNumber(document.getElementById("statVisaFree"), stats["visa-free"]);
    UI.animateNumber(document.getElementById("statVoa"), stats.voa);
    UI.animateNumber(document.getElementById("statEvisa"), stats.evisa);
    UI.animateNumber(document.getElementById("statEta"), stats.eta);
    UI.animateNumber(document.getElementById("statRequired"), stats.required);
    UI.animateNumber(document.getElementById("statAll"), stats.total);
    var meta = VisaData.meta;
    document.getElementById("statsSource").textContent = VisaData.mode === "supabase" ? "Live Supabase database" : "Dataset updated " + UI.formatDate(meta.datasetDate) + " · synced " + UI.formatDate(meta.retrievedAt);
    renderQuick();
  }

  function renderQuick() {
    var passport = VisaData.getPassport();
    var destinations = VisaData.allCountries().filter(function (country) { return country.code !== passport; }).map(function (country) {
      var info = VisaData.getInfo(passport, country.code);
      return { country: country, info: info };
    }).filter(function (row) { return row.info.category === "visa-free"; }).sort(function (a, b) {
      return (b.info.days || 0) - (a.info.days || 0) || a.country.name.localeCompare(b.country.name);
    }).slice(0, 8);

    var grid = document.getElementById("quickGrid");
    if (!destinations.length) {
      grid.innerHTML = '<div class="empty-state glass" style="grid-column:1/-1">No visa-free destinations are recorded for this passport in the current dataset.</div>';
      return;
    }
    grid.innerHTML = destinations.map(function (row) {
      return '<button class="quick-card" data-code="' + row.country.code + '">' +
        '<span class="quick-flag">' + UI.flag(row.country.code) + '</span>' +
        '<span class="quick-info"><strong>' + UI.escapeHtml(row.country.name) + '</strong><small>' + UI.escapeHtml(row.country.region) + '</small></span>' +
        '<span class="quick-days">' + (row.info.days ? row.info.days + " days" : "Visa-free") + '</span></button>';
    }).join("");
    grid.querySelectorAll(".quick-card").forEach(function (card) {
      card.addEventListener("click", function () { focusCountry(card.getAttribute("data-code"), true); });
    });
  }

  function setupSearch() {
    var input = document.getElementById("globeSearch");
    var results = document.getElementById("globeSearchResults");
    function close() { results.classList.remove("open"); }
    input.addEventListener("input", function () {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        var query = input.value.trim().toLowerCase();
        if (query.length < 1) { close(); return; }
        var matches = VisaData.allCountries().filter(function (country) {
          return country.name.toLowerCase().indexOf(query) !== -1 || country.code.toLowerCase() === query;
        }).sort(function (a, b) { return a.name.localeCompare(b.name); }).slice(0, 8);
        if (!matches.length) {
          results.innerHTML = '<div class="empty-state" style="padding:20px">No destinations found</div>';
        } else {
          results.innerHTML = matches.map(function (country) {
            var info = VisaData.getInfo(VisaData.getPassport(), country.code);
            return '<button class="search-result" data-code="' + country.code + '"><span class="sr-flag">' + UI.flag(country.code) + '</span><span class="sr-name">' + UI.escapeHtml(country.name) + '</span><span class="sr-status">' + UI.escapeHtml(VisaData.categoryName(info.category)) + '</span></button>';
          }).join("");
        }
        results.classList.add("open");
        results.querySelectorAll(".search-result").forEach(function (button) {
          button.addEventListener("click", function () {
            var code = button.getAttribute("data-code");
            input.value = VisaData.countryName(code);
            close();
            focusCountry(code, true);
          });
        });
      }, 90);
    });
    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
      if (event.key === "Enter") {
        var first = results.querySelector(".search-result");
        if (first) first.click();
      }
    });
    document.addEventListener("click", function (event) {
      if (!event.target.closest(".search-wrap")) close();
    });
  }

  function setupControls() {
    function zoom(factor) {
      if (!globe) return;
      var pov = globe.pointOfView();
      globe.pointOfView({ altitude: Math.max(0.55, Math.min(3.4, pov.altitude * factor)) }, 280);
    }
    document.getElementById("zoomIn").addEventListener("click", function () { zoom(0.72); });
    document.getElementById("zoomOut").addEventListener("click", function () { zoom(1.35); });
    document.getElementById("resetGlobe").addEventListener("click", function () {
      if (!globe) return;
      autoRotate = true;
      globe.controls().autoRotate = true;
      updateRotateButton();
      globe.pointOfView({ lat: 24, lng: 8, altitude: 2.15 }, 900);
    });
    document.getElementById("rotateToggle").addEventListener("click", function () {
      autoRotate = !autoRotate;
      if (globe) globe.controls().autoRotate = autoRotate;
      updateRotateButton();
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    UI.mount("home");
    setupSearch();
    setupControls();
    try {
      var results = await Promise.all([
        VisaData.ready(),
        fetch("/data/countries.geojson").then(function (response) { if (!response.ok) throw new Error("GeoJSON unavailable"); return response.json(); })
      ]);
      updateStats();
      try {
        initGlobe(results[1]);
      } catch (error) {
        console.error(error);
        var ring = document.querySelector(".loader-ring");
        if (ring) ring.style.display = "none";
        document.getElementById("loadingText").innerHTML = '3D view is unavailable in this browser. <a href="/explore.html" style="color:#60a5fa;text-decoration:underline">Browse all destinations →</a>';
      }
    } catch (error) {
      console.error(error);
      var failedRing = document.querySelector(".loader-ring");
      if (failedRing) failedRing.style.display = "none";
      document.getElementById("loadingText").textContent = "Could not load visa data. Please refresh the page.";
    }
    window.addEventListener("passportchange", function () {
      updateStats();
      refreshGlobe();
    });
  });
})();