import { NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = process.env.AZMET_ADMIN_DB_TOKEN;
  return url && key && token ? { url: url + "/rest/v1", key, token } : null;
}

async function rpc(functionName: string, params: Record<string, unknown>) {
  const cfg = config();
  if (!cfg) throw new Error("Klip analiz veritabanı ayarları eksik.");
  const response = await fetch(cfg.url + "/rpc/" + functionName, {
    method: "POST",
    headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
    signal: AbortSignal.timeout(20000)
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Klip analiz kaydı güncellenemedi (" + response.status + ").");
  return text ? JSON.parse(text) : null;
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

function findOutputText(data: any): string {
  if (typeof data?.output_text === "string") return data.output_text;
  if (typeof data?.outputText === "string") return data.outputText;
  const parts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const text = parts.map((part: any) => part?.text).filter(Boolean).join("\n");
    if (text) return text;
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  for (const step of [...steps].reverse()) {
    const content = Array.isArray(step?.content) ? step.content : [];
    const text = content.filter((part: any) => part?.type === "text" || typeof part?.text === "string")
      .map((part: any) => part.text).filter(Boolean).join("\n");
    if (text) return text;
  }
  return "";
}

function parseJson(text: string) {
  const cleaned = text.trim().replace(/^\x60\x60\x60(?:json)?/i, "").replace(/\x60\x60\x60$/i, "").trim();
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first < 0 || last <= first) throw new Error("Yapay zekâ yapılandırılmış klip bilgisi döndürmedi.");
  return JSON.parse(cleaned.slice(first, last + 1));
}

export async function POST(request: Request) {
  if (!(await isAdminSession())) return json({ error: "Yönetici oturumu gerekli." }, 401);
  const key = process.env.AZMET_AI_API_KEY;
  if (!key) return json({ error: "AzMet AI anahtarı sunucuda yapılandırılmamış." }, 503);

  let clipId = "";
  let geminiFileName = "";
  try {
    const body = await request.json() as { id?: unknown };
    clipId = typeof body.id === "string" ? body.id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clipId)) {
      return json({ error: "Geçersiz klip kimliği." }, 400);
    }

    const cfg = config();
    if (!cfg) throw new Error("Klip analiz veritabanı ayarları eksik.");

    const list = await rpc("azmet_tv_admin_clip_library", {
      p_action: "list", p_token: cfg.token, p_payload: {}
    });
    const clips = Array.isArray(list) ? list : [];
    const clip = clips.find((item: any) => item.id === clipId);
    if (!clip || clip.upload_status !== "uploaded" || !clip.storage_url) {
      return json({ error: "Analiz edilecek kalıcı video dosyası bulunamadı." }, 404);
    }

    const mimeType = String(clip.mime_type || "").toLowerCase();
    const supported = new Set(["video/mp4", "video/quicktime", "video/webm"]);
    if (!supported.has(mimeType)) {
      throw new Error("Otomatik video analizi MP4, MOV ve WebM dosyalarını destekliyor. Dosyan kaydedildi; MKV dosyası için MP4 olarak dönüştürüp tekrar yükle.");
    }
    const bytes = Number(clip.file_size_bytes || 0);
    const analysisLimit = 150 * 1024 * 1024;
    if (!Number.isFinite(bytes) || bytes < 1 || bytes > analysisLimit) {
      throw new Error("Video kalıcı olarak kaydedildi ancak otomatik analiz için dosya boyutu 150 MB sınırını aşıyor.");
    }

    await rpc("azmet_tv_admin_clip_analysis_status", {
      p_token: cfg.token, p_id: clipId, p_status: "analyzing", p_error: ""
    });

    const mediaResponse = await fetch(clip.storage_url, { cache: "no-store", signal: AbortSignal.timeout(90000) });
    if (!mediaResponse.ok) throw new Error("Kaydedilmiş video dosyası analiz için okunamadı.");
    const media = await mediaResponse.arrayBuffer();
    if (media.byteLength !== bytes) throw new Error("Video dosyasının boyutu doğrulanamadı.");

    const startUpload = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
      method: "POST",
      headers: {
        "x-goog-api-key": key,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(media.byteLength),
        "X-Goog-Upload-Header-Content-Type": mimeType,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ file: { display_name: String(clip.file_name || "AzMet TV clip") } }),
      cache: "no-store",
      signal: AbortSignal.timeout(30000)
    });
    const uploadUrl = startUpload.headers.get("x-goog-upload-url");
    if (!startUpload.ok || !uploadUrl) {
      const raw = await startUpload.text();
      throw new Error("Video analiz servisine devredilemedi: " + raw.slice(0, 260));
    }

    const uploaded = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "x-goog-api-key": key,
        "Content-Length": String(media.byteLength),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
        "Content-Type": mimeType
      },
      body: media,
      cache: "no-store",
      signal: AbortSignal.timeout(90000)
    });
    const fileResult = await uploaded.json();
    if (!uploaded.ok || !fileResult.file?.name || !fileResult.file?.uri) {
      throw new Error("Video analiz servisine yüklenemedi.");
    }
    geminiFileName = fileResult.file.name;

    let readyFile = fileResult.file;
    for (let attempt = 0; readyFile.state === "PROCESSING" && attempt < 30; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      const stateResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/" + geminiFileName, {
        headers: { "x-goog-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(15000)
      });
      if (!stateResponse.ok) throw new Error("Video analiz için işlenemedi.");
      readyFile = await stateResponse.json();
    }
    if (readyFile.state !== "ACTIVE") throw new Error("Video analiz servisi dosyayı hazır duruma getiremedi.");

    const prompt = `Sen AzMet TV® yayın kataloğunun medya tanımlama uzmanısın. Sana bir müzik klibi videosu verildi. Videonun görüntüsünü, ekrandaki yazıları, jeneriği, sanatçı isimlerini, klip içi şarkı başlıklarını ve duyulabilen ses/konuşma işaretlerini incele. Şarkı ve sanatçı bilgisini yalnızca videoda görülen veya duyulan güçlü kanıta dayanarak belirle. İnternetten tahmin etme, benzer şarkı varsayma, belirsiz bilgiyi uydurma. Bir alan kanıtlanamıyorsa boş string veya null döndür. Yıl/telif/yönetmen bilgilerini sadece açık kanıt varsa yaz. Tam şarkı sözlerini kopyalama; yalnızca kimlik belirlemek için gerekli kısa kanıtı özetle. 
Sadece aşağıdaki alanları içeren geçerli JSON döndür:
{
"title":"katalogda gösterilecek klip adı",
"song_title":"şarkının adı",
"artist":"sanatçı veya ortak sanatçılar",
"album":"albüm adı veya boş",
"label":"yapım/label adı veya boş",
"release_year":null,
"director":"yönetmen veya boş",
"genre":"tür veya boş",
"language":"dil veya boş",
"duration_seconds":0,
"description":"kısa, nesnel video özeti",
"credits":"kanıtlı önemli jenerik/katkı bilgileri veya boş",
"confidence":0.0,
"evidence":["videoda görülen/duyulan en fazla 5 somut kanıt"]
}
confidence 0-1 aralığında olsun. Sanatçı/şarkı bilgisi açıkça doğrulanamıyorsa confidence 0.4 altında tut ve alanları boş bırak. Dosya adı tek başına sanatçı/şarkı kimliği kanıtı değildir.`;

    const generated = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [
          { file_data: { mime_type: mimeType, file_uri: readyFile.uri } },
          { text: prompt }
        ] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(90000)
    });
    const generatedBody = await generated.json();
    if (!generated.ok) {
      const providerMessage = String(generatedBody.error?.message || "Klip bilgileri yapay zekâ tarafından çıkarılamadı.");
      const isZeroFreeQuota = generated.status === 429 && /generate_content_free_tier_[a-z_]+/.test(providerMessage) && /limit:\\s*0/.test(providerMessage);
      if (isZeroFreeQuota) {
        throw new Error("Video dosyan kalıcı olarak kaydedildi. Ancak bu Google AI projesinde video analizi için ücretsiz kota 0. AI Studio'da ücretli faturalandırmayı etkinleştirmen veya ücretsiz video analizi kotası bulunan bir proje anahtarı bağlaman gerekiyor.");
      }
      throw new Error(providerMessage.slice(0,480));
    }
    const text = findOutputText(generatedBody);
    const metadata = parseJson(text);

    const safeText = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
    const confidence = Math.max(0, Math.min(1, Number(metadata.confidence) || 0));
    const clean = {
      title: safeText(metadata.title, 180) || String(clip.title || clip.file_name || "Adsız klip"),
      song_title: safeText(metadata.song_title, 180) || "",
      artist: safeText(metadata.artist, 120) || "",
      album: safeText(metadata.album, 180),
      label: safeText(metadata.label, 120),
      release_year: Number.isInteger(metadata.release_year) && metadata.release_year >= 1900 && metadata.release_year <= 2100 ? metadata.release_year : null,
      director: safeText(metadata.director, 120),
      genre: safeText(metadata.genre, 100),
      language: safeText(metadata.language, 80),
      duration_seconds: Math.max(0, Math.min(86400, Math.round(Number(metadata.duration_seconds) || Number(clip.duration_seconds) || 0))),
      description: safeText(metadata.description, 1000),
      credits: safeText(metadata.credits, 1200),
      evidence: Array.isArray(metadata.evidence) ? metadata.evidence.filter((x: unknown) => typeof x === "string").slice(0, 5).map((x: string) => x.slice(0, 240)) : []
    };

    const saved = await rpc("azmet_tv_admin_clip_metadata_update", {
      p_token: cfg.token,
      p_id: clipId,
      p_metadata: clean,
      p_confidence: confidence
    });

    return json({ ok: true, item: saved, metadata: clean, confidence, reviewRecommended: confidence < 0.75 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video analizi tamamlanamadı.";
    try {
      const cfg = config();
      if (cfg && clipId) {
        await rpc("azmet_tv_admin_clip_analysis_status", {
          p_token: cfg.token, p_id: clipId, p_status: "failed", p_error: message.slice(0, 480)
        });
      }
    } catch {}
    return json({ error: message, uploaded: true, analysisStatus: "failed" }, 502);
  } finally {
    if (geminiFileName && key) {
      await fetch("https://generativelanguage.googleapis.com/v1beta/" + geminiFileName, {
        method: "DELETE", headers: { "x-goog-api-key": key }, cache: "no-store"
      }).catch(() => {});
    }
  }
}
