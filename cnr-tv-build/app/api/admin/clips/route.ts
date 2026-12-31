import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { isAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska"
]);
const MAX_VIDEO_BYTES = 10 * 1024 * 1024 * 1024;

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = process.env.AZMET_ADMIN_DB_TOKEN;
  return url && key && token ? { url: url + "/rest/v1", key, token } : null;
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function safeBlobUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".blob.vercel-storage.com")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

async function manageRpc(action: "update" | "delete", payload: { id: string; artist?: string; song_title?: string }) {
  const cfg = config();
  if (!cfg) throw new Error("CLIP_LIBRARY_SERVER_CONFIG_MISSING");
  const response = await fetch(cfg.url + "/rpc/azmet_tv_admin_clip_manage", {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: "Bearer " + cfg.key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      p_action: action,
      p_token: cfg.token,
      p_id: payload.id,
      p_artist: payload.artist || null,
      p_song_title: payload.song_title || null
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  if (!response.ok) {
    console.error("AzMet clip management RPC failed:", response.status, raw.slice(0, 300));
    throw new Error("Klip kaydı veritabanında güncellenemedi.");
  }
  return raw ? JSON.parse(raw) : null;
}

async function rpc(action: string, payload: Record<string, unknown> = {}) {
  const cfg = config();
  if (!cfg) throw new Error("CLIP_LIBRARY_SERVER_CONFIG_MISSING");
  const response = await fetch(cfg.url + "/rpc/azmet_tv_admin_clip_library", {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: "Bearer " + cfg.key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ p_action: action, p_token: cfg.token, p_payload: payload }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  if (!response.ok) {
    console.error("AzMet clip library RPC failed:", response.status, raw.slice(0, 300));
    throw new Error("Klip kütüphanesi veritabanına erişemedi.");
  }
  return raw ? JSON.parse(raw) : null;
}

export async function GET() {
  if (!(await isAdminSession())) return reply({ error: "Yönetici oturumu gerekli." }, 401);
  try {
    const items = await rpc("list");
    return reply({ items: Array.isArray(items) ? items : [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return reply({ error: message === "CLIP_LIBRARY_SERVER_CONFIG_MISSING"
      ? "Klip kütüphanesi sunucu anahtarı yapılandırılmamış."
      : message || "Klip listesi alınamadı." }, 503);
  }
}

export async function POST(request: Request) {
  if (!(await isAdminSession())) return reply({ error: "Yönetici oturumu gerekli." }, 401);
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "update_metadata") {
      const id = body.id;
      const artist = typeof body.artist === "string" ? body.artist.trim().slice(0, 120) : "";
      const songTitle = typeof body.song_title === "string" ? body.song_title.trim().slice(0, 180) : "";
      if (!isUuid(id) || !artist || !songTitle) {
        return reply({ error: "Sanatçı adı ve şarkı adı boş bırakılamaz." }, 400);
      }
      const item = await manageRpc("update", { id, artist, song_title: songTitle });
      return item
        ? reply({ ok: true, item })
        : reply({ error: "Düzenlenecek klip kaydı bulunamadı." }, 404);
    }

    if (action === "init") {
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
      const artist = typeof body.artist === "string" ? body.artist.trim().slice(0, 120) : "";
      const songTitle = typeof body.song_title === "string" ? body.song_title.trim().slice(0, 180) : "";
      const fileName = typeof body.file_name === "string" ? body.file_name.trim().slice(0, 180) : "";
      const mimeType = typeof body.mime_type === "string" ? body.mime_type.toLowerCase() : "";
      const fileSize = Number(body.file_size_bytes ?? 0);
      const duration = Number(body.duration_seconds ?? 0);
      const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 2000) : "";

      if (!title || !artist || !songTitle || !fileName ||
          !ALLOWED_VIDEO_TYPES.has(mimeType) ||
          !Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_VIDEO_BYTES ||
          !Number.isInteger(duration) || duration < 0 || duration > 86400) {
        return reply({ error: "Klip bilgilerini, desteklenen video biçimini veya dosya boyutunu kontrol et. En fazla 10 GB yüklenebilir." }, 400);
      }

      const item = await rpc("upload_init", {
        title, artist, song_title: songTitle,
        file_name: fileName, mime_type: mimeType,
        file_size_bytes: fileSize, duration_seconds: duration, notes
      });
      return reply({ ok: true, item }, 201);
    }

    if (action === "complete") {
      const id = body.id;
      const storageUrl = safeBlobUrl(body.storage_url);
      const blobPathname = typeof body.blob_pathname === "string" ? body.blob_pathname : "";
      const mimeType = typeof body.mime_type === "string" ? body.mime_type.toLowerCase() : "";
      const fileSize = Number(body.file_size_bytes ?? 0);
      if (!isUuid(id) || !storageUrl ||
          !blobPathname.startsWith("azmet-tv/clips/" + id + "/") ||
          !ALLOWED_VIDEO_TYPES.has(mimeType) ||
          !Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_VIDEO_BYTES) {
        return reply({ error: "Video dosyası doğrulanamadı." }, 400);
      }
      const item = await rpc("upload_finish", {
        id, storage_url: storageUrl, blob_pathname: blobPathname,
        mime_type: mimeType, file_size_bytes: fileSize
      });
      return reply({ ok: true, item });
    }

    if (action === "fail") {
      if (!isUuid(body.id)) return reply({ error: "Geçersiz klip kimliği." }, 400);
      const result = await rpc("upload_fail", {
        id: body.id,
        error: typeof body.error === "string" ? body.error.trim().slice(0, 500) : "Video yüklemesi tamamlanamadı."
      });
      return reply({ ok: true, item: result });
    }

    return reply({ error: "Desteklenmeyen işlem." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Klip işlemi tamamlanamadı.";
    return reply({ error: message }, 502);
  }
}


export async function DELETE(request: Request) {
  if (!(await isAdminSession())) return reply({ error: "Yönetici oturumu gerekli." }, 401);
  try {
    const body = await request.json() as Record<string, unknown>;
    const id = body.id;
    if (!isUuid(id)) return reply({ error: "Geçersiz klip kimliği." }, 400);

    const items = await rpc("list");
    const item = Array.isArray(items) ? items.find((entry: Record<string, unknown>) => entry.id === id) : null;
    if (!item) return reply({ error: "Silinecek klip bulunamadı." }, 404);

    const storageUrl = safeBlobUrl(item.storage_url);
    if (item.storage_url && !storageUrl) {
      return reply({ error: "Video adresi doğrulanamadı. Kayıt güvenlik nedeniyle silinmedi." }, 409);
    }
    if (storageUrl) {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return reply({ error: "Blob silme anahtarı eksik. Video dosyası silinmedi; BLOB_READ_WRITE_TOKEN ayarını kontrol et." }, 503);
      }
      await del(storageUrl);
    }

    const deleted = await manageRpc("delete", { id });
    if (!deleted) {
      return reply({ error: "Video dosyası silindi ancak veritabanı kaydı bulunamadı. Listeyi yenileyip kontrol et." }, 409);
    }
    return reply({ ok: true, item: deleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Klip silinemedi.";
    return reply({ error: message }, 502);
  }
}
