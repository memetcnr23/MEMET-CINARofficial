import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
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

async function rpc(action: string, payload: Record<string, unknown> = {}) {
  const cfg = config();
  if (!cfg) throw new Error("Klip deposu sunucu ayarları eksik.");
  const response = await fetch(cfg.url + "/rpc/azmet_tv_admin_clip_library", {
    method: "POST",
    headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_action: action, p_token: cfg.token, p_payload: payload }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  if (!response.ok) {
    console.error("AzMet upload RPC failed:", response.status, raw.slice(0, 250));
    throw new Error("Video yükleme izni doğrulanamadı.");
  }
  return raw ? JSON.parse(raw) : null;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: HandleUploadBody & { type?: string };
  try {
    body = (await request.json()) as HandleUploadBody & { type?: string };
  } catch {
    return NextResponse.json({ error: "Geçersiz yükleme isteği." }, { status: 400 });
  }

  const isCompletionCallback = body.type === "blob.upload-completed";

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!(await isAdminSession())) throw new Error("Yönetici oturumu gerekli.");

        let payload: { clipId?: unknown; mimeType?: unknown; fileSizeBytes?: unknown } = {};
        try { payload = JSON.parse(clientPayload || "{}"); }
        catch { throw new Error("Yükleme bilgileri okunamadı."); }

        if (!isUuid(payload.clipId)) throw new Error("Geçersiz klip kimliği.");
        const mimeType = typeof payload.mimeType === "string" ? payload.mimeType.toLowerCase() : "";
        const fileSize = Number(payload.fileSizeBytes ?? 0);
        const prefix = "azmet-tv/clips/" + payload.clipId + "/";
        if (!pathname.startsWith(prefix) || !ALLOWED_VIDEO_TYPES.has(mimeType) ||
            !Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_VIDEO_BYTES) {
          throw new Error("Video dosyası bu kütüphaneye yüklenemez.");
        }

        const item = await rpc("upload_authorize", { id: payload.clipId });
        if (!item || item.mime_type !== mimeType || Number(item.file_size_bytes) !== fileSize) {
          throw new Error("Video dosyası için açılan kayıt bulunamadı.");
        }

        return {
          addRandomSuffix: false,
          allowedContentTypes: [mimeType],
          tokenPayload: JSON.stringify({
            clipId: payload.clipId,
            mimeType,
            fileSizeBytes: fileSize,
            pathname
          })
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        if (!tokenPayload) throw new Error("Yükleme kimliği eksik.");
        const payload = JSON.parse(tokenPayload) as {
          clipId: string; mimeType: string; fileSizeBytes: number; pathname: string;
        };
        if (!isUuid(payload.clipId) ||
            blob.pathname !== payload.pathname ||
            !blob.pathname.startsWith("azmet-tv/clips/" + payload.clipId + "/") ||
            !ALLOWED_VIDEO_TYPES.has(payload.mimeType)) {
          throw new Error("Tamamlanan dosyanın bilgileri doğrulanamadı.");
        }
        await rpc("upload_finish", {
          id: payload.clipId,
          storage_url: blob.url,
          blob_pathname: blob.pathname,
          mime_type: payload.mimeType,
          file_size_bytes: payload.fileSizeBytes
        });
      }
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video yükleme işlemi başarısız.";
    const status = message.includes("Yönetici oturumu") ? 401 : isCompletionCallback ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
