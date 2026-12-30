// Prevision meteo a court terme (9 jours) via MET Norway (Locationforecast 2.0).
// Conditions : User-Agent qui identifie le site, coordonnees tronquees a 4
// decimales, cache >= 3 h par position, mention "MET Norway" a l'affichage.
// Appel UNIQUEMENT depuis le serveur (jamais depuis le navigateur ou l'app).
import "server-only";

import { unstable_cache } from "next/cache";

export type Sky = "sun" | "partly" | "cloud" | "rain" | "snow";

export interface ForecastDay {
  tmax: number;
  tmin: number;
  rain_mm: number;
  sky: Sky;
  snow: boolean;
}

// symbol_code MET ("clearsky_day", "lightrain", "heavysnowshowers_night"...) -> ciel.
function skyFromSymbol(code: string): { sky: Sky; snow: boolean } {
  const c = code.replace(/_(day|night|polartwilight)$/, "");
  if (/snow|sleet/.test(c)) return { sky: "snow", snow: true };
  if (/rain|drizzle|thunder/.test(c)) return { sky: "rain", snow: false };
  if (c === "clearsky" || c === "fair") return { sky: "sun", snow: false };
  if (c === "partlycloudy") return { sky: "partly", snow: false };
  return { sky: "cloud", snow: false }; // cloudy, fog
}

const trunc4 = (n: number) => Math.trunc(n * 10000) / 10000;

async function fetchForecast(lat: number, lon: number): Promise<Record<string, ForecastDay>> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${trunc4(lat)}&lon=${trunc4(lon)}`;
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "BonVoleur/1.0 https://www.bonvoleur.com" },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return {};
    const json = (await r.json()) as {
      properties?: {
        timeseries?: {
          time: string;
          data: {
            instant?: { details?: { air_temperature?: number } };
            next_6_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
          };
        }[];
      };
    };
    const days: Record<string, { temps: number[]; rain: number; symbols: string[] }> = {};
    for (const t of json.properties?.timeseries ?? []) {
      const day = t.time.slice(0, 10);
      const d = (days[day] ??= { temps: [], rain: 0, symbols: [] });
      const temp = t.data.instant?.details?.air_temperature;
      if (typeof temp === "number") d.temps.push(temp);
      const rain = t.data.next_6_hours?.details?.precipitation_amount;
      // Les entrees a 00/06/12/18 h UTC couvrent chacune 6 h sans recouvrement.
      if (typeof rain === "number" && ["00", "06", "12", "18"].includes(t.time.slice(11, 13))) d.rain += rain;
      // Ciel de la journee : symboles des tranches de 6 h de 06 h a 18 h UTC.
      const sym = t.data.next_6_hours?.summary?.symbol_code;
      if (sym && ["06", "12"].includes(t.time.slice(11, 13))) d.symbols.push(sym);
    }
    const out: Record<string, ForecastDay> = {};
    for (const [day, d] of Object.entries(days)) {
      if (d.temps.length < 4) continue; // jour incomplet (premier/dernier)
      const rainMm = Math.round(d.rain * 10) / 10;
      const syms = d.symbols.map(skyFromSymbol);
      const snow = syms.some((x) => x.snow);
      const score = (x: Sky) => ({ sun: 0, partly: 1, cloud: 2, rain: 2, snow: 2 }[x]);
      const avg = syms.length ? syms.reduce((a, x) => a + score(x.sky), 0) / syms.length : 1;
      let sky: Sky = avg < 0.5 ? "sun" : avg < 1.5 ? "partly" : "cloud";
      if (snow) sky = "snow";
      else if (rainMm >= 1) sky = "rain";
      out[day] = {
        tmax: Math.round(Math.max(...d.temps)),
        tmin: Math.round(Math.min(...d.temps)),
        rain_mm: rainMm,
        sky,
        snow,
      };
    }
    return out;
  } catch {
    return {};
  }
}

// Cache 3 h par position (exigence de MET Norway : pas de requete identique
// plus souvent que toutes les 3 h hors Scandinavie).
export const getForecast = unstable_cache(
  async (lat: number, lon: number) => fetchForecast(lat, lon),
  ["met-forecast"],
  { revalidate: 10800 }
);
