import { NextResponse } from "next/server";
import { getInternalClipCatalog } from "@/lib/internal-clip-catalog";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const clips = await getInternalClipCatalog();
    return NextResponse.json({ source: "AzMet TV permanent clip library", clips }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AzMet TV klip kütüphanesi alınamadı.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
