"use client";

import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

// Mesure d'audience Vercel (Web Analytics + Speed Insights) SANS les pages
// d'administration ni les aperçus d'articles, et sans le navigateur de
// l'administrateur : seul le trafic des vrais visiteurs est compté.
// Trois protections, qui se cumulent :
//  1. sur ces chemins, les composants de mesure ne sont PAS rendus du tout
//     (aucune page vue n'est envoyée, même en navigation interne) ;
//  2. `beforeSend` écarte aussi toute URL de ces chemins ;
//  3. le drapeau `va-disable` exclut un navigateur partout, y compris sur le
//     site public : posé par DisableAnalyticsForAdmin (connexion admin) ou par
//     la page /exclure-mes-visites (à ouvrir une fois sur chaque appareil).
const EXCLUDED_PATH = /^\/(admin|apercu|apercu-admin|exclure-mes-visites|api\/admin)(\/|$)/;
const EXCLUDED_URL = /^https?:\/\/[^/]+\/(admin|apercu|apercu-admin|exclure-mes-visites|api\/admin)(\/|\?|#|$)/;

function keep<T extends { url: string }>(event: T): T | null {
  if (EXCLUDED_URL.test(event.url)) return null;
  try {
    if (window.localStorage.getItem("va-disable")) return null;
  } catch {
    /* stockage indisponible : on mesure normalement */
  }
  return event;
}

export default function AnalyticsGate() {
  const pathname = usePathname() ?? "";
  if (EXCLUDED_PATH.test(pathname)) return null;
  return (
    <>
      <Analytics beforeSend={keep} />
      <SpeedInsights beforeSend={keep} />
    </>
  );
}
