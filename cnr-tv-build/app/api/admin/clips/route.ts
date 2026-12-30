import { NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = process.env.AZMET_ADMIN_DB_TOKEN;
  return url && key && token ? { url: url + "/rest/v1", key, token } : null;
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

function safeHttps(value: unknown) {
  if (typeof value !== "string") return "";
  try { const parsed = new URL(value); return parsed.protocol === "https:" ? parsed.toString() : ""; }
  catch { return ""; }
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
    console.error("AzMet clip library RPC failed:", response.status, raw.slice(0, 250));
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
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
    const artist = typeof body.artist === "string" ? body.artist.trim().slice(0, 120) : "";
    const songTitle = typeof body.song_title === "string" ? body.song_title.trim().slice(0, 180) : "";
    const sourceUrl = safeHttps(body.source_url);
    const thumbnailUrl = body.thumbnail_url ? safeHttps(body.thumbnail_url) : "";
    const duration = Number(body.duration_seconds ?? 0);
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 2000) : "";
    if (!title || !artist || !songTitle || !sourceUrl || (body.thumbnail_url && !thumbnailUrl) ||
        !Number.isInteger(duration) || duration < 0 || duration > 86400) {
      return reply({ error: "Klip adı, sanatçı, şarkı adı, geçerli HTTPS video adresi ve geçerli süre gerekli." }, 400);
    }
    const item = await rpc("create", {
      title, artist, song_title: songTitle, source_url: sourceUrl,
      thumbnail_url: thumbnailUrl, duration_seconds: duration, notes
    });
    return reply({ ok: true, item }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Klip kaydedilemedi.";
    return reply({ error: message }, 502);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminSession())) return reply({ error: "Yönetici oturumu gerekli." }, 401);
  try {
    const body = await request.json() as { id?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return reply({ error: "Geçersiz klip kimliği." }, 400);
    }
    const result = await rpc("delete", { id });
    return reply({ ok: true, result });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Klip silinemedi." }, 502);
  }
}
