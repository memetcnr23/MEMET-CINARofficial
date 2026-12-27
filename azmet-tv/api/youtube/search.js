const API = "https://www.googleapis.com/youtube/v3";
function durationSeconds(value = "") {
  const m = value.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
}
async function yt(path, params, key) {
  const url = new URL(API + "/" + path);
  Object.entries({ ...params, key }).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || "YouTube API hatası.");
  return data;
}
export default async function handler(req, res) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(503).json({ error: "YouTube API anahtarı sunucuda tanımlı değil. Vercel ortam değişkenlerine YOUTUBE_API_KEY eklenmeli." });
  const q = String(req.query.q || "").trim().slice(0, 120);
  if (!q) return res.status(400).json({ error: "Arama terimi gerekli." });
  try {
    const found = await yt("search", {
      part: "id", q, type: "video", videoCategoryId: "10", videoEmbeddable: "true",
      videoSyndicated: "true", regionCode: "TR", relevanceLanguage: "tr",
      videoDuration: "medium", order: "relevance", maxResults: "20"
    }, key);
    const ids = (found.items || []).map(x => x.id?.videoId).filter(Boolean);
    if (!ids.length) return res.status(200).json({ videos: [], total: 0, query: q });
    const detail = await yt("videos", { part: "snippet,contentDetails,status,player", id: ids.join(","), maxResults: "50" }, key);
    const videos = (detail.items || []).filter(v => {
      const d = durationSeconds(v.contentDetails?.duration);
      const r = v.contentDetails?.regionRestriction;
      const blocked = r && ((r.blocked || []).includes("TR") || (r.allowed && !r.allowed.includes("TR")));
      const live = v.snippet?.liveBroadcastContent && v.snippet.liveBroadcastContent !== "none";
      return v.status?.privacyStatus === "public" && v.status?.embeddable === true &&
        !blocked && v.contentDetails?.contentRating?.ytRating !== "ytAgeRestricted" &&
        !live && d >= 90 && d <= 1200 && !/#shorts?\b/i.test(v.snippet?.title || "") &&
        Number(v.player?.embedWidth) > Number(v.player?.embedHeight) * 1.3;
    }).map(v => ({
      id: v.id, title: v.snippet?.title || "Başlıksız video",
      channel: v.snippet?.channelTitle || "YouTube",
      thumbnail: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || "",
      duration: durationSeconds(v.contentDetails?.duration)
    }));
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).json({ videos, query: q, total: videos.length });
  } catch (error) {
    return res.status(502).json({ error: error.message || "YouTube araması başarısız." });
  }
}