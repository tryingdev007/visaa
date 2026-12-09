/* VISA WORLD Explore: searchable/filterable destination database. */
(function () {
  "use strict";
  var rows = [];

  function stayLabel(info) {
    if (info.category === "visa-free") return info.days ? info.days + " days" : "Not specified";
    if (info.category === "home") return "—";
    if (info.category === "unknown") return "Not recorded";
    return "See conditions";
  }

  function currentRows() {
    var passport = VisaData.getPassport();
    return VisaData.allCountries().filter(function (country) { return country.code !== passport; }).map(function (country) {
      var info = VisaData.getInfo(passport, country.code);
      return { country: country, info: info, stay: info.days || 0 };
    });
  }

  function filteredRows() {
    var query = document.getElementById("exploreSearch").value.trim().toLowerCase();
    var status = document.getElementById("statusFilter").value;
    var region = document.getElementById("regionFilter").value;
    var sort = document.getElementById("sortBy").value;
    var filtered = rows.filter(function (row) {
      if (query && row.country.name.toLowerCase().indexOf(query) === -1 && row.country.code.toLowerCase().indexOf(query) === -1) return false;
      if (status !== "all" && row.info.category !== status) return false;
      if (region !== "all" && row.country.region !== region) return false;
      return true;
    });
    filtered.sort(function (a, b) {
      if (sort === "status") return (VisaData.CATEGORY[a.info.category].order - VisaData.CATEGORY[b.info.category].order) || a.country.name.localeCompare(b.country.name);
      if (sort === "stay") return (b.stay - a.stay) || a.country.name.localeCompare(b.country.name);
      if (sort === "region") return a.country.region.localeCompare(b.country.region) || a.country.name.localeCompare(b.country.name);
      return a.country.name.localeCompare(b.country.name);
    });
    return filtered;
  }

  function render() {
    var filtered = filteredRows();
    var body = document.getElementById("exploreBody");
    document.getElementById("resultCount").textContent = "Showing " + filtered.length + " of " + rows.length + " destinations";
    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="5"><div class="empty-state">No destinations match these filters.</div></td></tr>';
      return;
    }
    body.innerHTML = filtered.map(function (row) {
      return '<tr data-code="' + row.country.code + '" tabindex="0" role="button" aria-label="View visa information for ' + UI.escapeHtml(row.country.name) + '">' +
        '<td><div class="country-cell"><span class="flag">' + UI.flag(row.country.code) + '</span><div><strong>' + UI.escapeHtml(row.country.name) + '</strong><small>' + row.country.code + '</small></div></div></td>' +
        '<td>' + UI.escapeHtml(row.country.region) + '</td>' +
        '<td>' + UI.statusBadge(row.info.category) + '</td>' +
        '<td>' + UI.escapeHtml(stayLabel(row.info)) + '</td>' +
        '<td><span class="verification-badge">' + (VisaData.mode === "supabase" ? "Live database" : "Not independently verified") + '</span></td></tr>';
    }).join("");
    body.querySelectorAll("tr[data-code]").forEach(function (tr) {
      function open() { UI.openCountry(tr.getAttribute("data-code")); }
      tr.addEventListener("click", open);
      tr.addEventListener("keydown", function (event) { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } });
    });
  }

  function exportCsv() {
    var filtered = filteredRows();
    var passport = VisaData.getPassport();
    var lines = [["Passport", "Destination", "Destination ISO2", "Requirement", "Category", "Max stay days", "Dataset date", "Verification"]];
    filtered.forEach(function (row) {
      lines.push([VisaData.countryName(passport), row.country.name, row.country.code, row.info.raw === null ? "" : row.info.raw, VisaData.categoryName(row.info.category), row.info.days || "", (VisaData.meta && VisaData.meta.datasetDate) || "", "Not independently verified"]);
    });
    var csv = lines.map(function (line) { return line.map(function (cell) { return '"' + String(cell).replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
    var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    var link = document.createElement("a");
    link.href = url;
    link.download = "visa-world-" + passport.toLowerCase() + "-" + new Date().toISOString().slice(0, 10) + ".csv";
    link.click();
    URL.revokeObjectURL(url);
    UI.toast(filtered.length + " destination rules exported");
  }

  document.addEventListener("DOMContentLoaded", async function () {
    UI.mount("explore");
    try {
      await VisaData.ready();
      rows = currentRows();
      var statusFilter = document.getElementById("statusFilter");
      ["visa-free", "voa", "evisa", "eta", "required", "no-admission", "unknown"].forEach(function (key) {
        statusFilter.insertAdjacentHTML("beforeend", '<option value="' + key + '">' + UI.escapeHtml(VisaData.categoryName(key)) + '</option>');
      });
      var regions = Array.from(new Set(rows.map(function (row) { return row.country.region; }))).sort();
      document.getElementById("regionFilter").insertAdjacentHTML("beforeend", regions.map(function (region) { return '<option value="' + UI.escapeHtml(region) + '">' + UI.escapeHtml(region) + '</option>'; }).join(""));
      document.getElementById("exploreSource").textContent = VisaData.mode === "supabase" ? "Source: live Supabase database" : "Source: open dataset · updated " + UI.formatDate(VisaData.meta.datasetDate);
      ["exploreSearch", "statusFilter", "regionFilter", "sortBy"].forEach(function (id) {
        document.getElementById(id).addEventListener(id === "exploreSearch" ? "input" : "change", render);
      });
      document.getElementById("exportCsv").addEventListener("click", exportCsv);
      render();
    } catch (error) {
      document.getElementById("exploreBody").innerHTML = '<tr><td colspan="5"><div class="empty-state">Could not load visa data. Please refresh.</div></td></tr>';
    }
    window.addEventListener("passportchange", function () { rows = currentRows(); render(); });
  });
})();