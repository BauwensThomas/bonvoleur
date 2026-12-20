import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dismissOrphans } from "@/lib/orphans-dismissed";

// Masque un compte "sans inscription terminée" du tableau admin (le compte
// lui-même n'est pas supprimé).
export async function POST(req: Request) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;
  const b = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(b?.ids) ? b.ids.map(String) : b?.id ? [String(b.id)] : [];
  if (ids.length === 0) return NextResponse.json({ error: "id requis." }, { status: 400 });
  const total = await dismissOrphans(ids);
  return NextResponse.json({ ok: true, masques: total });
}
