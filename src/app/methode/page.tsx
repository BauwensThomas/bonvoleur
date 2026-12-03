import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { site, scanTimes } from "@/lib/site";
import { FREE_DELAY_HOURS } from "@/lib/member-deals";

export const metadata: Metadata = {
  title: "Comment on repère les bons plans et nos règles éditoriales",
  description: `Comment ${site.name} repère les vols pas chers (sources, fréquence des scans, tri), ce qui est gratuit ou premium, comment nos articles sont écrits et corrigés, et nos règles sur les prix et les liens commerciaux.`,
  alternates: { canonical: `${site.canonicalBase}/methode` },
};

export default function MethodePage() {
  const freeDays = Math.round(FREE_DELAY_HOURS / 24);
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold">Comment on repère les bons plans, et nos règles</h1>
        <p className="mt-3 text-slate-600">
          Cette page explique, sans jargon, d&apos;où viennent les bons plans de {site.name}, ce que tu peux en attendre et
          comment on écrit le reste du site.
        </p>

        <div className="mt-8 space-y-8 leading-relaxed text-slate-700">
          <section>
            <h2 className="text-xl font-semibold text-slate-900">1. D&apos;où viennent les prix</h2>
            <p className="mt-3">
              Un programme interroge, plusieurs fois par jour, des sources de prix de vols : des données de
              comparateurs partenaires (Travelpayouts / Aviasales) qui couvrent beaucoup de compagnies et de
              long-courriers, l&apos;offre publique de Ryanair (très présent à Charleroi), l&apos;API officielle de
              Transavia au départ de Paris et de Lyon, et d&apos;autres recherches de destinations les moins chères au
              départ de nos aéroports. Tu retrouves l&apos;origine du prix dans le lien de réservation de chaque bon plan :
              soit la compagnie directement, soit un partenaire.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">2. Quand et comment on trie</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                Les scans tournent trois fois par jour, vers {scanTimes.map((t) => t.replace(":", "h")).join(", ")} (heure
                de Bruxelles).
              </li>
              <li>
                On garde les allers-retours qui sortent de l&apos;ordinaire pour la destination : prix bas par rapport à
                l&apos;habitude, erreur de tarif apparente, ou tarif intéressant sur une période demandée.
              </li>
              <li>
                Avant de te prévenir, on vérifie que le lien de réservation répond. Un prix reste indicatif : il peut
                avoir bougé quand tu cliques.
              </li>
              <li>On t&apos;envoie les bons plans qui partent de TES aéroports, jamais l&apos;ensemble.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">3. Ce qui est gratuit, ce qui est premium</h2>
            <p className="mt-3">
              Le compte gratuit montre les bons plans avec un décalage de {freeDays} jours et une alerte par semaine.
              L&apos;abonnement Premium (4,99 € par mois ou 39 € par an) les donne en direct, avec plusieurs aéroports et
              une alerte par jour. Ce décalage est le seul avantage payant : la qualité et la vérification des bons plans
              sont les mêmes.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">4. Comment sont écrits les articles et les fiches</h2>
            <p className="mt-3">
              Pour publier régulièrement des guides utiles, nous nous aidons d&apos;outils d&apos;intelligence artificielle.
              Ils rédigent à partir de données réelles du site (aéroports actifs, destinations, informations vérifiées
              par recherche web) et selon des règles écrites. Les textes sont ensuite relus et corrigés après publication
              quand une erreur est signalée ou repérée. Nous ne présentons jamais un texte généré comme un avis personnel
              ou un test que nous n&apos;aurions pas fait.
            </p>
            <p className="mt-3">Quelques règles strictes appliquées à chaque article :</p>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>pas de prix garanti ni de promesse de tarif : seulement des ordres de grandeur, clairement indiqués ;</li>
              <li>les dates, saisons et événements sont vérifiés par rapport à la date du jour ;</li>
              <li>on ne cite que des aéroports et des destinations réellement disponibles sur le site ;</li>
              <li>quand on s&apos;appuie sur une étude ou un site, on le cite avec un lien, et on ne recopie pas son texte ;</li>
              <li>les articles trop proches d&apos;un article déjà publié ne sont pas publiés.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">5. Trajets entre l&apos;aéroport et le centre-ville</h2>
            <p className="mt-3">
              Sur les fiches destination, la durée du trajet vers le centre-ville vient d&apos;une source officielle
              (opérateur de transport, aéroport ou ville), citée avec sa date de vérification. Quand nous n&apos;avons pas
              de source fiable, nous n&apos;affichons rien plutôt que d&apos;inventer.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">6. Liens commerciaux et indépendance</h2>
            <p className="mt-3">
              Certains liens (réservation de vol, hôtel, location de voiture, activités) sont des liens d&apos;affiliation :
              si tu réserves, nous touchons une commission, sans coût supplémentaire pour toi. Ils sont signalés par
              l&apos;attribut « sponsored » et par la mention d&apos;affiliation en bas de page. Les partenaires ne
              choisissent pas nos bons plans et ne paient pas pour apparaître dans nos articles.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">7. Une erreur ?</h2>
            <p className="mt-3">
              Dis-le nous via la{" "}
              <Link className="underline" href="/contact">
                page de contact
              </Link>{" "}
              avec le lien de la page concernée. Nous vérifions et corrigeons, et nous mettons à jour la date de
              l&apos;article quand le changement est important.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
