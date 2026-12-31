import { NextResponse } from "next/server";
import { getSupabaseRestConfig } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export async function POST(request: Request) {
  try {
    const body = await request.json() as { id?: unknown; duration_seconds?: unknown };
    const duration = Number(body.duration_seconds);
    if (!isUuid(body.id) || !Number.isInteger(duration) || duration < 60 || duration > 7200) {
      return NextResponse.json({ error: "Klip süresi veya kimliği geçersiz." }, { status: 400 });
    }
    const config = getSupabaseRestConfig();
    if (!config) return NextResponse.json({ error: "Klip veritabanı bağlantısı yapılandırılmamış." }, { status: 503 });
    const response = await fetch(config.baseUrl + "/rpc/azmet_tv_public_set_clip_duration", {
      method: "POST",
      headers: { ...config.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ p_id: body.id, p_duration_seconds: duration }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      console.error("AzMet clip duration update failed:", response.status, (await response.text()).slice(0, 200));
      return NextResponse.json({ error: "Klip süresi kaydedilemedi." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, updated: (await response.json()) === true }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json({ error: "Klip süresi kaydedilemedi." }, { status: 400 });
  }
}
