import { NextResponse } from "next/server";
import { brotliDecompressSync } from "node:zlib";
import { AZMET_LOWER_THIRD_BROTLI_BASE64 } from "@/lib/azmet-lower-third-source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const html = brotliDecompressSync(
      Buffer.from(AZMET_LOWER_THIRD_BROTLI_BASE64, "base64")
    );
    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Orijinal AZMET TV alt bant dosyası açılamadı." }, { status: 500 });
  }
}
