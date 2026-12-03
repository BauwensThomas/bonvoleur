import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "À propos de BonVoleur",
  description: `${site.name} est un service indépendant d'alertes de vols pas chers, créé à Bruxelles, pour les voyageurs belges et français. Qui on est, pourquoi on l'a fait, comment on gagne notre vie.`,
  alternates: { canonical: `${site.canonicalBase}/a-propos` },
};

export default function AProposPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold">À propos de {site.name}</h1>
        <div className="mt-6 space-y-8 leading-relaxed text-slate-700">
          <section>
            <p className="text-lg">
              Salut, c&apos;est Thomas, de {site.legal.city.split(",")[0]}. J&apos;ai créé {site.name} parce que
              trouver un vol pas cher prend trop de temps : les prix changent d&apos;une heure à l&apos;autre, les
              meilleurs tarifs disparaissent vite et personne n&apos;a envie de comparer dix sites chaque soir.
            </p>
            <p className="mt-3">
              Le principe est simple : un programme surveille les prix depuis les aéroports belges et français, repère
              ceux qui sortent de l&apos;ordinaire et te prévient par email ou par notification. Toi, tu choisis ton
              aéroport, tu reçois l&apos;alerte et tu réserves directement chez la compagnie ou chez un partenaire.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">Ce qu&apos;on fait, et ce qu&apos;on ne fait pas</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                On <strong>surveille les prix</strong> au départ des aéroports belges et français et on
                t&apos;envoie les meilleurs bons plans.
              </li>
              <li>
                On <strong>ne vend pas de billets</strong> : tu réserves toujours chez la compagnie ou sur le site d&apos;un
                partenaire, au prix affiché là-bas.
              </li>
              <li>
                On <strong>n&apos;invente pas de prix</strong> : les montants sont indicatifs et se confirment au moment de
                réserver.
              </li>
              <li>
                On publie aussi des <strong>guides pratiques</strong> (aéroports, bagages, périodes, trajets vers le
                centre-ville) pour t&apos;aider à voyager moins cher et mieux préparé.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">Comment {site.name} gagne de l&apos;argent</h2>
            <p className="mt-3">
              De trois façons, et c&apos;est toujours indiqué : l&apos;abonnement Premium (les bons plans en direct,
              plusieurs aéroports, une alerte par jour), les <strong>liens d&apos;affiliation</strong> (quand tu réserves un
              vol, un hôtel ou une activité via nos liens, on touche une commission sans coût supplémentaire pour toi) et,
              à terme, peut-être de la publicité. Les liens commerciaux sont signalés comme tels, et ils ne changent ni
              le prix que tu paies ni la sélection des bons plans.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">Aller plus loin</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <Link className="underline" href="/methode">
                  Comment on repère les bons plans et nos règles éditoriales
                </Link>
              </li>
              <li>
                <Link className="underline" href="/contact">
                  Nous écrire
                </Link>
              </li>
              <li>
                <Link className="underline" href="/#inscription">
                  Recevoir les bons plans gratuitement
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
