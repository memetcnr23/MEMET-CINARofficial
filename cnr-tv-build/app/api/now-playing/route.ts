import { NextResponse } from "next/server";
import { getInternalClipCatalog } from "@/lib/internal-clip-catalog";
import type { InternalClip } from "@/lib/internal-clip-catalog";
export const dynamic = "force-dynamic";

function dailyShuffle<T>(items: T[], nowMs: number): T[] {
  const dateKey = new Date(nowMs).toISOString().slice(0, 10);
  let seed = 2166136261;
  for (let index = 0; index < dateKey.length; index += 1) {
    seed ^= dateKey.charCodeAt(index);
    seed = Math.imul(seed, 16777619);
  }
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const target = seed % (index + 1);
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function getTimeline(clips: InternalClip[], nowMs: number) {
  const date = new Date(nowMs);
  const startEpoch = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 1000;
  const durations = clips.map((clip) => Math.max(60, clip.durationSeconds || 240));
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  let position = Math.max(0, nowMs / 1000 - startEpoch) % total;
  let index = 0;
  while (index < durations.length - 1 && position >= durations[index]) {
    position -= durations[index];
    index += 1;
  }
  let cursor = nowMs / 1000 - position;
  let pointer = index;
  const upcoming: Array<{ clip: InternalClip; startsAt: string; endsAt: string; offsetSeconds: number }> = [];
  for (let item = 0; item < Math.min(12, clips.length + 1); item += 1) {
    const clip = clips[pointer];
    const duration = durations[pointer];
    upcoming.push({
      clip,
      startsAt: new Date(cursor * 1000).toISOString(),
      endsAt: new Date((cursor + duration) * 1000).toISOString(),
      offsetSeconds: item === 0 ? position : 0
    });
    cursor += duration;
    pointer = (pointer + 1) % clips.length;
  }
  return { upcoming, total };
}

export async function GET() {
  try {
    const sourceClips = await getInternalClipCatalog();
    if (!sourceClips.length) {
      return NextResponse.json({
        error: "AzMet TV klip kütüphanesinde yayınlanabilir video bulunmuyor.",
        code: "INTERNAL_CLIP_LIBRARY_EMPTY"
      }, { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } });
    }
    const now = Date.now();
    const clips = dailyShuffle(sourceClips, now);
    const timeline = getTimeline(clips, now);
    return NextResponse.json({
      source: "AzMet TV internal clip library",
      playback: "direct-blob-mp4",
      serverTime: new Date(now).toISOString(),
      current: timeline.upcoming[0],
      upcoming: timeline.upcoming,
      clips,
      playlistDurationSeconds: timeline.total
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Klip kütüphanesi alınamadı.";
    return NextResponse.json({ error: message, code: "INTERNAL_CLIP_LIBRARY_UNAVAILABLE" }, {
      status: 503,
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  }
}
