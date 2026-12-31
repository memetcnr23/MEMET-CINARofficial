import { NextResponse } from "next/server";
import { getSupabaseRestConfig } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
function authorized(request: Request) {
  const token = process.env.AZMET_BROADCAST_WORKER_TOKEN;
  return Boolean(token && request.headers.get("authorization") === "Bearer " + token);
}
async function rpc(config: NonNullable<ReturnType<typeof getSupabaseRestConfig>>, name: string, body: Record<string, unknown>) {
  const response = await fetch(config.baseUrl + "/rpc/" + name, {
    method: "POST",
    headers: { ...config.headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  if (!response.ok) {
    console.error("AzMet worker state RPC failed:", name, response.status, raw.slice(0, 250));
    throw new Error("Yayın veritabanı worker durumunu hazırlayamadı.");
  }
  return raw ? JSON.parse(raw) : null;
}
export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Worker kimlik doğrulaması başarısız." }, { status: 401 });
  const config = getSupabaseRestConfig();
  const adminToken = process.env.AZMET_ADMIN_DB_TOKEN;
  if (!config || !adminToken) return NextResponse.json({ error: "Worker için Supabase yayın erişimi yapılandırılmamış." }, { status: 503 });
  try {
    const [snapshot, clips] = await Promise.all([
      rpc(config, "azmet_tv_admin_broadcast_snapshot", { p_token: adminToken }),
      rpc(config, "azmet_tv_public_playout_clips", {})
    ]);
    return NextResponse.json({
      server_time: new Date().toISOString(),
      timezone: "Europe/Istanbul",
      assets: Array.isArray(snapshot?.assets) ? snapshot.assets : [],
      schedule: Array.isArray(snapshot?.schedule) ? snapshot.schedule : [],
      programs: Array.isArray(snapshot?.programs) ? snapshot.programs : [],
      ad_breaks: Array.isArray(snapshot?.ads) ? snapshot.ads : [],
      clips: Array.isArray(clips) ? clips : [],
      fallback: { enabled: true, mode: "daily_random_internal_clip_library" }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Worker yayın planını alamadı." }, { status: 502 });
  }
}
