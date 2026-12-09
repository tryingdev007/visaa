/* VISA WORLD rankings: computed from the complete visa requirement matrix. */
(function () {
  "use strict";
  var rankings = [];

  function renderSummary() {
    var passport = VisaData.getPassport();
    var own = rankings.find(function (row) { return row.code === passport; });
    if (!own) return;
    document.getElementById("rankPosition").textContent = "#" + own.rank;
    document.getElementById("rankOutOf").textContent = "of " + rankings.length + " passports";
    document.getElementById("rankScore").textContent = own.score.toLocaleString();
    document.getElementById("rankVisaFree").textContent = own.visaFree.toLocaleString();
    document.getElementById("rankVoa").textContent = own.voa.toLocaleString();
    document.getElementById("viewGlobe").href = "/index.html?passport=" + passport;
  }

  function render() {
    var query = document.getElementById("rankSearch").value.trim().toLowerCase();
    var sort = document.getElementById("rankSort").value;
    var selected = VisaData.getPassport();
    var max = Math.max.apply(null, rankings.map(function (row) { return row.score; })) || 1;
    var list = rankings.filter(function (row) {
      return !query || row.name.toLowerCase().indexOf(query) !== -1 || row.code.toLowerCase().indexOf(query) !== -1;
    }).slice();
    if (sort === "visaFree") list.sort(function (a, b) { return b.visaFree - a.visaFree || b.score - a.score || a.name.localeCompare(b.name); });
    if (sort === "name") list.sort(function (a, b) { return a.name.localeCompare(b.name); });

    document.getElementById("rankCount").textContent = list.length + " passports · " + (rankings.length * (rankings.length - 1)).toLocaleString() + " passport–destination rules";
    var body = document.getElementById("rankBody");
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="7"><div class="empty-state">No passports match your search.</div></td></tr>';
      return;
    }
    body.innerHTML = list.map(function (row) {
      return '<tr data-code="' + row.code + '" class="' + (row.code === selected ? "highlight-row" : "") + '">' +
        '<td><span class="rank-number">#' + row.rank + '</span></td>' +
        '<td><div class="country-cell"><span class="flag">' + UI.flag(row.code) + '</span><div><strong>' + UI.escapeHtml(row.name) + (row.code === selected ? ' <span style="color:var(--gold);font-size:9px">· YOURS</span>' : "") + '</strong><small>' + row.code + '</small></div></div></td>' +
        '<td style="color:#6ee7a0;font-weight:600">' + row.visaFree + '</td>' +
        '<td style="color:#facc15;font-weight:600">' + row.voa + '</td>' +
        '<td><strong>' + row.score + '</strong><div class="score-bar"><i style="width:' + Math.round(row.score / max * 100) + '%"></i></div></td>' +
        '<td>' + (row.stats.evisa + row.stats.eta) + '</td>' +
        '<td>' + row.stats.required + '</td></tr>';
    }).join("");
    body.querySelectorAll("tr[data-code]").forEach(function (tr) {
      tr.addEventListener("click", function () {
        VisaData.setPassport(tr.getAttribute("data-code"));
        UI.toast(VisaData.countryName(tr.getAttribute("data-code")) + " passport selected");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    UI.mount("rankings");
    try {
      await VisaData.ready();
      rankings = VisaData.rankPassports();
      document.getElementById("rankSource").textContent = VisaData.mode === "supabase" ? "Source: live database" : "Dataset updated " + UI.formatDate(VisaData.meta.datasetDate);
      document.getElementById("rankSearch").addEventListener("input", render);
      document.getElementById("rankSort").addEventListener("change", render);
      renderSummary();
      render();
    } catch (error) {
      document.getElementById("rankBody").innerHTML = '<tr><td colspan="7"><div class="empty-state">Could not calculate rankings. Please refresh.</div></td></tr>';
    }
    window.addEventListener("passportchange", function () { renderSummary(); render(); });
  });
})();