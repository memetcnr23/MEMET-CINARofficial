"use client";

import Image from "next/image";

export type AzMetLowerThirdPhase = "hidden" | "opening" | "holding" | "closing";

export type AzMetLowerThirdClip = {
  id: string;
  title: string;
  songTitle?: string;
  artist: string;
  publisher?: string | null;
  category: string;
  videoType?: string;
  publishedAt?: string | null;
  album?: string | null;
  releaseYear?: number | null;
  label?: string | null;
  director?: string | null;
  credits?: string | null;
};

export default function AzMetClipLowerThird({
  clip,
  phase,
}: {
  clip: AzMetLowerThirdClip;
  phase: AzMetLowerThirdPhase;
}) {
  const publishedDate = clip.publishedAt && Number.isFinite(new Date(clip.publishedAt).getTime())
    ? new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" }).format(new Date(clip.publishedAt))
    : "";
  const primaryDetails = [
    clip.category ? `KATEGORİ: ${clip.category}` : "",
    clip.videoType ? `FORMAT: ${clip.videoType}` : "",
    publishedDate ? `YOUTUBE YAYINI: ${publishedDate}` : "",
  ].filter(Boolean);

  const secondaryDetails = [
    clip.album ? `ALBÜM: ${clip.album}` : "",
    clip.releaseYear ? `YIL: ${clip.releaseYear}` : "",
    clip.label ? `YAPIM: ${clip.label}` : "",
    clip.director ? `YÖNETMEN: ${clip.director}` : "",
    clip.credits ? `KREDİ: ${clip.credits}` : "",
    clip.publisher ? `YAYINCI: ${clip.publisher}` : "",
  ].filter(Boolean);

  return (
    <div
      className={`azmet-clip-lower-third is-${phase}`}
      data-clip-id={clip.id}
      aria-hidden={phase === "hidden"}
      aria-live="polite"
    >
      <div className="azmet-lt-rig">
        <div className="azmet-lt-logo" data-azmet-motion>
          <span className="azmet-lt-logo-depth" aria-hidden="true" />
          <Image
            src="/azmet-symbol.webp"
            alt=""
            width={176}
            height={220}
            unoptimized
            priority={false}
          />
          <span className="azmet-lt-logo-glint" aria-hidden="true" />
        </div>

        <div className="azmet-lt-nexus" aria-hidden="true" />
        <div className="azmet-lt-spine" data-azmet-motion aria-hidden="true">
          <span />
        </div>
        <div className="azmet-lt-top-rail" data-azmet-motion aria-hidden="true" />
        <div className="azmet-lt-bottom-rail" data-azmet-motion aria-hidden="true" />

        <div className="azmet-lt-panel" data-azmet-motion>
          <div className="azmet-lt-panel-inner">
            <div className="azmet-lt-panel-glow" aria-hidden="true" />
            <div className="azmet-lt-specular" aria-hidden="true" />
            <div className="azmet-lt-brand-stamp">AZMET TV<span>®</span></div>

            <div className="azmet-lt-copy">
              <div className="azmet-lt-artist-mask">
                <div className="azmet-lt-artist-track" data-azmet-motion>
                  <i aria-hidden="true" />
                  <b>{clip.artist || "Bilinmeyen Sanatçı"}</b>
                </div>
              </div>
              <div className="azmet-lt-divider" data-azmet-motion aria-hidden="true" />
              <div className="azmet-lt-title-mask">
                <div className="azmet-lt-title-track" data-azmet-motion>
                  <strong>{clip.songTitle || clip.title || "İsimsiz Klip"}</strong>
                </div>
              </div>
            </div>

            <div className="azmet-lt-equalizer" aria-hidden="true">
              {Array.from({ length: 7 }, (_, index) => (
                <i key={index} style={{ animationDelay: `${index * 0.075}s` }} />
              ))}
            </div>
          </div>
        </div>

        <div className="azmet-lt-top-shelf" data-azmet-motion>
          <div><i aria-hidden="true" /> AZMET TV® <span>·</span> NOW PLAYING</div>
        </div>

        <div className="azmet-lt-bottom-shelf" data-azmet-motion>
          <div className="azmet-lt-detail-track" data-azmet-motion>
            <span>{primaryDetails.join("  ·  ") || "AZMET TV® · MÜZİK YAYINI"}</span>
            <i aria-hidden="true" />
            <span>{secondaryDetails.join("  ·  ") || "AZMET TV® · KLİP YAYINI"}</span>
          </div>
        </div>

        <div className="azmet-lt-endcap" data-azmet-motion aria-hidden="true" />
      </div>
    </div>
  );
}
