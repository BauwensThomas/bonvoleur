// Calque de texte pose sur les images Instagram / Facebook : un degrade sombre
// en bas de l'image et un titre court en gros ("Noël au soleil", "Zagreb pendant
// l'Avent"...), avec la marque. Rendu par next/og (meme moteur que
// opengraph-image.tsx), en PNG transparent, ensuite superpose a la photo par
// sharp (rehost.ts). Les accents sont geres par la police integree.
//  - "feed"  : carre 1080x1080 (publication) ;
//  - "story" : vertical 1080x1920 (story), texte plus haut pour rester hors des
//    zones masquees par l'interface d'Instagram (haut et bas de l'ecran).
import { ImageResponse } from "next/og";

export type SocialFormat = "feed" | "story";

export const SOCIAL_SIZES: Record<SocialFormat, { width: number; height: number }> = {
  feed: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
};

export async function renderOverlayPng(text: string, format: SocialFormat = "feed"): Promise<Buffer> {
  const len = text.length;
  const isStory = format === "story";
  const base = len <= 16 ? 124 : len <= 26 ? 104 : len <= 38 ? 88 : 76;
  const fontSize = isStory ? base + 8 : base;
  const size = SOCIAL_SIZES[format];
  const res = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: isStory ? "0 70px 420px 70px" : "0 70px 76px 70px",
          background: isStory
            ? "linear-gradient(to top, rgba(3,18,38,0.92) 0%, rgba(3,18,38,0.8) 30%, rgba(3,18,38,0.35) 52%, rgba(3,18,38,0) 68%)"
            : "linear-gradient(to top, rgba(3,18,38,0.92) 0%, rgba(3,18,38,0.78) 28%, rgba(3,18,38,0.35) 52%, rgba(3,18,38,0) 70%)",
          fontFamily: "sans-serif",
        }}
      >
        {isStory && (
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              fontSize: 34,
              fontWeight: 700,
              color: "#ffffff",
              border: "3px solid #fde68a",
              padding: "8px 22px",
              borderRadius: 999,
              marginBottom: 30,
            }}
          >
            Nouvel article
          </div>
        )}
        <div
          style={{
            display: "flex",
            fontSize,
            fontWeight: 800,
            color: "#ffffff",
            lineHeight: 1.04,
            letterSpacing: -2,
            textShadow: "0 4px 24px rgba(0,0,0,0.55)",
          }}
        >
          {text}
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 30 }}>
          <div
            style={{
              display: "flex",
              fontSize: 36,
              fontWeight: 700,
              color: "#0b2545",
              background: "#fde68a",
              padding: "10px 24px",
              borderRadius: 12,
            }}
          >
            BonVoleur.com
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
  return Buffer.from(await res.arrayBuffer());
}
