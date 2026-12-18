"use client";

import { useEffect, useState } from "react";

// Pose le drapeau `va-disable` de Vercel Web Analytics dans ce navigateur :
// ses visites ne sont plus comptées nulle part sur le site. Ouvrir la page
// suffit ; le bouton annule l'exclusion.
const KEY = "va-disable";

export default function ExcludeVisits() {
  const [undone, setUndone] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, "true");
    } catch {
      /* stockage indisponible (navigation privée) : voir le message ci-dessous */
    }
  }, []);

  function undo() {
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* rien à faire */
    }
    setUndone(true);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold">Exclure mes visites des statistiques</h1>
      {undone ? (
        <p className="mt-3 text-slate-700">Ce navigateur compte de nouveau vos visites. Rouvrez cette page pour les exclure.</p>
      ) : (
        <>
          <p className="mt-3 text-slate-700">
            <strong>Cet appareil n&apos;est plus compté</strong> dans les statistiques d&apos;audience du site. À refaire
            une fois sur chaque téléphone ou navigateur, et si les données du site sont effacées.
          </p>
          <p className="mt-2 text-sm text-slate-500">
            En navigation privée, le navigateur peut refuser de garder ce réglage : utilisez une fenêtre normale.
          </p>
          <button
            type="button"
            onClick={undo}
            className="mt-5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Recommencer à compter mes visites
          </button>
        </>
      )}
    </div>
  );
}
