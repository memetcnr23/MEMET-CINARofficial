import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type CommentRow = { id: string; display_name: string; message: string; created_at: string };

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url: url + "/rest/v1", key } : null;
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

function validOrigin(request: NextRequest) {
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (!origin || !host) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW = 10 * 60 * 1000;

export async function GET(request: NextRequest) {
  const cfg = config();
  if (!cfg) return json({ error: "Yorum sistemi veritabanı yapılandırılmamış." }, 503);
  const limit = Math.min(100, Math.max(1, Number(request.nextUrl.searchParams.get("limit") || 50)));
  try {
    const response = await fetch(
      cfg.url + "/azmet_tv_public_comments?select=id,display_name,message,created_at&is_visible=eq.true&order=created_at.desc&limit=" + limit,
      { headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key }, cache: "no-store", signal: AbortSignal.timeout(12000) }
    );
    if (!response.ok) {
      const detail = await response.text();
      console.error("AzMet public comments read failed:", response.status, detail.slice(0, 250));
      return json({ error: "Yorumlar şu anda alınamıyor." }, 502);
    }
    const comments = await response.json() as CommentRow[];
    return json({ comments: Array.isArray(comments) ? comments : [] });
  } catch {
    return json({ error: "Yorumlar şu anda alınamıyor." }, 502);
  }
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return json({ error: "İstek reddedildi." }, 403);
  const cfg = config();
  if (!cfg) return json({ error: "Yorum sistemi veritabanı yapılandırılmamış." }, 503);
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const client = forwarded || request.headers.get("x-real-ip") || "unknown";
  const now = Date.now();
  const state = attempts.get(client);
  if (state && now < state.resetAt && state.count >= 6) {
    return json({ error: "Çok sık yorum gönderildi. Birkaç dakika sonra yeniden dene." }, 429);
  }
  const next = !state || now >= state.resetAt ? { count: 1, resetAt: now + WINDOW } : { ...state, count: state.count + 1 };
  attempts.set(client, next);
  try {
    const body = await request.json() as { name?: unknown; message?: unknown };
    const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 60) : "";
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 1200) : "";
    if (name.length < 2 || message.length < 3) return json({ error: "Ad en az 2, yorum en az 3 karakter olmalı." }, 400);
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(name + message)) return json({ error: "Yorumda geçersiz karakter var." }, 400);

    const response = await fetch(cfg.url + "/azmet_tv_public_comments?select=id,display_name,message,created_at", {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: "Bearer " + cfg.key,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({ display_name: name, message, is_visible: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000)
    });
    const raw = await response.text();
    if (!response.ok) {
      console.error("AzMet public comment insert failed:", response.status, raw.slice(0, 250));
      return json({ error: "Yorum kaydedilemedi. Biraz sonra tekrar dene." }, 502);
    }
    const rows = raw ? JSON.parse(raw) as CommentRow[] : [];
    return json({ ok: true, comment: rows[0] || null }, 201);
  } catch {
    return json({ error: "Yorum gönderme isteği işlenemedi." }, 400);
  }
}
