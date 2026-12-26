import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url: url + "/rest/v1", key } : null;
}

export async function POST(request: Request) {
  const token = process.env.AZMET_BROADCAST_WORKER_TOKEN;
  if (!token || request.headers.get("authorization") !== "Bearer " + token) {
    return NextResponse.json({ error: "Worker kimlik doğrulaması başarısız." }, { status: 401 });
  }
  const cfg = config();
  if (!cfg) return NextResponse.json({ error: "Supabase sunucu anahtarı yapılandırılmamış." }, { status: 503 });
  try {
    const body = await request.json() as Record<string, unknown>;
    const workerId = typeof body.worker_id === "string" ? body.worker_id.trim().slice(0, 100) : "";
    if (!/^[a-zA-Z0-9._-]{3,100}$/.test(workerId)) {
      return NextResponse.json({ error: "Geçersiz worker_id." }, { status: 400 });
    }
    const safeStatus = (value: unknown) => {
      const candidate = typeof value === "string" ? value : "unknown";
      return ["online","offline","starting","recording","error","unknown"].includes(candidate) ? candidate : "unknown";
    };
    const payload = {
      worker_id: workerId,
      last_seen: new Date().toISOString(),
      stream_status: safeStatus(body.stream_status),
      recorder_status: safeStatus(body.recorder_status),
      message: typeof body.message === "string" ? body.message.slice(0, 500) : "",
      metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {}
    };
    const response = await fetch(cfg.url + "/azmet_tv_workers?on_conflict=worker_id", {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: "Bearer " + cfg.key,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation"
      },
      body: JSON.stringify(payload),
      cache: "no-store"
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("AzMet worker heartbeat failed", response.status, detail.slice(0, 300));
      return NextResponse.json({ error: "Worker durumu kaydedilemedi." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, received_at: payload.last_seen }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Geçersiz worker heartbeat isteği." }, { status: 400 });
  }
}
