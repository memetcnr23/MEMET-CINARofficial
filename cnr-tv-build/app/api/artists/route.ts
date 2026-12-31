import { NextResponse } from "next/server";
import { getInternalClipCatalog } from "@/lib/internal-clip-catalog";
import { artistsFromClips, getDatabaseArtists, mergeArtists } from "@/lib/artist-directory";
import { getSupabaseRestConfig } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const search = new URL(request.url).searchParams.get("q")?.trim() || undefined;
  const [clips, dbArtists] = await Promise.all([
    getInternalClipCatalog(search).catch(() => []),
    getDatabaseArtists(search).catch(() => [])
  ]);
  const artists = mergeArtists(dbArtists, artistsFromClips(clips));
  return NextResponse.json({
    artists,
    databaseConnected: Boolean(getSupabaseRestConfig()),
    source: "AzMet TV Clip Library + Artist Directory",
    catalogAvailable: clips.length > 0
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
