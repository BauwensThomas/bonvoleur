// Comptes "connectés sans inscription terminée" que l'admin a masqués de son
// tableau (pour ne pas surcharger la page). On ne supprime PAS le compte : on
// mémorise seulement son identifiant dans site_settings.
import "server-only";

import { getSetting, setSetting } from "./settings";

const KEY = "dismissed_orphan_accounts";

export async function getDismissedOrphans(): Promise<Set<string>> {
  try {
    const raw = await getSetting(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.map(String) : []);
  } catch {
    return new Set();
  }
}

export async function dismissOrphans(ids: string[]): Promise<number> {
  const set = await getDismissedOrphans();
  for (const id of ids) if (id) set.add(String(id));
  await setSetting(KEY, JSON.stringify([...set]));
  return set.size;
}
