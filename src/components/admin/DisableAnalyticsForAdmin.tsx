"use client";

import { useEffect } from "react";

// Quand l'administrateur est connecté, ce navigateur est exclu de Vercel Web
// Analytics (drapeau officiel `va-disable`) : ses visites sur le site public
// ne faussent plus les statistiques. Voir AnalyticsGate.tsx.
export default function DisableAnalyticsForAdmin() {
  useEffect(() => {
    try {
      window.localStorage.setItem("va-disable", "true");
    } catch {
      /* stockage indisponible : l'exclusion par adresse (/admin) reste active */
    }
  }, []);
  return null;
}
