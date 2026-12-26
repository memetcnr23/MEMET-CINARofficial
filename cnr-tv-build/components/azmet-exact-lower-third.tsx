"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
};

function formatPublishedAt(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul"
  }).format(date);
}

export default function AzMetExactLowerThird({
  clip,
  cycleKey,
}: {
  clip: ClipData;
  cycleKey: number;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const initialCycleSent = useRef(false);

  const data = useMemo(() => {
    const info1 = [
      clip.videoType || "Müzik Videosu",
      clip.category || "",
      formatPublishedAt(clip.publishedAt) ? "YAYIN: " + formatPublishedAt(clip.publishedAt) : "",
    ].filter(Boolean).join("  •  ");

    const info2 = [
      clip.album ? "ALBÜM: " + clip.album : "",
      clip.releaseYear ? "YIL: " + clip.releaseYear : "",
      clip.label ? "YAPIM: " + clip.label : "",
      clip.director ? "YÖNETMEN: " + clip.director : "",
      clip.credits || "",
      clip.publisher ? "KANAL: " + clip.publisher : "",
    ].filter(Boolean).join("  |  ");

    return {
      artist: clip.artist || "Sanatçı bilgisi yok",
      song: clip.songTitle || clip.title || "Şarkı bilgisi yok",
      tag: "ŞİMDİ ÇALIYOR",
      info1,
      info2,
    };
  }, [clip]);

  const send = useCallback((action: "update" | "cycle") => {
    const target = iframeRef.current?.contentWindow;
    if (!target || !ready) return;
    target.postMessage({ source: "AZMET_LT", action, data }, window.location.origin);
  }, [data, ready]);

  useEffect(() => {
    if (!ready) return;
    send("update");
    if (!initialCycleSent.current) {
      initialCycleSent.current = true;
      send("cycle");
    }
  }, [ready, data, send]);

  useEffect(() => {
    if (!ready || cycleKey === 0) return;
    send("cycle");
  }, [cycleKey, ready, send]);

  return (
    <div
      className="azmet-exact-lower-third-host"
      aria-label="AzMet TV klip alt bant animasyonu"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 12,
        overflow: "hidden",
        pointerEvents: "none",
        background: "transparent",
      }}
    >
      <iframe
        ref={iframeRef}
        title="AZMET TV® orijinal 3D alt bant"
        src="/api/azmet-lower-third?manual=1&dur=3.3&hold=4.8&gap=0&loop=0"
        onLoad={() => setReady(true)}
        allow="autoplay"
        scrolling="no"
        style={{
          display: "block",
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          border: 0,
          background: "transparent",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
