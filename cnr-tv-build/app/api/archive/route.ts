import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: "Yayın arşivi veritabanı yapılandırılmamış." }, { status: 503 });
  const headers = { apikey: key, Authorization: "Bearer " + key };
  try {
    const [dailyResponse, segmentsResponse] = await Promise.all([
      fetch(url + "/rest/v1/azmet_tv_recordings?select=id,recording_type,title,recording_date,started_at,ended_at,status,storage_url,hls_manifest_url,byte_size,duration_seconds,error_message&status=in.(recording,processing,completed,failed)&is_public=eq.true&order=recording_date.desc,started_at.desc&limit=180", { headers, cache: "no-store" }),
      fetch(url + "/rest/v1/azmet_tv_recording_segments?select=id,recording_id,segment_type,title,started_at,ended_at,storage_url,byte_size,duration_seconds,status,metadata&status=in.(recording,processing,completed,failed)&is_public=eq.true&order=started_at.desc&limit=1000", { headers, cache: "no-store" })
    ]);
    if (!dailyResponse.ok || !segmentsResponse.ok) {
      const failed = !dailyResponse.ok ? dailyResponse : segmentsResponse;
      const detail = await failed.text();
      console.error("AzMet archive query failed", failed.status, detail.slice(0, 300));
      return NextResponse.json({ error: "Arşiv tabloları henüz hazır değil veya veritabanı erişilemiyor." }, { status: 502 });
    }
    const [recordings, segments] = await Promise.all([dailyResponse.json(), segmentsResponse.json()]);
    return NextResponse.json({ recordings, segments, updated_at: new Date().toISOString() }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch {
    return NextResponse.json({ error: "Yayın arşivi şu anda yüklenemiyor." }, { status: 502 });
  }
}
