import { describe, it, expect } from "vitest";
import { pagesInCooldown, rejectedProposals, type DecidedRow } from "./seo-cooldown";

const DAY = 86400000;
const NOW = Date.parse("2026-12-31T10:00:00Z");
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();
const row = (over: Partial<DecidedRow>): DecidedRow => ({
  page: "https://www.bonvoleur.com/a",
  status: "approved",
  proposed_value: "x",
  detected_at: ago(100),
  applied_at: null,
  ...over,
});

describe("pagesInCooldown", () => {
  it("met en pause une page validee il y a moins de 60 jours", () => {
    expect(pagesInCooldown([row({ applied_at: ago(14) })], NOW).has("https://www.bonvoleur.com/a")).toBe(true);
  });
  it("libere une page validee il y a plus de 60 jours", () => {
    expect(pagesInCooldown([row({ applied_at: ago(61) })], NOW).size).toBe(0);
  });
  it("met en pause une page refusee il y a moins de 45 jours, pas au-dela", () => {
    expect(pagesInCooldown([row({ status: "rejected", detected_at: ago(10) })], NOW).size).toBe(1);
    expect(pagesInCooldown([row({ status: "rejected", detected_at: ago(46) })], NOW).size).toBe(0);
  });
  it("ignore les suggestions en attente", () => {
    expect(pagesInCooldown([row({ status: "pending", detected_at: ago(1) })], NOW).size).toBe(0);
  });
});

describe("rejectedProposals", () => {
  it("renvoie les propositions refusees de la page, les plus recentes d'abord", () => {
    const rows = [
      row({ status: "rejected", proposed_value: "vieille", detected_at: ago(30) }),
      row({ status: "rejected", proposed_value: "recente", detected_at: ago(3) }),
      row({ status: "rejected", proposed_value: "autre page", page: "https://www.bonvoleur.com/b" }),
      row({ status: "approved", proposed_value: "validee" }),
    ];
    expect(rejectedProposals(rows, "https://www.bonvoleur.com/a")).toEqual(["recente", "vieille"]);
  });
});
