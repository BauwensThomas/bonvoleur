// Meteo d'un deal selon les dates du voyage (espace membre site + app) :
//  - depart dans 9 jours ou moins : PREVISION reelle (MET Norway) ;
//  - sinon : meteo HABITUELLE de ces dates (moyennes mensuelles, table
//    destination_climate), ponderee par le nombre de jours dans chaque mois.
import "server-only";

import { destinationSlug } from "./routes";
import { getDestinationClimate } from "./destination-climate";
import { getForecast, type Sky } from "./weather-forecast";
import type { Deal, DestinationClimate } from "./types";

export interface DealWeather {
  kind: "forecast" | "climate";
  sky: Sky; // soleil, éclaircies, nuageux, pluie, neige
  tmin: number;
  tmax: number;
  rain: string; // ex. "2 j de pluie", "peu de pluie"
  note: string; // ex. "Prévision" ou "Météo habituelle"
}

const DAY = 86400000;
const MONTH_DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const FORECAST_HORIZON_DAYS = 8; // MET Norway : 9 jours, on garde une marge

function isoDates(raw: string | null | undefined): string[] {
  return [...(raw ?? "").matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]);
}

function eachDay(from: string, to: string, cap = 31): string[] {
  const out: string[] = [];
  let t = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  while (t <= end && out.length < cap) {
    out.push(new Date(t).toISOString().slice(0, 10));
    t += DAY;
  }
  return out;
}

function rainText(days: number): string {
  const n = Math.round(days);
  return n <= 0 ? "peu de pluie" : `${n} j de pluie`;
}

function climateWeather(c: DestinationClimate, days: string[]): DealWeather | null {
  if (c.months.length !== 12 || days.length === 0) return null;
  let tmax = 0, tmin = 0, rain = 0, cloud = 0;
  for (const d of days) {
    const m = Number(d.slice(5, 7)) - 1;
    const mo = c.months[m];
    tmax += mo.tmax;
    tmin += mo.tmin;
    rain += mo.rain_days / MONTH_DAYS[m];
    cloud += mo.cloud_pct;
  }
  const avgMax = tmax / days.length;
  const rainShare = rain / days.length; // part des jours avec pluie
  const avgCloud = cloud / days.length;
  let sky: Sky = avgCloud < 35 ? "sun" : avgCloud < 65 ? "partly" : "cloud";
  if (rainShare >= 0.4) sky = avgMax <= 2 ? "snow" : "rain";
  else if (avgMax <= 2 && rainShare >= 0.2) sky = "snow";
  return {
    kind: "climate",
    sky,
    tmin: Math.round(tmin / days.length),
    tmax: Math.round(avgMax),
    rain: rainText(rain),
    note: "Météo habituelle",
  };
}

export async function getDealsWeather(deals: Deal[]): Promise<Record<string, DealWeather>> {
  const out: Record<string, DealWeather> = {};
  const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const horizon = new Date(todayMs + FORECAST_HORIZON_DAYS * DAY).toISOString().slice(0, 10);
  const today = new Date(todayMs).toISOString().slice(0, 10);

  // Un seul calcul par destination (433 cartes = ~100 destinations) : evite des
  // centaines de lectures de cache identiques.
  const climates = new Map<string, Promise<DestinationClimate | null>>();
  const forecasts = new Map<string, ReturnType<typeof getForecast>>();

  await Promise.all(
    deals.map(async (d) => {
      try {
        const dates = isoDates(d.dates);
        if (dates.length === 0) return;
        const dep = dates[0];
        const ret = dates.length > 1 ? dates[dates.length - 1] : dep;
        const slug = destinationSlug(d.destination.replace(/\s*\([A-Z]{3}\)\s*$/, "").trim());
        if (!climates.has(slug)) climates.set(slug, getDestinationClimate(slug));
        const climate = await climates.get(slug)!;
        if (!climate) return;
        const tripDays = eachDay(dep, ret < dep ? dep : ret);

        if (dep <= horizon && dep >= today) {
          if (!forecasts.has(slug)) forecasts.set(slug, getForecast(climate.latitude, climate.longitude));
          const fc = await forecasts.get(slug)!;
          const covered = tripDays.filter((x) => fc[x]);
          if (covered.length > 0) {
            const rainDays = covered.filter((x) => fc[x].rain_mm >= 1).length;
            const snowDays = covered.filter((x) => fc[x].snow).length;
            const score = (x: string) => ({ sun: 0, partly: 1, cloud: 2, rain: 2, snow: 2 }[fc[x].sky]);
            const avgScore = covered.reduce((a, x) => a + score(x), 0) / covered.length;
            let sky: Sky = avgScore < 0.5 ? "sun" : avgScore < 1.5 ? "partly" : "cloud";
            if (snowDays > 0) sky = "snow";
            else if (rainDays / covered.length >= 0.4) sky = "rain";
            out[d.id] = {
              kind: "forecast",
              sky,
              tmin: Math.min(...covered.map((x) => fc[x].tmin)),
              tmax: Math.max(...covered.map((x) => fc[x].tmax)),
              rain: rainText(rainDays),
              note: covered.length < tripDays.length ? "Prévision (début du séjour)" : "Prévision",
            };
            return;
          }
        }
        const w = climateWeather(climate, tripDays);
        if (w) out[d.id] = w;
      } catch {
        /* pas de meteo pour ce deal */
      }
    })
  );
  return out;
}
