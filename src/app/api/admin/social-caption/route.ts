import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { findOne } from "@/lib/db";
import { generateCaption, captionProblems } from "@/lib/social";
import { resetUsage, usageSummary } from "@/lib/ai-usage";
import { site } from "@/lib/site";

// Aperçu de la légende Instagram / Facebook d'un article, SANS rien publier.
// ?slug=... : génère la légende comme le fait l'envoi réel (modèle, contrôles).
export const maxDuration = 60;

export async function GET(req: Request) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  const post = slug ? await findOne("posts", (p) => p.slug === slug) : null;
  if (!post) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  resetUsage();
  const { caption, comment } = await generateCaption(post, `${site.canonicalBase}/blog/${post.slug}`);
  return NextResponse.json({ caption, comment, problems: captionProblems(caption), cost: usageSummary() });
}
