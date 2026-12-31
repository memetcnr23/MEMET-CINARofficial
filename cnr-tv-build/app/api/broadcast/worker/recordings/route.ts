import { NextResponse } from "next/server";
import { getSupabaseRestConfig } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
function text(value: unknown, max = 180) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function uuid(value: unknown): string | null {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null;
}
function safeHttps(value: unknown) {
  if (typeof value !== "string") return "";
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : ""; }
  catch { return ""; }
}
export async function POST(request: Request) {
  const workerToken = process.env.AZMET_BROADCAST_WORKER_TOKEN;
  if (!workerToken || request.headers.get("authorization") !== "Bearer " + workerToken) {
    return NextResponse.json({ error: "Worker kimlik doğrulaması başarısız." }, { status: 401 });
  }
  const config = getSupabaseRestConfig();
  const adminToken = process.env.AZMET_ADMIN_DB_TOKEN;
  if (!config || !adminToken) return NextResponse.json({ error: "Kayıt worker'ı için Supabase yönetim erişimi yapılandırılmamış." }, { status: 503 });
  try {
    const body = await request.json() as Record<string, unknown>;
    const type = text(body.type, 20), status = text(body.status, 20) || "completed";
    const title = text(body.title), recordingDate = text(body.recording_date, 10);
    const startedAt = text(body.started_at, 40), endedAt = text(body.ended_at, 40);
    const storageUrl = safeHttps(body.storage_url), objectPath = text(body.object_path, 500);
    const recordingKey = text(body.recording_key, 180);
    const bytes = Number(body.byte_size ?? 0), duration = Number(body.duration_seconds ?? 0);
    if (!["daily","hourly","program","ad_break","event"].includes(type) ||
        !["recording","completed","failed"].includes(status) || !title ||
        !/^\d{4}-\d{2}-\d{2}$/.test(recordingDate) || !Number.isFinite(Date.parse(startedAt)) ||
        !Number.isFinite(bytes) || bytes < 0 || !Number.isFinite(duration) || duration < 0) {
      return NextResponse.json({ error: "Kayıt türü, zamanı, boyutu veya durumu geçersiz." }, { status: 400 });
    }
    if (status === "completed" && (!storageUrl || !objectPath || !Number.isFinite(Date.parse(endedAt)))) {
      return NextResponse.json({ error: "Tamamlanan kayıt için güvenli dosya adresi, nesne yolu ve bitiş zamanı gereklidir." }, { status: 400 });
    }
    if (body.storage_url && !storageUrl) return NextResponse.json({ error: "Kayıt dosyası adresi geçersiz." }, { status: 400 });
    const payload = {
      ...body,
      type, status, title, recording_date: recordingDate,
      started_at: new Date(startedAt).toISOString(),
      ended_at: endedAt && Number.isFinite(Date.parse(endedAt)) ? new Date(endedAt).toISOString() : null,
      storage_url: storageUrl || null, object_path: objectPath || null,
      recording_key: recordingKey || null, recording_id: uuid(body.recording_id),
      recording_id_parent: uuid(body.recording_id_parent),
      byte_size: Math.floor(bytes), duration_seconds: Math.floor(duration),
      error_message: text(body.error_message, 1000)
    };
    const response = await fetch(config.baseUrl + "/rpc/azmet_tv_worker_recording_update", {
      method: "POST",
      headers: { ...config.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: adminToken, p_payload: payload }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    const raw = await response.text();
    if (!response.ok) {
      console.error("AzMet recording RPC failed:", response.status, raw.slice(0, 300));
      return NextResponse.json({ error: "Arşiv kaydı veritabanına yazılamadı." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, recording: raw ? JSON.parse(raw) : null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Kayıt worker isteği işlenemedi." }, { status: 400 });
  }
}
