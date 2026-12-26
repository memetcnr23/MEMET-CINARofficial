import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url: url + "/rest/v1", key } : null;
}

function authorized(request: Request) {
  const token = process.env.AZMET_BROADCAST_WORKER_TOKEN;
  return Boolean(token && request.headers.get("authorization") === "Bearer " + token);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Worker kimlik doğrulaması başarısız." }, { status: 401 });
  const cfg = config();
  if (!cfg) return NextResponse.json({ error: "Supabase sunucu anahtarı yapılandırılmamış." }, { status: 503 });
  try {
    const headers = { apikey: cfg.key, Authorization: "Bearer " + cfg.key };
    const [assetsResponse, scheduleResponse, programsResponse, adsResponse] = await Promise.all([
      fetch(cfg.url + "/azmet_tv_assets?select=*&is_active=eq.true&license_status=in.(cleared,not_required)&order=sort_order.asc,created_at.asc", { headers, cache: "no-store" }),
      fetch(cfg.url + "/azmet_tv_schedule?select=*&is_active=eq.true&order=priority.asc,local_start_time.asc", { headers, cache: "no-store" }),
      fetch(cfg.url + "/azmet_tv_programs?select=*&status=in.(ready,published)", { headers, cache: "no-store" }),
      fetch(cfg.url + "/azmet_tv_ad_breaks?select=*&is_active=eq.true", { headers, cache: "no-store" })
    ]);
    if (![assetsResponse, scheduleResponse, programsResponse, adsResponse].every((response) => response.ok)) {
      return NextResponse.json({ error: "Yayın veritabanı okunamadı." }, { status: 502 });
    }
    const [assets, schedule, programs, ads] = await Promise.all([
      assetsResponse.json(), scheduleResponse.json(), programsResponse.json(), adsResponse.json()
    ]);
    return NextResponse.json({
      server_time: new Date().toISOString(),
      timezone: "Europe/Istanbul",
      assets, schedule, programs, ad_breaks: ads,
      fallback: { enabled: true, mode: "licensed_asset_loop" }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Worker yayın planını alamadı." }, { status: 502 });
  }
}
