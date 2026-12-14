// Liens d'affiliation Travelpayouts SANS script : on remplace l'adresse du
// partenaire par le lien de redirection officiel tp.media au moment de
// l'affichage. Remplace le script "Travelpayouts Drive", retiré le 2026-12-14
// (il contenait un popunder, signalé par Google comme expérience abusive).
// Identifiants publics (visibles dans chaque lien) ; les numéros de programme
// viennent de l'API Travelpayouts (links/v1/create). Seuls les programmes
// auxquels le compte est abonné sont listés : pour les autres (Booking,
// GetYourGuide, Viator...), l'adresse reste telle quelle.
const MARKER = "737024";
const TRS = "544548";

const PROGRAMS: Record<string, { p: number; campaign: number }> = {
  "kiwitaxi.com": { p: 647, campaign: 1 },
  "welcomepickups.com": { p: 8919, campaign: 627 },
  "airhelp.com": { p: 9139, campaign: 120 },
  "airalo.com": { p: 8310, campaign: 541 },
  "yesim.app": { p: 5998, campaign: 224 },
  "kiwi.com": { p: 4136, campaign: 111 },
  "aviasales.com": { p: 4114, campaign: 100 },
};

// Renvoie le lien d'affiliation, ou l'adresse inchangée (partenaire sans
// programme, lien déjà affilié en tp.st / tp.media, adresse invalide).
export function affiliateUrl(url: string): string {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return url;
    host = u.hostname.replace(/^www\./, "").toLowerCase();
    // Lien déjà marqué (ex. Aviasales généré par le scanner) : on n'y touche pas.
    if (u.searchParams.has("marker")) return url;
  } catch {
    return url;
  }
  const program = PROGRAMS[host];
  if (!program) return url;
  return `https://tp.media/r?campaign_id=${program.campaign}&marker=${MARKER}&p=${program.p}&trs=${TRS}&u=${encodeURIComponent(url)}`;
}

// Même conversion pour les liens Markdown d'un texte (conseils envoyés à l'app).
export function affiliateMarkdown(text: string): string {
  return text.replace(/\]\((https?:\/\/[^)\s]+)\)/g, (_m, url: string) => `](${affiliateUrl(url)})`);
}
