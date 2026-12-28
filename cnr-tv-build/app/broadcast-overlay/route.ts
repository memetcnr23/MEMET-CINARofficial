import { brotliDecompressSync } from "node:zlib";
import { AZMET_FULL_BROADCAST_B64 } from "@/lib/azmet-full-broadcast-payload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (AZMET_FULL_BROADCAST_B64.length !== 36412) {
      throw new Error(`AZMET supplied overlay payload size mismatch: ${AZMET_FULL_BROADCAST_B64.length}`);
    }

    const html = brotliDecompressSync(Buffer.from(AZMET_FULL_BROADCAST_B64, "base64")).toString("utf8");
    if (
      !html.includes("window.AzmetTV") ||
      !html.includes("AZMET_TV") ||
      !html.includes("AZMET TV") ||
      !html.includes("backgroundColor = 'rgba(0, 0, 0, 0)'")
    ) {
      throw new Error("AZMET supplied transparent overlay integrity check failed");
    }

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
        "X-AZMET-OVERLAY": "user-supplied-transparent-v2"
      }
    });
  } catch (error) {
    console.error("[AZMET SUPPLIED TRANSPARENT OVERLAY]", error);
    return new Response("AZMET TV transparent broadcast overlay could not be loaded.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
