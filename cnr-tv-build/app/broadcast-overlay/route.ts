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
    if (
      !html.includes("#tv-corner-bug") ||
      !html.includes("#lt-composition") ||
      !html.includes("#clip-transition-layer") ||
      !html.includes("window.AzmetTV") ||
      !html.includes("background-color: rgba(0, 0, 0, 0) !important;")
    ) {
      throw new Error("Original AzMet TV HTML overlay integrity check failed");
    }

    // The original artwork remains unchanged. These scoped rules keep its full-
    // screen composition inside the exact video-sized iframe viewport.
    const integrationStyle = `
      <style id="azmet-tv-player-frame-integration">
        html, body, #broadcast-root {
          width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;
          margin:0!important;padding:0!important;overflow:hidden!important;
          background:transparent!important;background-color:rgba(0,0,0,0)!important;
          pointer-events:none!important;
        }
        #broadcast-root {position:fixed!important;inset:0!important;width:100%!important;height:100%!important;height:100dvh!important}
        #tv-corner-bug,#lt-anchor,#clip-transition-layer,
        #tv-corner-bug * ,#lt-anchor * ,#clip-transition-layer * {
          pointer-events:none!important;
        }
        #clip-transition-layer {visibility:visible!important;pointer-events:none!important}
      </style>
    `;
    html = html.replace("</head>", integrationStyle + "\\n</head>");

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
