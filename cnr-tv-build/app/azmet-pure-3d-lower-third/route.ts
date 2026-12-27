import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPECTED_BASE64_LENGTH = 25812;

export async function GET() {
  try {
    const publicDir = path.join(process.cwd(), "public");
    const files = (await readdir(publicDir))
      .map((name) => {
        const match = name.match(/^azmet-pure-3d-lower-third\.part(\d{2})\.b64$/);
        return match ? { name, number: Number(match[1]) } : null;
      })
      .filter((item): item is { name: string; number: number } => Boolean(item && item.number >= 1 && item.number <= 24))
      .sort((a, b) => a.number - b.number);

    if (files.length !== 24 || files.some((file, index) => file.number !== index + 1)) {
      throw new Error(`AZMET lower-third asset is incomplete: found ${files.length}/24 parts`);
    }

    const encoded = (await Promise.all(files.map((file) => readFile(path.join(publicDir, file.name), "utf8")))).join("").replace(/\s+/g, "");
    if (encoded.length !== EXPECTED_BASE64_LENGTH) {
      throw new Error(`AZMET lower-third payload length mismatch: ${encoded.length}`);
    }

    const html = gunzipSync(Buffer.from(encoded, "base64"));
    const source = html.toString("utf8");
    if (!source.includes("window.AzmetLowerThird") || !source.includes("AZMET TV")) {
      throw new Error("AZMET lower-third payload failed integrity validation");
    }

    return new Response(source, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
        "X-AZMET-OVERLAY": "pure-3d"
      }
    });
  } catch (error) {
    console.error("[AZMET LOWER THIRD]", error);
    return new Response("AZMET TV broadcast overlay could not be loaded.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
