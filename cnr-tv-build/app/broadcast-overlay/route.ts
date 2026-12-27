import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";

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

  const segments = await Promise.all(files.map(async (file) => {
    const compressed = await readFile(join(base, file));

    // Overlay parts contain a raw DEFLATE stream inside a gzip wrapper.
    // Ignore the inconsistent CRC/ISIZE trailer and decode only the
    // stream itself, so a bad trailer cannot blank the broadcast overlay.
    if (
      compressed.length < 18 ||
      compressed[0] !== 0x1f ||
      compressed[1] !== 0x8b ||
      compressed[2] !== 0x08
    ) {
      throw new Error(`Invalid gzip segment: ${file}`);
    }

    return inflateRawSync(compressed.subarray(10, compressed.length - 8));
  }));

  const html = Buffer.concat(segments);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
