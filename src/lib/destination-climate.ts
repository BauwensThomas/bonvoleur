// Climat habituel par destination (moyennes mensuelles sur 10 ans), lu depuis
// la table `destination_climate`. Meme principe de cache que destination-facts :
// une lecture par heure au plus, invalidee par le tag "destinations".
import "server-only";

import { unstable_cache } from "next/cache";
import { getAll } from "./db";
import type { DestinationClimate } from "./types";

export const MONTH_NAMES = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

const getCachedClimate = unstable_cache(
  async (): Promise<Record<string, DestinationClimate>> => {
    try {
      const rows = await getAll("destination_climate");
      return Object.fromEntries(rows.map((r) => [r.slug, r]));
    } catch {
      return {};
    }
  },
  ["destination-climate"],
  { tags: ["destinations"], revalidate: 3600 }
);

export async function getDestinationClimate(slug: string): Promise<DestinationClimate | null> {
  return (await getCachedClimate())[slug] ?? null;
}

// Ciel moyen d'un mois, d'apres la couverture nuageuse.
export function skyLabel(cloudPct: number): string {
  if (cloudPct < 35) return "Soleil";
  if (cloudPct < 55) return "Plutôt dégagé";
  if (cloudPct < 75) return "Variable";
  return "Nuageux";
}
