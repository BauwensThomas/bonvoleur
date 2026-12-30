// Couche d'accès données : 100% Supabase (Postgres).
// Requiert SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. Plus aucun stockage JSON local.
// Les signatures et types restent identiques : le reste de l'app ne change pas.
import "server-only";

import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Tables, TableName } from "./types";

// Client Supabase (lazy : pas de connexion à l'import, donc build OK).
let _sb: SupabaseClient | null = null;
function sb(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase non configuré : définis SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans .env.local."
    );
  }
  if (!_sb) {
    _sb = createClient(url, key, { auth: { persistSession: false } });
  }
  return _sb;
}

// Pagine par blocs de 1000 : Supabase plafonne chaque requête à son "Max Rows"
// (1000 par défaut) côté serveur, quel que soit le .limit() demandé côté client.
// Sans pagination, getAll("deals") ne renvoie qu'une tranche arbitraire (pas
// forcément la plus récente) une fois la table au-delà de 1000 lignes.
export async function getAll<T extends TableName>(
  table: T,
  selectCols = "*",
  options: { limit?: number; offset?: number } = {}
): Promise<Tables[T][]> {
  const limit = options.limit;
  if (typeof limit === "number") {
    const offset = options.offset ?? 0;
    const { data, error } = await sb()
      .from(table)
      .select(selectCols)
      .range(offset, offset + limit - 1);
    if (error) throw new Error(`Supabase getAll(${table}): ${error.message}`);
    return (data ?? []) as unknown as Tables[T][];
  }

  const pageSize = 1000;
  const all: Tables[T][] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await sb()
      .from(table)
      .select(selectCols)
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Supabase getAll(${table}): ${error.message}`);
    if (!data?.length) break;
    all.push(...(data as unknown as Tables[T][]));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

// Deals récents uniquement (is_hot != false + created_at dans la fenêtre).
// Évite de charger les 1800+ deals historiques pour des calculs sur 5-7 jours.
export async function getRecentDeals(days: number): Promise<Tables["deals"][]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await sb()
    .from("deals")
    .select("id,origin,destination,price,normal_price,discount_pct,dates,airline,booking_url,is_error_fare,is_hot,valid_until,published_at,email,created_at")
    .neq("is_hot", false)
    .gte("created_at", since);
  if (error) throw new Error(`Supabase getRecentDeals: ${error.message}`);
  return (data ?? []) as Tables["deals"][];
}

// Signal public "y a-t-il un deal frais" (app mobile : listes destinations,
// popular, weekCount) - ne sert jamais a afficher un deal individuel, juste a
// calculer origin/destination/is_hot/dates/published_at/created_at. Query
// etroite (colonnes + fenetre de fraicheur) au lieu de getAll("deals") en
// entier : la table a grossi au point que le JSON complet (6800+ lignes,
// toutes colonnes) depassait la limite de 2 Mo par entree du cache de
// donnees Next.js (unstable_cache), faisant echouer /api/mobile/destinations
// en silence (voir memoire project_conventions_techniques, 2026-08-27).
// Meme regle de fraicheur que "verite premium" (published_at ?? created_at)
// mais evaluee cote SQL plutot que redupliquee en JS. Pagine reellement
// (comme getAll()) : sans ca, la fenetre de 5 jours (1300+ lignes en
// pratique) se ferait quand meme tronquer au plafond serveur Supabase de
// 1000 lignes - constate en verifiant ce fix (1333 lignes reelles, requete
// simple n'en renvoyait que 1000).
export async function getPublicFreshDeals(
  days: number
): Promise<Pick<Tables["deals"], "origin" | "destination" | "price" | "is_hot" | "published_at" | "created_at" | "dates">[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const pageSize = 1000;
  type Row = Pick<Tables["deals"], "origin" | "destination" | "price" | "is_hot" | "published_at" | "created_at" | "dates">;
  const all: Row[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await sb()
      .from("deals")
      .select("origin,destination,price,is_hot,published_at,created_at,dates")
      .or(`published_at.gte.${since},and(published_at.is.null,created_at.gte.${since})`)
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Supabase getPublicFreshDeals: ${error.message}`);
    if (!data?.length) break;
    all.push(...(data as Row[]));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

const MEMBER_DEAL_COLS =
  "id,origin,destination,price,normal_price,discount_pct,dates,airline,booking_url,is_error_fare,is_hot,valid_until,published_at,created_at";

// Deals de l'espace membre, filtres COTE SQL (depart a venir, vrai bon plan) :
// la table `deals` compte ~23 000 lignes (12 Mo) dont ~5 000 a depart a venir.
//  - "fresh" : vus (published_at, sinon created_at) depuis `cutoffIso` (premium) ;
//  - "older" : decouverts avant `cutoffIso` (apercu gratuit, delai de 4 jours).
export async function getMemberDealRows(mode: "fresh" | "older", cutoffIso: string): Promise<Tables["deals"][]> {
  const today = new Date().toISOString().slice(0, 10);
  const all: Tables["deals"][] = [];
  let offset = 0;
  while (true) {
    let q = sb()
      .from("deals")
      .select(MEMBER_DEAL_COLS)
      .gte("dates", today)
      .or("is_hot.is.null,is_hot.eq.true");
    q =
      mode === "fresh"
        ? q.or(`published_at.gte.${cutoffIso},and(published_at.is.null,created_at.gte.${cutoffIso})`)
        : q.lte("created_at", cutoffIso);
    const { data, error } = await q.order("created_at", { ascending: false }).order("id").range(offset, offset + 999);
    if (error) throw new Error(`Supabase getMemberDealRows: ${error.message}`);
    if (!data?.length) break;
    all.push(...(data as unknown as Tables["deals"][]));
    if (data.length < 1000) break;
    offset += 1000;
  }
  return all;
}

const DIGEST_DEAL_COLS = "id,origin,destination,price,normal_price,discount_pct,dates,airline,booking_url,is_error_fare,is_hot,valid_until,published_at,email,created_at";

// Deals crees depuis `sinceMs` (epoch ms), cote SQL, pagines. Remplace
// getAll("deals", ...) dans les digests (table entiere telechargee a chaque envoi).
export async function getDealsCreatedSince(sinceMs: number): Promise<Tables["deals"][]> {
  const since = new Date(sinceMs).toISOString();
  const all: Tables["deals"][] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await sb()
      .from("deals")
      .select(DIGEST_DEAL_COLS)
      .gte("created_at", since)
      .range(offset, offset + 999);
    if (error) throw new Error(`Supabase getDealsCreatedSince: ${error.message}`);
    if (!data?.length) break;
    all.push(...(data as unknown as Tables["deals"][]));
    if (data.length < 1000) break;
    offset += 1000;
  }
  return all;
}

export async function getDealsByIds(ids: string[]): Promise<Tables["deals"][]> {
  if (ids.length === 0) return [];
  const { data, error } = await sb().from("deals").select(DIGEST_DEAL_COLS).in("id", ids);
  if (error) throw new Error(`Supabase getDealsByIds: ${error.message}`);
  return (data ?? []) as unknown as Tables["deals"][];
}

// Nombre d'executions d'un agent (table agent_runs), avec filtres optionnels.
// Sert aux crons planifies a ne jamais executer deux fois le meme creneau.
export async function countAgentRuns(
  agentName: string,
  opts: { status?: string; since?: string; outputRef?: string } = {}
): Promise<number> {
  let q = sb().from("agent_runs").select("id", { count: "exact", head: true }).eq("agent_name", agentName);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.since) q = q.gte("created_at", opts.since);
  if (opts.outputRef) q = q.eq("output_ref", opts.outputRef);
  const { count, error } = await q;
  if (error) throw new Error(`Supabase countAgentRuns: ${error.message}`);
  return count ?? 0;
}

// Recherche d'un deal par son lien de reservation, cote SQL. Remplace
// findOne("deals", ...) qui telechargeait TOUTE la table deals (17 000 lignes,
// ~4,5 Mo) a chaque deal ingere par le scanner (~130 par jour) : cause
// principale de l'egress Supabase au-dela des 5 Go (diagnostic 2026-11-15).
export async function findDealByBookingUrl(bookingUrl: string): Promise<Tables["deals"] | null> {
  const { data, error } = await sb()
    .from("deals")
    .select("*")
    .eq("booking_url", bookingUrl)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Supabase findDealByBookingUrl: ${error.message}`);
  return (data as unknown as Tables["deals"]) ?? null;
}

export async function getById<T extends TableName>(
  table: T,
  id: string,
  selectCols = "*"
): Promise<Tables[T] | null> {
  const { data, error } = await sb()
    .from(table)
    .select(selectCols)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Supabase getById(${table}): ${error.message}`);
  return (data as unknown as Tables[T]) ?? null;
}

export async function findSubscriberByUnsubscribeToken(token: string): Promise<Tables["subscribers"] | null> {
  const { data, error } = await sb()
    .from("subscribers")
    .select("id")
    .eq("unsubscribe_token", token)
    .maybeSingle();
  if (error) throw new Error(`Supabase findSubscriberByUnsubscribeToken: ${error.message}`);
  return (data as unknown as Tables["subscribers"]) ?? null;
}

export async function getDealsForRoute(
  originIata: string,
  destinationCity: string
): Promise<Tables["deals"][]> {
  const { data, error } = await sb()
    .from("deals")
    .select("id,origin,destination,price,normal_price,discount_pct,dates,airline,booking_url,is_error_fare,is_hot,valid_until,published_at,created_at")
    .ilike("origin", `%(${originIata})%`)
    .ilike("destination", `${destinationCity}%`);
  if (error) throw new Error(`Supabase getDealsForRoute: ${error.message}`);
  return (data ?? []) as unknown as Tables["deals"][];
}

// Tous les deals d'une destination (tous aéroports de départ) en UNE requête :
// la fiche filtre ensuite par aéroport côté code (évite une requête par départ).
export async function getDealsForDestination(destinationCity: string): Promise<Tables["deals"][]> {
  const { data, error } = await sb()
    .from("deals")
    .select("id,origin,destination,price,normal_price,discount_pct,dates,airline,booking_url,is_error_fare,is_hot,valid_until,published_at,created_at")
    .ilike("destination", `${destinationCity}%`);
  if (error) throw new Error(`Supabase getDealsForDestination: ${error.message}`);
  return (data ?? []) as unknown as Tables["deals"][];
}

// findOne garde un prédicat JS : on récupère puis on filtre côté code.
// Simple et fidèle à l'ancien comportement (volumes faibles au démarrage).
export async function findOne<T extends TableName>(
  table: T,
  predicate: (row: Tables[T]) => boolean
): Promise<Tables[T] | null> {
  const rows = await getAll(table);
  return rows.find(predicate) ?? null;
}

export async function insert<T extends TableName>(
  table: T,
  data: Omit<Tables[T], "id" | "created_at"> & Partial<Pick<Tables[T], "id">>
): Promise<Tables[T]> {
  const row = {
    id: randomUUID(),
    created_at: new Date().toISOString(),
    ...data,
  } as Tables[T];

  const { data: inserted, error } = await sb()
    .from(table)
    .insert(row as never)
    .select()
    .single();
  if (error) throw new Error(`Supabase insert(${table}): ${error.message}`);
  return inserted as Tables[T];
}

// Insertion en masse (1 requête par lot de 500). Pour les écritures volumineuses
// (ex. enregistrer tous les envois d'un digest) sans multiplier les requêtes.
export async function insertMany<T extends TableName>(
  table: T,
  rows: (Omit<Tables[T], "id" | "created_at"> & Partial<Pick<Tables[T], "id">>)[]
): Promise<void> {
  if (rows.length === 0) return;
  const now = new Date().toISOString();
  const prepared = rows.map((r) => ({
    id: randomUUID(),
    created_at: now,
    ...r,
  })) as Tables[T][];
  for (let i = 0; i < prepared.length; i += 500) {
    const { error } = await sb()
      .from(table)
      .insert(prepared.slice(i, i + 500) as never);
    if (error) throw new Error(`Supabase insertMany(${table}): ${error.message}`);
  }
}

// Upsert en masse : insère ou met à jour selon `id`. Contrairement à
// insertMany (id aléatoire généré ici), l'appelant fournit un id déterministe
// - indispensable pour les tables ré-ingérées périodiquement où l'on veut
// mettre à jour la même ligne plutôt que la dupliquer (ex. données GSC : les
// derniers jours sont révisés par Google à chaque run).
export async function upsertMany<T extends TableName>(
  table: T,
  rows: Tables[T][]
): Promise<void> {
  if (rows.length === 0) return;
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb()
      .from(table)
      .upsert(rows.slice(i, i + 500) as never, { onConflict: "id" });
    if (error) throw new Error(`Supabase upsertMany(${table}): ${error.message}`);
  }
}

export async function update<T extends TableName>(
  table: T,
  id: string,
  patch: Partial<Tables[T]>
): Promise<Tables[T] | null> {
  const { data, error } = await sb()
    .from(table)
    .update(patch as never)
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase update(${table}): ${error.message}`);
  return (data as Tables[T]) ?? null;
}

export async function getRouteSlugTimestamps(): Promise<{ slug: string; updated_at: string }[]> {
  const { data, error } = await sb().from("routes").select("slug, updated_at");
  if (error) throw new Error(`Supabase getRouteSlugTimestamps: ${error.message}`);
  return (data ?? []) as { slug: string; updated_at: string }[];
}

export async function remove<T extends TableName>(
  table: T,
  id: string
): Promise<boolean> {
  const { error, count } = await sb()
    .from(table)
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw new Error(`Supabase remove(${table}): ${error.message}`);
  return (count ?? 0) > 0;
}
