import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: "Analitik veritabanı yapılandırılmamış." }, { status: 503 });
  try {
    const response = await fetch(url + "/rest/v1/rpc/azmet_tv_public_analytics_summary", {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("AzMet public analytics summary failed:", response.status, detail.slice(0, 250));
      return NextResponse.json({ error: "Analitik özeti şu anda alınamıyor." }, { status: 502 });
    }
    const summary = await response.json();
    return NextResponse.json(summary, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
  } catch {
    return NextResponse.json({ error: "Analitik özeti şu anda alınamıyor." }, { status: 503 });
  }
}
