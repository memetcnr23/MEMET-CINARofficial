import { gunzipSync } from "node:zlib";
import { AZMET_LOWER_THIRD_B64_A } from "@/lib/azmet-lower-third-payload-a";
import { AZMET_LOWER_THIRD_B64_B } from "@/lib/azmet-lower-third-payload-b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Reuse the verified AZMET lower-third payload instead of the broken
    // legacy gzip segments that caused /broadcast-overlay to return HTTP 500.
    const encoded = AZMET_LOWER_THIRD_B64_A + AZMET_LOWER_THIRD_B64_B;
    if (encoded.length !== 25812) {
      throw new Error(`AZMET broadcast overlay payload length mismatch: ${encoded.length}`);
    }

    const html = gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
    if (!html.includes("window.AzmetLowerThird") || !html.includes("AZMET TV")) {
      throw new Error("AZMET broadcast overlay failed integrity validation");
    }

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
        "X-AZMET-OVERLAY": "verified-pure-3d"
      }
    });
  } catch (error) {
    console.error("[AZMET BROADCAST OVERLAY]", error);
    return new Response("AZMET TV broadcast overlay could not be loaded.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }
}
