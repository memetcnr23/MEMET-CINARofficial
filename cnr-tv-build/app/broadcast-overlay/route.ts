import { createHash } from "node:crypto";
import { brotliDecompressSync } from "node:zlib";
import { AZMET_UPLOADED_OVERLAY_B64, AZMET_UPLOADED_OVERLAY_B64_LENGTH, AZMET_UPLOADED_OVERLAY_SHA256 } from "@/lib/azmet-supplied-overlay-payload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (AZMET_UPLOADED_OVERLAY_B64.length !== AZMET_UPLOADED_OVERLAY_B64_LENGTH) {
      throw new Error(`Uploaded overlay payload size mismatch: ${AZMET_UPLOADED_OVERLAY_B64.length}`);
    }

    const bytes = brotliDecompressSync(Buffer.from(AZMET_UPLOADED_OVERLAY_B64, "base64"));
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== AZMET_UPLOADED_OVERLAY_SHA256) {
      throw new Error("Uploaded overlay SHA-256 integrity check failed");
    }

    let html = bytes.toString("utf8");
    const initialLowerThird = "if (state.mode === 'channel' || state.mode === 'lowerthird') {";
    if (!html.includes(initialLowerThird)) {
      throw new Error("Original overlay startup hook was not found");
    }
    html = html.replace(
      initialLowerThird,
      "if ((state.mode === 'channel' || state.mode === 'lowerthird') && params.get('startHidden') !== '1') {"
    );
    if (
      !html.includes("#tv-corner-bug") ||
      !html.includes("#lt-composition") ||
      !html.includes("#clip-transition-layer") ||
      !html.includes("window.AzmetTV") ||
      !html.includes("background-color: rgba(0, 0, 0, 0) !important;")
    ) {
      throw new Error("Original AzMet TV HTML overlay integrity check failed");
    }

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
        "X-AZMET-OVERLAY": "uploaded-original-html-v3",
        "X-AZMET-OVERLAY-SHA256": digest
      }
    });
  } catch (error) {
    console.error("[AZMET UPLOADED BROADCAST OVERLAY]", error);
    return new Response("AZMET TV original broadcast overlay could not be loaded.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
