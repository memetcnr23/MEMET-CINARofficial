import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type RecordingStatus = "recording" | "completed" | "failed";
const DAILY_TABLE = "azmet_tv_recordings";
const SEGMENT_TABLE = "azmet_tv_recording_segments";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url: url + "/rest/v1", key } : null;
}
function text(value: unknown, max = 180) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : "";
}
function safeHttps(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}
function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

async function databaseRequest(
  cfg: { url: string; key: string },
  table: string,
  query: string,
  method = "GET",
  body?: Record<string, unknown>
) {
  const response = await fetch(cfg.url + "/" + table + (query ? "?" + query : ""), {
    method,
    headers: {
      apikey: cfg.key,
      Authorization: "Bearer " + cfg.key,
      "Content-Type": "application/json",
      Prefer: "return=representation"
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  let parsed: unknown = [];
  try { parsed = raw ? JSON.parse(raw) : []; } catch { parsed = { raw }; }
  if (!response.ok) {
    console.error("AzMet recorder DB write failed", response.status, raw.slice(0, 350));
    throw new Error("Arşiv veritabanı isteği başarısız (" + response.status + ").");
  }
  return parsed;
}

export async function POST(request: Request) {
  const token = process.env.AZMET_BROADCAST_WORKER_TOKEN;
  if (!token || request.headers.get("authorization") !== "Bearer " + token) {
    return json({ error: "Worker kimlik doğrulaması başarısız." }, 401);
  }
  const cfg = config();
  if (!cfg) return json({ error: "Supabase sunucu anahtarı yapılandırılmamış." }, 503);

  try {
    const body = await request.json() as Record<string, unknown>;
    const type = text(body.type, 20);
    const title = text(body.title);
    const status = (text(body.status, 20) || "completed") as RecordingStatus;
    const recordingDate = text(body.recording_date, 10);
    const startedAt = text(body.started_at, 40);
    const endedAt = text(body.ended_at, 40);
    const storageUrl = safeHttps(body.storage_url);
    const objectPath = text(body.object_path, 500);
    const recordingKey = text(body.recording_key, 180);
    const recordingId = uuid(body.recording_id);
    const linkedDailyId = uuid(body.recording_id_parent);
    const bytes = Number(body.byte_size ?? 0);
    const duration = Number(body.duration_seconds ?? 0);
    const errorMessage = text(body.error_message, 1000);
    const allowedTypes = ["daily", "hourly", "program", "ad_break", "event"];

    if (!allowedTypes.includes(type) || !title || !["recording", "completed", "failed"].includes(status)) {
      return json({ error: "Kayıt türü, başlığı veya durumu geçersiz." }, 400);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(recordingDate) || !Number.isFinite(Date.parse(startedAt))) {
      return json({ error: "Kayıt tarihi veya başlangıç zamanı geçersiz." }, 400);
    }
    if (!Number.isFinite(bytes) || bytes < 0 || !Number.isFinite(duration) || duration < 0) {
      return json({ error: "Dosya boyutu veya kayıt süresi geçersiz." }, 400);
    }
    if (status === "completed" && (!storageUrl || !objectPath || !Number.isFinite(Date.parse(endedAt)))) {
      return json({ error: "Tamamlanan kayıt için güvenli dosya adresi, nesne yolu ve bitiş zamanı gereklidir." }, 400);
    }

    const isSegment = type !== "daily";
    const table = isSegment ? SEGMENT_TABLE : DAILY_TABLE;
    const idField = "id";
    let targetId = recordingId;
    let existing: Array<{ id: string }> = [];

    // Start messages are idempotent: a restarted worker reuses the same day/hour row.
    if (!targetId && recordingKey) {
      const lookup = isSegment
        ? "select=id&" + encodeURIComponent("metadata->>recording_key") + "=eq." + encodeURIComponent(recordingKey) + "&limit=1"
        : "select=id&recording_type=eq.daily&recording_date=eq." + encodeURIComponent(recordingDate) + "&limit=1";
      existing = await databaseRequest(cfg, table, lookup) as Array<{ id: string }>;
      targetId = existing[0]?.id || "";
    }
    // Older worker versions don't send a recording key; keep daily uploads idempotent by date.
    if (!targetId && !isSegment && type === "daily") {
      existing = await databaseRequest(
        cfg, DAILY_TABLE,
        "select=id&recording_type=eq.daily&recording_date=eq." + encodeURIComponent(recordingDate) + "&limit=1"
      ) as Array<{ id: string }>;
      targetId = existing[0]?.id || "";
    }

    const startedIso = new Date(startedAt).toISOString();
    const endedIso = endedAt && Number.isFinite(Date.parse(endedAt)) ? new Date(endedAt).toISOString() : null;
    const common = {
      title,
      started_at: startedIso,
      ended_at: status === "recording" ? null : endedIso,
      storage_url: status === "completed" ? storageUrl : null,
      byte_size: Math.floor(bytes),
      duration_seconds: Math.floor(duration),
      status,
      is_public: true,
      metadata: {
        ...(typeof body.metadata === "object" && body.metadata ? body.metadata as Record<string, unknown> : {}),
        ...(recordingKey ? { recording_key: recordingKey } : {}),
        ...(objectPath ? { object_path: objectPath } : {}),
        ...(status === "failed" && errorMessage ? { error_message: errorMessage } : {})
      }
    };
    const payload: Record<string, unknown> = isSegment
      ? { ...common, segment_type: type, recording_id: linkedDailyId || null }
      : {
          ...common,
          recording_type: "daily",
          recording_date: recordingDate,
          object_path: objectPath || null,
          error_message: status === "failed" ? (errorMessage || "Kayıt yükleme hatası.") : ""
        };

    const response = targetId
      ? await databaseRequest(cfg, table, idField + "=eq." + encodeURIComponent(targetId) + "&select=*", "PATCH", payload)
      : await databaseRequest(cfg, table, "select=*", "POST", payload);

    const row = Array.isArray(response) ? response[0] : response;
    return json({ ok: true, recording: row, reused: Boolean(targetId) }, targetId ? 200 : 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Kayıt arşiv isteği işlenemedi.";
    return json({ error: message }, 502);
  }
}
