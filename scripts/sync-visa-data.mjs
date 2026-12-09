/* VISA WORLD — Supabase sync (plain Node.js, no dependencies).
 *
 * Usage:
 *   SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key \
 *   node scripts/sync-visa-data.mjs
 *
 * Imports the maintained open CSV, records changed rules in
 * visa_rule_history, and imports the sourced policy update log.
 * Schedule it with cron or a Supabase Edge Function to keep data fresh.
 * NEVER expose the service role key in browser code.
 */
import fs from "node:fs/promises";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CSV_URL = "https://raw.githubusercontent.com/visualpharm/visa-free-dataset/master/passport-index-tidy-iso2.csv";
const DATASET_SOURCE = "https://github.com/visualpharm/visa-free-dataset";

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json"
};

function classify(value) {
  if (/^\d+$/.test(value)) return { category: "visa-free", days: Number(value) };
  const map = {
    "visa free": { category: "visa-free", days: null },
    "visa on arrival": { category: "voa", days: null },
    "e-visa": { category: "evisa", days: null },
    eta: { category: "eta", days: null },
    "visa required": { category: "required", days: null },
    "no admission": { category: "no-admission", days: null },
    "-1": { category: "home", days: null }
  };
  return map[value] || { category: "unknown", days: null };
}

async function rest(path, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) }
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response;
}

async function upsert(table, rows, conflict) {
  for (let i = 0; i < rows.length; i += 1000) {
    await rest(`${table}?on_conflict=${conflict}`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 1000))
    });
    process.stdout.write(`\r${table}: ${Math.min(i + 1000, rows.length)}/${rows.length}`);
  }
  process.stdout.write("\n");
}

async function existingRules() {
  const map = new Map();
  for (let offset = 0; ; offset += 1000) {
    const response = await rest(`visa_rules?select=passport_iso2,destination_iso2,requirement&limit=1000&offset=${offset}`);
    const rows = await response.json();
    rows.forEach((row) => map.set(`${row.passport_iso2}:${row.destination_iso2}`, row.requirement));
    if (rows.length < 1000) break;
  }
  return map;
}

async function main() {
  console.log("Downloading maintained visa dataset…");
  const response = await fetch(CSV_URL);
  if (!response.ok) throw new Error(`Dataset download failed: ${response.status}`);
  const text = await response.text();
  const lines = text.trim().split(/\r?\n/).slice(1);
  const rows = [];
  for (const line of lines) {
    const [passport, destination, raw] = line.split(",");
    if (!passport || !destination || !raw) continue;
    const requirement = raw.replace(/^"|"$/g, "");
    const { category, days } = classify(requirement);
    rows.push({
      passport_iso2: passport,
      destination_iso2: destination,
      requirement,
      category,
      max_stay_days: days,
      source_url: DATASET_SOURCE,
      verification_status: "unverified",
      last_verified: null,
      updated_at: new Date().toISOString()
    });
  }
  console.log(`Parsed ${rows.length} rules.`);

  const countriesFile = JSON.parse(await fs.readFile(new URL("../public/data/countries.json", import.meta.url), "utf8"));
  const countryRows = Object.entries(countriesFile).map(([iso2, country]) => ({
    iso2,
    name: country.name,
    region: country.region,
    subregion: country.subregion || null,
    updated_at: new Date().toISOString()
  }));
  await upsert("countries", countryRows, "iso2");

  const previous = await existingRules();
  const changes = [];
  for (const row of rows) {
    const key = `${row.passport_iso2}:${row.destination_iso2}`;
    if (previous.has(key) && previous.get(key) !== row.requirement) {
      changes.push({
        passport_iso2: row.passport_iso2,
        destination_iso2: row.destination_iso2,
        old_requirement: previous.get(key),
        new_requirement: row.requirement,
        source_url: DATASET_SOURCE
      });
    }
  }
  if (changes.length) {
    console.log(`Recording ${changes.length} changed rules in history…`);
    for (let i = 0; i < changes.length; i += 1000) {
      await rest("visa_rule_history", { method: "POST", body: JSON.stringify(changes.slice(i, i + 1000)) });
    }
  }

  await upsert("visa_rules", rows, "passport_iso2,destination_iso2");

  const updatesFile = JSON.parse(await fs.readFile(new URL("../public/data/updates.json", import.meta.url), "utf8"));
  const updateRows = updatesFile.updates.map((update) => ({
    title: update.title,
    destination_iso2: update.destination,
    passports: update.passports || [],
    change_type: update.type,
    old_requirement: update.old,
    new_requirement: update.new,
    summary: update.summary,
    effective_date: update.effectiveDate || null,
    end_date: update.endDate || null,
    source_url: update.sourceUrl,
    source_label: update.sourceLabel,
    last_verified: null,
    logged_at: "2026-12-09"
  }));
  // Updates are append-only: deduplicate by title + effective date.
  const existingResponse = await rest("visa_updates?select=title,effective_date&limit=1000");
  const existingUpdates = new Set((await existingResponse.json()).map((row) => `${row.title}|${row.effective_date}`));
  const fresh = updateRows.filter((row) => !existingUpdates.has(`${row.title}|${row.effective_date}`));
  if (fresh.length) await upsert("visa_updates", fresh, "id");
  else console.log("visa_updates: no new entries");

  console.log("Sync complete. Rules remain marked unverified until reviewed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});