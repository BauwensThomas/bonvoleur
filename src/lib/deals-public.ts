// Deals pour les indicateurs PUBLICS uniquement (aucune personnalisation) :
// compte de bons plans actifs par destination/aéroport sur les écrans
// publics de l'app mobile. JAMAIS utilisé pour /compte, /api/mobile/deals ou
// l'admin (qui ont besoin du temps réel - restent sur getAll("deals")
// directement). Cache court (60s, même tolérance que getHomepageDeals) : le
// scanner tourne ~3x/jour, pas besoin d'un aller-retour Supabase à chaque
// appel. Voir memoire project_conventions_techniques (2026-08-13, egress).
//
// getPublicFreshDeals() (pas getAll("deals")) : query étroite (colonnes +
// fenêtre FRESH_MAX_DAYS) plutôt que la table entière - getAll("deals")
// dépassait la limite de 2 Mo par entrée du cache de données Next.js une
// fois la table au-delà de ~6800 lignes (voir memoire
// project_conventions_techniques, 2026-08-27).
import "server-only";

import { unstable_cache } from "next/cache";
import { getPublicFreshDeals, getDealsForRoute, getDealsForDestination } from "./db";
import { FRESH_MAX_DAYS } from "./deal-freshness";

// Duree : 1 h (le scanner ne tourne que 3 fois par jour). A 60 s, cette
// requete (1 000 a 3 000 lignes) etait rejouee ~3 000 fois par jour : premiere
// source d'egress Supabase apres le correctif de l'ingestion (2026-12-07).
export const getAllDealsPublic = unstable_cache(
  async () => getPublicFreshDeals(FRESH_MAX_DAYS),
  ["all-deals-public"],
  { tags: ["deals-public"], revalidate: 3600 }
);

// Fenetre de 7 jours de l'accueil (memes colonnes), mise en cache 1 h.
export const getWeekDealsPublic = unstable_cache(async () => getPublicFreshDeals(7), ["week-deals-public"], {
  tags: ["deals-public"],
  revalidate: 3600,
});

// Bons plans d'une route (fiche destination) : chaque visite (robots compris)
// refaisait une requete par aeroport de depart. Mise en cache 1 h par route.
export const getDealsForRouteCached = unstable_cache(
  async (originIata: string, destinationCity: string) => getDealsForRoute(originIata, destinationCity),
  ["deals-for-route"],
  { tags: ["deals-public"], revalidate: 3600 }
);

// Une seule requete par destination (tous aeroports), au lieu d'une par depart.
export const getDealsForDestinationCached = unstable_cache(
  async (destinationCity: string) => getDealsForDestination(destinationCity),
  ["deals-for-destination"],
  { tags: ["deals-public"], revalidate: 3600 }
);
