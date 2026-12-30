// Calcule le climat habituel de chaque destination (moyennes mensuelles sur
// 10 ans). Temperatures et pluie : MESURES d'une station NOAA GHCN-Daily proche
// de l'aeroport (donnees publiques) ; a defaut de station fiable, moyennes NASA
// POWER (grille 50 km, moins justes sur les cotes). Nuages : NASA POWER.
// Coordonnees : OurAirports (domaine public). Resultat dans `destination_climate`
// (voir scripts/sql/add-destination-climate.sql). Aucun cout : API publique.
//
// Idempotent : ne traite que les destinations sans ligne (ou --force).
// Usage : node scripts/generate-destination-climate.mjs [--force] [--only=lisbonne,porto] [--limit=10] [--dry]

import { readFile } from "node:fs/promises";

const env = { ...process.env };
try {
  for (const l of (await readFile(".env.local", "utf-8")).split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
} catch {
  /* pas de .env.local : variables d'environnement seules */
}

const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const DRY = args.includes("--dry");
const ONLY = (args.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const LIMIT = Number((args.find((a) => a.startsWith("--limit=")) ?? "").slice(8)) || Infinity;

const SB = env.SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!SB || !KEY) {
  console.error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis.");
  process.exit(1);
}
const sbHeaders = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

const Y0 = 2014;
const Y1 = 2023;
const RAIN_DAY_MM = 1; // un jour de pluie = au moins 1 mm

const slugify = (s) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sbGet(path) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { headers: sbHeaders });
  if (!r.ok) throw new Error(`Supabase ${path}: ${r.status} ${await r.text()}`);
  return r.json();
}

// 1) Destinations
const routes = await sbGet("routes?select=destination_city,destination_iata&limit=2000");
const dests = new Map();
for (const r of routes) {
  if (!r.destination_city) continue;
  const slug = slugify(r.destination_city);
  if (!dests.has(slug)) dests.set(slug, { slug, city: r.destination_city, iata: (r.destination_iata ?? "").toUpperCase() });
}
const known = new Set((await sbGet("destination_climate?select=slug&limit=2000")).map((c) => c.slug));
let todo = [...dests.values()].filter((d) => (ONLY.length ? ONLY.includes(d.slug) : FORCE || !known.has(d.slug)));
todo = todo.slice(0, LIMIT);
console.log(`${dests.size} destinations, ${known.size} déjà calculées, ${todo.length} à traiter.`);

// 2) Coordonnees par code IATA (OurAirports)
const csv = await (await fetch("https://davidmegginson.github.io/ourairports-data/airports.csv")).text();
const rows = [];
{
  let cur = [], field = "", q = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (q) {
      if (c === '"' && csv[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { cur.push(field); field = ""; }
    else if (c === "\n") { cur.push(field.replace(/\r$/, "")); rows.push(cur); cur = []; field = ""; }
    else field += c;
  }
}
const head = rows[0];
const ix = Object.fromEntries(head.map((h, i) => [h, i]));
const coords = new Map();
for (const r of rows.slice(1)) {
  const iata = r[ix.iata_code];
  if (!iata) continue;
  const prio = r[ix.type] === "large_airport" ? 3 : r[ix.type] === "medium_airport" ? 2 : 1;
  const prev = coords.get(iata);
  if (!prev || prio > prev.prio) coords.set(iata, { prio, lat: Number(r[ix.latitude_deg]), lon: Number(r[ix.longitude_deg]), name: r[ix.name] });
}

// 3) NASA POWER : 10 ans de donnees journalieres -> moyennes par mois
async function climateFor(lat, lon) {
  const url =
    `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX,T2M_MIN,PRECTOTCORR,CLOUD_AMT` +
    `&community=AG&longitude=${lon.toFixed(2)}&latitude=${lat.toFixed(2)}&start=${Y0}0101&end=${Y1}1231&format=JSON`;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (r.status === 429) { await sleep(10000 * attempt); continue; }
      if (!r.ok) throw new Error(`NASA POWER ${r.status}`);
      const p = (await r.json()).properties.parameter;
      const acc = Array.from({ length: 12 }, () => ({ tmax: [], tmin: [], mm: 0, rain: 0, cloud: [], n: 0 }));
      for (const day of Object.keys(p.T2M_MAX)) {
        const m = Number(day.slice(4, 6)) - 1;
        const tmax = p.T2M_MAX[day], tmin = p.T2M_MIN[day], mm = p.PRECTOTCORR[day], cl = p.CLOUD_AMT[day];
        if (tmax === -999 || tmin === -999) continue;
        const a = acc[m];
        a.tmax.push(tmax); a.tmin.push(tmin); a.n++;
        if (mm !== -999) { a.mm += mm; if (mm >= RAIN_DAY_MM) a.rain++; }
        if (cl !== -999) a.cloud.push(cl);
      }
      const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
      const years = Y1 - Y0 + 1;
      const monthDays = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      const months = acc.map((a, i) => ({
        tmax: Math.round(avg(a.tmax) * 10) / 10,
        tmin: Math.round(avg(a.tmin) * 10) / 10,
        rain_days: Math.round((a.rain / years) * 10) / 10,
        rain_mm: Math.round(a.mm / years),
        cloud_pct: Math.round(avg(a.cloud) ?? 0),
        _days: monthDays[i],
      }));
      return months.map(({ _days, ...rest }) => rest);
    } catch (e) {
      lastErr = e;
      await sleep(3000 * attempt);
    }
  }
  throw lastErr;
}


// 3b) NOAA GHCN-Daily : stations proches avec 10 ans de TMAX/TMIN/PRCP
import { gunzipSync } from "node:zlib";
const GHCN = "https://www.ncei.noaa.gov/pub/data/ghcn/daily";
let inventory = null;
async function loadInventory() {
  if (inventory) return inventory;
  const txt = await (await fetch(`${GHCN}/ghcnd-inventory.txt`)).text();
  const st = new Map();
  for (const line of txt.split("\n")) {
    if (line.length < 45) continue;
    const el = line.slice(31, 35).trim();
    if (!["TMAX", "TMIN", "PRCP"].includes(el)) continue;
    const id = line.slice(0, 11);
    const first = Number(line.slice(36, 40)), last = Number(line.slice(41, 45));
    const o = st.get(id) ?? { id, lat: Number(line.slice(12, 20)), lon: Number(line.slice(21, 30)), el: {} };
    o.el[el] = { first, last };
    st.set(id, o);
  }
  inventory = [...st.values()].filter((o) => ["TMAX", "TMIN", "PRCP"].every((e) => o.el[e] && o.el[e].first <= 2018 && o.el[e].last >= 2018));
  return inventory;
}
const km = (a, b, c, d) => {
  const R = 6371, t = (x) => (x * Math.PI) / 180;
  const h = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(d - b) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
async function stationClimate(lat, lon) {
  const inv = await loadInventory();
  const near = inv.map((o) => ({ o, d: km(lat, lon, o.lat, o.lon) })).filter((x) => x.d <= 60).sort((a, b) => a.d - b.d).slice(0, 6);
  for (const { o, d } of near) {
    try {
      const r = await fetch(`${GHCN}/by_station/${o.id}.csv.gz`, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) continue;
      const lines = gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf-8").split("\n");
      // Annees exploitables : au moins 300 jours de chaque mesure (2009-2023).
      const cnt = {};
      const recs = [];
      for (const ln of lines) {
        const f = ln.split(",");
        if (f.length < 4 || f[5]) continue; // QFLAG non vide = mesure douteuse
        const y = Number(f[1].slice(0, 4));
        if (y < 2009 || y > Y1 || !["TMAX", "TMIN", "PRCP"].includes(f[2])) continue;
        const k = `${y}|${f[2]}`;
        cnt[k] = (cnt[k] ?? 0) + 1;
        recs.push([y, Number(f[1].slice(4, 6)) - 1, f[2], Number(f[3]) / 10]);
      }
      const good = new Set();
      for (let y = 2009; y <= Y1; y++) if (["TMAX", "TMIN", "PRCP"].every((e) => (cnt[`${y}|${e}`] ?? 0) >= 300)) good.add(y);
      const used = [...good].sort((a, b) => b - a).slice(0, 10);
      if (used.length < 4) continue;
      const useSet = new Set(used);
      const M = Array.from({ length: 12 }, () => ({ tmax: [], tmin: [], pr: [], rain: 0 }));
      for (const [y, m, el, v] of recs) {
        if (!useSet.has(y)) continue;
        if (el === "TMAX") M[m].tmax.push(v);
        else if (el === "TMIN") M[m].tmin.push(v);
        else { M[m].pr.push(v); if (v >= RAIN_DAY_MM) M[m].rain++; }
      }
      const monthDays = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      const out = [];
      for (let i = 0; i < 12; i++) {
        const a = M[i];
        if (!a.tmax.length || !a.tmin.length || !a.pr.length) { out.length = 0; break; }
        const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
        out.push({
          tmax: Math.round(avg(a.tmax) * 10) / 10,
          tmin: Math.round(avg(a.tmin) * 10) / 10,
          rain_days: Math.round((a.rain / a.pr.length) * monthDays[i] * 10) / 10,
          rain_mm: Math.round(avg(a.pr) * monthDays[i]),
        });
      }
      if (out.length === 12) return { months: out, station: o.id, dist: Math.round(d), years: `${Math.min(...used)}-${Math.max(...used)}` };
    } catch {
      /* station suivante */
    }
  }
  return null;
}

// Codes "ville" (non aeroport) utilises par le scanner : aeroport principal.
const CITY_CODE_ALIAS = { BAK: "GYD", BUH: "OTP", MIL: "MXP", TCI: "TFS", MOW: "SVO", PAR: "CDG", ROM: "FCO", LON: "LHR" };

let ok = 0, skipped = [];
for (const d of todo) {
  const c = coords.get(d.iata) ?? coords.get(CITY_CODE_ALIAS[d.iata] ?? "");
  if (!c) { skipped.push(`${d.city} (${d.iata || "sans code"})`); continue; }
  try {
    let months = await climateFor(c.lat, c.lon);
    const st = await stationClimate(c.lat, c.lon);
    let source = "NASA";
    if (st) {
      months = months.map((m, i) => ({ ...st.months[i], cloud_pct: m.cloud_pct }));
      source = `station ${st.station} à ${st.dist} km, ${st.years}`;
    }
    if (months.some((m) => !Number.isFinite(m.tmax) || !Number.isFinite(m.tmin))) throw new Error("mois incomplets");
    if (DRY) {
      console.log(d.city, d.iata, c.lat, c.lon, JSON.stringify(months[2]));
    } else {
      const res = await fetch(`${SB}/rest/v1/destination_climate?on_conflict=slug`, {
        method: "POST",
        headers: { ...sbHeaders, Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          slug: d.slug, city: d.city, iata: d.iata, latitude: c.lat, longitude: c.lon,
          months, period: st ? st.years : `${Y0}-${Y1}`, source: st ? "NOAA" : "NASA", computed_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error(`écriture ${res.status} ${await res.text()}`);
    }
    ok++;
    console.log(`OK ${d.city} (${d.iata}) ${c.name} [${source}]`);
  } catch (e) {
    skipped.push(`${d.city} (${d.iata}) : ${e.message}`);
  }
  await sleep(1500);
}
console.log(`\n${ok} calculées, ${skipped.length} ignorées.`);
for (const s of skipped) console.log(" -", s);
