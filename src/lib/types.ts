// Schéma de données aligné sur la cible Supabase (voir context.md).
// En local, chaque "table" est un fichier JSON dans /data.
// Au passage en Supabase (Phase 1), seules les implémentations de lib/db.ts changent.

export type Tier = "free" | "premium";
// Fréquence d'email choisie par l'abonné. "none" = ne reçoit aucun email
// (consulte seulement le dashboard). Defaut selon le tier (premium=daily, free=weekly).
export type EmailFrequency = "daily" | "weekly" | "none";
export type PostStatus = "draft" | "published";
export type AgentRunStatus = "success" | "error" | "draft" | "skip";
export type AgentTrigger = "cron" | "manuel" | "auto";
export type ReferralStatus = "pending" | "confirmed";
export type ReviewStatus = "pending" | "approved" | "rejected";

export interface Subscriber {
  id: string;
  email: string;
  tier: Tier;
  home_airports: string[]; // aéroports de départ choisis (codes IATA)
  email_frequency?: EmailFrequency; // préférence d'email (defaut selon le tier)
  newsletter?: boolean; // newsletter blog hebdo (vendredi). Défaut: activée.
  stripe_customer_id?: string | null; // lien vers le client Stripe (premium)
  premium_until?: string | null; // fin de la période payée en cours (ISO)
  premium_cancel_at_period_end?: boolean | null; // résilié -> ne se renouvelle pas
  premium_interval?: string | null; // "month" | "year" (cadence de facturation)
  push_tokens?: string[]; // jetons Expo Push enregistrés (app mobile, plusieurs appareils possibles)
  push_enabled?: boolean; // préférence notifications push (defaut: true)
  unsubscribe_token: string; // jeton secret pour la désinscription en 1 clic
  consent_at: string | null;
  unsubscribed_at: string | null;
  referrer_id: string | null;
  created_at: string;
}

export interface DealEmail {
  subject: string;
  body: string;
  generated_at: string;
}

export interface Deal {
  id: string;
  origin: string;
  destination: string;
  price: number;
  normal_price: number | null;
  discount_pct: number | null;
  dates: string;
  airline: string | null;
  booking_url: string;
  is_error_fare: boolean;
  is_hot: boolean; // vrai bon plan (sous le seuil) vs simple "meilleur prix dispo"
  valid_until: string | null;
  published_at: string | null;
  email: DealEmail | null;
  created_at: string;
}

export interface Route {
  id: string;
  slug: string;
  origin_iata: string;
  origin_city: string;
  destination_iata: string;
  destination_city: string;
  intro: string | null;
  airlines: string[];
  duration: string | null;
  best_period: string | null;
  tips: string[];
  image_url: string | null;
  image_credit: string | null;
  region: string | null;
  photos: { url: string; credit: string }[] | null;
  status: string;
  created_at: string;
  updated_at: string | null;
}

export interface Airport {
  id: string;
  iata: string;
  name: string;
  city: string;
  country: "BE" | "FR";
  active: boolean;
  created_at: string;
}

export interface Referral {
  id: string;
  referrer_id: string;
  referred_id: string;
  status: ReferralStatus;
  reward_granted_at: string | null;
  created_at: string;
}

export interface Send {
  id: string;
  deal_id: string;
  subscriber_id: string;
  sent_at: string | null;
  opened_at: string | null;
  created_at: string;
}

// Anti-doublon dedie au push (separe de `sends`, qui ne sert qu'a l'email) -
// voir src/lib/push-send.ts. Cadence decouplee de l'email (a chaque scan).
export interface PushSend {
  id: string;
  deal_id: string;
  subscriber_id: string;
  sent_at: string;
  created_at: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  faq: FaqItem[];
  cover_image: string | null;
  cover_image_credit: string | null;
  meta_title: string | null;
  meta_description: string | null;
  status: PostStatus;
  author: string;
  published_at: string | null;
  updated_at: string;
  created_at: string;
}

export interface Admin {
  id: string;
  email: string;
  role: string;
  created_at: string;
}

export interface Partner {
  id: string;
  name: string;
  logo: string | null;
  url: string;
  affiliate_url: string;
  category: string;
  description: string;
  is_active: boolean;
  position: number;
  updated_at: string;
  created_at: string;
}

export interface Review {
  id: string;
  subscriber_id: string;
  rating: number; // 1 a 5
  name: string;
  comment: string | null;
  status: ReviewStatus;
  created_at: string;
}

export interface AgentRun {
  id: string;
  agent_name: string;
  started_at: string;
  finished_at: string | null;
  status: AgentRunStatus;
  trigger: AgentTrigger;
  summary: string;
  output_ref: string | null;
  error: string | null;
  created_at: string;
}

// Historique des données Google Search Console, une ligne par (site, date,
// page, query) - id déterministe (hash des 4) pour permettre l'upsert : les
// derniers jours sont révisés par Google à chaque run, on met à jour la même
// ligne plutôt que d'en créer une nouvelle. `site` anticipe le partage de
// cette table avec d'autres projets (un seul compte de service Google, voir
// SEO-AUTOMATION.md).
export interface SeoGscDaily {
  id: string;
  site: string;
  date: string; // YYYY-MM-DD
  page: string;
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  fetched_at: string;
}

// Statut d'indexation Google d'une page (API URL Inspection). "PASS" = bien
// indexée. Tout le reste (NEUTRAL/FAIL) mérite d'être regardé - voir
// SEO-AUTOMATION.md. `id` déterministe (hash de `page`) pour l'upsert.
export interface SeoIndexation {
  id: string;
  page: string;
  verdict: string;
  coverage_state: string | null;
  checked_at: string;
}

export type SeoSuggestionType = "title" | "meta_description" | "internal_links" | "content";
export type SeoSuggestionStatus = "pending" | "approved" | "rejected";

// Proposition de correction générée par l'agent seo-suggester à partir d'une
// opportunité détectée (seo-opportunities.ts). Jamais appliquée directement -
// seul le passage à `approved` (validation humaine sur /admin/seo-suggestions)
// déclenche l'application réelle (étape encore à construire).
export interface SeoSuggestion {
  id: string;
  page: string;
  suggestion_type: SeoSuggestionType;
  current_value: string | null;
  proposed_value: string;
  reason: string | null;
  status: SeoSuggestionStatus;
  detected_at: string;
  created_at: string;
  // Renseigné uniquement si le changement a réellement été écrit sur le site
  // (voir seo-apply.ts) - "approved" seul ne garantit pas que c'était possible
  // automatiquement pour ce type de page/suggestion.
  applied_at: string | null;
  apply_note: string | null;
}

// Fait verifie sur une destination (trajet aeroport -> centre-ville), une
// ligne par destination. Voir scripts/sql/add-destination-facts.sql.
export interface DestinationFact {
  id: string; // colonne generee = slug (le code generique de db.ts attend un `id`)
  slug: string;
  city: string;
  airport_name: string | null;
  transfer_mode: string | null;
  transfer_min: number | null;
  transfer_max: number | null;
  transfer_to: string | null;
  transfer_summary: string | null;
  source_url: string | null;
  verified_at: string;
  created_at: string;
}

// Climat habituel d'une destination (moyennes mensuelles sur 10 ans, NASA POWER).
// Voir scripts/sql/add-destination-climate.sql.
export interface ClimateMonth {
  tmax: number; // °C, moyenne des maximales
  tmin: number; // °C, moyenne des minimales
  rain_days: number; // jours avec au moins 1 mm
  rain_mm: number; // cumul mensuel moyen
  cloud_pct: number; // couverture nuageuse moyenne
}
export interface DestinationClimate {
  id: string; // colonne generee = slug
  slug: string;
  city: string;
  iata: string | null;
  latitude: number;
  longitude: number;
  months: ClimateMonth[]; // 12 entrees, janvier = 0
  period: string;
  source: string | null; // "NOAA" (station mesuree) ou "NASA" (grille)
  computed_at: string;
  created_at: string;
}

export type ArticleIdeaStatus = "pending" | "processing" | "done" | "skipped" | "error";

// Idee d'article saisie a la main (/admin/article-ideas), traitee en priorite
// par le content-publisher.
export interface ArticleIdea {
  id: string;
  instructions: string;
  source_urls: string[];
  link_url: string | null;
  link_label: string | null;
  photo_url: string | null;
  photo_credit: string | null;
  review_first: boolean;
  status: ArticleIdeaStatus;
  post_id: string | null;
  post_slug: string | null;
  note: string | null;
  created_at: string;
}

// Map nom de table -> type de ligne
export interface Tables {
  subscribers: Subscriber;
  deals: Deal;
  routes: Route;
  airports: Airport;
  referrals: Referral;
  sends: Send;
  push_sends: PushSend;
  posts: Post;
  admins: Admin;
  partners: Partner;
  agent_runs: AgentRun;
  reviews: Review;
  seo_gsc_daily: SeoGscDaily;
  seo_suggestions: SeoSuggestion;
  seo_indexation: SeoIndexation;
  article_ideas: ArticleIdea;
  destination_facts: DestinationFact;
  destination_climate: DestinationClimate;
}

export type TableName = keyof Tables;
