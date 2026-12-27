// Ré-héberge une image distante (Unsplash...) dans Supabase Storage (bucket
// public "photos"), en version allégée, et renvoie l'URL publique. En cas
// d'échec, renvoie l'URL d'origine (jamais de casse).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _sb: SupabaseClient | null = null;
let _bucketReady = false;

function sb(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!_sb) _sb = createClient(url, key, { auth: { persistSession: false } });
  return _sb;
}

async function ensureBucket(client: SupabaseClient) {
  if (_bucketReady) return;
  try {
    await client.storage.createBucket("photos", { public: true });
  } catch {
    /* existe déjà */
  }
  _bucketReady = true;
}

function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function rehostImage(
  sourceUrl: string | null,
  prefix: string,
  name: string
): Promise<string | null> {
  if (!sourceUrl) return sourceUrl;
  if (sourceUrl.includes("/storage/v1/object/public/photos/")) return sourceUrl;
  const client = sb();
  if (!client) return sourceUrl;

  const base = sourceUrl.split("?")[0];
  const fetchUrl = /(images|plus)\.unsplash\.com/.test(sourceUrl)
    ? `${base}?auto=format&fit=max&w=1200&q=68&fm=jpg`
    : sourceUrl;

  try {
    const r = await fetch(fetchUrl, { headers: { "User-Agent": "Mozilla/5.0 BonVoleur" } });
    if (!r.ok) {
      console.warn("[rehost-diag] fetch source echoue, status:", r.status);
      return sourceUrl;
    }
    const raw = Buffer.from(await r.arrayBuffer());
    if (raw.byteLength === 0) {
      console.warn("[rehost-diag] source vide (0 octet)");
      return sourceUrl;
    }

    const sharp = (await import("sharp")).default;
    let jpeg = await sharp(raw).resize({ width: 900, withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    if (jpeg.byteLength > 150 * 1024) {
      jpeg = await sharp(raw).resize({ width: 700, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    }

    // Garde-fou : vérifie que sharp a bien produit du JPEG (magic bytes FFD8).
    if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
      console.warn("[rehost-diag] sortie sharp pas un JPEG valide, magic bytes:", jpeg[0], jpeg[1]);
      return sourceUrl;
    }

    await ensureBucket(client);
    const path = `${prefix}/${slugify(name)}.jpg`;
    // Buffer Node passe en Blob explicite avant l'upload : bug connu de
    // corruption binaire du client Supabase Storage en environnement
    // serverless (Vercel) quand un Buffer brut est passe directement -
    // https://github.com/supabase/supabase/issues/7252 et rapports
    // similaires. Correspond exactement au symptome observe en prod ici
    // (relecture plus grosse que l'original, cf. garde-fou plus bas,
    // deja present depuis un episode anterieur du meme bug jamais corrige
    // a la racine).
    const { error } = await client.storage
      .from("photos")
      .upload(path, new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), {
        contentType: "image/jpeg",
        upsert: true,
        cacheControl: "31536000",
      });
    if (error) {
      console.warn("[rehost-diag] upload Supabase echoue:", error.message);
      return sourceUrl;
    }

    // Garde-fou : relit le fichier tel que stocké et le compare octet à octet
    // au JPEG produit par sharp. Un upload peut arriver corrompu (observé en
    // prod : buffer binaire mangé en UTF-8 quelque part dans la chaîne) sans
    // que l'API Supabase ne renvoie d'erreur - mieux vaut détecter et retomber
    // sur l'URL source qu'un article publié avec une image cassée.
    const { data: stored, error: readBackError } = await client.storage.from("photos").download(path);
    if (readBackError || !stored) {
      console.warn("[rehost-diag] relecture post-upload echouee:", readBackError?.message);
      return sourceUrl;
    }
    const storedBuf = Buffer.from(await stored.arrayBuffer());
    if (!storedBuf.equals(jpeg)) {
      console.warn(
        "[rehost-diag] fichier stocke different du JPEG produit - tailles:",
        storedBuf.byteLength,
        "vs",
        jpeg.byteLength
      );
      await client.storage.from("photos").remove([path]).catch(() => {});
      return sourceUrl;
    }

    const publicUrl = client.storage.from("photos").getPublicUrl(path).data.publicUrl;
    return `${publicUrl}?v=${Date.now()}`;
  } catch (e) {
    console.warn("[rehost-diag] exception:", e instanceof Error ? e.message : String(e));
    return sourceUrl;
  }
}

// Version CARREE (1080x1080, recadree au centre) d'une image pour les reseaux
// sociaux. Instagram refuse toute image dont le ratio sort de 4:5 a 1,91:1
// ("The aspect ratio is not supported", erreur 36003) : les photos Unsplash
// en panoramique ou tres allongees faisaient echouer le scenario Make. Le
// carre est toujours accepte par Instagram et Facebook. Renvoie null en cas
// d'echec (l'appelant retombe alors sur l'image d'origine).
// Construit l'image JPEG 1080x1080 : photo recadree + (optionnel) texte d'accroche.
export async function buildSocialImage(
  sourceUrl: string,
  overlayText?: string | null,
  format: "feed" | "story" = "feed"
): Promise<Buffer | null> {
  const W = 1080;
  const H = format === "story" ? 1920 : 1080;
  const r = await fetch(sourceUrl.split("?v=")[0], { headers: { "User-Agent": "Mozilla/5.0 BonVoleur" } });
  if (!r.ok) return null;
  const raw = Buffer.from(await r.arrayBuffer());
  if (raw.byteLength === 0) return null;
  const sharp = (await import("sharp")).default;
  if (format === "story") {
    // Story verticale : la photo (900 px de large) ne supporte pas d'etre
    // agrandie a 1920 px de haut sans devenir floue. Mise en page classique : la
    // photo nette au centre, sur un fond flou et assombri de la meme photo.
    const bg = await sharp(raw)
      .resize({ width: W, height: H, fit: "cover", position: "centre" })
      .blur(38)
      .modulate({ brightness: 0.55 })
      .jpeg({ quality: 85 })
      .toBuffer();
    const fg = await sharp(raw).resize({ width: W }).jpeg({ quality: 92 }).toBuffer();
    const fgH = (await sharp(fg).metadata()).height ?? 720;
    const layers: import("sharp").OverlayOptions[] = [{ input: fg, top: Math.max(220, Math.round((H - fgH) / 2) - 240), left: 0 }];
    if (overlayText) {
      try {
        const { renderOverlayPng } = await import("./social-overlay");
        layers.push({ input: await renderOverlayPng(overlayText, "story"), top: 0, left: 0 });
      } catch (e) {
        console.warn("[social-image] calque de texte impossible, story sans texte :", e);
      }
    }
    return sharp(bg).composite(layers).jpeg({ quality: 88 }).toBuffer();
  }
  let img = sharp(raw).resize({ width: W, height: H, fit: "cover", position: "centre" });
  if (overlayText) {
    try {
      const { renderOverlayPng } = await import("./social-overlay");
      const overlay = await renderOverlayPng(overlayText, format);
      // Applatit d'abord la photo, puis superpose le calque transparent.
      const base = await img.jpeg({ quality: 92 }).toBuffer();
      return await sharp(base).composite([{ input: overlay, top: 0, left: 0 }]).jpeg({ quality: 88 }).toBuffer();
    } catch (e) {
      console.warn("[social-image] calque de texte impossible, image sans texte :", e);
      img = sharp(raw).resize({ width: W, height: H, fit: "cover", position: "centre" });
    }
  }
  return img.jpeg({ quality: 85 }).toBuffer();
}

export async function socialSquareImage(
  sourceUrl: string | null,
  name: string,
  overlayText?: string | null,
  format: "feed" | "story" = "feed"
): Promise<string | null> {
  if (!sourceUrl) return null;
  const client = sb();
  if (!client) return null;
  try {
    const jpeg = await buildSocialImage(sourceUrl, overlayText, format);
    if (!jpeg) return null;
    await ensureBucket(client);
    const path = `social/${slugify(name)}${format === "story" ? "-story" : ""}.jpg`;
    // Le stockage Supabase renvoie parfois une erreur passagere (message vide le
    // 2026-12-27 : l'image est partie sans texte). 3 essais avant d'abandonner.
    let lastError: unknown = null;
    let uploaded = false;
    for (let attempt = 1; attempt <= 3 && !uploaded; attempt++) {
      const { error } = await client.storage
        .from("photos")
        .upload(path, new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), {
          contentType: "image/jpeg",
          upsert: true,
          cacheControl: "31536000",
        });
      if (!error) {
        uploaded = true;
      } else {
        lastError = error;
        if (attempt < 3) await new Promise((res) => setTimeout(res, 1500 * attempt));
      }
    }
    if (!uploaded) {
      console.warn("[social-image] upload echoue apres 3 essais:", JSON.stringify(lastError));
      return null;
    }
    return `${client.storage.from("photos").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  } catch (e) {
    console.warn("[social-image] echec:", e);
    return null;
  }
}
