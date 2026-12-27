export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    brand: "AZMET TV®",
    youtubeConfigured: Boolean(process.env.YOUTUBE_API_KEY),
    stream: { status: "not_configured" },
    recording: { status: "not_configured" },
    ai: { status: "not_configured" },
    timezone: "Europe/Istanbul",
    serverTime: new Date().toISOString()
  });
}