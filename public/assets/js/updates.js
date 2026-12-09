/* VISA WORLD Visa Updates: sourced historical policy changes. */
(function () {
  "use strict";
  var updates = [];

  function passportsOf(update) {
    if (update.passports && update.passports.length) return update.passports;
    return update.passport_iso2 ? [update.passport_iso2] : [];
  }

  function destinationOf(update) { return update.destination || update.destination_iso2 || ""; }
  function typeOf(update) { return update.type || update.change_type || "Policy change"; }
  function dateOf(update) { return update.effectiveDate || update.effective_date || ""; }
  function titleOf(update) { return update.title || update.summary || "Visa policy update"; }

  function displayDate(update) {
    var value = dateOf(update);
    if (!value) return "Date not recorded";
    if (update.datePrecision === "month") {
      var date = new Date(value + "T00:00:00Z");
      return date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    }
    return UI.formatDate(value);
  }

  function filtered() {
    var nationality = document.getElementById("updateNationality").value;
    var destination = document.getElementById("updateDestination").value;
    var type = document.getElementById("updateType").value;
    var year = document.getElementById("updateYear").value;
    return updates.filter(function (update) {
      if (nationality !== "all" && passportsOf(update).indexOf(nationality) === -1) return false;
      if (destination !== "all" && destinationOf(update) !== destination) return false;
      if (type !== "all" && typeOf(update) !== type) return false;
      if (year !== "all" && String(dateOf(update)).slice(0, 4) !== year) return false;
      return true;
    }).sort(function (a, b) { return String(dateOf(b)).localeCompare(String(dateOf(a))); });
  }

  function routeLabel(update) {
    var passports = passportsOf(update);
    var destination = destinationOf(update);
    var from = passports.slice(0, 3).map(function (code) { return UI.flag(code) + " " + UI.escapeHtml(VisaData.countryName(code)); }).join(", ");
    if (passports.length > 3) from += " +" + (passports.length - 3) + " more";
    if (!from) from = "Multiple passports";
    return from + " → " + UI.flag(destination) + " " + UI.escapeHtml(VisaData.countryName(destination));
  }

  function render() {
    var list = filtered();
    document.getElementById("updateCount").textContent = list.length + " of " + updates.length + " recorded policy changes";
    var container = document.getElementById("updatesList");
    if (!list.length) {
      container.innerHTML = '<div class="empty-state glass">No policy changes match these filters. Historical entries are retained even when a trial has ended.</div>';
      return;
    }
    container.innerHTML = list.map(function (update) {
      var source = update.sourceUrl || update.source_url || "https://github.com/visualpharm/visa-free-dataset#updates-log";
      var old = update.old || update.old_requirement || "—";
      var next = update.new || update.new_requirement || "—";
      var verified = update.last_verified ? " · verified " + UI.formatDate(update.last_verified) : "";
      return '<article class="update-card glass">' +
        '<div class="update-date"><strong>' + UI.escapeHtml(displayDate(update)) + '</strong><span>' + (update.endDate ? "until " + UI.escapeHtml(UI.formatDate(update.endDate)) : "Effective date") + '</span></div>' +
        '<div><div class="update-top"><span class="update-type">' + UI.escapeHtml(typeOf(update)) + '</span><span class="update-route">' + routeLabel(update) + '</span></div>' +
        '<h3>' + UI.escapeHtml(titleOf(update)) + '</h3><p>' + UI.escapeHtml(update.summary || "") + '</p>' +
        '<div class="update-change"><span class="old">' + UI.escapeHtml(old) + '</span><span>→</span><span class="new">' + UI.escapeHtml(next) + '</span></div>' +
        '<div class="update-foot"><a href="' + UI.escapeHtml(source) + '" target="_blank" rel="noopener noreferrer">' + UI.escapeHtml(update.sourceLabel || "Official / documented source") + ' ↗</a><span>Source logged ' + UI.escapeHtml(UI.formatDate(update.loggedAt || "2026-12-09")) + verified + '</span></div></div></article>';
    }).join("");
  }

  function fillSelect(id, values, labelAll) {
    var select = document.getElementById(id);
    select.insertAdjacentHTML("beforeend", values.map(function (item) { return '<option value="' + UI.escapeHtml(item.value) + '">' + UI.escapeHtml(item.label) + '</option>'; }).join(""));
  }

  document.addEventListener("DOMContentLoaded", async function () {
    UI.mount("updates");
    try {
      await VisaData.ready();
      var local = await fetch("/data/updates.json").then(function (response) { return response.json(); });
      var remote = VisaData.state.remoteUpdates;
      updates = remote && remote.length ? remote : local.updates;
      var countries = VisaData.allCountries().sort(function (a, b) { return a.name.localeCompare(b.name); });
      fillSelect("updateNationality", countries.map(function (country) { return { value: country.code, label: country.name }; }));
      fillSelect("updateDestination", countries.map(function (country) { return { value: country.code, label: country.name }; }));
      var types = Array.from(new Set(updates.map(typeOf))).sort();
      fillSelect("updateType", types.map(function (type) { return { value: type, label: type }; }));
      var years = Array.from(new Set(updates.map(function (update) { return String(dateOf(update)).slice(0, 4); }).filter(Boolean))).sort().reverse();
      fillSelect("updateYear", years.map(function (year) { return { value: year, label: year }; }));
      ["updateNationality", "updateDestination", "updateType", "updateYear"].forEach(function (id) { document.getElementById(id).addEventListener("change", render); });
      document.getElementById("resetUpdates").addEventListener("click", function () {
        ["updateNationality", "updateDestination", "updateType", "updateYear"].forEach(function (id) { document.getElementById(id).value = "all"; });
        render();
      });
      document.getElementById("updateSource").textContent = remote && remote.length ? "Source: live database" : "Source: maintained dataset changelog · reviewed " + UI.formatDate(local.meta.reviewedAt);
      render();
    } catch (error) {
      console.error(error);
      document.getElementById("updatesList").innerHTML = '<div class="empty-state glass">Could not load policy updates. Please refresh.</div>';
    }
  });
})();