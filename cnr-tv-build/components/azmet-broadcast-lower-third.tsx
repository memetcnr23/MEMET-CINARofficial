"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

type LowerThirdClip = {
  id: string;
  title: string;
  songTitle?: string;
  artist?: string;
  publisher?: string | null;
  category?: string;
  videoType?: string;
  album?: string | null;
  releaseYear?: number | null;
  label?: string | null;
  durationSeconds?: number;
};

type OverlayData = {
  artist: string;
  song: string;
  tag: string;
  info1: string;
  info2: string;
};

export default function AzMetBroadcastLowerThird({
  clip,
  offsetSeconds = 0,
}: {
  clip: LowerThirdClip;
  offsetSeconds?: number;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const loadedRef = useRef(false);
  const activeClipRef = useRef("");
  const visibleClipRef = useRef("");
  const closingRef = useRef(false);
  const latestRef = useRef({ clip, offsetSeconds });

  latestRef.current = { clip, offsetSeconds };

  const overlayData = useMemo<OverlayData>(() => {
    const artist = (clip.artist || "SANATÇI BİLGİSİ YOK").trim();
    const song = (clip.songTitle || clip.title || "ŞİMDİ ÇALIYOR").trim();
    const info1 = [
      clip.album ? `ALBÜM: ${clip.album}` : "",
      clip.releaseYear ? String(clip.releaseYear) : "",
    ].filter(Boolean).join(" · ") || (clip.category || clip.videoType || "RESMÎ MÜZİK VİDEOSU");
    const info2 = [
      clip.label || clip.publisher || "",
      clip.category || clip.videoType || "",
    ].filter(Boolean).join(" · ");
    return {
      artist,
      song,
      tag: "AZMET TV® · ŞİMDİ ÇALIYOR",
      info1,
      info2,
    };
  }, [clip.id, clip.artist, clip.songTitle, clip.title, clip.album, clip.releaseYear, clip.label, clip.publisher, clip.category, clip.videoType]);

  const send = useCallback((action: "show" | "update" | "hide", data?: OverlayData) => {
    const target = frameRef.current?.contentWindow;
    if (!target || typeof window === "undefined") return;
    target.postMessage({ source: "AZMET_LT", action, data }, window.location.origin);
  }, []);

  const openIfAtClipStart = useCallback(() => {
    const current = latestRef.current;
    if (!loadedRef.current || !current.clip.id || visibleClipRef.current === current.clip.id) return;
    const elapsed = Math.max(0, Number(current.offsetSeconds) || 0);
    const duration = Math.max(15, Number(current.clip.durationSeconds) || 180);
    if (elapsed > 3.4 || duration - elapsed <= 3.4) return;
    send("show", overlayData);
    visibleClipRef.current = current.clip.id;
    closingRef.current = false;
  }, [overlayData, send]);

  const handleLoad = useCallback(() => {
    loadedRef.current = true;
    const current = latestRef.current;
    activeClipRef.current = current.clip.id;
    openIfAtClipStart();
  }, [openIfAtClipStart]);

  useEffect(() => {
    if (!clip.id) return;
    if (activeClipRef.current !== clip.id) {
      if (visibleClipRef.current && visibleClipRef.current !== clip.id) {
        send("hide");
      }
      activeClipRef.current = clip.id;
      visibleClipRef.current = "";
      closingRef.current = false;
      openIfAtClipStart();
    }
  }, [clip.id, send, openIfAtClipStart]);

  useEffect(() => {
    if (!loadedRef.current || activeClipRef.current !== clip.id) return;
    const elapsed = Math.max(0, Number(offsetSeconds) || 0);
    const duration = Math.max(15, Number(clip.durationSeconds) || 180);
    const remaining = duration - elapsed;

    if (!visibleClipRef.current && elapsed <= 3.4 && remaining > 3.4) {
      send("show", overlayData);
      visibleClipRef.current = clip.id;
      closingRef.current = false;
    }

    if (visibleClipRef.current === clip.id && remaining <= 3.4 && !closingRef.current) {
      send("hide");
      closingRef.current = true;
    }
  }, [clip.id, clip.durationSeconds, offsetSeconds, overlayData, send]);

  useEffect(() => {
    if (loadedRef.current && visibleClipRef.current === clip.id && !closingRef.current) {
      send("update", overlayData);
    }
  }, [clip.id, overlayData, send]);

  useEffect(() => () => {
    if (visibleClipRef.current) send("hide");
    loadedRef.current = false;
  }, [send]);

  return (
    <iframe
      ref={frameRef}
      className="azmet-pure-3d-lower-third-frame"
      src="/broadcast-overlay?mode=lowerthird&bug=0&auto=0&loop=0&duration=2.6&hold=600&logo=%2Fazmet-mark.webp&wordmark=%2Fazmet-wordmark.webp&scale=0.88&x=62&y=42&v=20261228-transparent-lower-third-v3"
      title={`AZMET TV® alt bant · ${overlayData.artist} · ${overlayData.song}`}
      aria-hidden="true"
      tabIndex={-1}
      loading="eager"
      onLoad={handleLoad}
      referrerPolicy="same-origin"
    />
  );
}
