import { NextResponse } from "next/server";
import { getInternalClipCatalog } from "@/lib/internal-clip-catalog";
import { artistsFromClips, getDatabaseArtists, mergeArtists } from "@/lib/artist-directory";
import { getSupabaseRestConfig } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() || "";
  if (query.length < 2) return NextResponse.json({ error: "En az iki karakter girin." }, { status: 400 });
  const [clips, dbArtists] = await Promise.all([
    getInternalClipCatalog(query).catch(() => []),
    getDatabaseArtists(query).catch(() => [])
  ]);
  return NextResponse.json({
    clips,
    artists: mergeArtists(dbArtists, artistsFromClips(clips)),
    databaseConnected: Boolean(getSupabaseRestConfig()),
    source: "AzMet TV internal clip library + Artist Directory"
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
