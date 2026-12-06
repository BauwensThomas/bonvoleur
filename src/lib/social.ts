// Agent social-clipper : à la publication d'un article, génère une légende
// réseaux sociaux (Claude) et envoie un WEBHOOK à Make. Make publie l'image +
// la légende sur Instagram/Facebook, et poste le LIEN de l'article en commentaire
// (Instagram ne rend pas les liens cliquables dans la légende). ManyChat gère
// ensuite les réponses/DM via le mot-clé (ex. "DEAL").
import Anthropic from "@anthropic-ai/sdk";
import { getAll, insert } from "./db";
import { site } from "./site";
import { socialSquareImage } from "./rehost";
import { CHEAP_MODEL, noThinking } from "./models";
import { recordUsage, resetUsage, usageSummary } from "./ai-usage";
import type { Post, AgentTrigger } from "./types";

// Mot-clé à commenter pour déclencher l'envoi du lien en DM via ManyChat.
const KEYWORD = "DEAL";

// Image de repli si l'article n'a pas de cover_image (Make a besoin d'une image pour IG).
const FALLBACK_IMAGE =
  "https://hdzzfhjnjcblcejcpnkw.supabase.co/storage/v1/object/public/photos/brand/hero-email.png";

export interface SocialPayload {
  title: string;
  url: string; // lien de l'article (à mettre en commentaire)
  image_url: string | null; // image carrée à publier (avec texte d'accroche)
  caption: string; // légende IG/FB (sans lien, avec hashtags + CTA)
  comment: string; // 1er commentaire à poster (contient le lien)
  keyword: string; // mot-clé ManyChat
}

// Texte court affiche sur l'image (comme les textes que l'on ajoute a la main
// sur une story) : "Noël au soleil", "Zagreb pendant l'Avent"... 2 a 6 mots.
export async function overlayTextFor(post: Post): Promise<string> {
  const fallback = (post.title.split(/\s[:|]\s|:/)[0] ?? post.title).trim().slice(0, 44);
  if (!process.env.ANTHROPIC_API_KEY) return fallback;
  try {
    const client = new Anthropic();
    const res = await client.messages.create({
      model: CHEAP_MODEL,
      max_tokens: 60,
      thinking: noThinking(CHEAP_MODEL),
      messages: [
        {
          role: "user",
          content: `Titre d'un article de blog de vols pas chers : "${post.title}".\nÉcris le TEXTE COURT à afficher en gros sur l'image Instagram de cet article : 2 à 6 mots, en français avec TOUS les accents, qui donne envie et dit de quoi on parle (exemples : Noël au soleil ; Zagreb pendant l'Avent ; Marchés de Noël : Strasbourg et Colmar). Pas de prix, pas de chiffre d'euros, pas de tiret long, pas d'émoji, pas de guillemets, pas de point final. Réponds UNIQUEMENT par ce texte.`,
        },
      ],
    });
    recordUsage(CHEAP_MODEL, res.usage);
    const block = res.content.find((b) => b.type === "text");
    const t = block && block.type === "text" ? block.text.trim().replace(/^["'«\s]+|["'»\s.]+$/g, "") : "";
    if (t.length >= 3 && t.length <= 46 && !/[—–€\n]/.test(t)) return t;
  } catch {
    /* repli ci-dessous */
  }
  return fallback;
}

async function generateCaption(
  post: Post,
  url: string
): Promise<{ caption: string; comment: string }> {
  const fallback = {
    caption: `${post.title}\n\n${post.excerpt ?? ""}\n\nLe lien est dans notre bio pour lire l'article complet. Suis-nous pour les bons plans de vols depuis la Belgique et la France, et partage a un ami qui voyage.\n\n#volspascher #bonsplans #voyage #belgique #france #vol #voyagepascher`,
    comment: `Lien en bio pour lire l'article complet ! (ou directement : ${url})`,
  };
  if (!process.env.ANTHROPIC_API_KEY) return fallback;
  try {
    const client = new Anthropic();
    const res = await client.messages.create({
      model: CHEAP_MODEL,
      max_tokens: 800,
      thinking: noThinking(CHEAP_MODEL),
      messages: [
        {
          role: "user",
          content: `Tu es le createur de contenu reseaux sociaux de ${site.name} (newsletter de vols pas chers Belgique/France). Ton complice, malin, direct, joueur. INTERDIT : tiret long (em dash), emoji. Phrases courtes.

ACCENTS OBLIGATOIRES - regle absolue, aucune exception : ecris toujours ete, depart, pepites, apres, aout, reve, a (quand "a"), voila, deja, reel, decouvrir, different, reduction, opportunite AVEC leurs accents : été, départ, pépites, après, août, rêve, à, voilà, déjà, réel, découvrir, différent, réduction, opportunité. Relis chaque mot : si un mot francais contient normalement un accent, ecris-le avec.

A partir de cet article de blog, ecris UNE publication Instagram/Facebook (la meme legende pour les deux) qui le met en avant et fait grossir la communaute.

Titre : ${post.title}
Resume : ${post.excerpt ?? ""}

Contraintes :
- N'inclus AUCUN lien dans la legende et PAS de "commente tel mot" (aucune automation). Invite simplement a aller voir "le lien en bio" (l'adresse du blog y est mise).
- Appel a action clair : suivre, commenter, partager.
- Termine par 6 a 8 hashtags pertinents BE/FR (voyage, vols pas chers, bons plans...).
- N'invente aucun prix ni chiffre : reste sur le sujet de l'article.

Reponds STRICTEMENT en JSON, sans texte autour :
{"caption": "la legende complete (hashtags a la fin, et un appel a voir le lien en bio)", "comment": "un court commentaire qui renvoie au lien en bio, en finissant par l'URL : ${url}"}`,
        },
      ],
    });
    recordUsage(CHEAP_MODEL, res.usage);
    const block = res.content.find((b) => b.type === "text");
    if (block && block.type === "text") {
      const i = block.text.indexOf("{");
      const j = block.text.lastIndexOf("}");
      if (i !== -1 && j !== -1) {
        const parsed = JSON.parse(block.text.slice(i, j + 1));
        if (parsed.caption) {
          return {
            caption: String(parsed.caption),
            comment: String(parsed.comment || fallback.comment),
          };
        }
      }
    }
  } catch (e) {
    console.error("[social] generation legende echouee:", e);
  }
  return fallback;
}

// Envoie le webhook Make pour un article. No-op si MAKE_WEBHOOK_URL absent.
// Ne lève jamais (ne doit pas casser la publication de l'article).
export async function notifySocial(
  post: Post,
  trigger: AgentTrigger = "auto"
): Promise<void> {
  const hook = process.env.MAKE_WEBHOOK_URL;
  if (!hook) return;
  if (!post.cover_image) {
    console.warn(`[social] pas d'image pour "${post.title}", utilisation image de repli`);
  }
  const startedAt = new Date().toISOString();
  resetUsage();
  let ok = false;
  let detail = "";
  try {
    const url = `${site.canonicalBase}/blog/${post.slug}`;
    const { caption, comment } = await generateCaption(post, url);
    // Meme texte d'accroche pour l'image de publication et celle de la story.
    const hookText = await overlayTextFor(post);
    const photo = post.cover_image ?? FALLBACK_IMAGE;
    const payload: SocialPayload = {
      title: post.title,
      url,
      // Carre 1080x1080 : Instagram refuse les ratios hors 4:5 a 1,91:1.
      image_url: (await socialSquareImage(photo, post.slug, hookText)) ?? post.cover_image ?? FALLBACK_IMAGE,
      caption,
      comment,
      keyword: KEYWORD,
    };
    const res = await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    ok = res.ok;
    if (!ok) detail = `webhook Make ${res.status}: ${await res.text()}`;
  } catch (e) {
    detail = e instanceof Error ? e.message : String(e);
    console.error("[social] envoi webhook Make echoue:", e);
  }
  // Journalise le run (visible dans l'historique des agents).
  try {
    await insert("agent_runs", {
      agent_name: "social-clipper",
      started_at: startedAt,
      finished_at: new Date().toISOString(),
      status: ok ? "success" : "error",
      trigger,
      summary: ok
        ? `Post envoyé à Make (IG + FB) : "${post.title}". ${usageSummary()}`
        : `Échec de l'envoi à Make : ${detail || "inconnu"}.`,
      output_ref: post.id,
      error: ok ? null : detail || null,
    });
  } catch (e) {
    console.error("[social] log du run échoué:", e);
  }
}

// Envoie le webhook pour un article : `slug` précis si fourni (utile pour
// (re)poster un article donné, ex. backfill du plus vieux au plus récent),
// sinon le DERNIER article publié. Utilisé par le cron/endpoint et le bouton admin.
export async function runSocialClipper(
  slug?: string,
  trigger: AgentTrigger = "manuel"
): Promise<{
  ok: boolean;
  post?: string;
  reason?: string;
}> {
  if (!process.env.MAKE_WEBHOOK_URL) {
    return { ok: false, reason: "MAKE_WEBHOOK_URL non configuré" };
  }
  const published = (await getAll("posts")).filter(
    (p) => p.status === "published"
  );
  const target = slug
    ? published.find((p) => p.slug === slug)
    : published.sort((a, b) =>
        (b.published_at ?? b.created_at).localeCompare(
          a.published_at ?? a.created_at
        )
      )[0];
  if (!target) {
    return {
      ok: false,
      reason: slug ? `article introuvable : ${slug}` : "aucun article publié",
    };
  }
  await notifySocial(target, trigger);
  return { ok: true, post: target.title };
}
