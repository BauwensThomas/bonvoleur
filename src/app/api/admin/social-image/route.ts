import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { findOne } from "@/lib/db";
import { buildSocialImage } from "@/lib/rehost";
import { overlayTextFor } from "@/lib/social";

// Aperçu de l'image Instagram / Facebook d'un article (photo carrée + texte
// d'accroche), SANS rien publier ni enregistrer. ?slug=... et, au choix,
// &text=... pour tester un autre texte, &format=story pour la version verticale.
export const maxDuration = 60;

export async function GET(req: Request) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") ?? "";
  const post = slug ? await findOne("posts", (p) => p.slug === slug) : null;
  if (!post?.cover_image) return NextResponse.json({ error: "Article ou photo introuvable." }, { status: 404 });
  const text = (url.searchParams.get("text") ?? "").trim() || (await overlayTextFor(post));
  const format = url.searchParams.get("format") === "story" ? "story" : "feed";
  const jpeg = await buildSocialImage(post.cover_image, text, format);
  if (!jpeg) return NextResponse.json({ error: "Image impossible." }, { status: 500 });
  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Overlay-Text": encodeURIComponent(text) },
  });
}
