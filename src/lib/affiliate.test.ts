import { describe, expect, it } from "vitest";
import { affiliateUrl, affiliateMarkdown } from "./affiliate";

describe("liens d'affiliation sans script", () => {
  it("convertit un partenaire abonné et garde l'adresse d'origine en destination", () => {
    const out = affiliateUrl("https://www.welcomepickups.com/fr/");
    expect(out).toContain("https://tp.media/r?campaign_id=627&marker=737024&p=8919&trs=544548");
    expect(new URL(out).searchParams.get("u")).toBe("https://www.welcomepickups.com/fr/");
  });

  it("laisse inchangés : partenaire non abonné, lien court, lien déjà marqué, lien interne", () => {
    for (const u of [
      "https://www.booking.com/index.fr.html",
      "https://kiwitaxi.tp.st/nEAHNURD",
      "https://www.aviasales.com/search/BRULIS?marker=737024",
      "/vols-pas-chers/porto",
    ]) {
      expect(affiliateUrl(u)).toBe(u);
    }
  });

  it("ne convertit pas un domaine qui ne fait que ressembler au partenaire", () => {
    const u = "https://faux-kiwi.com.example.org/";
    expect(affiliateUrl(u)).toBe(u);
  });

  it("convertit les liens d'un texte Markdown", () => {
    const out = affiliateMarkdown("Prends une [eSIM](https://www.airalo.com/fr) avant de partir.");
    expect(out).toContain("](https://tp.media/r?");
    expect(out.startsWith("Prends une [eSIM]")).toBe(true);
  });
});
