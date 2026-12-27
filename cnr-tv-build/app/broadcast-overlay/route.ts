import { brotliDecompressSync } from "node:zlib";
import { AZMET_FULL_BROADCAST_B64 } from "@/lib/azmet-full-broadcast-payload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (AZMET_FULL_BROADCAST_B64.length !== 37140) {
      throw new Error(`AZMET overlay payload size mismatch: ${AZMET_FULL_BROADCAST_B64.length}`);
    }

    const html = brotliDecompressSync(Buffer.from(AZMET_FULL_BROADCAST_B64, "base64")).toString("utf8");
    if (!html.includes("window.AzmetTV") || !html.includes("AZMET_TV") || !html.includes("AZMET TV")) {
      throw new Error("AZMET full broadcast overlay integrity check failed");
    }

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
        "X-AZMET-OVERLAY": "full-broadcast"
      }
    });
  } catch (error) {
    console.error("[AZMET FULL BROADCAST OVERLAY]", error);
    return new Response("AZMET TV broadcast overlay could not be loaded.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }
}
