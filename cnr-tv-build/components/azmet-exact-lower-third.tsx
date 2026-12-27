"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";

type ClipData = {
  id: string;
  title: string;
  songTitle?: string;
  artist: string;
  publisher?: string | null;
  category?: string;
  videoType?: string;
  publishedAt?: string | null;
  album?: string | null;
  releaseYear?: number | null;
  label?: string | null;
  director?: string | null;
  credits?: string | null;
  durationSeconds?: number;
};

type Phase = "opening" | "ending" | "hidden";

export default function AzMetExactLowerThird({
  clip,
  cycleKey,
  offsetSeconds = 0,
}: {
  clip: ClipData;
  cycleKey: number;
  offsetSeconds?: number;
}) {
  const [phase, setPhase] = useState<Phase>("hidden");
  const elapsed = Math.max(0, Number.isFinite(offsetSeconds) ? offsetSeconds : 0);

  const meta = useMemo(() => [
    clip.album ? `ALBÜM: ${clip.album}` : "",
    clip.releaseYear ? `YIL: ${clip.releaseYear}` : "",
    clip.label ? `YAPIM: ${clip.label}` : clip.publisher ? `YAYINCI: ${clip.publisher}` : "",
    clip.category || clip.videoType || "",
  ].filter(Boolean).join("  ·  ") || "AZMET TV®  ·  MÜZİK VİDEOSU", [clip]);

  useEffect(() => {
    const duration = Math.max(18, Number(clip.durationSeconds) || 180);
    const remaining = Math.max(0, duration - elapsed);
    const openingVisibleMs = Math.max(0, 9000 - elapsed * 1000);
    let openingTimer: number | undefined;
    if (elapsed < 9) {
      setPhase("opening");
      openingTimer = window.setTimeout(() => setPhase("hidden"), openingVisibleMs);
    } else {
      setPhase("hidden");
    }

    const endDelay = Math.max(openingVisibleMs, Math.max(0, remaining - 9) * 1000);
    const endingTimer = window.setTimeout(() => setPhase("ending"), endDelay);
    const hideTimer = window.setTimeout(() => setPhase("hidden"), endDelay + 9000);

    return () => {
      if (openingTimer !== undefined) window.clearTimeout(openingTimer);
      window.clearTimeout(endingTimer);
      window.clearTimeout(hideTimer);
    };
  }, [clip.id, clip.durationSeconds, cycleKey]);

  if (phase === "hidden") return null;

  return (
    <div
      className="azmet-premium-lt"
      data-phase={phase}
      aria-hidden="true"
      style={{ "--azmet-timeline-offset": phase === "opening" ? `${Math.min(8.99, elapsed)}s` : "0s" } as CSSProperties}
    >
      <div className="azmet-premium-lt__rig">
        <div className="azmet-premium-lt__logo">
          <img src="/azmet-tv-logo.webp" alt="" draggable={false} />
          <span className="azmet-premium-lt__logo-glint" />
        </div>
        <section className="azmet-premium-lt__panel">
          <span className="azmet-premium-lt__topline" />
          <span className="azmet-premium-lt__stamp">AZMET TV<span>®</span> <b>·</b> MUSIC VIDEO IDENTIFICATION</span>
          <div className="azmet-premium-lt__copy">
            <span className="azmet-premium-lt__artist-label">ARTIST / SANATÇI</span>
            <strong className="azmet-premium-lt__artist">{clip.artist || "[ARTIST NAME]"}</strong>
            <span className="azmet-premium-lt__divider" />
            <strong className="azmet-premium-lt__song">{clip.songTitle || clip.title || "[SONG TITLE]"}</strong>
            <span className="azmet-premium-lt__meta">{meta}</span>
          </div>
          <span className="azmet-premium-lt__sweep" />
        </section>
      </div>
    </div>
  );
}
