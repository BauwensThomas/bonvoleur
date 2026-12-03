"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

// Mesure d'audience Vercel (Web Analytics + Speed Insights) SANS les pages
// d'administration ni les aperçus d'articles, et sans le navigateur de
// l'administrateur : seul le trafic des vrais visiteurs est compté.
//  - les URLs /admin, /apercu et /apercu-admin ne sont jamais envoyées ;
//  - le drapeau `va-disable` (posé par DisableAnalyticsForAdmin quand l'admin
//    se connecte) exclut ce navigateur partout, y compris sur le site public.
const EXCLUDED_PATH = /^https?:\/\/[^/]+\/(admin|apercu|apercu-admin|api\/admin)(\/|\?|#|$)/;

function keep<T extends { url: string }>(event: T): T | null {
  if (EXCLUDED_PATH.test(event.url)) return null;
  try {
    if (window.localStorage.getItem("va-disable")) return null;
  } catch {
    /* stockage indisponible : on mesure normalement */
  }
  return event;
}

export default function AnalyticsGate() {
  return (
    <>
      <Analytics beforeSend={keep} />
      <SpeedInsights beforeSend={keep} />
    </>
  );
}
