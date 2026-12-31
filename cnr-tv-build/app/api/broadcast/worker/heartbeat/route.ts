import { NextResponse } from "next/server";
import { getSupabaseRestConfig } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
const allowed = ["online","offline","starting","recording","error","unknown"];
export async function POST(request: Request) {
  const workerToken = process.env.AZMET_BROADCAST_WORKER_TOKEN;
  if (!workerToken || request.headers.get("authorization") !== "Bearer " + workerToken) {
    return NextResponse.json({ error: "Worker kimlik doğrulaması başarısız." }, { status: 401 });
  }
  const config = getSupabaseRestConfig();
  const adminToken = process.env.AZMET_ADMIN_DB_TOKEN;
  if (!config || !adminToken) return NextResponse.json({ error: "Worker heartbeat için Supabase yönetim erişimi yapılandırılmamış." }, { status: 503 });
  try {
    const body = await request.json() as Record<string, unknown>;
    const workerId = typeof body.worker_id === "string" ? body.worker_id.trim().slice(0, 100) : "";
    const streamStatus = typeof body.stream_status === "string" && allowed.includes(body.stream_status) ? body.stream_status : "unknown";
    const recorderStatus = typeof body.recorder_status === "string" && allowed.includes(body.recorder_status) ? body.recorder_status : "unknown";
    if (!/^[A-Za-z0-9._-]{3,100}$/.test(workerId)) return NextResponse.json({ error: "Geçersiz worker_id." }, { status: 400 });
    const response = await fetch(config.baseUrl + "/rpc/azmet_tv_worker_heartbeat", {
      method: "POST",
      headers: { ...config.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_token: adminToken,
        p_worker_id: workerId,
        p_stream_status: streamStatus,
        p_recorder_status: recorderStatus,
        p_message: typeof body.message === "string" ? body.message.slice(0, 500) : "",
        p_metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {}
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    const raw = await response.text();
    if (!response.ok) {
      console.error("AzMet worker heartbeat RPC failed:", response.status, raw.slice(0, 250));
      return NextResponse.json({ error: "Worker durumu veritabanına yazılamadı." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, worker: raw ? JSON.parse(raw) : null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Geçersiz worker heartbeat isteği." }, { status: 400 });
  }
}
