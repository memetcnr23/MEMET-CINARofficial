import { NextResponse } from "next/server";
import { put } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const TEXT_MODEL = "gemini-helium";
const IMAGE_MODEL = "gemini-3.1-flash-image";
const VIDEO_MODEL = "gemini-omni-1.2-flash";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}
function key() { return process.env.AZMET_AI_API_KEY || ""; }
function systemPrompt() {
  return "Sen AzMet AI'sın: müzik, görsel sanat, video klip üretimi, yaratıcı yönetmenlik, marka tasarımı ve genel bilgi alanlarında çalışan bağımsız yaratıcı asistansın. Türkçe yanıt ver; kullanıcı başka dil isterse o dili kullan. Doğrudan, dürüst, yaratıcı ve üretim odaklı ol. Bilmediğin şeyi uydurma. Görsel ve video üretimlerinde kullanıcının verdiği marka ve yüz referanslarını koru; hak ihlali veya yanıltıcı gerçek görüntü iddialarından kaçın.";
}
async function providerError(response: Response, feature: "chat" | "image" | "video" = "chat") {
  const body = await response.json().catch(() => ({}));
  const raw = String(body.error?.message || body.message || "Yaratıcı istek tamamlanamadı.");
  const text = raw.toLowerCase();
  const freeQuotaZero = text.includes("generate_content_free_tier") &&
    /limit\s*[:=]\s*0/.test(raw);
  if (response.status === 429 && freeQuotaZero && feature === "image") {
    return "Görsel üretimi bu Google AI Studio projesinde ücretsiz kotaya açık değil (limit: 0). Nano Banana görsel modelleri için ücretli AI Studio projesi ve aktif faturalandırma gerekir.";
  }
  if (response.status === 429 && freeQuotaZero && feature === "video") {
    return "Video üretimi bu Google AI Studio projesinde ücretsiz kotaya açık değil (limit: 0). Video üretim modeli için ücretli AI Studio projesi ve aktif faturalandırma gerekir.";
  }
  if (response.status === 429 && freeQuotaZero) {
    return "Bu Google AI projesinde seçilen sohbet modeli için ücretsiz kota 0. Yedek modeller de denendi; AI Studio'da proje kotanı ve faturalandırmayı kontrol et.";
  }
  if (response.status === 429) return "AzMet AI kullanım kotasına ulaştı. Bir süre sonra yeniden dene veya AI Studio'daki kullanım limitlerini kontrol et.";
  if (response.status === 503 || /high demand|temporarily unavailable|overloaded/.test(text)) {
    return feature === "chat" ? "Ana sohbet modeli şu anda yoğun. Yedek modeller de yanıt veremedi; biraz sonra tekrar dene." : "Üretim modeli şu anda yoğun. Biraz sonra tekrar dene.";
  }
  if (response.status === 401 || response.status === 403) {
    return "AzMet AI API anahtarı bu işlem için yetkili değil. Vercel'deki AZMET_AI_API_KEY değerinin doğru Google AI Studio projesine ait olduğunu kontrol et.";
  }
  return raw.slice(0, 420);
}

async function generateChatWithFallback(contents: any[]) {
  const models = [TEXT_MODEL, "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
  let lastResponse: Response | null = null;
  for (let index = 0; index < models.length; index++) {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + models[index] + ":generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": key(), "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt() }] },
        contents,
        generationConfig: { temperature: 0.65, maxOutputTokens: 4096 }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(90000)
    });
    if (response.ok) return { response, model: models[index] };
    lastResponse = response;
    if (![429, 500, 502, 503, 504].includes(response.status)) break;
  }
  return { response: lastResponse!, model: "" };
}
function extractParts(body: any) {
  const parts = body?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts : [];
}
async function saveAsset(data: string, mime: string, folder: string) {
  const buffer = Buffer.from(data, "base64");
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : mime.includes("jpeg") ? "jpg" : mime.includes("mp4") ? "mp4" : "bin";
  const blob = await put("azmet-ai/" + folder + "/" + Date.now() + "-" + crypto.randomUUID() + "." + ext, buffer, {
    access: "public",
    contentType: mime,
    addRandomSuffix: true
  });
  return blob.url;
}
function getOutputText(body: any) {
  if (typeof body.output_text === "string") return body.output_text;
  const steps = Array.isArray(body.steps) ? body.steps : [];
  for (const step of [...steps].reverse()) {
    const content = Array.isArray(step.content) ? step.content : [];
    const text = content.filter((x: any) => x.type === "text" && typeof x.text === "string").map((x: any) => x.text).join("\n");
    if (text) return text;
  }
  const outputs = Array.isArray(body.outputs) ? body.outputs : [];
  return outputs.filter((x: any) => x.type === "text").map((x: any) => x.text).join("\n");
}
function getVideoData(body: any): string | null {
  if (typeof body.output_video?.data === "string") return body.output_video.data;
  const sources = [...(Array.isArray(body.steps) ? body.steps : []), ...(Array.isArray(body.outputs) ? body.outputs : [])];
  for (const source of [...sources].reverse()) {
    const content = Array.isArray(source.content) ? source.content : [source];
    const item = content.find((x: any) => x?.type === "video" && typeof x.data === "string");
    if (item) return item.data;
  }
  return null;
}

export async function POST(request: Request) {
  const apiKey = key();
  if (!apiKey) return json({ error: "AzMet AI servisi için API anahtarı sunucuda yapılandırılmamış." }, 503);
  try {
    const body = await request.json() as {
      mode?: string; prompt?: string; history?: Array<{ role: "user" | "model"; text: string }>;
      image?: { mimeType?: string; data?: string };
    };
    const mode = body.mode || "chat";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 12000) : "";
    if (!prompt) return json({ error: "Önce isteğini yaz." }, 400);
    const image = body.image;
    if (image?.data && (image.data.length > MAX_IMAGE_BYTES * 1.4 || !/^image\/(png|jpeg|webp)$/.test(image.mimeType || ""))) {
      return json({ error: "Referans görsel PNG, JPG veya WebP olmalı ve 8 MB sınırını aşmamalı." }, 400);
    }

    if (mode === "chat") {
      const history = Array.isArray(body.history) ? body.history.slice(-16).filter(x => x && ["user","model"].includes(x.role) && typeof x.text === "string").map(x => ({
        role: x.role, parts: [{ text: x.text.slice(0, 6000) }]
      })) : [];
      const parts: any[] = [];
      if (image?.data && image.mimeType) parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
      parts.push({ text: prompt });
      const chat = await generateChatWithFallback([...history, { role: "user", parts }]);
      if (!chat.response.ok) return json({ error: await providerError(chat.response, "chat") }, chat.response.status);
      const result = await chat.response.json();
      const answer = extractParts(result).map((x: any) => x.text || "").filter(Boolean).join("\n").trim();
      if (!answer) return json({ error: "Sohbet modeli boş yanıt verdi. Tekrar deneyebilirsin." }, 502);
      return json({ ok: true, text: answer, model: chat.model, fallbackUsed: chat.model !== TEXT_MODEL });
    }

    if (mode === "image") {
      const parts: any[] = [];
      if (image?.data && image.mimeType) parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
      parts.push({ text: "AzMet AI yaratıcı görsel stüdyosu için üret. Kullanıcı talimatı: " + prompt + ". Görselde gereksiz yazı üretme; görsel kalite, ışık, anatomi ve kompozisyonu önemse." });
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + IMAGE_MODEL + ":generateContent", {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseModalities: ["IMAGE","TEXT"] }
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(180000)
      });
      if (!response.ok) return json({ error: await providerError(response, "image") }, response.status);
      const result = await response.json();
      const output = extractParts(result).find((x: any) => x.inline_data?.data || x.inlineData?.data);
      if (!output) return json({ error: "Görsel modeli metin yanıtı verdi ancak görsel dosyası üretmedi." }, 502);
      const data = output.inline_data?.data || output.inlineData.data;
      const mime = output.inline_data?.mime_type || output.inlineData?.mimeType || "image/png";
      const mediaUrl = await saveAsset(data, mime, "images");
      return json({ ok: true, text: extractParts(result).map((x: any) => x.text || "").filter(Boolean).join("\n"), mediaUrl, mediaType: "image" });
    }

    if (mode === "video" || mode === "animate") {
      if (mode === "animate" && !image?.data) return json({ error: "Fotoğrafı canlandırmak için önce bir görsel yükle." }, 400);
      const input: any[] = [];
      if (image?.data && image.mimeType) input.push({ type: "image", data: image.data, mime_type: image.mimeType });
      input.push({ type: "text", text: mode === "animate"
        ? "Animate this reference image into a polished short cinematic video. Preserve the person, identity, clothing, composition and key details. Only add natural motion described here: " + prompt
        : "Create a polished original music-video or cinematic video clip based on this creative brief: " + prompt });
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
        body: JSON.stringify({
          model: VIDEO_MODEL,
          input,
          response_format: { type: "video", duration: "6s", resolution: "720p", aspect_ratio: "16:9" },
          background: false,
          store: false,
          stream: false
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(180000)
      });
      if (!response.ok) return json({ error: await providerError(response, "video") }, response.status);
      let result = await response.json();
      for (let attempt = 0; attempt < 34 && (result.status === "in_progress" || result.status === "queued"); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 4000));
        if (!result.id) break;
        const next = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions/" + encodeURIComponent(result.id), {
          headers: { "x-goog-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(15000)
        });
        if (!next.ok) return json({ error: await providerError(next) }, next.status);
        result = await next.json();
      }
      let videoData = getVideoData(result);
      let mediaUrl = "";
      if (videoData) {
        mediaUrl = await saveAsset(videoData, "video/mp4", "videos");
      } else {
        const uri = result.output_video?.uri || result.steps?.flatMap((x: any) => x.content || []).find((x: any) => x.type === "video" && x.uri)?.uri;
        if (typeof uri === "string") {
          const mediaResponse = await fetch(uri, { headers: { "x-goog-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(90000) });
          if (mediaResponse.ok) {
            const buffer = Buffer.from(await mediaResponse.arrayBuffer());
            const blob = await put("azmet-ai/videos/" + Date.now() + "-" + crypto.randomUUID() + ".mp4", buffer, { access: "public", contentType: "video/mp4", addRandomSuffix: true });
            mediaUrl = blob.url;
          }
        }
      }
      if (!mediaUrl) return json({ error: "Video isteği tamamlandı ancak indirilebilir MP4 çıktısı alınamadı." }, 502);
      return json({ ok: true, text: getOutputText(result), mediaUrl, mediaType: "video" });
    }

    return json({ error: "Bilinmeyen AzMet AI işlem türü." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "AzMet AI isteği tamamlanamadı.";
    return json({ error: message.slice(0, 600) }, 500);
  }
}
