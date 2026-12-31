import { getSupabaseRestConfig } from "@/lib/supabase-server";

export type InternalClip = {
  id: string;
  title: string;
  songTitle?: string;
  artist: string;
  publisher?: string | null;
  category: string;
  videoType?: string;
  publishedAt?: string | null;
  album?: string | null;
  releaseYear?: number | null;
  label?: string | null;
  director?: string | null;
  credits?: string | null;
  durationSeconds: number;
  playbackUrl: string;
  thumbnailUrl?: string;
};

type ClipRow = {
  id: string;
  title: string;
  artist: string;
  song_title: string;
  storage_url: string;
  duration_seconds: number | null;
  uploaded_at: string | null;
  created_at: string;
};

function safeVideoUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".blob.vercel-storage.com")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

export async function getInternalClipCatalog(searchQuery?: string): Promise<InternalClip[]> {
  const config = getSupabaseRestConfig();
  if (!config) throw new Error("AzMet TV klip veritabanı bağlantısı yapılandırılmamış.");
  const response = await fetch(config.baseUrl + "/rpc/azmet_tv_public_playout_clips", {
    method: "POST",
    headers: { ...config.headers, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error("AzMet internal clip catalog failed:", response.status, detail.slice(0, 250));
    throw new Error("AzMet TV kalıcı klip kütüphanesine erişilemedi.");
  }
  const rows = await response.json() as ClipRow[];
  const query = searchQuery?.trim().toLocaleLowerCase("tr-TR") || "";
  return (Array.isArray(rows) ? rows : [])
    .map((row): InternalClip | null => {
      const playbackUrl = safeVideoUrl(row.storage_url);
      const artist = String(row.artist || "").trim();
      const songTitle = String(row.song_title || "").trim();
      if (!row.id || !playbackUrl || !artist || !songTitle) return null;
      return {
        id: row.id,
        title: songTitle,
        songTitle,
        artist,
        publisher: "AzMet TV®",
        category: "Türkçe Pop",
        videoType: "Müzik Klibi",
        publishedAt: row.uploaded_at || row.created_at || null,
        durationSeconds: Math.max(0, Math.min(7200, Number(row.duration_seconds) || 0)),
        playbackUrl,
        thumbnailUrl: "/azmet-symbol.webp"
      };
    })
    .filter((clip): clip is InternalClip => Boolean(clip))
    .filter((clip) => !query || [clip.title, clip.artist, clip.category].some((value) =>
      value.toLocaleLowerCase("tr-TR").includes(query)
    ));
}
