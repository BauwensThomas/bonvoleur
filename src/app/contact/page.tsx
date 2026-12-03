import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `Contacter ${site.name} : une question, un problème avec ton compte, une erreur à signaler ou une proposition de collaboration.`,
  alternates: { canonical: `${site.canonicalBase}/contact` },
};

export default function ContactPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold">Nous contacter</h1>
        <div className="mt-6 space-y-8 leading-relaxed text-slate-700">
          <section>
            <p className="text-lg">
              Une question, un bon plan qui ne fonctionne plus, une erreur dans un article, une idée ? Écris-nous : tous
              les messages sont lus.
            </p>
            <p className="mt-4">
              <a
                className="inline-block rounded-xl bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-dark"
                href={`mailto:${site.email}`}
              >
                {site.email}
              </a>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">Selon ta demande</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong>Compte et abonnement</strong> : indique l&apos;adresse email de ton compte. Pour gérer ton
                abonnement ou changer d&apos;aéroport, tout se fait aussi dans{" "}
                <Link className="underline" href="/compte">
                  ton espace
                </Link>
                .
              </li>
              <li>
                <strong>Se désinscrire</strong> : c&apos;est possible à tout moment depuis{" "}
                <Link className="underline" href="/desinscription">
                  cette page
                </Link>{" "}
                ou avec le lien présent dans chaque email.
              </li>
              <li>
                <strong>Une erreur dans un article ou une fiche</strong> : dis-nous laquelle (le lien suffit). Nous
                vérifions et corrigeons.
              </li>
              <li>
                <strong>Un vol qui n&apos;est plus disponible</strong> : les prix bougent vite, un bon plan peut avoir
                disparu quand tu cliques. Écris-nous si cela te semble anormal.
              </li>
              <li>
                <strong>Collaboration, presse, partenariat</strong> : présente-toi en quelques lignes et le sujet qui
                t&apos;intéresse.
              </li>
              <li>
                <strong>Données personnelles</strong> (accès, rectification, suppression) : voir notre{" "}
                <Link className="underline" href="/confidentialite">
                  politique de confidentialité
                </Link>
                .
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">Nous suivre</h2>
            <p className="mt-3">
              <a className="underline" href={site.social.instagram} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
              {" · "}
              <a className="underline" href={site.social.facebook} target="_blank" rel="noopener noreferrer">
                Facebook
              </a>
              {" · "}
              <a className="underline" href={site.playStoreUrl} target="_blank" rel="noopener noreferrer">
                L&apos;application Android
              </a>
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
