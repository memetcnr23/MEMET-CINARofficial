import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const base = join(process.cwd(), "public");
  const files = [
    "azmet-overlay-part01.gz",
    "azmet-overlay-part02.gz",
    "azmet-overlay-part03.gz",
    "azmet-overlay-part04.gz",
  ];
  const segments = await Promise.all(
    files.map(async (file) => gunzipSync(await readFile(join(base, file))))
  );
  const html = Buffer.concat(segments);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
