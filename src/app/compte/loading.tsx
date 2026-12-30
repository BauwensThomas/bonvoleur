// Affiche tout de suite un écran de chargement pendant que /compte se prépare
// (liste/cartes, filtres, retour à mes bons plans) : sans ça, un clic semble
// ne rien faire pendant le calcul côté serveur.
export default function Loading() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10" aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-3 text-slate-600">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-brand" aria-hidden="true" />
        <span className="text-sm font-medium">Chargement de tes bons plans…</span>
      </div>
      <div className="mt-6 space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
        ))}
      </div>
    </main>
  );
}
