import { readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const encoded = readFileSync(
      join(process.cwd(), "public", "azmet-tv-transparent-broadcast.br.b64"),
      "utf8"
    ).trim();
    if (encoded.length !== 36412) {
      throw new Error(`AZMET supplied overlay payload length mismatch: ${encoded.length}`);
    }

    const html = brotliDecompressSync(Buffer.from(encoded, "base64")).toString("utf8");
    if (
      !html.includes("window.AzmetTV") ||
      !html.includes("AZMET_TV") ||
      !html.includes("AZMET TV") ||
      !html.includes("backgroundColor = 'rgba(0, 0, 0, 0)'")
    ) {
      throw new Error("AZMET supplied transparent overlay failed integrity validation");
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
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }
}
