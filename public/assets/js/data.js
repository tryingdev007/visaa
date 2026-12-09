/* VISA WORLD data layer.
 * Single source of truth for visa rules, categories, statistics and rankings.
 * Default source: bundled Passport Index open dataset (MIT) with documented
 * official-source corrections. Optional: Supabase tables (see /supabase/schema.sql).
 */
(function (global) {
  "use strict";

  var CATEGORY = {
    "visa-free": { label: "Visa-free", short: "Visa-free", color: "#22c55e", order: 1 },
    "voa": { label: "Visa on arrival", short: "Visa on arrival", color: "#eab308", order: 2 },
    "evisa": { label: "eVisa", short: "eVisa", color: "#f97316", order: 3 },
    "eta": { label: "eTA", short: "eTA", color: "#fb923c", order: 4 },
    "required": { label: "Visa required", short: "Visa required", color: "#ef4444", order: 5 },
    "no-admission": { label: "No admission", short: "No admission", color: "#9f1239", order: 6 },
    "unknown": { label: "No data", short: "No data", color: "#64748b", order: 7 },
    "home": { label: "Home country", short: "Home", color: "#3b82f6", order: 0 }
  };

  /* Curated official government immigration portals.
     Only well-established official URLs are listed. Everything else falls
     back to IATA Timatic and is labelled as not yet curated. */
  var OFFICIAL_LINKS = {
    AE: "https://u.ae/en/information-and-services/visa-and-emirates-id",
    AT: "https://www.migration.gv.at/",
    AU: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-finder",
    AZ: "https://evisa.az/",
    BE: "https://diplomatie.belgium.be/en/visa-belgium",
    BH: "https://www.evisa.gov.bh/",
    BR: "https://www.gov.br/mre/pt-br/assuntos/portal-consular/vistos",
    CA: "https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada.html",
    CH: "https://www.sem.admin.ch/sem/en/home/visa.html",
    CN: "https://en.nia.gov.cn/",
    CZ: "https://www.mzv.cz/jnp/en/information_for_aliens/",
    DE: "https://www.auswaertiges-amt.de/en/visa-service",
    DK: "https://nyidanmark.dk/en-GB",
    EG: "https://www.visa2egypt.gov.eg/",
    ES: "https://www.exteriores.gob.es/en/ServiciosAlCiudadano/Paginas/visados.aspx",
    FI: "https://migri.fi/en/home",
    FR: "https://france-visas.gouv.fr/",
    GB: "https://www.gov.uk/check-uk-visa",
    GE: "https://www.geoconsul.gov.ge/",
    GR: "https://www.mfa.gr/en/visas/",
    HK: "https://www.immd.gov.hk/eng/services/visas/",
    ID: "https://evisa.imigrasi.go.id/",
    IE: "https://www.irishimmigration.ie/",
    IL: "https://www.gov.il/en/departments/topics/visas",
    IN: "https://indianvisaonline.gov.in/evisa/tvoa.html",
    IT: "https://vistoperitalia.esteri.it/",
    JP: "https://www.mofa.go.jp/j_info/visit/visa/",
    KE: "https://www.etakenya.go.ke/",
    KH: "https://www.evisa.gov.kh/",
    KR: "https://www.visa.go.kr/",
    KW: "https://evisa.moi.gov.kw/",
    LK: "https://www.eta.gov.lk/",
    MX: "https://www.inm.gob.mx/",
    MY: "https://www.imi.gov.my/",
    NL: "https://www.netherlandsworldwide.nl/visa-the-netherlands",
    NO: "https://www.udi.no/en/",
    NP: "https://www.immigration.gov.np/",
    NZ: "https://www.immigration.govt.nz/new-zealand-visas",
    OM: "https://evisa.rop.gov.om/",
    PL: "https://www.gov.pl/web/diplomacy/visas",
    PT: "https://vistos.mne.gov.pt/",
    SA: "https://www.visitsaudi.com/en/plan-your-trip/visa-information",
    SE: "https://www.migrationsverket.se/",
    SG: "https://www.ica.gov.sg/enter-transit-depart/entering-singapore/visa-requirements",
    TH: "https://www.thaievisa.go.th/",
    TR: "https://www.evisa.gov.tr/",
    TW: "https://www.boca.gov.tw/",
    TZ: "https://visa.immigration.go.tz/",
    US: "https://travel.state.gov/content/travel/en/us-visas.html",
    VN: "https://evisa.gov.vn/",
    ZA: "https://www.dha.gov.za/index.php/immigration-services/visas"
  };

  var IATA_URL = "https://www.iatatravelcentre.com/world.php";

  var state = {
    ready: null,
    rules: null,
    countries: null,
    meta: null,
    ruleMeta: {},
    remoteUpdates: null,
    mode: "dataset"
  };

  function classify(req) {
    if (req === null || req === undefined || req === "") return { key: "unknown", days: null, raw: req };
    var value = String(req).trim();
    if (/^\d+$/.test(value)) return { key: "visa-free", days: parseInt(value, 10), raw: value };
    var map = {
      "visa free": "visa-free",
      "visa on arrival": "voa",
      "e-visa": "evisa",
      "eta": "eta",
      "visa required": "required",
      "no admission": "no-admission",
      "-1": "home"
    };
    return { key: map[value] || "unknown", days: null, raw: value };
  }

  function getPassport() {
    try {
      var saved = localStorage.getItem("vw_passport");
      if (saved && state.rules && state.rules[saved]) return saved;
    } catch (e) {}
    return "MA";
  }

  function setPassport(code) {
    if (!state.rules || !state.rules[code]) return;
    try { localStorage.setItem("vw_passport", code); } catch (e) {}
    global.dispatchEvent(new CustomEvent("passportchange", { detail: { passport: code } }));
  }

  function getRequirement(passport, destination) {
    if (passport === destination) return "-1";
    var row = state.rules && state.rules[passport];
    return row && row[destination] !== undefined ? row[destination] : null;
  }

  function getInfo(passport, destination) {
    var raw = getRequirement(passport, destination);
    var result = classify(raw);
    var meta = state.ruleMeta[passport + ":" + destination] || null;
    return { raw: raw, category: result.key, days: result.days, meta: meta };
  }

  function getStats(passport) {
    var stats = { "visa-free": 0, voa: 0, evisa: 0, eta: 0, required: 0, "no-admission": 0, unknown: 0, total: 0 };
    var row = state.rules && state.rules[passport];
    if (!row) return stats;
    Object.keys(state.countries).forEach(function (dest) {
      if (dest === passport) return;
      var info = classify(row[dest]);
      stats[info.key] = (stats[info.key] || 0) + 1;
      stats.total += 1;
    });
    return stats;
  }

  function accessibleCount(passport) {
    var stats = getStats(passport);
    return { visaFree: stats["visa-free"], voa: stats.voa, score: stats["visa-free"] + stats.voa };
  }

  function rankPassports() {
    var rows = Object.keys(state.rules).map(function (code) {
      var a = accessibleCount(code);
      return {
        code: code,
        name: state.countries[code] ? state.countries[code].name : code,
        visaFree: a.visaFree,
        voa: a.voa,
        score: a.score,
        stats: getStats(code)
      };
    });
    rows.sort(function (a, b) { return b.score - a.score || b.visaFree - a.visaFree || a.name.localeCompare(b.name); });
    var lastScore = null, lastVisaFree = null, rank = 0;
    rows.forEach(function (row, index) {
      if (row.score !== lastScore || row.visaFree !== lastVisaFree) {
        rank = index + 1;
        lastScore = row.score;
        lastVisaFree = row.visaFree;
      }
      row.rank = rank;
    });
    return rows;
  }

  function getOfficialLink(code) {
    return OFFICIAL_LINKS[code] || null;
  }

  function categoryName(key) {
    return CATEGORY[key] ? CATEGORY[key].label : CATEGORY.unknown.label;
  }

  function categoryColor(key) {
    return CATEGORY[key] ? CATEGORY[key].color : CATEGORY.unknown.color;
  }

  async function fetchJson(url) {
    var response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw new Error("Failed to load " + url + " (" + response.status + ")");
    return response.json();
  }

  async function loadSupabase(config) {
    var module = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    var client = module.createClient(config.supabaseUrl, config.supabaseAnonKey);
    var result = await client.from("visa_rules").select("passport_iso2,destination_iso2,requirement,source_url,last_verified,verification_status").limit(50000);
    if (result.error) throw result.error;
    if (result.data && result.data.length) {
      var rules = {};
      var ruleMeta = {};
      result.data.forEach(function (row) {
        if (!rules[row.passport_iso2]) rules[row.passport_iso2] = {};
        rules[row.passport_iso2][row.destination_iso2] = row.requirement;
        ruleMeta[row.passport_iso2 + ":" + row.destination_iso2] = {
          sourceUrl: row.source_url,
          lastVerified: row.last_verified,
          status: row.verification_status
        };
      });
      state.rules = rules;
      state.ruleMeta = ruleMeta;
      state.mode = "supabase";
      state.meta = Object.assign({}, state.meta, { mode: "supabase", syncedAt: new Date().toISOString() });
    }
    var updates = await client.from("visa_updates").select("*").order("effective_date", { ascending: false }).limit(500);
    if (!updates.error && updates.data) state.remoteUpdates = updates.data;
  }

  function init() {
    var config = global.VISA_WORLD_CONFIG || {};
    state.ready = Promise.all([
      fetchJson("/data/visa-rules.json"),
      fetchJson("/data/countries.json")
    ]).then(function (results) {
      state.rules = results[0].rules;
      state.meta = results[0].meta;
      state.countries = results[1];
      if (config.supabaseUrl && config.supabaseAnonKey) {
        return loadSupabase(config).catch(function (error) {
          console.warn("Supabase unavailable; using bundled open dataset.", error);
          state.mode = "dataset";
        });
      }
      return null;
    }).then(function () {
      // URL parameter takes priority so ranking links can preselect a passport.
      var params = new URLSearchParams(global.location.search);
      var fromUrl = params.get("passport");
      if (fromUrl && state.rules[fromUrl.toUpperCase()]) {
        try { localStorage.setItem("vw_passport", fromUrl.toUpperCase()); } catch (e) {}
      }
      return state;
    });
    return state.ready;
  }

  function ready() {
    return state.ready || init();
  }

  function countryName(code) {
    return state.countries && state.countries[code] ? state.countries[code].name : code;
  }

  function allCountries() {
    return Object.keys(state.countries).map(function (code) {
      return Object.assign({ code: code }, state.countries[code]);
    });
  }

  global.VisaData = {
    CATEGORY: CATEGORY,
    IATA_URL: IATA_URL,
    ready: ready,
    classify: classify,
    getPassport: getPassport,
    setPassport: setPassport,
    getRequirement: getRequirement,
    getInfo: getInfo,
    getStats: getStats,
    accessibleCount: accessibleCount,
    rankPassports: rankPassports,
    getOfficialLink: getOfficialLink,
    categoryName: categoryName,
    categoryColor: categoryColor,
    countryName: countryName,
    allCountries: allCountries,
    get state() { return state; },
    get meta() { return state.meta; },
    get mode() { return state.mode; }
  };
})(window);