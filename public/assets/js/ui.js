/* VISA WORLD shared interface: header, footer, country dialog, helpers. */
(function (global) {
  "use strict";

  var NAV = [
    { id: "home", href: "/index.html", label: "Home" },
    { id: "explore", href: "/explore.html", label: "Explore" },
    { id: "rankings", href: "/rankings.html", label: "Passport Rankings" },
    { id: "updates", href: "/updates.html", label: "Visa Updates" },
    { id: "about", href: "/about.html", label: "About" }
  ];

  var CATEGORY_GUIDANCE = {
    "visa-free": {
      stay: function (days) { return days ? days + " days" : "Not specified"; },
      requirements: "No visa is needed for an eligible short stay. Carry a valid passport, proof of onward travel and accommodation. Border officials make the final admission decision."
    },
    voa: {
      stay: function () { return "Set on arrival"; },
      requirements: "A visa is issued at the port of entry. Prepare required photos, fees and supporting documents; confirm conditions with your airline before boarding."
    },
    evisa: {
      stay: function () { return "Per issued e-Visa"; },
      requirements: "Apply online before departure through the destination's official portal. Approval should be received before boarding; print or save the authorisation."
    },
    eta: {
      stay: function () { return "Per authorisation"; },
      requirements: "An electronic travel authorisation is required before boarding. It is not a visa, but carriers normally will not board travellers without an approved eTA."
    },
    required: {
      stay: function () { return "Per issued visa"; },
      requirements: "Apply before travel at the destination's embassy, consulate or authorised visa centre. Requirements and processing times vary by location."
    },
    "no-admission": {
      stay: function () { return "Not applicable"; },
      requirements: "The current dataset records no admission for this passport. Check official government travel advice before making plans."
    },
    unknown: {
      stay: function () { return "Not recorded"; },
      requirements: "No rule is recorded for this passport–destination pair in the current dataset. Verify directly with an official government source."
    },
    home: {
      stay: function () { return "—"; },
      requirements: "This is the selected passport country. Choose another destination to see its entry requirements."
    }
  };

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function flag(code) {
    if (!code || !/^[A-Za-z]{2}$/.test(code)) return "🏳️";
    try {
      return String.fromCodePoint.apply(null, code.toUpperCase().split("").map(function (c) { return 127397 + c.charCodeAt(0); }));
    } catch (e) { return "🏳️"; }
  }

  function formatDate(value) {
    if (!value) return "Not recorded";
    var date = new Date(value + (String(value).length === 10 ? "T00:00:00Z" : ""));
    if (isNaN(date.getTime())) return escapeHtml(value);
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }

  function statusBadge(key) {
    var data = VisaData.CATEGORY[key] || VisaData.CATEGORY.unknown;
    return '<span class="status-badge status-' + key + '"><span class="status-dot"></span>' + escapeHtml(data.label) + "</span>";
  }

  function toast(message) {
    var node = document.createElement("div");
    node.className = "vw-toast";
    node.textContent = message;
    document.body.appendChild(node);
    requestAnimationFrame(function () { node.classList.add("show"); });
    setTimeout(function () { node.classList.remove("show"); setTimeout(function () { node.remove(); }, 300); }, 2800);
  }

  function animateNumber(node, value) {
    if (!node) return;
    var duration = 750;
    var start = performance.now();
    var from = 0;
    function tick(now) {
      var progress = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = Math.round(from + (value - from) * eased).toLocaleString();
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function mount(active) {
    var links = NAV.map(function (item) {
      return '<a class="nav-link' + (item.id === active ? " active" : "") + '" href="' + item.href + '"' +
        (item.id === active ? ' aria-current="page"' : "") + ">" + item.label + "</a>";
    }).join("");

    var header = '\n<header class="site-header">\n  <div class="nav-shell">\n    <a class="brand" href="/index.html" aria-label="VISA WORLD home">\n      <span class="brand-mark"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="17" stroke="url(#lg)" stroke-width="1.5"/><ellipse cx="20" cy="20" rx="8" ry="17" stroke="url(#lg)" stroke-width="1.2"/><path d="M3.5 20h33M7 12.5h26M7 27.5h26" stroke="url(#lg)" stroke-width="1.2"/><defs><linearGradient id="lg" x1="4" y1="4" x2="36" y2="36"><stop stop-color="#60a5fa"/><stop offset="1" stop-color="#f6c860"/></linearGradient></defs></svg></span>\n      <span class="brand-word">VISA <strong>WORLD</strong></span>\n    </a>\n    <button class="menu-toggle" id="menuToggle" aria-label="Toggle navigation" aria-expanded="false"><span></span><span></span><span></span></button>\n    <nav class="main-nav" id="mainNav">' + links + '</nav>\n    <div class="nav-actions">\n      <span class="live-pill" title="Data source status"><i></i><span id="dataModeLabel">Open data</span></span>\n      <label class="passport-picker"><span class="picker-label">Your passport</span>\n        <select id="globalPassport" aria-label="Select your passport" disabled><option>Loading…</option></select>\n      </label>\n    </div>\n  </div>\n</header>';

    var footer = '\n<footer class="site-footer">\n  <div class="footer-shell">\n    <div><a class="brand footer-brand" href="/index.html"><span class="brand-word">VISA <strong>WORLD</strong></span></a>\n      <p>Visa intelligence for a borderless mindset. Built on open, sourced data.</p></div>\n    <div class="footer-links"><a href="/explore.html">Explore destinations</a><a href="/rankings.html">Rankings</a><a href="/updates.html">Policy updates</a><a href="/about.html">Methodology</a></div>\n    <p class="footer-note">Not legal or immigration advice. Visa rules change frequently and are not individually verified unless explicitly stated. Always confirm with official government sources before travel.</p>\n  </div>\n</footer>\n<dialog class="country-dialog" id="countryDialog" aria-label="Country visa information"><div id="countryDialogContent"></div></dialog>';

    document.body.insertAdjacentHTML("afterbegin", header);
    document.body.insertAdjacentHTML("beforeend", footer);

    var toggle = document.getElementById("menuToggle");
    var nav = document.getElementById("mainNav");
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", function () { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); });

    var dialog = document.getElementById("countryDialog");
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });

    VisaData.ready().then(function () {
      var select = document.getElementById("globalPassport");
      var countries = VisaData.allCountries().sort(function (a, b) { return a.name.localeCompare(b.name); });
      select.innerHTML = countries.map(function (country) {
        return '<option value="' + country.code + '">' + flag(country.code) + " " + escapeHtml(country.name) + "</option>";
      }).join("");
      select.value = VisaData.getPassport();
      select.disabled = false;
      select.addEventListener("change", function () { VisaData.setPassport(select.value); });
      document.getElementById("dataModeLabel").textContent = VisaData.mode === "supabase" ? "Live database" : "Open data";
      global.addEventListener("passportchange", function (event) {
        if (select.value !== event.detail.passport) select.value = event.detail.passport;
      });
    }).catch(function () {
      var select = document.getElementById("globalPassport");
      if (select) select.innerHTML = "<option>Data unavailable</option>";
    });
  }

  function openCountry(destination) {
    var dialog = document.getElementById("countryDialog");
    if (!dialog) return;
    var passport = VisaData.getPassport();
    var country = VisaData.state.countries[destination];
    if (!country) return;
    var info = VisaData.getInfo(passport, destination);
    var guidance = CATEGORY_GUIDANCE[info.category] || CATEGORY_GUIDANCE.unknown;
    var official = VisaData.getOfficialLink(destination);
    var meta = VisaData.meta || {};
    var verified = info.meta && info.meta.lastVerified ? formatDate(info.meta.lastVerified) : null;
    var sourceUrl = (info.meta && info.meta.sourceUrl) || meta.sourceUrl || "https://www.passportindex.org/";
    var isHome = passport === destination;

    var html = '\n      <div class="dialog-head">\n        <div class="dialog-flag">' + flag(destination) + '</div>\n        <div class="dialog-title"><p class="eyebrow">' + escapeHtml(country.region + (country.subregion ? " · " + country.subregion : "")) + '</p>\n          <h2>' + escapeHtml(country.name) + '</h2>\n          <p class="dialog-for">For ' + flag(passport) + " " + escapeHtml(VisaData.countryName(passport)) + ' passport holders</p></div>\n        <button class="dialog-close" id="dialogClose" aria-label="Close">×</button>\n      </div>\n      <div class="dialog-status">' + statusBadge(info.category) + (isHome ? "" : '<span class="verification-badge">Not independently verified</span>') + '</div>\n      <div class="dialog-grid">\n        <div class="dialog-fact"><span>Maximum permitted stay</span><strong>' + escapeHtml(guidance.stay(info.days)) + '</strong>' +
          (info.days ? '<small>Recorded in the open dataset for this passport.</small>' : '<small>Duration is not encoded or depends on the issued authorisation.</small>') + '</div>\n        <div class="dialog-fact"><span>Passport validity</span><strong>Not verified</strong><small>Not encoded in this dataset. Many destinations require several months of validity beyond entry; confirm officially.</small></div>\n      </div>\n      <div class="dialog-section"><h3>Application requirements</h3><p>' + escapeHtml(guidance.requirements) + '</p></div>\n      <div class="dialog-section source-section">\n        <h3>Sources & verification</h3>\n        <dl class="source-list">\n          <div><dt>Dataset updated</dt><dd>' + formatDate(meta.datasetDate) + '</dd></div>\n          <div><dt>Last synced</dt><dd>' + formatDate(meta.retrievedAt) + '</dd></div>\n          <div><dt>Last verified</dt><dd>' + (verified || "Not independently verified") + '</dd></div>\n        </dl>\n        <div class="dialog-actions">\n          <a class="btn btn-gold" href="' + escapeHtml(official || VisaData.IATA_URL) + '" target="_blank" rel="noopener noreferrer">' + (official ? "Official immigration portal ↗" : "Check IATA Travel Centre ↗") + '</a>\n          <a class="btn btn-ghost" href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">Visa rule source ↗</a>\n        </div>\n        ' + (official ? "" : '<p class="microcopy">An official portal has not been curated for this destination yet. IATA Travel Centre (Timatic) is the airline-industry reference; verify with the destination government.</p>') + '\n      </div>\n      <p class="dialog-disclaimer">General guidance only — not immigration advice. Conditions, fees and permitted stays can change. Confirm with an official source before booking.</p>';

    document.getElementById("countryDialogContent").innerHTML = html;
    document.getElementById("dialogClose").addEventListener("click", function () { dialog.close(); });
    if (!dialog.open) dialog.showModal();
  }

  global.UI = {
    mount: mount,
    flag: flag,
    formatDate: formatDate,
    statusBadge: statusBadge,
    escapeHtml: escapeHtml,
    openCountry: openCountry,
    toast: toast,
    animateNumber: animateNumber
  };
})(window);