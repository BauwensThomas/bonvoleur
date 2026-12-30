"use client";

import { useEffect, useState, type ReactNode } from "react";

// Etat de connexion cote navigateur (les pages publiques sont mises en cache :
// le serveur ne sait pas qui regarde). Un seul appel /api/me par page, partage
// entre tous les composants.
let pending: Promise<boolean> | null = null;
function fetchLoggedIn(): Promise<boolean> {
  pending ??= fetch("/api/me")
    .then((r) => r.json())
    .then((j: { loggedIn?: boolean }) => j.loggedIn === true)
    .catch(() => false);
  return pending;
}

export function useLoggedIn(): boolean {
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchLoggedIn().then((v) => {
      if (alive) setLoggedIn(v);
    });
    return () => {
      alive = false;
    };
  }, []);
  return loggedIn;
}

// Affiche `guest` aux visiteurs (par defaut, donc aussi dans le HTML mis en
// cache et pour le referencement) et `member` (ou rien) aux membres connectes.
export default function MemberSwitch({ guest, member = null }: { guest: ReactNode; member?: ReactNode }) {
  return useLoggedIn() ? <>{member}</> : <>{guest}</>;
}
