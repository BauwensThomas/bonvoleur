"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Masque une ligne du tableau "comptes sans inscription terminée".
export default function DismissOrphanButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function dismiss() {
    setBusy(true);
    const res = await fetch("/api/admin/orphans/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) router.refresh();
    else setBusy(false);
  }

  return (
    <button
      type="button"
      onClick={dismiss}
      disabled={busy}
      title="Masquer de ce tableau (le compte n'est pas supprimé)"
      className="rounded-md border border-amber-200 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
    >
      {busy ? "..." : "Masquer"}
    </button>
  );
}
