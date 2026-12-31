// Garde-fou des suggestions SEO : on ne repropose pas une page que
// l'utilisateur a DEJA tranchee recemment. Regle de l'utilisateur (2026-12-18) :
// « ne pas remplacer ce qu'on a deja remplace, sauf si c'est pour mieux ».
// Google met des semaines a mesurer l'effet d'un titre : changer a nouveau au
// bout de deux semaines fausse la mesure et fait osciller la page.
//  - validee (appliquee) : pause de 60 jours ;
//  - refusee : pause de 45 jours (et la valeur refusee est montree au modele
//    pour qu'il n'en propose pas une variante).
// Pause par PAGE, tous types confondus : un nouveau titre juste apres une
// nouvelle meta description rejoue le meme probleme.

export const COOLDOWN_APPROVED_DAYS = 60;
export const COOLDOWN_REJECTED_DAYS = 45;

export interface DecidedRow {
  page: string;
  status: string;
  proposed_value: string;
  detected_at: string;
  applied_at: string | null;
}

const DAY = 86400000;

// Date de la decision : applied_at pour une validation appliquee, sinon la date
// de detection (une refusee n'a pas d'autre date ; la decision suit de pres).
function decidedAt(r: DecidedRow): number {
  return new Date(r.applied_at ?? r.detected_at).getTime();
}

export function pagesInCooldown(rows: DecidedRow[], now = Date.now()): Set<string> {
  const paused = new Set<string>();
  for (const r of rows) {
    if (r.status === "approved" && now - decidedAt(r) < COOLDOWN_APPROVED_DAYS * DAY) paused.add(r.page);
    else if (r.status === "rejected" && now - decidedAt(r) < COOLDOWN_REJECTED_DAYS * DAY) paused.add(r.page);
  }
  return paused;
}

// Propositions deja refusees pour une page (les plus recentes d'abord).
export function rejectedProposals(rows: DecidedRow[], page: string, max = 5): string[] {
  return rows
    .filter((r) => r.page === page && r.status === "rejected")
    .sort((a, b) => decidedAt(b) - decidedAt(a))
    .slice(0, max)
    .map((r) => r.proposed_value);
}
