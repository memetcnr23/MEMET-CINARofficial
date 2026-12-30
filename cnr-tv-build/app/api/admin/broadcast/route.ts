import { NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const TABLES = {
  assets: "azmet_tv_assets",
  programs: "azmet_tv_programs",
  ads: "azmet_tv_ad_breaks",
  schedule: "azmet_tv_schedule",
  recordings: "azmet_tv_recordings",
  segments: "azmet_tv_recording_segments",
  workers: "azmet_tv_workers"
} as const;

function adminConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url: url + "/rest/v1", key } : null;
}

async function adminRpc(functionName: "azmet_tv_admin_broadcast_snapshot" | "azmet_tv_admin_broadcast_action", args: Record<string, unknown> = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = process.env.AZMET_ADMIN_DB_TOKEN;
  if (!url || !key || !token) throw new Error("SUPABASE_ADMIN_RPC_CONFIG_MISSING");
  const params = functionName === "azmet_tv_admin_broadcast_snapshot"
    ? { p_token: token }
    : { p_token: token, p_action: String(args.action || ""), p_payload: args };
  const response = await fetch(url + "/rest/v1/rpc/" + functionName, {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  if (!response.ok) {
    console.error("AzMet admin RPC failed:", response.status, raw.slice(0, 350));
    throw new Error("Yönetim veritabanı işlemi başarısız (" + response.status + ").");
  }
  return raw ? JSON.parse(raw) : null;
}

function configuredSystem(database: "connected" | "not_configured" | "error") {
  return {
    database,
    worker: "offline",
    stream: "offline",
    recorder: "offline",
    lastHeartbeat: null,
    aiConfigured: Boolean(process.env.AZMET_AI_API_KEY && process.env.AZMET_AI_MODEL),
    storageConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    workerConfigured: Boolean(process.env.AZMET_BROADCAST_WORKER_TOKEN),
    adminAuthConfigured: Boolean(process.env.CNR_STATS_PASSWORD && process.env.CNR_STATS_SESSION_SECRET),
    databaseKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)
  };
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

async function dbRequest(table: string, query = "select=*", init: RequestInit = {}) {
  const config = adminConfig();
  if (!config) throw new Error("SUPABASE_SERVER_WRITE_KEY_MISSING");
  const response = await fetch(config.url + "/" + table + "?" + query, {
    ...init,
    headers: {
      apikey: config.key,
      Authorization: "Bearer " + config.key,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers || {})
    },
    cache: "no-store"
  });
  const body = await response.text();
  if (!response.ok) throw new Error("DATABASE_" + response.status + ": " + body.slice(0, 500));
  return body ? JSON.parse(body) : [];
}

function text(value: unknown, max = 180) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function safeHttpUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "Bilinmeyen sunucu hatası.";
  if (message === "SUPABASE_SERVER_WRITE_KEY_MISSING") {
    return json({
      error: "Veritabanı yönetim anahtarı yapılandırılmamış. SUPABASE_SERVICE_ROLE_KEY veya SUPABASE_SECRET_KEY yalnızca Vercel sunucu ortamına eklenmeli.",
      code: "DATABASE_ADMIN_KEY_MISSING"
    }, 503);
  }
  console.error("AzMet broadcast admin API:", message);
  return json({ error: "Yayın yönetimi veritabanına erişemedi.", code: "DATABASE_REQUEST_FAILED" }, 502);
}

export async function GET() {
  if (!(await isAdminSession())) return json({ error: "Yönetici oturumu gerekli." }, 401);
  if (!adminConfig()) {
    try {
      const data = await adminRpc("azmet_tv_admin_broadcast_snapshot");
      const workers = Array.isArray(data?.workers) ? data.workers : [];
      const latestWorker = workers[0] || null;
      const lastSeen = latestWorker?.last_seen ? Date.parse(latestWorker.last_seen) : NaN;
      const workerOnline = Number.isFinite(lastSeen) && Date.now() - lastSeen < 90_000;
      return json({
        data,
        system: {
          database: "connected",
          worker: workerOnline ? "online" : "offline",
          stream: workerOnline ? latestWorker?.stream_status || "unknown" : "offline",
          recorder: workerOnline ? latestWorker?.recorder_status || "unknown" : "offline",
          lastHeartbeat: latestWorker?.last_seen || null,
          aiConfigured: Boolean(process.env.AZMET_AI_API_KEY && process.env.AZMET_AI_MODEL),
          storageConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
          workerConfigured: Boolean(process.env.AZMET_BROADCAST_WORKER_TOKEN),
          adminAuthConfigured: Boolean(process.env.CNR_STATS_PASSWORD && process.env.CNR_STATS_SESSION_SECRET),
          databaseKeyConfigured: true
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Yönetim veritabanına ulaşılamadı.";
      return json({
        error: message === "SUPABASE_ADMIN_RPC_CONFIG_MISSING"
          ? "Supabase yönetim RPC anahtarı yapılandırılmamış."
          : message,
        code: "DATABASE_ADMIN_RPC_FAILED",
        system: configuredSystem("error")
      }, 503);
    }
  }
  try {
    const [assets, programs, ads, schedule, recordings, segments, workers] = await Promise.all([
      dbRequest(TABLES.assets, "select=*&order=created_at.desc&limit=300"),
      dbRequest(TABLES.programs, "select=*&order=created_at.desc&limit=100"),
      dbRequest(TABLES.ads, "select=*&order=created_at.desc&limit=100"),
      dbRequest(TABLES.schedule, "select=*&order=local_start_time.asc&limit=300"),
      dbRequest(TABLES.recordings, "select=*&order=recording_date.desc,started_at.desc&limit=200"),
      dbRequest(TABLES.segments, "select=*&order=started_at.desc&limit=500"),
      dbRequest(TABLES.workers, "select=*&order=last_seen.desc&limit=20")
    ]);
    const now = Date.now();
    const latestWorker = Array.isArray(workers) ? workers[0] : null;
    const lastSeen = latestWorker?.last_seen ? Date.parse(latestWorker.last_seen) : NaN;
    const workerOnline = Number.isFinite(lastSeen) && now - lastSeen < 90_000;
    return json({
      data: { assets, programs, ads, schedule, recordings, segments, workers },
      system: {
        database: "connected",
        worker: workerOnline ? "online" : "offline",
        stream: workerOnline ? latestWorker?.stream_status || "unknown" : "offline",
        recorder: workerOnline ? latestWorker?.recorder_status || "unknown" : "offline",
        lastHeartbeat: latestWorker?.last_seen || null,
        aiConfigured: Boolean(process.env.AZMET_AI_API_KEY && process.env.AZMET_AI_MODEL),
        storageConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
        workerConfigured: Boolean(process.env.AZMET_BROADCAST_WORKER_TOKEN),
        adminAuthConfigured: Boolean(process.env.CNR_STATS_PASSWORD && process.env.CNR_STATS_SESSION_SECRET),
        databaseKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)
      }
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  if (!(await isAdminSession())) return json({ error: "Yönetici oturumu gerekli." }, 401);
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = text(body.action, 40);

    if (!adminConfig()) {
      try {
        const item = await adminRpc("azmet_tv_admin_broadcast_action", { ...body, action });
        return json(item);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Yönetim işlemi tamamlanamadı.";
        return json({ error: message, code: "DATABASE_ADMIN_RPC_FAILED" }, 502);
      }
    }

    if (action === "asset.create") {
      const title = text(body.title);
      const playbackUrl = safeHttpUrl(body.playback_url);
      const types = ["music_video","concert","program","advertisement","promo","bumper","announcement","other"];
      const licenses = ["pending","cleared","expired","not_required"];
      const assetType = text(body.asset_type, 40);
      const licenseStatus = text(body.license_status, 30) || "pending";
      const duration = Number(body.duration_seconds || 0);
      if (!title || !playbackUrl || !types.includes(assetType) || !licenses.includes(licenseStatus) || !Number.isFinite(duration) || duration < 0 || duration > 86400) {
        return json({ error: "Başlık, geçerli HTTPS medya adresi, içerik türü, lisans durumu ve süre alanlarını kontrol et." }, 400);
      }
      const inserted = await dbRequest(TABLES.assets, "select=*", {
        method: "POST",
        body: JSON.stringify({
          title,
          artist: text(body.artist, 120),
          description: text(body.description, 1000),
          asset_type: assetType,
          playback_url: playbackUrl,
          source_url: safeHttpUrl(body.source_url) || null,
          duration_seconds: Math.floor(duration),
          license_status: licenseStatus,
          license_notes: text(body.license_notes, 1000),
          is_active: true
        })
      });
      return json({ ok: true, item: Array.isArray(inserted) ? inserted[0] : inserted }, 201);
    }

    if (action === "program.create") {
      const title = text(body.title);
      const slug = text(body.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
      const duration = Number(body.duration_seconds || 3600);
      if (!title || !slug || !Number.isFinite(duration) || duration < 60 || duration > 86400) {
        return json({ error: "Program adı, URL kısa adı ve 1 dakika–24 saat arasında süre gerekli." }, 400);
      }
      const inserted = await dbRequest(TABLES.programs, "select=*", {
        method: "POST",
        body: JSON.stringify({
          title, slug, description: text(body.description, 2000),
          duration_seconds: Math.floor(duration),
          status: "draft", ai_generated: false
        })
      });
      return json({ ok: true, item: Array.isArray(inserted) ? inserted[0] : inserted }, 201);
    }

    if (action === "schedule.create") {
      const title = text(body.title);
      const slotType = text(body.slot_type, 30);
      const allowed = ["asset","program","ad_break","playlist","fallback"];
      const startTime = text(body.local_start_time, 5);
      const days = Array.isArray(body.days_of_week) ? body.days_of_week.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6) : [0,1,2,3,4,5,6];
      const duration = Number(body.duration_seconds || 0);
      const uuid = (value: unknown) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null;
      if (!title || !allowed.includes(slotType) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !days.length || !Number.isFinite(duration) || duration < 0 || duration > 86400) {
        return json({ error: "Yayın başlığı, türü, Türkiye saatiyle başlangıç saati, geçerli günler ve süre gerekli." }, 400);
      }
      const inserted = await dbRequest(TABLES.schedule, "select=*", {
        method: "POST",
        body: JSON.stringify({
          title, slot_type: slotType, local_start_time: startTime + ":00",
          days_of_week: [...new Set(days)], duration_seconds: Math.floor(duration),
          asset_id: uuid(body.asset_id), program_id: uuid(body.program_id), ad_break_id: uuid(body.ad_break_id),
          timezone: "Europe/Istanbul", is_active: true,
          metadata: { repeat_weekly: true }
        })
      });
      return json({ ok: true, item: Array.isArray(inserted) ? inserted[0] : inserted }, 201);
    }

    if (action === "asset.toggle" || action === "schedule.toggle") {
      const id = text(body.id, 50);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        return json({ error: "Geçersiz kayıt kimliği." }, 400);
      }
      const table = action === "asset.toggle" ? TABLES.assets : TABLES.schedule;
      const isActive = body.is_active === true;
      const updated = await dbRequest(table, "id=eq." + encodeURIComponent(id) + "&select=*", {
        method: "PATCH",
        body: JSON.stringify({ is_active: isActive, updated_at: new Date().toISOString() })
      });
      return json({ ok: true, item: Array.isArray(updated) ? updated[0] : updated });
    }

    return json({ error: "Desteklenmeyen işlem." }, 400);
  } catch (error) {
    return errorResponse(error);
  }
}
