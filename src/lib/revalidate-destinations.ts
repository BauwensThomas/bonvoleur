// Invalidation ciblée du cache des pages/routes destinations - à appeler
// depuis CHAQUE endroit qui écrit dans `routes` (image, photos, intro...),
// pour que le cache long (revalidate) ne rafraîchisse que quand quelque
// chose a réellement changé, pas sur un minuteur fixe qui régénère pour
// rien si aucune destination n'a bougé. Voir memoire
// project_conventions_techniques (2026-08-13, egress Supabase).
import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";

// `slug` optionnel : si connu (une seule destination touchée), on cible sa
// fiche précisément en plus du listing - sinon (ex. génération en masse) on
// revalide tout le sous-arbre `/vols-pas-chers/*` d'un coup.
export function revalidateDestinations(slug?: string): void {
  // Invalide le cache DONNÉE (getRoutes(), voir routes.ts) - couvre tous les
  // appelants (pages ET routes API mobile) d'un seul coup. Profil
  // { expire: 0 } : la donnee perimee n'est JAMAIS servie, la prochaine requete
  // recharge (avec "max", la 1re requete recevait l'ancienne donnee : le sitemap,
  // peu visite, restait en retard d'un cycle - constate le 2026-12-06).
  revalidateTag("destinations", { expire: 0 });
  revalidatePath("/vols-pas-chers");
  if (slug) {
    revalidatePath(`/vols-pas-chers/${slug}`);
  } else {
    revalidatePath("/vols-pas-chers/[route]", "page");
  }
  revalidatePath("/api/mobile/destinations");
  revalidatePath("/api/mobile/destinations/popular");
  revalidatePath("/api/mobile/stats");
  if (slug) revalidatePath(`/api/mobile/destinations/${slug}`);
}
