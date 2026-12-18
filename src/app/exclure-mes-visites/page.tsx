import type { Metadata } from "next";
import ExcludeVisits from "@/components/ExcludeVisits";

// Page privée (non listée, jamais indexée) : à ouvrir UNE FOIS sur chaque
// appareil ou navigateur de l'équipe pour que ses visites ne soient pas
// comptées dans les statistiques d'audience.
export const metadata: Metadata = {
  title: "Exclure mes visites des statistiques",
  robots: { index: false, follow: false },
};

export default function ExcludeVisitsPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      <ExcludeVisits />
    </main>
  );
}
