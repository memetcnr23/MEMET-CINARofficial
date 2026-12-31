"use client";

import Image from "next/image";
import AdPlacement from "@/components/ad-placement";
import PublicComments from "@/components/public-comments";
import AzMetAI from "@/components/azmet-ai";
import ProfilePortal from "@/components/profile-portal";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Activity, Archive, ArrowUpRight, BadgeCheck, Bell, CalendarDays, CalendarRange, Camera, Captions, Check, CloudSun, MessageCircle,
  ChevronDown, ChevronRight, Clock3, Disc3, ExternalLink, Expand, Heart,
  Home, Info, ListMusic, Menu, Mic2, MonitorPlay, Music2, Newspaper, Pause, Play,
  Radio, Search, Settings, Share2, Signal, Sparkles, Trophy, UserCircle2,
  Users, Volume2, VolumeX, X, Guitar
} from "lucide-react";

type Clip = {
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
  durationSeconds: number;
  playbackUrl?: string;
  thumbnailUrl?: string | null;
  hlsUrl?: string | null;
};
type Artist={slug:string;name:string;genre?:string|null;bio?:string|null;avatar_url?:string|null;cover_url?:string|null;youtube_url?:string|null;instagram_url?:string|null;spotify_url?:string|null;is_verified:boolean;verification_source?:string|null};
type SearchResults={artists:Artist[];clips:Clip[];databaseConnected:boolean};
type TimedClip = {
  clip: Clip;
  startsAt: string;
  endsAt: string;
  offsetSeconds: number;
};
type NowPlaying = {
  source: string;
  serverTime: string;
  current: TimedClip;
  upcoming: TimedClip[];
  clips: Clip[];
  playlistDurationSeconds: number;
};
type MarketData = {
  updatedAt: string;
  usd: null | { rate: number; date: string; previousRate: number | null; changePercent: number | null; direction: "up" | "down" | "flat" | "unknown"; source: string; sourceUrl: string };
  gold: null | { name: string; buy: number; sell: number; changePercent: number | null; changeAmount: number | null; date: string; source: string; sourceUrl: string };
  errors?: string[];
};
type YTPlayer = {
  loadVideoById: (value: string | { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (value: string | { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  getDuration: () => number;
  getVideoLoadedFraction: () => number;
  getIframe?: () => HTMLIFrameElement;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getOptions?: (module?: string) => string[];
  getOption?: (module: string, option: string) => unknown;
  setOption?: (module: string, option: string, value: unknown) => void;
  setVolume?: (volume: number) => void;
  destroy: () => void;
};
type YTReadyEvent = { target: YTPlayer };
type YTStateEvent = { data: number; target: YTPlayer };
type YTErrorEvent = { data: number; target: YTPlayer };
type HlsErrorData = { fatal: boolean; type: string };
type HlsInstance = {
  loadSource: (src: string) => void;
  attachMedia: (media: HTMLMediaElement) => void;
  on: (event: string, callback: (event?: string, data?: HlsErrorData) => void) => void;
  startLoad: () => void;
  recoverMediaError: () => void;
  destroy: () => void;
};
type HlsConstructor = {
  new (options?: Record<string, unknown>): HlsInstance;
  isSupported: () => boolean;
  Events: { MANIFEST_PARSED: string; ERROR: string };
  ErrorTypes: { NETWORK_ERROR: string; MEDIA_ERROR: string };
};
declare global {
  interface Window {
    YT?: {
      Player: new (elementId: string, options: {
        videoId?: string;
        host?: string;
        playerVars?: Record<string, string | number>;
        events?: {
          onReady?: (event: YTReadyEvent) => void;
          onStateChange?: (event: YTStateEvent) => void;
          onApiChange?: (event: YTReadyEvent) => void;
          onError?: (event: YTErrorEvent) => void;
        };
      }) => YTPlayer;
      PlayerState: { PLAYING: number; PAUSED: number; ENDED: number; CUED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
    Hls?: HlsConstructor;
  }
}

const SYMBOL_LOGO = "/azmet-symbol.webp";
const BRAND_NAME = "AzMet TV®";
const HLS_STREAM = "";
// AzMet TV uses only files stored in its own permanent clip library.
// The legacy YouTube player lifecycle is disabled.
const HLS_ONLY = true;

function AzMetWordmark({ width, height }: { width: number; height: number }) {
  return (
    <span className="azmet-wordmark" style={{ width, height }} role="img" aria-label="AzMet TV®">
      <img
        className="azmet-wordmark-image"
        src="/azmet-wordmark.webp"
        alt="AzMet TV®"
        draggable={false}
      />
    </span>
  );
}
const navItems = [
  { label: "Ana Sayfa", href: "/", icon: Home },
  { label: "Canlı Yayın", href: "/canli-yayin", icon: Radio },
  { label: "Yayın Akışı", href: "/yayin-akisi", icon: CalendarDays },
  { label: "Programlar", href: "/programlar", icon: LayersIcon },
  { label: "Yayın Arşivi", href: "/yayin-arsivi", icon: Archive },
  { label: "Yönetim Paneli", href: "/yonetim-paneli", icon: Settings },
  { label: "Müzik Listeleri", href: "/muzik-listeleri", icon: ListMusic },
  { label: "Sanatçılar", href: "/sanatcilar", icon: Users },
  { label: "İletişim", href: "/iletisim", icon: Camera },
  { label: "Klip Arşivi", href: "/klip-arsivi", icon: Disc3 },
  { label: "Haberler", href: "/haberler", icon: Newspaper },
  { label: "AzMet AI", href: "/azmet-ai", icon: Sparkles },
  { label: "Yorumlar", href: "/yorumlar", icon: MessageCircle },
  { label: "Hava Durumu", href: "/hava-durumu", icon: CloudSun },
  { label: "Etkinlikler", href: "/etkinlikler", icon: CalendarRange },
  { label: "İstatistik Merkezi", href: "/istatistikler", icon: Activity },
  { label: "Hakkımızda", href: "/hakkimizda", icon: Info },
  { label: "Profil & Ayarlar", href: "/profil", icon: UserCircle2 },
];
function LayersIcon(props: React.ComponentProps<typeof Activity>) { return <Activity {...props} />; }

const categoryNames = ["Tümü", "Türkçe Pop", "Rap & Trap", "Pop & Dans", "K-Pop", "Global Pop", "Türkçe Rock & Arabesk", "Akustik", "Efkar", "Top 20"];
const programNames = [
  { title: "AzMet Station Deck", subtitle: "Gün boyu müzik kuşağı", time: "Kesintisiz", category: "Türkçe Pop", tone: "red" },
  { title: "Türkçe Pop Hits", subtitle: "En sevilen klipler", time: "14:00", category: "Türkçe Pop", tone: "pink" },
  { title: "AzMet Top 20", subtitle: "Haftanın listesi", time: "16:00", category: "Top 20", tone: "gold" },
  { title: "Yeni Çıkanlar", subtitle: "Klip prömiyerleri", time: "18:00", category: "Pop & Dans", tone: "violet" },
  { title: "K-Pop Zone", subtitle: "Kore pop müziği ve klipleri", time: "19:00", category: "K-Pop", tone: "violet" },
  { title: "Global Music", subtitle: "Dünyadan müzik videoları", time: "21:00", category: "Global Pop", tone: "blue" },
  { title: "Efkar Gecesi", subtitle: "Duygusal şarkılar", time: "20:00", category: "Efkar", tone: "blue" },
  { title: "Akustik Sahne", subtitle: "Sade ve canlı performanslar", time: "22:00", category: "Akustik", tone: "silver" }
];


let azmetYoutubeApiPromise: Promise<void> | null = null;

function loadAzmetYoutubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("YouTube API tarayıcı ortamında kullanılabilir."));
  if (window.YT?.Player) return Promise.resolve();
  if (azmetYoutubeApiPromise) return azmetYoutubeApiPromise;

  azmetYoutubeApiPromise = new Promise<void>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (error) reject(error);
      else if (window.YT?.Player) resolve();
      else reject(new Error("YouTube oynatıcısı yüklenemedi."));
    };
    const timeout = window.setTimeout(() => finish(new Error("YouTube oynatıcısı zamanında yanıt vermedi.")), 18000);

    window.onYouTubeIframeAPIReady = () => {
      try { previousReady?.(); } catch { /* Keep the AZMET loader alive. */ }
      finish();
    };

    let script = document.querySelector<HTMLScriptElement>('script[data-azmet-youtube-api="true"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.dataset.azmetYoutubeApi = "true";
      script.onerror = () => finish(new Error("YouTube oynatıcı dosyası indirilemedi."));
      document.head.appendChild(script);
    }
  }).catch((error) => {
    azmetYoutubeApiPromise = null;
    throw error;
  });

  return azmetYoutubeApiPromise;
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }).format(new Date(value));
}
type NationalDay = { month: number; day: number; label: string };

const nationalDays: NationalDay[] = [
  { month: 3, day: 18, label: "18 Mart Çanakkale Zaferi ve Şehitleri Anma Günü" },
  { month: 4, day: 23, label: "23 Nisan Ulusal Egemenlik ve Çocuk Bayramı" },
  { month: 5, day: 19, label: "19 Mayıs Atatürk'ü Anma, Gençlik ve Spor Bayramı" },
  { month: 7, day: 15, label: "15 Temmuz Demokrasi ve Millî Birlik Günü" },
  { month: 8, day: 30, label: "30 Ağustos Zafer Bayramı" },
  { month: 10, day: 29, label: "29 Ekim Cumhuriyet Bayramı" },
  { month: 11, day: 10, label: "10 Kasım Atatürk'ü Anma Günü" }
];

function getActiveNationalDay(now: Date): NationalDay | null {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "numeric", day: "numeric"
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value || 0);
  const year = part("year");
  const todayUtc = Date.UTC(year, part("month") - 1, part("day"));
  let active: { day: NationalDay; distance: number } | null = null;

  for (const calendarYear of [year - 1, year, year + 1]) {
    for (const day of nationalDays) {
      const eventUtc = Date.UTC(calendarYear, day.month - 1, day.day);
      const distance = Math.round((eventUtc - todayUtc) / 86400000);
      if (distance >= -3 && distance <= 3 && (!active || Math.abs(distance) < Math.abs(active.distance))) {
        active = { day, distance };
      }
    }
  }
  return active?.day || null;
}

function durationText(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(safe / 60) + ":" + String(safe % 60).padStart(2, "0");
}
function broadcastWeatherLabel(code: number) {
  if (code === 0) return "AÇIK";
  if ([1, 2, 3].includes(code)) return "PARÇALI BULUTLU";
  if ([45, 48].includes(code)) return "SİSLİ";
  if ([51, 53, 55, 56, 57].includes(code)) return "ÇİSENTİ";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "YAĞMURLU";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "KARLI";
  if ([95, 96, 99].includes(code)) return "GÖK GÜRÜLTÜLÜ";
  return "DEĞİŞKEN";
}
function tickerTrend(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const arrow = value > 0.005 ? "▲" : value < -0.005 ? "▼" : "•";
  return arrow + " " + (value > 0 ? "+" : "") + value.toFixed(2).replace(".", ",") + "%";
}
function lowerThirdDataForClip(clip: Clip) {
  const rawArtist = clip.artist?.trim() || "";
  const artistMissing = !rawArtist || /^(sanatçı bilgisi yok|artist unknown|unknown|bilinmiyor|n\/a|azmet tv(?:®)?|azmet tv on air|-)$/i.test(rawArtist);
  const titleParts = clip.title.split(/\s+[–—-]\s+/).map((part) => part.trim()).filter(Boolean);
  const artist = artistMissing ? (titleParts.length > 1 ? titleParts[0] : "SANATÇI BİLGİSİ GİRİLMEDİ") : rawArtist;
  const song = clip.songTitle?.trim() || (titleParts.length > 1 ? titleParts.slice(1).join(" — ") : clip.title) || "Müzik Yayını";
  return {
    tag: "YENİ KLİP",
    artist,
    song,
    brand: "AZMET TV®",
    badge: "4K",
    badgeSub: "ULTRA HD",
    info1: "4K MASTER",
    info2: clip.director ? `YÖN. ${clip.director}` : (clip.publisher || clip.label || "CNR MÜZİK YAPIM®")
  };
}
function thumb(_id: string, _quality = "hqdefault") {
  return "/azmet-symbol.webp";
}
function pageTitle(path: string) {
  const match = navItems.find((item) => item.href === path);
  if (match) return match.label;
  if (path.startsWith("/sanatci/")) return "Sanatçı Profili";
  const legalTitles: Record<string,string> = { "/gizlilik-politikasi":"Gizlilik Politikası", "/cerez-politikasi":"Çerez Politikası", "/kullanim-kosullari":"Kullanım Koşulları", "/reklam-ve-gelir":"Reklam & Gelir" };
  return legalTitles[path] || "AzMet TV";
}
function getProgramName(category: string) {
  if (category === "Rap & Trap") return "AzMet Rap & Trap";
  if (category === "Pop & Dans") return "Pop & Dans";
  if (category === "K-Pop") return "K-Pop Zone";
  if (category === "Global Pop") return "Global Music";
  if (category === "Türkçe Rock & Arabesk") return "Türkçe Rock & Arabesk";
  if (category === "Akustik") return "Akustik Sahne";
  if (category === "Efkar") return "Efkar Gecesi";
  return category === "Top 20" ? "AzMet Top 20" : "Türkçe Pop Hits";
}


function AzMetFragmentMark() {
  return (
    <div className="azmet-fragment-mark" role="img" aria-label="AzMet TV sembolü">
      {Array.from({ length: 20 }, (_, index) => {
        const col = index % 4;
        const row = Math.floor(index / 4);
        const dx = ((index * 29) % 116) - 58;
        const dy = ((index * 43) % 126) - 63;
        const rotation = ((index * 17) % 96) - 48;
        return <span key={index} style={{
          "--azmet-col": col, "--azmet-row": row, "--azmet-order": index,
          "--azmet-dx": dx + "px", "--azmet-dy": dy + "px",
          "--azmet-rotation": rotation + "deg"
        } as CSSProperties} />;
      })}
    </div>
  );
}

export default function BroadcastApp() {
  const pathnameRaw = usePathname() || "/";
  const requestedPath = pathnameRaw.replace(/\/+$/, "") || "/";
  const supportedPaths = new Set([
    "/", "/canli-yayin", "/yayin-akisi", "/programlar", "/muzik-listeleri",
    "/sanatcilar", "/klip-arsivi", "/istatistikler", "/hava-durumu", "/haberler",
    "/etkinlikler", "/yorumlar", "/azmet-ai", "/iletisim", "/hakkimizda", "/gizlilik-politikasi",
    "/cerez-politikasi", "/kullanim-kosullari", "/reklam-ve-gelir", "/profil"
  ]);
  // TV browsers sometimes restore stale or malformed deep links. Always recover to the home screen.
  const pathname = supportedPaths.has(requestedPath) || requestedPath.startsWith("/sanatci/")
    ? requestedPath
    : "/";
  const router = useRouter();
  const youtubePlayerRef = useRef<YTPlayer | null>(null);
  const suppliedOverlayHostRef = useRef<HTMLDivElement | null>(null);
  const [suppliedOverlayReady, setSuppliedOverlayReady] = useState(false);
  const hlsVideoRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<{ destroy: () => void } | null>(null);
  const audioMutedRef = useRef(true);
  const nowRef = useRef<NowPlaying | null>(null);
  const serverClockOffsetMsRef = useRef(0);
  const loadedYoutubeClipRef = useRef<string | null>(null);
  const seekedYoutubeClipRef = useRef<string | null>(null);
  const endLowerThirdClipRef = useRef<string | null>(null);
  const clipDurationProbeRunningRef = useRef(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [directorySearch, setDirectorySearch] = useState("");
  const [requestName, setRequestName] = useState("");
  const [requestPhone, setRequestPhone] = useState("");
  const [requestSong, setRequestSong] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [artistDetail, setArtistDetail] = useState<Artist | null>(null);
  const [artistError, setArtistError] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [muted, setMuted] = useState(true);
  const [playerPlaying, setPlayerPlaying] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerVerified, setPlayerVerified] = useState(false);
  const [playerError, setPlayerError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Tümü");
  const [selectedFormat, setSelectedFormat] = useState("Tümü");
  const [scheduleTab, setScheduleTab] = useState("Bugün");
  const [profileTab, setProfileTab] = useState("Hesabım");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [toast, setToast] = useState("");
  const [fullScreen, setFullScreen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [subtitleEnabled, setSubtitleEnabled] = useState(false);
  // Keep server and first client render identical; start the real clock after hydration.
  const [clock, setClock] = useState(() => new Date(0));
  const [weatherData, setWeatherData] = useState<{temperature:number;apparent:number;humidity:number;wind:number;code:number;high:number;low:number}|null>(null);
  const [weatherError, setWeatherError] = useState("");
  const [weatherForecast, setWeatherForecast] = useState<Array<{date:string;high:number;low:number;code:number}>>([]);
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [marketError, setMarketError] = useState("");
  const [newsArticles, setNewsArticles] = useState<Array<{title:string;summary:string;url:string;image:string|null;source:string;category:string;publishedAt:string}>>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState("");
  const [newsUpdatedAt, setNewsUpdatedAt] = useState("");

  const [publicAnalytics, setPublicAnalytics] = useState<{totalViews:number;uniqueSessions:number;viewsLast24h:number;viewsLast7d:number;popularPages:Array<{path:string;views:number}>;updatedAt:string}|null>(null);
  const [publicAnalyticsError, setPublicAnalyticsError] = useState("");

  const activeNationalDay = getActiveNationalDay(clock);
  const clips = nowPlaying?.clips || [];
  const clipDurationProbeCatalogKey = clips.map((clip) => `${clip.id}:${clip.durationSeconds || 0}`).join("|");
  // Use the server-provided upcoming schedule as the local playout clock.
  // This changes the active clip at its exact scheduled boundary even when
  // the API refresh is only needed occasionally to replenish the 12-item queue.
  const scheduleNowMs = clock.getTime() + serverClockOffsetMsRef.current;
  const activeTimedClip = nowPlaying?.upcoming.find((item) => {
    const starts = Date.parse(item.startsAt);
    const ends = Date.parse(item.endsAt);
    return Number.isFinite(starts) && Number.isFinite(ends) && scheduleNowMs >= starts && scheduleNowMs < ends;
  }) || nowPlaying?.current;
  const syncedNowPlaying: NowPlaying | null = nowPlaying && activeTimedClip ? {
    ...nowPlaying,
    serverTime: clock.toISOString(),
    current: {
      ...activeTimedClip,
      offsetSeconds: Math.max(0, (scheduleNowMs - Date.parse(activeTimedClip.startsAt)) / 1000)
    }
  } : nowPlaying;
  const current = syncedNowPlaying?.current.clip;
  const currentStartAt = syncedNowPlaying?.current.startsAt || "";
  const currentScheduleKey = current?.id ? `${current.id}:${currentStartAt}` : "";
  const currentHlsUrl = current?.playbackUrl || current?.hlsUrl || "";
  const hasCurrentClip = Boolean(current?.id);
  // Keep callbacks and the player API pointed at the latest server-aligned schedule.
  nowRef.current = syncedNowPlaying;
  const activeArtistSlug = pathname.startsWith("/sanatci/") ? decodeURIComponent(pathname.slice("/sanatci/".length).split("/")[0] || "") : "";

  useEffect(() => {
    setPlayerError("");
    setPlayerVerified(false);
    setPlayerPlaying(false);
    setPlayerReady(false);
  }, [current?.id, current?.title, current?.artist]);

  // Render the supplied graphics in the same DOM compositor as the video.
  // Stacking a second transparent iframe over Android's video iframe caused
  // the white video-surface bug on some phones.
  useEffect(() => {
    if (pathname !== "/canli-yayin") {
      setSuppliedOverlayReady(false);
      return;
    }
    const host = suppliedOverlayHostRef.current;
    if (!host) return;

    let cancelled = false;
    setSuppliedOverlayReady(false);
    const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
    shadow.replaceChildren();

    const mountOverlay = async () => {
      const url = "/broadcast-overlay?mode=channel&startHidden=1&bug=1&bugLoop=1&bugHold=4.8&bugDur=1.45&bugSolo=1.1&stingerAuto=0&dur=1.35&hold=4.8&brand=AZMET%20TV%C2%AE&badge=4K&badgeSub=ULTRA%20HD&wordmark=%2Fazmet-wordmark.webp&logo=%2Fazmet-mark.webp";
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("AzMet TV yayın grafikleri yüklenemedi.");
      const source = await response.text();
      const parsed = new DOMParser().parseFromString(source, "text/html");
      const originalRoot = parsed.getElementById("broadcast-root");
      const originalScript = parsed.querySelector("script");
      if (!originalRoot || !originalScript) throw new Error("Orijinal AzMet TV grafik yapısı eksik.");

      for (const link of Array.from(parsed.querySelectorAll('link[rel="stylesheet"], link[rel="preconnect"]'))) {
        document.head.appendChild(document.importNode(link, true));
      }
      for (const originalStyle of Array.from(parsed.querySelectorAll("style"))) {
        const style = document.importNode(originalStyle, true) as HTMLStyleElement;
        style.textContent = (style.textContent || "")
          .replace(/:root\b/g, "#broadcast-root")
          .replace(
            /#broadcast-root\s*\{([\s\S]*?)\}/,
            (_match, declarations: string) => "#broadcast-root {" + declarations
              .replace(/position\s*:\s*fixed\s*;/i, "position:absolute;")
              .replace(/width\s*:\s*100vw\s*;/i, "width:100%;")
              .replace(/height\s*:\s*100vh\s*;/i, "height:100%;")
              .replace(/height\s*:\s*100dvh\s*;/i, "height:100%;") + "}"
          )
          .replace(
            /(#tv-corner-bug|#lt-anchor|#clip-transition-layer|#text-measurer)\s*\{([^}]*)\}/g,
            (_match, selector: string, declarations: string) => selector + " {" +
              declarations.replace(/position\s*:\s*fixed\s*;/i, "position:absolute;") + "}"
          );
        shadow.appendChild(style);
      }

      const root = document.importNode(originalRoot, true) as HTMLElement;
      root.style.setProperty("position", "absolute", "important");
      root.style.setProperty("inset", "0", "important");
      root.style.setProperty("width", "100%", "important");
      root.style.setProperty("height", "100%", "important");
      root.style.setProperty("overflow", "hidden", "important");
      shadow.appendChild(root);

      let scriptText = originalScript.textContent || "";
      scriptText = scriptText
        .replaceAll("document.getElementById(", "window.__AZMET_OVERLAY_ROOT__.getElementById(")
        .replaceAll("document.querySelectorAll(", "window.__AZMET_OVERLAY_ROOT__.querySelectorAll(")
        .replaceAll("document.documentElement.clientWidth", "dom.root.clientWidth")
        .replaceAll("document.documentElement.clientHeight", "dom.root.clientHeight")
        .replaceAll("document.documentElement.style", "dom.root.style")
        .replace("const vv = window.visualViewport;", "const vv = null;")
        .replace(
          "const vw = Math.max(240, Math.round((vv && vv.width) || window.innerWidth || dom.root.clientWidth || 1280));",
          "const vw = Math.max(240, Math.round(dom.root.clientWidth || 344));"
        )
        .replace(
          "const vh = Math.max(180, Math.round((vv && vv.height) || window.innerHeight || dom.root.clientHeight || 720));",
          "const vh = Math.max(180, Math.round(dom.root.clientHeight || 193));"
        )
        .replace(
          "        autoCycle: true,\n        loop: true,",
          "        autoCycle: true,\n        loop: false,"
        )
        .replace(
          "const finalBugW = Math.max(112, Math.min(bugMaxW, bugMaxH * 3));",
          "const finalBugW = Math.max(72, Math.min(bugMaxW, bugMaxH * 3));"
        )
        .replace(
          "const params = new URLSearchParams(window.location.search || '');",
          "const params = new URLSearchParams('mode=channel&startHidden=1&bug=1&bugLoop=1&bugHold=4.8&bugDur=1.45&bugSolo=1.1&stingerAuto=0&dur=1.35&hold=4.8&brand=AZMET%20TV%C2%AE&badge=4K&badgeSub=ULTRA%20HD&wordmark=%2Fazmet-wordmark.webp&logo=%2Fazmet-mark.webp');"
        )
        .replace(
          /if \(document\.readyState === 'loading'\) \{[\s\S]*?window\.addEventListener\('load', initBroadcast\);/,
          "initBroadcast();"
        );

      if (cancelled) return;
      (window as Window & { __AZMET_OVERLAY_ROOT__?: ShadowRoot }).__AZMET_OVERLAY_ROOT__ = shadow;
      const executable = document.createElement("script");
      executable.textContent = scriptText;
      shadow.appendChild(executable);
      if (cancelled) return;
      if (!(window as Window & { AzmetTV?: { changeClip?: unknown } }).AzmetTV) {
        throw new Error("AzMet TV animasyon motoru başlatılamadı.");
      }
      setSuppliedOverlayReady(true);
    };

    void mountOverlay().catch((error) => {
      console.error("[AZMET TV NATIVE OVERLAY]", error);
      if (!cancelled) setSuppliedOverlayReady(false);
    });

    return () => {
      cancelled = true;
      shadow.replaceChildren();
      const target = window as Window & { __AZMET_OVERLAY_ROOT__?: ShadowRoot };
      if (target.__AZMET_OVERLAY_ROOT__ === shadow) delete target.__AZMET_OVERLAY_ROOT__;
    };
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/canli-yayin" || !suppliedOverlayReady || !current) return;
    const data = lowerThirdDataForClip(current);
    const offset = syncedNowPlaying?.current.offsetSeconds || 0;

    // A viewer joining in the middle of a song does not replay the intro banner.
    // The metadata is still updated so the end-of-clip banner is correct.
    if (offset > 3) {
      window.postMessage({ source: "AZMET_LT", action: "update", data }, window.location.origin);
      return;
    }

    window.postMessage({
      source: "AZMET_TV",
      action: "changeClip",
      data,
      options: { duration: 1.35 }
    }, window.location.origin);
  }, [pathname, suppliedOverlayReady, currentScheduleKey, current?.title, current?.songTitle, current?.artist, current?.director, current?.publisher, current?.label]);

  // Repeat the same information band once near the end of every clip.
  // The overlay's own animation engine opens, holds for 4.8 s and closes it.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || !suppliedOverlayReady || !current?.id) return;
    const clipId = current.id;
    const clipStartAt = syncedNowPlaying?.current.startsAt || "";
    const clipInstanceKey = `${clipId}:${clipStartAt}`;
    const timer = window.setInterval(() => {
      const active = nowRef.current?.current;
      const activeKey = active ? `${active.clip.id}:${active.startsAt}` : "";
      if (!active || active.clip.id !== clipId || activeKey !== clipInstanceKey || endLowerThirdClipRef.current === clipInstanceKey) return;
      const remaining = Math.max(0, (active.clip.durationSeconds || 180) - active.offsetSeconds);
      if (remaining > 0 && remaining <= 10) {
        endLowerThirdClipRef.current = clipInstanceKey;
        window.postMessage({
          source: "AZMET_TV",
          action: "cycle",
          data: lowerThirdDataForClip(active.clip)
        }, window.location.origin);
      }
    }, 300);
    return () => window.clearInterval(timer);
  }, [pathname, suppliedOverlayReady, currentScheduleKey]);

  useEffect(() => {
    try {
      const key = "cnr-tv-analytics-v1";
      const raw = localStorage.getItem(key);
      const stats = raw ? JSON.parse(raw) as { total?: number; days?: Record<string, number>; routes?: Record<string, number>; startedAt?: string } : {};
      const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
      stats.total = (stats.total || 0) + 1;
      stats.days = stats.days || {};
      stats.routes = stats.routes || {};
      stats.days[day] = (stats.days[day] || 0) + 1;
      stats.routes[pathname] = (stats.routes[pathname] || 0) + 1;
      stats.startedAt = stats.startedAt || new Date().toISOString();
      const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      for (const savedDay of Object.keys(stats.days)) if (savedDay < cutoff) delete stats.days[savedDay];
      localStorage.setItem(key, JSON.stringify(stats));
    } catch { /* Local analytics is optional when storage is unavailable. */ }
  }, [pathname]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let hasLiveData = false;
    let hasRestoredCache = false;
    const restoreLastGoodCatalog = () => {
      if (hasLiveData || hasRestoredCache) return;
      try {
        const saved = localStorage.getItem("cnr-last-good-catalog");
        if (!saved) return;
        const parsed = JSON.parse(saved) as { clips?: Clip[] };
        const clips = Array.isArray(parsed.clips) ? parsed.clips.filter((clip) => clip && typeof clip.id === "string" && typeof clip.durationSeconds === "number") : [];
        if (!clips.length) return;
        const now = Date.now() + serverClockOffsetMsRef.current;
        const durations = clips.map((clip) => Math.max(60, clip.durationSeconds || 180));
        const total = durations.reduce((sum, duration) => sum + duration, 0);
        if (!total) return;
        const midnight = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
        let position = ((now - midnight) / 1000) % total;
        let pointer = 0;
        while (pointer < durations.length - 1 && position >= durations[pointer]) {
          position -= durations[pointer];
          pointer += 1;
        }
        let cursor = now / 1000 - position;
        const upcoming: TimedClip[] = [];
        for (let index = 0; index < Math.min(12, clips.length + 1); index += 1) {
          const clip = clips[pointer];
          const duration = durations[pointer];
          upcoming.push({
            clip,
            startsAt: new Date(cursor * 1000).toISOString(),
            endsAt: new Date((cursor + duration) * 1000).toISOString(),
            offsetSeconds: index === 0 ? position : 0
          });
          cursor += duration;
          pointer = (pointer + 1) % clips.length;
        }
        hasRestoredCache = true;
        setNowPlaying({
          source: "CNR saved synchronized catalog fallback",
          serverTime: new Date(now).toISOString(),
          current: upcoming[0],
          upcoming,
          clips,
          playlistDurationSeconds: total
        });
        setCatalogError("Yayın kataloğu geçici olarak yenilenemiyor. Son başarılı klip listesiyle devam ediliyor.");
      } catch { /* A damaged local cache must never break the broadcast UI. */ }
    };
    const update = async () => {
      const requestStartedAt = Date.now();
      try {
        const response = await fetch("/api/now-playing", { cache: "no-store" });
        const data = await response.json();
        const requestReceivedAt = Date.now();
        if (!response.ok) throw new Error(data.error || "Yayın bilgisi alınamadı.");
        if (cancelled) return;
        const serverTimeMs = Date.parse(data.serverTime);
        if (Number.isFinite(serverTimeMs)) {
          // Estimate the server/client clock delta at the midpoint of the request.
          serverClockOffsetMsRef.current = serverTimeMs - ((requestStartedAt + requestReceivedAt) / 2);
        }
        hasLiveData = true;
        setNowPlaying(data as NowPlaying);
        setClock(new Date(requestReceivedAt));
        setCatalogError("");
        try { localStorage.setItem("cnr-last-good-catalog", JSON.stringify({ clips: data.clips })); } catch {}
      } catch {
        if (!cancelled) restoreLastGoodCatalog();
        if (!cancelled && !hasLiveData) setCatalogError((current) => current || "Yayın kataloğuna şu anda ulaşılamıyor. Bir süre sonra yeniden denenecek.");
      }
    };
    void update();
    const timer = window.setInterval(update, 30 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  // Read the actual duration of every uploaded MP4 before relying on the
  // schedule. Unknown durations used to be treated as four minutes, which
  // made short clips leave a black gap and long clips get cut off.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || !nowPlaying?.clips.length || clipDurationProbeRunningRef.current) return;
    const pendingClips = nowPlaying.clips.filter((clip) =>
      (!Number.isFinite(clip.durationSeconds) || clip.durationSeconds < 60) &&
      clip.id !== current?.id &&
      Boolean(clip.playbackUrl || clip.hlsUrl)
    );
    if (!pendingClips.length) return;

    clipDurationProbeRunningRef.current = true;
    let cancelled = false;
    let updatedAny = false;
    let index = 0;
    let timeoutId: number | null = null;
    let metadataHandler: (() => void) | null = null;
    let errorHandler: (() => void) | null = null;

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;
    probe.setAttribute("aria-hidden", "true");
    Object.assign(probe.style, {
      position: "fixed",
      left: "-10000px",
      top: "0",
      width: "1px",
      height: "1px",
      opacity: "0",
      pointerEvents: "none"
    });
    document.body.appendChild(probe);

    const detachCurrent = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (metadataHandler) probe.removeEventListener("loadedmetadata", metadataHandler);
      if (metadataHandler) probe.removeEventListener("durationchange", metadataHandler);
      if (errorHandler) probe.removeEventListener("error", errorHandler);
      metadataHandler = null;
      errorHandler = null;
    };

    const releaseCurrentSource = () => {
      detachCurrent();
      probe.pause();
      probe.removeAttribute("src");
      probe.load();
    };

    const finish = async () => {
      releaseCurrentSource();
      probe.remove();
      clipDurationProbeRunningRef.current = false;
      if (cancelled || !updatedAny) return;

      try {
        const response = await fetch("/api/now-playing", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const data = await response.json() as NowPlaying;
        const serverTime = Date.parse(data.serverTime);
        if (Number.isFinite(serverTime)) serverClockOffsetMsRef.current = serverTime - Date.now();
        if (!cancelled) {
          setNowPlaying(data);
          setClock(new Date());
        }
      } catch {
        // The normal 30-second catalogue refresh will retry synchronization.
      }
    };

    const probeNext = () => {
      if (cancelled) return;
      if (index >= pendingClips.length) {
        void finish();
        return;
      }

      const clip = pendingClips[index++];
      let settled = false;

      const advance = async (rawDuration: number) => {
        if (settled) return;
        settled = true;
        detachCurrent();

        const durationSeconds = Math.round(rawDuration);
        if (Number.isFinite(durationSeconds) && durationSeconds >= 60 && durationSeconds <= 7200) {
          try {
            const response = await fetch("/api/clips/duration", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: clip.id, duration_seconds: durationSeconds })
            });
            if (response.ok) {
              const result = await response.json() as { updated?: boolean };
              updatedAny = updatedAny || result.updated === true;
            }
          } catch {
            // A later page visit can safely retry this metadata probe.
          }
        }

        if (cancelled) return;
        releaseCurrentSource();
        window.setTimeout(probeNext, 100);
      };

      metadataHandler = () => void advance(probe.duration);
      errorHandler = () => void advance(0);
      probe.addEventListener("loadedmetadata", metadataHandler);
      probe.addEventListener("durationchange", metadataHandler);
      probe.addEventListener("error", errorHandler);
      timeoutId = window.setTimeout(() => void advance(0), 15000);

      try {
        probe.src = clip.playbackUrl || clip.hlsUrl || "";
        probe.load();
      } catch {
        void advance(0);
      }
    };

    probeNext();

    return () => {
      cancelled = true;
      releaseCurrentSource();
      probe.remove();
      clipDurationProbeRunningRef.current = false;
    };
  }, [pathname, clipDurationProbeCatalogKey, current?.id]);

  useEffect(() => {
    setClock(new Date());
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadWeather = async () => {
      try {
        const response = await fetch("/api/weather?lat=38.3554&lon=38.3095", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Meteoroloji verisi alınamadı.");
        if (!cancelled) {
          setWeatherData({ temperature:data.current.temperature_2m, apparent:data.current.apparent_temperature, humidity:data.current.relative_humidity_2m, wind:data.current.wind_speed_10m, code:data.current.weather_code, high:data.daily.temperature_2m_max[0], low:data.daily.temperature_2m_min[0] });
          setWeatherForecast((data.daily?.time || []).map((date:string,index:number)=>({date,high:Number(data.daily.temperature_2m_max[index]),low:Number(data.daily.temperature_2m_min[index]),code:Number(data.daily.weather_code?.[index] ?? 0)})));
          setWeatherError("");
        }
      } catch (error) { if (!cancelled) setWeatherError(error instanceof Error ? error.message : "Hava durumu verisine ulaşılamadı."); }
    };
    void loadWeather();
    const timer = window.setInterval(loadWeather, 10 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadMarket = async () => {
      try {
        const response = await fetch("/api/market", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Kur ve altın verileri alınamadı.");
        if (!cancelled) { setMarketData(data as MarketData); setMarketError(""); }
      } catch (error) {
        if (!cancelled) setMarketError(error instanceof Error ? error.message : "Piyasa verisine ulaşılamadı.");
      }
    };
    void loadMarket();
    const timer = window.setInterval(loadMarket, 15 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);


  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/artists", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Sanatçı kataloğu alınamadı.");
        if (!cancelled) { setArtists(Array.isArray(data.artists) ? data.artists : []); setArtistError(""); }
      } catch (error) {
        if (!cancelled) setArtistError(error instanceof Error ? error.message : "Sanatçı kataloğuna ulaşılamadı.");
      }
    };
    void load();
    const timer = window.setInterval(load, 60000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!activeArtistSlug) { setArtistDetail(null); setArtistError(""); return; }
    let cancelled = false;
    fetch("/api/artists/" + encodeURIComponent(activeArtistSlug), { cache: "no-store" })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Sanatçı profili bulunamadı."); return data.artist as Artist; })
      .then((artist) => { if (!cancelled) { setArtistDetail(artist); setArtistError(""); } })
      .catch((error: unknown) => { if (!cancelled) { setArtistDetail(null); setArtistError(error instanceof Error ? error.message : "Sanatçı profili yüklenemedi."); } });
    return () => { cancelled = true; };
  }, [activeArtistSlug]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!searchOpen || query.length < 2) { setSearchResults(null); setSearchLoading(false); return; }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const response = await fetch("/api/search?q=" + encodeURIComponent(query), { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Arama tamamlanamadı.");
        if (!cancelled) setSearchResults(data as SearchResults);
      } catch {
        if (!cancelled) setSearchResults({ artists: [], clips: [], databaseConnected: false });
      } finally { if (!cancelled) setSearchLoading(false); }
    }, 600);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [searchOpen, searchQuery]);

  useEffect(() => {
    const query = directorySearch.trim();
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const url = query.length >= 2 ? "/api/artists?q=" + encodeURIComponent(query) : "/api/artists";
        const response = await fetch(url, { cache: "no-store" });
        const data = await response.json();
        if (response.ok && !cancelled) setArtists(Array.isArray(data.artists) ? data.artists : []);
      } catch { /* Keep last successfully loaded results. */ }
    }, query.length >= 2 ? 650 : 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [directorySearch]);

  useEffect(() => {
    try {
      const savedFavorites: unknown = JSON.parse(localStorage.getItem("cnr-favorites") || "[]");
      setFavorites(Array.isArray(savedFavorites) ? savedFavorites.filter((item): item is string => typeof item === "string") : []);
    } catch { setFavorites([]); }
    try { setDarkMode(localStorage.getItem("cnr-dark-mode") !== "false"); } catch {}
    try {
      const savedSoundEnabled = localStorage.getItem("cnr-sound") === "true";
      audioMutedRef.current = !savedSoundEnabled;
      setMuted(!savedSoundEnabled);
      setSoundEnabled(savedSoundEnabled);
    } catch {}
    try { setSubtitleEnabled(localStorage.getItem("cnr-subtitles-enabled") === "true"); } catch {}
  }, []);

  const toggleSubtitles = () => {
    const next = !subtitleEnabled;
    if (currentHlsUrl) {
      const tracks = hlsVideoRef.current?.textTracks;
      if (!tracks || tracks.length === 0) {
        notify("Bu HLS yayın kaynağında altyazı parçası bulunmuyor.");
        return;
      }
      for (let i = 0; i < tracks.length; i += 1) {
        tracks[i].mode = next ? "showing" : "disabled";
      }
    } else {
      const player = youtubePlayerRef.current;
      if (!player || !playerReady) {
        notify("Altyazı ayarı için oynatıcı hazırlanıyor.");
        return;
      }
      try {
        player.setOption?.("captions", "track", next ? { languageCode: "tr" } : {});
      } catch {
        notify("Bu klipte Türkçe altyazı seçeneği bulunmuyor.");
        return;
      }
    }
    setSubtitleEnabled(next);
    try { localStorage.setItem("cnr-subtitles-enabled", String(next)); } catch {}
  };

  // HLS-first playback: prefer hls.js on MSE-capable browsers, then native HLS.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || !currentHlsUrl) return;
    let disposed = false;
    let started = false;
    let localHls: HlsInstance | null = null;
    const video = hlsVideoRef.current;
    if (!video) return;

    setPlayerReady(false);
    setPlayerPlaying(false);
    video.playsInline = true;
    video.muted = audioMutedRef.current;

    const alignToSchedule = () => {
      if (HLS_STREAM) return;
      const data = nowRef.current;
      const item = data?.current;
      if (!item) return;
      const serverTime = Date.parse(data.serverTime);
      const elapsed = Number.isFinite(serverTime) ? Math.max(0, (Date.now() - serverTime) / 1000) : 0;
      const target = Math.max(0, item.offsetSeconds + elapsed);
      if (Number.isFinite(video.duration) && target < video.duration - 0.5) {
        try { video.currentTime = target; } catch { /* Metadata may still be settling. */ }
      }
    };

    const startPlayback = () => {
      if (disposed || started || video.readyState < HTMLMediaElement.HAVE_METADATA) return;
      started = true;
      alignToSchedule();
      const actualDuration = Number(video.duration);
      const activeClipId = nowRef.current?.current.clip.id;
      if (activeClipId && Number.isFinite(actualDuration) && actualDuration >= 60 && actualDuration <= 7200) {
        void fetch("/api/clips/duration", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: activeClipId, duration_seconds: Math.round(actualDuration) })
        }).then(async () => {
          const response = await fetch("/api/now-playing", { cache: "no-store" });
          if (!response.ok) return;
          const data = await response.json() as NowPlaying;
          const serverTime = Date.parse(data.serverTime);
          if (Number.isFinite(serverTime)) serverClockOffsetMsRef.current = serverTime - Date.now();
          setNowPlaying(data);
          setClock(new Date());
        }).catch(() => undefined);
      }
      setPlayerReady(true);
      // Preserve the viewer's sound choice across every MP4 source change.
      video.muted = audioMutedRef.current;
      void video.play()
        .then(() => { if (!disposed) setPlayerPlaying(true); })
        .catch(() => { if (!disposed) notify("AzMet TV klibi hazır. Oynatmayı başlatmak için ekrana dokunun."); });
    };

    const onMetadata = () => startPlayback();
    const onVideoError = () => {
      if (!disposed) {
        setPlayerReady(false);
        setPlayerPlaying(false);
        notify("HLS kaynağı yüklenemedi. Manifest adresini, segmentleri ve CORS ayarlarını kontrol edin.");
      }
    };
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("error", onVideoError);

    const isHlsManifest = /\.m3u8(?:$|[?#])/i.test(currentHlsUrl);
    const attachHls = () => {
      if (disposed) return;
      if (!isHlsManifest) {
        video.src = currentHlsUrl;
        video.load();
        return;
      }
      const HlsPlayer = window.Hls;

      if (HlsPlayer?.isSupported()) {
        localHls = new HlsPlayer({
          enableWorker: true,
          lowLatencyMode: Boolean(HLS_STREAM),
          backBufferLength: 60,
          maxBufferLength: 30
        });
        hlsInstanceRef.current = localHls;
        localHls.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
          if (video.readyState >= HTMLMediaElement.HAVE_METADATA) startPlayback();
        });
        localHls.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (disposed || !data || !data.fatal) return;
          if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) localHls?.startLoad();
          else if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR) localHls?.recoverMediaError();
          else {
            setPlayerReady(false);
            setPlayerPlaying(false);
            notify("HLS oynatıcı kritik bir hata aldı. Yayın kaynağını kontrol edin.");
          }
        });
        localHls.loadSource(currentHlsUrl);
        localHls.attachMedia(video);
        return;
      }

      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = currentHlsUrl;
        video.load();
        return;
      }

      notify("Bu cihaz HLS oynatmayı desteklemiyor.");
    };

    const ensureHls = () => {
      if (disposed) return;
      if (!isHlsManifest) {
        attachHls();
        return;
      }
      if (window.Hls) {
        attachHls();
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>('script[data-cnr-hls="true"]');
      if (existing) {
        existing.addEventListener("load", attachHls, { once: true });
        existing.addEventListener("error", onVideoError, { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js";
      script.async = true;
      script.dataset.cnrHls = "true";
      script.onload = attachHls;
      script.onerror = onVideoError;
      document.head.appendChild(script);
    };
    ensureHls();

    return () => {
      disposed = true;
      video.pause();
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("error", onVideoError);
      video.removeAttribute("src");
      video.load();
      localHls?.destroy();
      if (hlsInstanceRef.current === localHls) hlsInstanceRef.current = null;
      setPlayerReady(false);
      setPlayerPlaying(false);
      setPlayerVerified(false);
    };
  }, [pathname, currentHlsUrl, syncedNowPlaying?.current.clip.id]);

  // Keep each HLS VOD clip aligned to the channel clock without reloading its manifest.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || !currentHlsUrl || HLS_STREAM || !playerReady) return;
    const sync = () => {
      const data = nowRef.current;
      const item = data?.current;
      const video = hlsVideoRef.current;
      if (!data || !item || !video || !Number.isFinite(video.duration)) return;
      const serverTime = Date.parse(data.serverTime);
      const elapsed = Number.isFinite(serverTime) ? Math.max(0, (Date.now() - serverTime) / 1000) : 0;
      const target = Math.max(0, item.offsetSeconds + elapsed);
      if (target < video.duration - 0.5 && Math.abs(video.currentTime - target) > 4) {
        try { video.currentTime = target; } catch { /* Ignore transient seek errors. */ }
      }
      if (video.paused) void video.play().catch(() => undefined);
    };
    sync();
    const timer = window.setInterval(sync, 12000);
    return () => window.clearInterval(timer);
  }, [pathname, currentHlsUrl, currentScheduleKey, playerReady]);

  // Mount one YouTube player for the whole live session. Replacing the iframe
  // at every clip boundary was the Android failure: the old iframe could be
  // removed while Chrome was still finalizing its media surface.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || HLS_ONLY || currentHlsUrl || !hasCurrentClip) {
      if (pathname !== "/canli-yayin" || HLS_ONLY || currentHlsUrl) {
        youtubePlayerRef.current?.destroy();
        youtubePlayerRef.current = null;
        loadedYoutubeClipRef.current = null;
        seekedYoutubeClipRef.current = null;
        setPlayerReady(false);
        setPlayerPlaying(false);
        setPlayerVerified(false);
      }
      return;
    }
    if (youtubePlayerRef.current) return;

    let disposed = false;
    let player: YTPlayer | null = null;
    const initialClipId = current?.id;
    const initialScheduleKey = currentScheduleKey;
    if (!initialClipId || !initialScheduleKey) return;

    setPlayerReady(false);
    setPlayerPlaying(false);
    setPlayerVerified(false);
    setPlayerError("");

    loadAzmetYoutubeApi().then(() => {
      if (disposed) return;
      const api = window.YT;
      const mount = document.getElementById("cnr-live-player");
      if (!api?.Player || !(mount instanceof HTMLDivElement)) {
        throw new Error("Video oynatıcı alanı hazırlanamadı.");
      }

      player = new api.Player("cnr-live-player", {
        videoId: initialClipId,
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          disablekb: 1,
          rel: 0,
          playsinline: 1,
          fs: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          cc_load_policy: 0,
          hl: "tr",
          enablejsapi: 1,
          origin: window.location.origin
        },
        events: {
          onReady: (event) => {
            if (disposed) {
              event.target.destroy();
              return;
            }
            youtubePlayerRef.current = event.target;
            loadedYoutubeClipRef.current = initialScheduleKey;
            seekedYoutubeClipRef.current = null;
            const iframe = event.target.getIframe?.();
            if (iframe) {
              iframe.referrerPolicy = "origin";
              iframe.allow = "autoplay; encrypted-media; picture-in-picture";
              iframe.title = "AzMet TV canlı müzik yayını";
              iframe.tabIndex = -1;
              iframe.style.setProperty("pointer-events", "none", "important");
              iframe.style.setProperty("touch-action", "none", "important");
              iframe.style.setProperty("visibility", "visible", "important");
              iframe.setAttribute("aria-hidden", "true");
            }
            event.target.mute();
            event.target.setVolume?.(0);
            setMuted(true);
            setPlayerReady(true);
            event.target.playVideo();
          },
          onStateChange: (event) => {
            if (disposed) return;
            const states = window.YT?.PlayerState;
            if (states && event.data === states.PLAYING) {
              setPlayerError("");
              setPlayerReady(true);
              setPlayerPlaying(true);
              setPlayerVerified(true);

              // Join the same scheduled point after the first frame is decoding.
              const active = nowRef.current?.current;
              const activeId = active?.clip.id;
              const activeKey = active ? `${active.clip.id}:${active.startsAt}` : "";
              if (active && activeId && activeKey && seekedYoutubeClipRef.current !== activeKey) {
                seekedYoutubeClipRef.current = activeKey;
                const offset = Math.max(0, active.offsetSeconds || 0);
                if (offset > 1.5) {
                  window.setTimeout(() => {
                    const latest = nowRef.current?.current;
                    if (disposed || !latest || latest.clip.id !== activeId || `${latest.clip.id}:${latest.startsAt}` !== activeKey) return;
                    const duration = event.target.getDuration();
                    const target = Math.min(offset, Math.max(0, duration - 2));
                    try {
                      if (target > 1.5 && Math.abs(event.target.getCurrentTime() - target) > 1.5) {
                        event.target.seekTo(target, true);
                      }
                    } catch { /* A device can reject one seek; the next scheduled clip still runs. */ }
                  }, 650);
                }
              }
            } else if (states && event.data === states.ENDED) {
              setPlayerPlaying(false);
              const endedScheduleKey = loadedYoutubeClipRef.current;
              window.setTimeout(() => {
                const active = nowRef.current?.current;
                const activeKey = active ? `${active.clip.id}:${active.startsAt}` : "";
                if (disposed || !endedScheduleKey || loadedYoutubeClipRef.current !== endedScheduleKey || activeKey !== endedScheduleKey) return;
                if (event.target.getPlayerState() === states.ENDED) {
                  setPlayerVerified(false);
                  const iframe = event.target.getIframe?.();
                  iframe?.style.setProperty("visibility", "hidden", "important");
                }
              }, 120);
            } else if (states && (event.data === states.PAUSED || event.data === states.CUED)) {
              setPlayerPlaying(false);
            }
          },
          onError: (event) => {
            if (disposed) return;
            const active = nowRef.current?.current;
            const activeKey = active ? `${active.clip.id}:${active.startsAt}` : "";
            if (loadedYoutubeClipRef.current && activeKey && loadedYoutubeClipRef.current !== activeKey) return;
            // Keep the app and live schedule alive if a single YouTube clip fails.
            // The persistent player remains available for the next scheduled item.
            setPlayerReady(true);
            setPlayerPlaying(false);
            setPlayerVerified(false);
            const iframe = event.target.getIframe?.();
            iframe?.style.setProperty("visibility", "hidden", "important");
          }
        }
      });
      youtubePlayerRef.current = player;
    }).catch((error) => {
      if (disposed) return;
      setPlayerReady(false);
      setPlayerPlaying(false);
      setPlayerVerified(false);
      setPlayerError(error instanceof Error ? error.message : "YouTube oynatıcı yüklenemedi.");
    });

    return () => {
      disposed = true;
      if (youtubePlayerRef.current === player) youtubePlayerRef.current = null;
      loadedYoutubeClipRef.current = null;
      seekedYoutubeClipRef.current = null;
      try { player?.destroy(); } catch { /* Ignore an iframe already removed by navigation. */ }
    };
  }, [pathname, currentHlsUrl, hasCurrentClip]);

  // Change the media inside the persistent iframe instead of recreating the
  // iframe. This keeps the browser media surface alive across every clip.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || currentHlsUrl || !playerReady || !current?.id || !currentScheduleKey) return;
    const player = youtubePlayerRef.current;
    if (!player || loadedYoutubeClipRef.current === currentScheduleKey) return;

    setPlayerPlaying(false);
    setPlayerVerified(false);
    setPlayerError("");
    seekedYoutubeClipRef.current = null;
    loadedYoutubeClipRef.current = currentScheduleKey;
    const iframe = player.getIframe?.();
    iframe?.style.setProperty("visibility", "visible", "important");
    try {
      player.loadVideoById(current.id);
    } catch {
      loadedYoutubeClipRef.current = null;
    }
  }, [pathname, currentScheduleKey, current?.id, currentHlsUrl, playerReady]);

  // Correct small drift against the same server-derived schedule on all devices.
  useEffect(() => {
    if (pathname !== "/canli-yayin" || currentHlsUrl || !playerReady || !playerVerified) return;
    const sync = () => {
      const player = youtubePlayerRef.current;
      const item = nowRef.current?.current;
      if (!player || !item) return;
      try {
        if (player.getPlayerState() !== window.YT?.PlayerState.PLAYING) {
          player.playVideo();
          return;
        }
        const target = Math.max(0, item.offsetSeconds || 0);
        const duration = player.getDuration();
        if (target > 2 && target < duration - 2 && Math.abs(player.getCurrentTime() - target) > 6) {
          player.seekTo(target, true);
        }
      } catch { /* Retry at the next server-clock sync. */ }
    };
    const timer = window.setInterval(sync, 30000);
    return () => window.clearInterval(timer);
  }, [pathname, currentScheduleKey, current?.id, currentHlsUrl, playerReady, playerVerified]);

  useEffect(() => {
    const onFullscreen = () => setFullScreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);



  const filteredClips = useMemo(() => clips.filter((clip) => {
    const categoryMatches = selectedCategory === "Tümü" || selectedCategory === "Top 20" || clip.category === selectedCategory;
    const formatMatches = selectedFormat === "Tümü" || (clip.videoType || "Müzik Videosu") === selectedFormat;
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return categoryMatches && formatMatches && (!query || (clip.title + " " + clip.artist + " " + clip.category + " " + (clip.videoType || "")).toLocaleLowerCase("tr-TR").includes(query));
  }), [clips, selectedCategory, selectedFormat, searchQuery]);

  const uniqueArtists = useMemo(() => {
    const seen = new Set<string>();
    return clips.filter((clip) => {
      const key = clip.artist.trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 12);
  }, [clips]);

  useEffect(() => {
    if (pathname !== "/haberler") return;
    let cancelled = false;
    const loadNews = async () => {
      setNewsLoading(true);
      try {
        const response = await fetch("/api/news", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Haber akışı alınamadı.");
        if (!cancelled) { setNewsArticles(Array.isArray(data.articles) ? data.articles : []); setNewsUpdatedAt(data.updatedAt || ""); setNewsError(data.articles?.length ? "" : "Şu anda haber kaynağından içerik alınamıyor."); }
      } catch (error) { if (!cancelled) setNewsError(error instanceof Error ? error.message : "Haberler yüklenemedi."); }
      finally { if (!cancelled) setNewsLoading(false); }
    };
    void loadNews();
    const timer = window.setInterval(loadNews, 5 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/istatistikler") return;
    let cancelled = false;
    const loadAnalytics = async () => {
      try {
        const response = await fetch("/api/public-analytics", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Analitik verisi alınamadı.");
        if (!cancelled) { setPublicAnalytics(data); setPublicAnalyticsError(""); }
      } catch (error) {
        if (!cancelled) setPublicAnalyticsError(error instanceof Error ? error.message : "Analitik verisine ulaşılamadı.");
      }
    };
    void loadAnalytics();
    const timer = window.setInterval(loadAnalytics, 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [pathname]);

  const visibleArtists = useMemo(() => {
    const query = directorySearch.trim().toLocaleLowerCase("tr-TR");
    return artists.filter((artist) => !query || (artist.name + " " + (artist.genre || "")).toLocaleLowerCase("tr-TR").includes(query));
  }, [artists, directorySearch]);

  const togglePlayPause = () => {
    const video = currentHlsUrl ? hlsVideoRef.current : null;
    if (video) {
      if (video.paused) void video.play().then(() => setPlayerPlaying(true)).catch(() => notify("Yayın başlatılamadı."));
      else { video.pause(); setPlayerPlaying(false); }
      return;
    }
    if (HLS_ONLY && !currentHlsUrl) { notify("AzMet TV klip kütüphanesi yükleniyor."); return; }
    const player = youtubePlayerRef.current;
    if (!player || !playerReady) { notify("Oynatıcı hazırlanıyor."); return; }
    if (player.getPlayerState() === window.YT?.PlayerState.PLAYING) player.pauseVideo();
    else { setPlayerError(""); player.playVideo(); }
  };

  const toggleMute = () => {
    const video = currentHlsUrl ? hlsVideoRef.current : null;
    if (currentHlsUrl) {
      if (!video) { notify("Ses kontrolü hazırlanıyor."); return; }
      const nextMuted = !video.muted;
      video.muted = nextMuted;
      audioMutedRef.current = nextMuted;
      setMuted(nextMuted);
      setSoundEnabled(!nextMuted);
      try { localStorage.setItem("cnr-sound", String(!nextMuted)); } catch {}
      if (!nextMuted && video.paused) {
        void video.play().catch(() => notify("Ses açıldı; yayını başlatmak için ekrana dokunun."));
      }
      return;
    }

    const player = youtubePlayerRef.current;
    if (!player || !playerReady) { notify("Ses kontrolü için oynatıcı hazırlanıyor."); return; }
    const nextMuted = !player.isMuted();
    if (nextMuted) player.mute();
    else { player.unMute(); player.setVolume?.(100); }
    audioMutedRef.current = nextMuted;
    setMuted(nextMuted);
    setSoundEnabled(!nextMuted);
    try { localStorage.setItem("cnr-sound", String(!nextMuted)); } catch {}
  };

  const toggleSoundPreference = () => {
    const next = !soundEnabled;
    const video = currentHlsUrl ? hlsVideoRef.current : null;
    if (video) {
      video.muted = !next;
      audioMutedRef.current = !next;
      setMuted(!next);
      if (next && video.paused) void video.play().then(() => setPlayerPlaying(true)).catch(() => notify("Ses tercihi kaydedildi. Oynatmayı başlatmak için ekrana dokunun."));
    } else if (youtubePlayerRef.current) {
      if (next) { youtubePlayerRef.current.unMute(); youtubePlayerRef.current.setVolume?.(100); }
      else youtubePlayerRef.current.mute();
      audioMutedRef.current = !next;
      setMuted(!next);
    } else {
      audioMutedRef.current = !next;
      setMuted(!next);
      notify(next ? "Ses tercihi kaydedildi. Canlı yayında ses açma tarayıcı izni gerektirebilir." : "Sessiz yayın tercihi kaydedildi.");
    }
    setSoundEnabled(next);
    try { localStorage.setItem("cnr-sound", String(next)); } catch { notify("Ses değişti ancak tarayıcı tercihi kaydedemedi."); }
  };

  const startWithSound = () => {
    const video = currentHlsUrl ? hlsVideoRef.current : null;
    if (video) { video.muted = false; audioMutedRef.current = false; setMuted(false); setSoundEnabled(true); localStorage.setItem("cnr-sound", "true"); void video.play().then(() => setPlayerPlaying(true)).catch(() => notify("Oynatma başlatılamadı. Yeniden deneyin.")); return; }
    if (HLS_ONLY && !currentHlsUrl) { notify("Yayın için AzMet TV klip kütüphanesinde oynatılabilir video gerekli."); return; }
    const player = youtubePlayerRef.current;
    if (!player || !playerReady) {
      notify("Canlı yayın hazırlanıyor. Birkaç saniye sonra tekrar deneyin.");
      return;
    }
    player.unMute();
    player.setVolume?.(100);
    player.playVideo();
    audioMutedRef.current = false;
    setMuted(false);
    setSoundEnabled(true);
    localStorage.setItem("cnr-sound", "true");
  };

  const returnToLive = () => {
    if (HLS_ONLY && !currentHlsUrl) { notify("Canlı yayın kaynağı henüz yapılandırılmadı."); return; }
    const video = currentHlsUrl ? hlsVideoRef.current : null;
    if (video) {
      if (HLS_STREAM && video.seekable.length) {
        try { video.currentTime = Math.max(0, video.seekable.end(video.seekable.length - 1) - 1); } catch {}
      } else {
        const data = nowRef.current;
        const item = data?.current;
        if (data && item) {
          const serverTime = Date.parse(data.serverTime);
          const elapsed = Number.isFinite(serverTime) ? Math.max(0, (Date.now() - serverTime) / 1000) : 0;
          const target = Math.max(0, item.offsetSeconds + elapsed);
          if (Number.isFinite(video.duration) && target < video.duration) {
            try { video.currentTime = target; } catch {}
          }
        }
      }
      void video.play().then(() => setPlayerPlaying(true)).catch(() => notify("Canlı konuma dönülemedi."));
      notify("Yayın çizelgesinin canlı konumuna dönüldü.");
      return;
    }
    const data = nowRef.current;
    const item = data?.current;
    const player = youtubePlayerRef.current;
    if (player && data && item) {
      // YouTube embed cannot be safely repositioned on mobile; resume its video.
      player.playVideo();
      notify("Canlı yayın devam ettirildi.");
    }
  };

  const toggleFullscreen = async () => {
    const element = document.querySelector(".live-screen") as HTMLElement | null;
    if (!element) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      notify("Tam ekran açılamadı. Tarayıcı iznini kontrol edin.");
    }
  };

  const toggleFavorite = (id: string) => {
    const updated = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    setFavorites(updated);
    localStorage.setItem("cnr-favorites", JSON.stringify(updated));
    notify(updated.includes(id) ? "Favorilerinize eklendi." : "Favorilerden çıkarıldı.");
  };

  const sharePage = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "AzMet TV", text: "AzMet TV — Türkiye'nin müzik televizyonu", url: location.href });
      else {
        await navigator.clipboard.writeText(location.href);
        notify("Sayfa bağlantısı kopyalandı.");
      }
    } catch {
      notify("Paylaşım açılamadı.");
    }
  };

  const toggleDark = () => {
    const next = !darkMode;
    setDarkMode(next);
    try { localStorage.setItem("cnr-dark-mode", String(next)); }
    catch { notify("Tema değişti ancak tarayıcı tercihi kaydedemedi."); }
  };

  const closeMobileMenu = () => setMobileMenu(false);
  const h = clock.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  const renderClipCard = (clip: Clip, index: number) => (
    <article className="clip-card" key={clip.id}>
      <a className="clip-picture" href="/canli-yayin">
        <Image src={thumb(clip.id)} alt={clip.title} width={420} height={236} unoptimized />
        <span className="clip-play"><Play size={18} fill="currentColor" /></span>
        <span className="clip-hd">HD</span>
        <span className="clip-duration">{durationText(clip.durationSeconds)}</span>
      </a>
      <div className="clip-info">
        <div><small>{clip.category} · {clip.videoType || "Müzik Videosu"}</small><a href="/canli-yayin"><b>{clip.title}</b></a><span>{clip.artist}</span></div>
        <button className={favorites.includes(clip.id) ? "icon-action favourite active" : "icon-action favourite"} onClick={() => toggleFavorite(clip.id)} aria-label="Favorilere ekle"><Heart size={17} fill={favorites.includes(clip.id) ? "currentColor" : "none"} /></button>
      </div>
    </article>
  );

  const renderArtistCard = (artist: Artist) => (
    <Link className="artist-card" key={artist.slug} href={"/sanatci/" + encodeURIComponent(artist.slug)}>
      <span className="artist-card-image">
        {artist.avatar_url ? <Image src={artist.avatar_url} alt={artist.name} width={112} height={112} unoptimized /> : <span>{artist.name.split(/\s+/).slice(0,2).map((part) => part[0]).join("").toUpperCase()}</span>}
      </span>
      <b className="artist-card-name">{artist.name}{artist.is_verified && <BadgeCheck className="artist-red-check" size={17} aria-label="AzMet TV tarafından doğrulandı" />}</b>
      <small>{artist.genre || "Müzik Sanatçısı"}</small>
      <span className="artist-card-link">Profili görüntüle <ChevronRight size={14} /></span>
    </Link>
  );

  const pageHeading = (eyebrow: string, title: string, subtitle: string) => (
    <div className="page-heading">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>
      <span className="heading-mark"><Activity size={26} /></span>
    </div>
  );

  let content: React.ReactNode;

  if (pathname === "/canli-yayin") {
    content = <>
      {pageHeading("AZMET TV · ON AIR", "Canlı Yayın", "Bütün cihazlar aynı yayın çizelgesine ve aynı klip zamanına bağlanır.")}
      <section className="live-broadcast-layout">
        <div className="live-primary">
          <div className="live-screen" data-player-playing={playerPlaying ? "true" : "false"} data-player-verified={playerVerified ? "true" : "false"} data-player-source={currentHlsUrl ? "internal" : "offline"}>
            {currentHlsUrl ? <video ref={hlsVideoRef} className="cnr-hls-video" autoPlay muted={muted} playsInline preload="auto" onPlaying={(event) => {
              setPlayerError("");
              setPlayerPlaying(true);
              const video = event.currentTarget;
              const verify = () => {
                if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
                  setPlayerVerified(true);
                }
              };
              if (typeof video.requestVideoFrameCallback === "function") video.requestVideoFrameCallback(() => verify());
              else window.setTimeout(verify, 300);
            }} onPause={() => setPlayerPlaying(false)} onCanPlay={() => setPlayerReady(true)} onWaiting={() => setPlayerPlaying(false)} onEnded={(event) => {
               setPlayerPlaying(false);
               setPlayerVerified(false);
               const clipId = nowRef.current?.current.clip.id;
               const durationSeconds = Math.round(event.currentTarget.duration);
               void (async () => {
                 if (clipId && Number.isFinite(durationSeconds) && durationSeconds >= 60 && durationSeconds <= 7200) {
                   await fetch("/api/clips/duration", {
                     method: "POST",
                     headers: { "Content-Type": "application/json" },
                     body: JSON.stringify({ id: clipId, duration_seconds: durationSeconds })
                   }).catch(() => undefined);
                 }
                 const response = await fetch("/api/now-playing", { cache: "no-store" });
                 if (!response.ok) return;
                 const data = await response.json() as NowPlaying;
                 const serverTime = Date.parse(data.serverTime);
                 if (Number.isFinite(serverTime)) serverClockOffsetMsRef.current = serverTime - Date.now();
                 setNowPlaying(data);
                 setClock(new Date());
               })().catch(() => undefined);
             }} onError={() => { setPlayerPlaying(false); setPlayerVerified(false); setPlayerError("Kayıtlı klip dosyası yüklenemedi. Dosya biçimini veya bağlantıyı kontrol edin."); }} /> : <div className="youtube-video-host internal-video-waiting">
              <span>{catalogError || "AzMet TV klip kütüphanesinden video bekleniyor."}</span>
            </div>}
            <div
              ref={suppliedOverlayHostRef}
              className="azmet-native-broadcast-overlay"
              aria-hidden="true"
            />
            <div className="azmet-tv-reference-strip" aria-label="AzMet TV canlı yayın alt şeridi">
              <div className="azmet-tv-reference-strip__time">
                {clock.getTime() > 0 ? clock.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" }) : "--:--"}
              </div>
              <div className="azmet-tv-reference-strip__weather">
                <svg viewBox="0 0 48 36" aria-hidden="true">
                  <path d="M13.2 28.5h22.1a9.1 9.1 0 0 0 .2-18.2 13 13 0 0 0-24.7 3.8 7.3 7.3 0 0 0 2.4 14.4Z"/>
                </svg>
                <span>Malatya&nbsp; {weatherData ? Math.round(weatherData.temperature) + "°C" : "—°C"}</span>
              </div>
              <div className="azmet-tv-reference-strip__marquee" aria-label="Kanal duyuruları ve canlı piyasa verileri">
                <div className="azmet-tv-reference-strip__marquee-track">
                  <div className="azmet-tv-reference-strip__message">
                    <span>AzMet TV®</span><i>•</i>
                    <span>En Yeni Türkçe Klipler</span><i>•</i>
                    <span>Hit Şarkılar</span><i>•</i>
                    <span>Özel Programlar</span><i>•</i>
                    <span>7/24 Müzik</span><i>•</i>
                    <span>USD/TRY {marketData?.usd ? marketData.usd.rate.toLocaleString("tr-TR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + " ₺ " + tickerTrend(marketData.usd.changePercent) : "VERİ BEKLENİYOR"}</span><i>•</i>
                    <span>24 Ayar Gram Altın {marketData?.gold ? marketData.gold.sell.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺ " + tickerTrend(marketData.gold.changePercent) : "VERİ BEKLENİYOR"}</span><i>•</i>
                    <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Hava verisi: Open-Meteo</a><i>•</i>
                    <a href={marketData?.usd?.sourceUrl || "https://www.frankfurter.dev/"} target="_blank" rel="noreferrer">Kur: Frankfurter</a><i>•</i>
                    <a href={marketData?.gold?.sourceUrl || "https://turkpidya.com/gold-prices/?utm_source=api&utm_medium=credit&utm_campaign=gold&utm_content=azmettv"} target="_blank" rel="noreferrer">Altın: Turkpidya</a>
                  </div>
                  <div className="azmet-tv-reference-strip__message" aria-hidden="true">
                    <span>AzMet TV®</span><i>•</i>
                    <span>En Yeni Türkçe Klipler</span><i>•</i>
                    <span>Hit Şarkılar</span><i>•</i>
                    <span>Özel Programlar</span><i>•</i>
                    <span>7/24 Müzik</span><i>•</i>
                    <span>USD/TRY {marketData?.usd ? marketData.usd.rate.toLocaleString("tr-TR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + " ₺ " + tickerTrend(marketData.usd.changePercent) : "VERİ BEKLENİYOR"}</span><i>•</i>
                    <span>24 Ayar Gram Altın {marketData?.gold ? marketData.gold.sell.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺ " + tickerTrend(marketData.gold.changePercent) : "VERİ BEKLENİYOR"}</span><i>•</i>
                    <span>Hava verisi: Open-Meteo • Kur: Frankfurter • Altın: Turkpidya</span>
                  </div>
                </div>
              </div>
              <div className="azmet-tv-reference-strip__equalizer" aria-hidden="true">
                <i/><i/><i/><i/><i/><i/><i/>
              </div>
              <div className="azmet-tv-reference-strip__live">
                <i className="azmet-tv-reference-strip__live-dot"/>
                <span>CANLI YAYIN</span>
              </div>
            </div>
          </div>
          <div className="broadcast-controls">
            <button className="player-button" onClick={togglePlayPause} aria-label={playerVerified && playerPlaying ? "Yayını duraklat" : "Yayını oynat"}>{playerVerified && playerPlaying ? <Pause /> : <Play fill="currentColor" />}</button>
            <button className="control-live" onClick={returnToLive}><Radio size={16} /> CANLIYA DÖN</button>
            <div className="control-spacer" />
            <span className="sync-label"><span /> {currentHlsUrl ? "AZMET KLİP KÜTÜPHANESİ" : "KLİP BEKLENİYOR"}</span>
            <button className={"player-button " + (muted ? "" : "is-active")} onClick={toggleMute} aria-label={muted ? "Sesi aç" : "Sesi kapat"} title={muted ? "Sesi aç" : "Sesi kapat"}>{muted ? <VolumeX /> : <Volume2 />}</button>
            <button className={"player-button caption-toggle " + (subtitleEnabled ? "is-active" : "")} onClick={toggleSubtitles} aria-label={subtitleEnabled ? "Altyazıyı kapat" : "Altyazıyı aç"} title={subtitleEnabled ? "Altyazıyı kapat" : "Altyazıyı aç"}><Captions /></button>
            <button className="player-button" onClick={toggleFullscreen} aria-label="Tam ekran">{fullScreen ? <X /> : <Expand />}</button>
          </div>
        </div>
        <aside className="live-side-panel">
          <div className="panel-heading"><div><span className="eyebrow">ŞU ANDA</span><h2>Yayında</h2></div><span className="live-chip">{current ? "CANLI" : "BEKLEMEDE"}</span></div>
          {current && <div className="now-playing-card"><Image src={thumb(current.id)} alt={current.title} width={400} height={225} unoptimized /><div><small>{getProgramName(current.category)}</small><b>{current.title}</b><span>{current.artist}</span></div></div>}
          <div className="live-status-grid"><div><span>Yayın durumu</span><b><i /> {current ? "AKTİF" : "BEKLEMEDE"}</b></div><div><span>Oynatıcı</span><b>{playerReady ? "HAZIR" : HLS_ONLY && !currentHlsUrl ? "KAYNAK BEKLENİYOR" : "BAĞLANIYOR"}</b></div></div>
          <div className="panel-heading upcoming-heading"><div><span className="eyebrow">SIRADAKİ</span><h2>Yayın Akışı</h2></div><Link href="/yayin-akisi">Tümü <ChevronRight size={15} /></Link></div>
          <div className="upcoming-list">{(nowPlaying?.upcoming || []).slice(1, 6).map((item) => <div className="upcoming-row" key={item.clip.id + item.startsAt}><Image src={thumb(item.clip.id, "mqdefault")} alt="" width={88} height={50} unoptimized /><span className="upcoming-time">{formatTime(item.startsAt)}</span><div><b>{item.clip.title}</b><small>{getProgramName(item.clip.category)}</small></div></div>)}</div>
          <AdPlacement className="cnr-ad-live" slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_LIVE || ""} label="Yayın sayfası sponsoru" format="rectangle" />
          
          <button className="secondary-wide" onClick={sharePage}><Share2 size={16} /> YAYINI PAYLAŞ</button>
        </aside>
      </section>
      <p className="broadcast-disclaimer">{currentHlsUrl ? (HLS_STREAM ? "AzMet TV özel HLS yayını etkin. Tek bir canlı kaynak tüm izleyicilere eşzamanlı iletilir." : "Bu klip AzMet TV yayın altyapısından oynatılıyor.") : HLS_ONLY ? "HLS yayın kaynağı henüz tanımlanmadı. CNR tarafından sağlanan veya yayın hakkı alınmış videoların HLS manifestleri yüklendiğinde kanal yayına geçecek." : "Geçici YouTube yedek oynatımı etkin."}</p>
    </>;
  } else if (pathname === "/yayin-akisi") {
    const upcoming = nowPlaying?.upcoming || [];
    content = <>
      {pageHeading("PROGRAMLAMA", "Yayın Akışı", "AzMet TV ekranlarında sırada ne var? Ortak yayın çizelgesi tüm cihazlarda aynıdır.")}
      <div className="schedule-toolbar">
        <div className="segmented-tabs">{["Bugün", "Yarın", "Bu Hafta"].map((tab) => <button key={tab} className={scheduleTab === tab ? "selected" : ""} onClick={() => setScheduleTab(tab)}>{tab}</button>)}</div>
        <span className="timezone"><Clock3 size={15} /> Türkiye saati · {h}</span>
      </div>
      {scheduleTab === "Bugün" ? <div className="timeline-list">{upcoming.map((item, i) => <article className={i === 0 ? "timeline-row is-now" : "timeline-row"} key={item.clip.id + item.startsAt}><div className="timeline-time"><b>{formatTime(item.startsAt)}</b><small>{i === 0 ? "ŞİMDİ" : i === 1 ? "SONRA" : "SIRADA"}</small></div><Image src={thumb(item.clip.id, "mqdefault")} alt="" width={144} height={81} unoptimized /><div className="timeline-info"><span>{getProgramName(item.clip.category)}</span><b>{item.clip.title}</b><small>{item.clip.artist}</small></div><span className="timeline-length">{durationText(item.clip.durationSeconds)}</span></article>)}</div> : <div className="empty-state"><CalendarDays size={34} /><b>{scheduleTab} çizelgesi</b><span>Haftalık program planı yayın yönetim sistemine eklendikçe burada yayınlanacak.</span><button onClick={() => setScheduleTab("Bugün")}>Bugünkü akışa dön</button></div>}
    </>;
  } else if (pathname === "/programlar") {
    content = <>
      {pageHeading("AZMET TV PROGRAMLARI", "Programlar", "Müziğin farklı renklerini bir araya getiren AzMet TV kuşakları.")}
      <div className="program-grid">{programNames.map((program, i) => <article className={"program-card tone-" + program.tone} key={program.title}><div className="program-art"><span>{String(i + 1).padStart(2, "0")}</span><div className="program-symbol">{i === 0 ? <Radio /> : i === 1 ? <Mic2 /> : i === 2 ? <Trophy /> : i === 3 ? <Sparkles /> : i === 4 ? <Heart /> : <Guitar />}</div><b>{program.title}</b></div><div className="program-info"><div><b>{program.title}</b><small>{program.subtitle}</small></div><span>{program.time}</span></div><button onClick={() => router.push("/yayin-akisi")}>Yayın akışını gör <ChevronRight size={15} /></button></article>)}</div>
    </>;
  } else if (pathname === "/muzik-listeleri") {
    content = <>
      {pageHeading("MÜZİK KEŞFİ", "Müzik Listeleri", "Tarzını seç, AzMet TV seçkisinde yeni favorilerini keşfet.")}
      <div className="filter-chips">{categoryNames.map((name) => <button key={name} className={selectedCategory === name ? "active" : ""} onClick={() => setSelectedCategory(name)}>{name}</button>)}</div>
      <div className="list-feature"><div className="list-feature-copy"><span className="eyebrow">HAFTANIN SEÇKİSİ</span><h2>AZMET TOP 20</h2><p>Bu haftanın öne çıkan müzik videoları ve yeni keşifler.</p><button onClick={() => { setSelectedCategory("Top 20"); router.push("/klip-arsivi"); }}>Listeyi keşfet <ArrowUpRight size={16} /></button></div><div className="list-feature-visual"><Trophy size={72} /><strong>TOP<br />20</strong></div></div>
      <div className="section-title-row"><div><span className="eyebrow">GÜNCEL SEÇKİ</span><h2>{selectedCategory === "Tümü" ? "Öne Çıkan Klipler" : selectedCategory}</h2></div><span className="result-count">{filteredClips.length} KLİP</span></div>
      <div className="clip-grid">{filteredClips.slice(0, 12).map(renderClipCard)}</div>
    </>;
  } else if (pathname === "/sanatcilar") {
    content = <>
      {pageHeading("ARTIST DIRECTORY", "Sanatçılar", "AzMet TV kataloğundaki sanatçılar. İsim, tarz veya müzik türüyle ara.")}
      <div className="artist-directory-search"><Search size={18} /><input value={directorySearch} onChange={(e) => setDirectorySearch(e.target.value)} placeholder="Sanatçı ara: Tarkan, pop, rap..." /><span>{visibleArtists.length} SONUÇ</span></div>
      <div className="artist-trust-note"><BadgeCheck size={16} /> Kırmızı tik yalnızca AzMet TV tarafından doğrulanan profillerde gösterilir.</div>
      {visibleArtists.length ? <div className="artist-grid">{visibleArtists.map(renderArtistCard)}</div> : <div className="empty-state"><Users size={32} /><b>{directorySearch ? "Eşleşen sanatçı bulunamadı" : "Sanatçı dizini yükleniyor"}</b><span>{artistError || "Sanatçı isimlerini aramak için arama alanını kullan."}</span><button onClick={() => setDirectorySearch("")}>Filtreyi temizle</button></div>}
    </>;
  } else if (pathname.startsWith("/sanatci/")) {
    const artistName = artistDetail?.name || activeArtistSlug.replace(/-/g, " ").replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase("tr-TR"));
    content = <>
      {pageHeading("ARTIST PROFILE", artistName || "Sanatçı Profili", artistDetail?.genre || "AzMet TV sanatçı profili")}
      {artistDetail ? <>
        <section className="artist-profile">
          <div className="artist-profile-cover">{artistDetail.cover_url ? <Image src={artistDetail.cover_url} alt="" fill unoptimized /> : current && <Image src={thumb(current.id, "maxresdefault")} alt="" fill unoptimized />}</div>
          <div className="artist-profile-main">
            <div className="avatar">{artistDetail.avatar_url ? <Image src={artistDetail.avatar_url} alt={artistDetail.name} width={86} height={86} unoptimized /> : artistDetail.name.split(/\s+/).slice(0,2).map((part) => part[0]).join("").toUpperCase()}</div>
            <div>
              {artistDetail.is_verified && <span className="verified"><BadgeCheck size={15} /> AZMET TV TARAFINDAN DOĞRULANDI</span>}
              <h2>{artistDetail.name}{artistDetail.is_verified && <BadgeCheck className="artist-red-check profile-check" size={24} aria-label="Doğrulanmış sanatçı" />}</h2>
              <p>{artistDetail.genre || "Sanatçı"} · AzMet TV</p>
              <div className="artist-stats"><span><b>{clips.filter((clip) => clip.artist.toLocaleLowerCase("tr-TR") === artistDetail.name.toLocaleLowerCase("tr-TR")).length}</b>Yayın kataloğunda</span><span><b>CNR</b>Sanatçı dizini</span></div>
            </div>
            <button onClick={sharePage}><Share2 size={16} /> Paylaş</button>
          </div>
          {artistDetail.bio && <p className="artist-profile-bio">{artistDetail.bio}</p>}
        </section>
        <div className="platform-links">
          {artistDetail.youtube_url && <a href={artistDetail.youtube_url} target="_blank" rel="noreferrer">YouTube <ExternalLink size={14} /></a>}
          {artistDetail.spotify_url && <a href={artistDetail.spotify_url} target="_blank" rel="noreferrer">Spotify <ExternalLink size={14} /></a>}
          {artistDetail.instagram_url && <a href={artistDetail.instagram_url} target="_blank" rel="noreferrer">Instagram <ExternalLink size={14} /></a>}
        </div>
        <div className="section-title-row"><div><span className="eyebrow">SANATÇI SEÇKİSİ</span><h2>Yayın Kataloğundaki Klipler</h2></div></div>
        <div className="clip-grid">{clips.filter((clip) => clip.artist.toLocaleLowerCase("tr-TR") === artistDetail.name.toLocaleLowerCase("tr-TR")).slice(0, 12).map(renderClipCard)}</div>
      </> : <div className="empty-state"><Users size={32} /><b>Sanatçı profili yükleniyor</b><span>{artistError || "Sanatçı bilgileri getiriliyor."}</span><Link href="/sanatcilar">Sanatçı dizinine dön</Link></div>}
    </>;
  } else if (pathname === "/klip-arsivi") {
    content = <>
      {pageHeading("VIDEO LIBRARY", "Klip Arşivi", "Yayın kataloğundaki klipleri türüne, sanatçıya veya adına göre bul.")}
      <div className="archive-toolbar"><div className="archive-search"><Search size={17} /><input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Klip veya sanatçı ara..." /></div><span className="result-count">{filteredClips.length} SONUÇ</span></div>
      <div className="filter-chips">{categoryNames.map((name) => <button key={name} className={selectedCategory === name ? "active" : ""} onClick={() => setSelectedCategory(name)}>{name}</button>)}</div>
      <div className="archive-format-heading"><span>VİDEO TÜRÜ</span><small>Kanalındaki içerikler otomatik sınıflandırılır.</small></div>
      <div className="filter-chips">{["Tümü", "Resmî Klip", "Şarkı Sözleri", "Audio", "Visualizer", "Müzik Videosu"].map((name) => <button key={name} className={selectedFormat === name ? "active" : ""} onClick={() => setSelectedFormat(name)}>{name}</button>)}</div>
      {filteredClips.length ? <div className="clip-grid archive-grid">{filteredClips.map(renderClipCard)}</div> : <div className="empty-state"><Search size={34} /><b>Aradığın klip bulunamadı</b><span>Başka bir sanatçı veya kategori deneyebilirsin.</span><button onClick={() => { setSearchQuery(""); setSelectedCategory("Tümü"); setSelectedFormat("Tümü"); }}>Filtreleri temizle</button></div>}
    </>;
  } else if (pathname === "/istatistikler") {
    content = <>
      {pageHeading("AZMET DATA CENTER", "İstatistik Merkezi", "AzMet TV platformunun bütün ziyaretçilerden toplanan sunucu analitiği.")}
      <div className="stats-live-strip"><span><i /> GERÇEK ZİYARET VERİSİ</span><small>{publicAnalytics?.updatedAt ? "Son güncelleme: "+new Date(publicAnalytics.updatedAt).toLocaleTimeString("tr-TR",{timeZone:"Europe/Istanbul"}) : "Veritabanı kontrol ediliyor"}</small></div>
      {publicAnalyticsError && <div className="news-error"><Info size={17}/>{publicAnalyticsError}</div>}
      <div className="stats-grid">
        <article className="stats-card stats-primary"><span>TOPLAM SAYFA GÖRÜNTÜLEME</span><b>{publicAnalytics ? Number(publicAnalytics.totalViews).toLocaleString("tr-TR") : "—"}</b><small>Tüm cihazlarda kaydedilen toplam ziyaret</small><Activity /></article>
        <article className="stats-card"><span>TEKİL OTURUMLAR</span><b>{publicAnalytics ? Number(publicAnalytics.uniqueSessions).toLocaleString("tr-TR") : "—"}</b><small>Anonim oturum kimliğiyle ölçülür</small><Users /></article>
        <article className="stats-card"><span>SON 24 SAAT</span><b>{publicAnalytics ? Number(publicAnalytics.viewsLast24h).toLocaleString("tr-TR") : "—"}</b><small>Türkiye saatiyle son 24 saat</small><Clock3 /></article>
        <article className="stats-card"><span>SON 7 GÜN</span><b>{publicAnalytics ? Number(publicAnalytics.viewsLast7d).toLocaleString("tr-TR") : "—"}</b><small>Son bir haftanın görüntülemesi</small><CalendarDays /></article>
      </div>
      <div className="stats-panel"><div className="stats-panel-head"><div><span className="eyebrow">SİTE PERFORMANSI</span><h2>En çok görüntülenen sayfalar</h2></div><span className="stats-status">{publicAnalytics ? "CANLI VERİ" : "VERİ BEKLENİYOR"}</span></div>
        {publicAnalytics?.popularPages?.length ? publicAnalytics.popularPages.map((page,index)=><div className="stats-row" key={page.path}><span><b>{String(index+1).padStart(2,"0")}</b> {page.path}</span><b>{Number(page.views).toLocaleString("tr-TR")}</b><i className="ok"/></div>) : <div className="news-loading"><Activity/> Sayfa istatistikleri yükleniyor…</div>}
        <p className="stats-disclaimer">Veriler Supabase sunucusunda saklanan anonim sayfa görüntülemelerinden hesaplanır; yalnızca bu cihazın kayıtları değildir.</p>
      </div>
    </>;
  } else if (pathname === "/hava-durumu") {
    const weatherText = (code:number) => code===0 ? "Açık" : [1,2,3].includes(code) ? "Parçalı bulutlu" : [45,48].includes(code) ? "Sisli" : [51,53,55,56,57].includes(code) ? "Çisenti" : [61,63,65,66,67,80,81,82].includes(code) ? "Yağmurlu" : [71,73,75,77,85,86].includes(code) ? "Karlı" : [95,96,99].includes(code) ? "Gök gürültülü" : "Değişken";
    content = <>
      {pageHeading("AZMET WEATHER", "Hava Durumu", "Malatya için güncel hava koşulları ve günlük tahmin.")}
      <section className="weather-hero">
        <div className="weather-location"><span>MALATYA · YEŞİLYURT</span><small>{clock.toLocaleDateString("tr-TR",{weekday:"long",day:"numeric",month:"long"})}</small></div>
        {weatherData ? <><div className="weather-main"><CloudSun size={74}/><div><strong>{Math.round(weatherData.temperature)}°</strong><b>{weatherText(weatherData.code)}</b><small>Hissedilen {Math.round(weatherData.apparent)}°</small></div></div>
        <div className="weather-range"><span>Günün en yükseği <b>{Math.round(weatherData.high)}°</b></span><span>Günün en düşüğü <b>{Math.round(weatherData.low)}°</b></span></div></> : <div className="weather-loading"><CloudSun size={54}/><b>{weatherError || "Hava durumu yükleniyor…"}</b></div>}
      </section>
      {weatherData && <div className="weather-details"><article><span>NEM</span><b>%{weatherData.humidity}</b><small>Bağıl nem</small></article><article><span>RÜZGÂR</span><b>{Math.round(weatherData.wind)} <small>km/sa</small></b><small>10 metre yükseklikte</small></article><article><span>HİSSEDİLEN</span><b>{Math.round(weatherData.apparent)}°</b><small>Algılanan sıcaklık</small></article></div>}
      {weatherForecast.length>0 && <section className="azmet-weather-forecast"><div><span className="eyebrow">7 GÜNLÜK TAHMİN</span><h2>Önümüzdeki günler</h2></div><div className="azmet-weather-forecast-grid">{weatherForecast.map((day,index)=><article key={day.date}><small>{index===0?"BUGÜN":new Date(day.date+"T12:00:00").toLocaleDateString("tr-TR",{weekday:"short",timeZone:"Europe/Istanbul"})}</small><CloudSun size={25}/><b>{Math.round(day.high)}°</b><span>{Math.round(day.low)}°</span><em>{weatherText(day.code)}</em></article>)}</div></section>}
      <div className="weather-source"><span>CANLI METEOROLOJİ VERİSİ</span><small>Kaynak: Open-Meteo · Veriler yaklaşık 10 dakikada bir yenilenir.</small>{weatherError && <b>{weatherError}</b>}</div>
    </>;
  } else if (pathname === "/haberler") {
    content = <>
      {pageHeading("AZMET NEWSROOM", "Haberler", "Türkiye'den ve dünyadan güncel haberler; kaynak ve yayın zamanı ile.")}
      <Link href="/hava-durumu" className="news-weather-widget">
        <div className="news-weather-icon"><CloudSun size={42}/><span className="weather-orbit"/></div>
        <div className="news-weather-copy"><span className="eyebrow">AZMET WEATHER · MALATYA</span><b>{weatherData ? Math.round(weatherData.temperature)+"°C" : "—°C"} <small>{weatherData ? (weatherData.code===0?"Açık":[1,2,3].includes(weatherData.code)?"Parçalı bulutlu":"Değişken") : weatherError || "Canlı veri yükleniyor"}</small></b><span>{weatherData ? "Hissedilen "+Math.round(weatherData.apparent)+"° · Nem %"+weatherData.humidity : "Meteoroloji verisi güncelleniyor"}</span></div>
        <div className="news-weather-action"><span>DETAYLI HAVA DURUMU</span><ChevronRight size={20}/></div>
      </Link>
      <div className="newsroom-masthead"><div><span className="eyebrow">AZMET NEWSROOM · CANLI HABER AKIŞI</span><h2>Gündemden<br/><em>haberdar kal.</em></h2><p>Haber kaynaklarından alınan güncel başlıklar. Her haberin orijinal kaynağına ulaşabilirsin.</p></div><div className="newsroom-mark"><Newspaper size={62}/><b>AZMET<br/>NEWS</b></div></div>
      <div className="news-live-meta"><span><i/> CANLI KAYNAK TARAMASI</span><small>{newsUpdatedAt ? "Son güncelleme: "+new Date(newsUpdatedAt).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"}) : "Kaynaklar kontrol ediliyor"} · 5 dakikada yenilenir</small></div>
      {newsLoading && newsArticles.length===0 && <div className="news-loading"><Activity/> Haber kaynakları yükleniyor…</div>}
      {newsError && <div className="news-error"><Info size={17}/>{newsError}</div>}
      <div className="news-feed-grid">{newsArticles.map((article,index)=><article className={index===0?"news-feed-card featured":"news-feed-card"} key={article.url}>
        {article.image ? <a href={article.url} target="_blank" rel="noopener noreferrer" className="news-feed-image"><img src={article.image} alt="" loading="lazy"/></a> : <a href={article.url} target="_blank" rel="noopener noreferrer" className="news-feed-image news-feed-placeholder"><Newspaper size={34}/></a>}
        <div className="news-feed-body"><span className="news-tag">{article.category} · {article.source}</span><h3><a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a></h3><p>{article.summary}</p><div><small>{new Date(article.publishedAt).toLocaleString("tr-TR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}</small><a href={article.url} target="_blank" rel="noopener noreferrer">Kaynağa git <ExternalLink size={13}/></a></div></div>
      </article>)}</div>
      <AdPlacement className="cnr-ad-news-mid" slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_NEWS || ""} label="Sponsorlu içerik" format="horizontal" />
      <div className="newsroom-foot"><Bell size={20}/><div><b>Haber kaynağı şeffaflığı</b><span>Başlıklar TRT Haber, BBC News Türkçe, Anadolu Ajansı ve NTV RSS akışlarından derlenir; içeriklerin telif ve yayın sorumluluğu ilgili kaynaklara aittir.</span></div><span className="newsroom-live">EDİTORYAL</span></div>
    </>;
  } else if (pathname === "/azmet-ai") {
    content = <AzMetAI />;
  } else if (pathname === "/yorumlar") {
    content = <>
      {pageHeading("AZMET TV® · TOPLULUK", "İzleyici yorumları", "AzMet TV izleyicilerinin herkese açık yorumları. Paylaşılan yorumlar veritabanında kalıcı olarak saklanır.")}
      <PublicComments />
    </>;
  } else if (pathname === "/etkinlikler") {
    content = <>
      {pageHeading("AZMET EVENTS", "Etkinlikler", "Özel yayınlar, müzik buluşmaları ve AzMet TV etkinlik takvimi.")}
      <div className="event-banner"><div className="event-sparks">✦　✦　✦</div><span className="eyebrow">CNR ASSOCIATION · CNR MÜZİK YAPIM</span><h2>GALA & MÜZİK ÖDÜLLERİ</h2><p>Özel etkinlik ve yayın duyuruları bu alanda paylaşılacak.</p><button onClick={() => notify("Etkinlik takvimi güncellendiğinde burada duyurulacak.")}>Duyuruları görüntüle <ChevronRight size={16} /></button></div>
      <div className="empty-state compact"><CalendarDays size={32} /><b>Yaklaşan etkinlik bulunmuyor</b><span>Yeni etkinlik tarihleri açıklandığında takvime eklenecek.</span></div>
    </>;
  } else if (pathname === "/iletisim") {
    content = <>
      {pageHeading("AZMET TV İLETİŞİM", "İletişim / İstek Hattı", "Şarkı isteğini, selamını veya mesajını AzMet TV'ye iletmek için formu doldur.") }
      <section className="contact-layout">
        <form className="contact-request-card" onSubmit={(event) => {
          event.preventDefault();
          const message = ["AZMET TV ŞARKI İSTEĞİ", "Ad Soyad: " + requestName, "Telefon: " + (requestPhone || "Belirtilmedi"), "Şarkı / Sanatçı: " + requestSong, "Mesaj: " + (requestMessage || "—")].join("\\n");
          void navigator.clipboard?.writeText(message).then(() => notify("İstek metni kopyalandı. Resmî iletişim kanalından iletebilirsin.")).catch(() => notify("İstek metni kopyalanamadı; alanları kontrol edip tekrar dene."));
        }}>
          <h2><Music2 /> Şarkı İsteği Formu</h2>
          <label>Ad Soyad<input required value={requestName} onChange={(event) => setRequestName(event.target.value)} placeholder="Adınız ve soyadınız" /></label>
          <label>Telefon <span className="contact-optional">İsteğe bağlı</span><input value={requestPhone} onChange={(event) => setRequestPhone(event.target.value)} placeholder="+90 5XX XXX XX XX" /></label>
          <label>Şarkı / Sanatçı İsteği<input required value={requestSong} onChange={(event) => setRequestSong(event.target.value)} placeholder="Örn: Tarkan – Şımarık" /></label>
          <label>Mesaj<textarea value={requestMessage} onChange={(event) => setRequestMessage(event.target.value)} placeholder="İsteğinizi, selamlamanızı veya mesajınızı yazın..." rows={4} /></label>
          <button className="contact-submit" type="submit"><Share2 size={17} /> İSTEĞİ HAZIRLA</button>
          <p className="contact-form-note">Form, isteğini düzenli bir mesaj olarak hazırlar. Gönderim için AzMet TV'nin resmî iletişim kanallarını kullan.</p>
        </form>
        <aside className="contact-side">
          <section className="contact-info-card"><h2><Radio /> AzMet TV</h2><div className="contact-studio-art"><span>ON AIR</span><b>CANLI MÜZİK YAYINI</b></div><p>Canlı yayını izlemek ve yayın akışını takip etmek için:</p><Link href="/canli-yayin" className="contact-live-link"><Radio size={17}/> CANLI YAYINA KATIL</Link></section>
          <section className="contact-info-card"><h2><Users /> Bizi Takip Edin</h2><div className="contact-social-links"><a href="https://instagram.com/memetcinarofficial" target="_blank" rel="noreferrer">Instagram</a><a href="https://youtube.com/@memetcinar444" target="_blank" rel="noreferrer">YouTube</a><a href="https://open.spotify.com" target="_blank" rel="noreferrer">Spotify</a></div><small>@memetcinarofficial · @memetcinar444</small></section>
          <section className="contact-info-card"><h2><Info /> İletişim Bilgisi</h2><p>AzMet TV ile ilgili yayın, iş birliği ve içerik taleplerini resmî sosyal medya hesapları üzerinden iletebilirsin.</p></section>
        </aside>
      </section>
    </>;
  } else if (pathname === "/hakkimizda") {
    content = <>
      {pageHeading("OUR STORY", "Hakkımızda", "Müziğin ekranla buluştuğu yer.")}
      <div className="about-hero"><AzMetWordmark width={340} height={116} /><h2>Türkiye'nin Müzik Televizyonu</h2><p>AzMet TV; müzik, eğlence ve sanat dünyasını 7/24 tek ekranda buluşturmayı hedefleyen dijital müzik kanalıdır. Yerli ve ulusal sanatçılara, yeni yeteneklere ve müzik kültürüne destek olmayı amaçlar.</p></div>
      <div className="about-metrics"><div><Radio /><b>7/24</b><span>Yayın hedefi</span></div><div><MonitorPlay /><b>{clips.length || "—"}</b><span>Klip kataloğu</span></div><div><Users /><b>CNR</b><span>Müzik Yapım</span></div><div><Signal /><b>Türkiye</b><span>Dijital yayın</span></div></div>
    </>;
  } else if (pathname === "/gizlilik-politikasi") {
    content = <>
      {pageHeading("AZMET TV · ŞEFFAFLIK", "Gizlilik Politikası", "Kişisel verilerin ve hesap bilgilerinin kullanımı hakkında.") }
      <section className="legal-page">
        <p className="legal-updated">SON GÜNCELLEME: 13 KASIM 2026</p>
        <h2>1. Hangi bilgileri kullanıyoruz?</h2><p>Üyelik oluşturduğunda e-posta adresin, hesap bilgilerin ve profilinde paylaşmayı seçtiğin bilgiler işlenebilir. Siteyi çalıştırmak, güvenliği sağlamak ve hataları gidermek için temel teknik kayıtlar da tutulabilir.</p>
        <h2>2. Bilgileri hangi amaçla kullanıyoruz?</h2><p>Hesap doğrulama, oturum yönetimi, profil özellikleri, yayın hizmetlerinin sunulması, destek taleplerinin yanıtlanması ve platform güvenliğinin korunması amacıyla kullanılır.</p>
        <h2>3. Üçüncü taraf hizmetler</h2><p>Üyelik işlemleri Supabase, yayın ve video içerikleri ilgili video sağlayıcıları, site barındırma ve dağıtımı ise Vercel altyapısı üzerinden çalışabilir. Bu sağlayıcıların kendi gizlilik koşulları da geçerlidir.</p>
        <h2>4. Güvenlik ve saklama</h2><p>Bilgilerin korunması için makul teknik ve idari önlemler uygulanır. İnternet üzerinden hiçbir aktarım yöntemi mutlak güvenlik garantisi vermez. Veriler, hizmetin sunulması ve yasal yükümlülükler için gerekli süre boyunca saklanır.</p>
        <h2>5. Hakların ve iletişim</h2><p>Kişisel verilerine ilişkin taleplerini AzMet TV'nin resmî iletişim kanallarından iletebilirsin. Talebin niteliğine göre kimlik doğrulaması istenebilir.</p>
      </section>
    </>;
  } else if (pathname === "/cerez-politikasi") {
    content = <>
      {pageHeading("AZMET TV · ÇEREZLER", "Çerez Politikası", "Site deneyimini ve güvenli oturumları destekleyen teknolojiler.") }
      <section className="legal-page">
        <p className="legal-updated">SON GÜNCELLEME: 13 KASIM 2026</p>
        <h2>1. Çerez nedir?</h2><p>Çerezler ve benzer tarayıcı depolama teknolojileri, tercihleri hatırlamak ve sitenin temel işlevlerini çalıştırmak için kullanılan küçük veri kayıtlarıdır.</p>
        <h2>2. Kullanım amaçları</h2><p>Oturum ve hesap güvenliği, oynatıcı tercihleri, yayın deneyimi, performans ölçümü ve hata ayıklama için gerekli depolama teknolojileri kullanılabilir.</p>
        <h2>3. Tercihlerini yönetme</h2><p>Tarayıcı ayarlarından çerezleri silebilir veya engelleyebilirsin. Zorunlu çerezleri engellemek oturum açma ve bazı site özelliklerinin çalışmasını etkileyebilir.</p>
        <h2>4. Üçüncü taraf içerikler</h2><p>YouTube gibi harici içerik sağlayıcıları kendi çerezlerini veya benzer teknolojilerini kullanabilir. Bu içerikleri oynattığında ilgili sağlayıcının politikaları geçerli olur.</p>
      </section>
    </>;
  } else if (pathname === "/kullanim-kosullari") {
    content = <>
      {pageHeading("AZMET TV · KULLANIM", "Kullanım Koşulları", "AzMet TV dijital platformunu kullanırken geçerli temel kurallar.") }
      <section className="legal-page">
        <p className="legal-updated">SON GÜNCELLEME: 13 KASIM 2026</p>
        <h2>1. Platformun kullanımı</h2><p>Platformu yürürlükteki mevzuata, üçüncü kişilerin haklarına ve diğer kullanıcıların güvenliğine saygılı biçimde kullanmalısın.</p>
        <h2>2. Üyelik ve hesap güvenliği</h2><p>Hesap bilgilerini doğru tutmak ve şifreni korumak senin sorumluluğundadır. Başkasına ait hesapları izinsiz kullanamaz veya platformun güvenliğini bozmaya çalışamazsın.</p>
        <h2>3. İçerik ve telif hakları</h2><p>Platformda görüntülenen müzik ve video içeriklerinin hakları ilgili sanatçı, yapımcı, yayıncı veya hak sahiplerine aittir. İçerikleri izinsiz indirmek, çoğaltmak veya yeniden yayımlamak yasaktır.</p>
        <h2>4. Hizmetin sürekliliği</h2><p>Yayın ve site özellikleri bakım, teknik arıza veya üçüncü taraf hizmet kesintileri nedeniyle geçici olarak durabilir. Kesintisiz hizmet garantisi verilmez.</p>
        <h2>5. Koşullardaki değişiklikler</h2><p>Koşullar güncellendiğinde bu sayfada yayımlanır. Platformu kullanmaya devam etmen güncel koşulları incelemen gerektiği anlamına gelir.</p>
      </section>
    </>;
  } else if (pathname === "/reklam-ve-gelir") {
    content = <>
      {pageHeading("AZMET TV · İŞ BİRLİĞİ", "Reklam & Gelir", "Markalar, sponsorlar ve içerik ortakları için bilgilendirme.") }
      <section className="legal-page">
        <p className="legal-updated">CNR MÜZİK YAPIM® · TİCARİ İŞ BİRLİKLERİ</p>
        <h2>Reklam ve sponsorluk</h2><p>AzMet TV; uygun içeriklerde reklam, sponsorluk, program ortaklığı ve tanıtım iş birlikleri değerlendirebilir. Ücretli tanıtım veya sponsorlu içerikler yayımlandığında mümkün olduğu ölçüde açıkça belirtilir.</p>
        <h2>İçerik yerleşimleri</h2><p>Reklam alanları yayın akışından, editoryal içerikten ve kullanıcı arayüzü öğelerinden ayırt edilecek şekilde sunulmalıdır. Reklam verenler kullanıcıların hesap bilgilerine erişemez.</p>
        <h2>İş birliği başvurusu</h2><p>Marka, sanatçı, yapımcı ve etkinlik iş birlikleri için <Link href="/iletisim" className="legal-inline-link">İletişim / İstek Hattı</Link> sayfasını kullanarak talebini iletebilirsin.</p>
      </section>
    </>;
  } else if (pathname === "/profil") {
    content = <ProfilePortal />;
  } else {
    const heroClip = current || clips[0];
    content = <>
      <section className="home-hero">
        <div className="hero-main">
          <div className="hero-image">{heroClip && <Image src={thumb(heroClip.id, "maxresdefault")} alt={heroClip.title} fill unoptimized />}</div>
          <div className="hero-shade" />
          <div className="hero-content"><span className="hero-tag"><i /> YENİ KLİP · AZMET TV SEÇKİSİ</span><h1>{heroClip?.artist || "MEMET ÇINAR"}</h1><p>{heroClip?.title || "Müzik hiç durmasın."}</p><Link href="/canli-yayin" className="hero-play"><Play fill="currentColor" size={17} /> CANLI YAYINI İZLE</Link><div className="hero-pagination"><i className="active" /><i /><i /></div></div>
          <div className="hero-arrow"><ChevronRight /></div>
        </div>
        <div className="hero-side">
          <div className="mini-live-card"><div className="mini-live-art"><AzMetWordmark width={180} height={62} /><span className="live-chip"><i /> CANLI</span></div><div className="mini-live-copy"><b>AzMet TV · Canlı Yayın</b><span>Türkiye'nin müzik televizyonu</span><Link href="/canli-yayin">Yayına bağlan <ArrowUpRight size={15} /></Link></div></div>
          <div className="mini-event-card"><span className="eyebrow">AZMET TV PROGRAMLARI</span><b>EFKAR GECESİ</b><span>Melodik ve duygusal seçki</span><Link href="/programlar">Programları keşfet <ChevronRight size={14} /></Link></div>
        </div>
      </section>
      <section className="azmet-live-console" aria-label="Canlı yayın durumu">
        <div className="azmet-live-console-main">
          <div className="azmet-console-status"><i /> ON AIR <span>24 SAAT YAYIN HEDEFİ</span></div>
          <small>ŞU ANDA YAYINDA</small>
          <h2>{current?.artist || "AZMET TV"} <span>—</span> {current?.title || "Yayın kataloğu hazırlanıyor"}</h2>
          <p>{currentHlsUrl ? "Özel HLS yayın kaynağı" : "Resmî YouTube oynatıcısı · HLS kaynağı henüz bağlanmadı"}</p>
        </div>
        <div className="azmet-live-console-stats">
          <div><b>{clips.length}</b><span>KATALOG KLİBİ</span></div>
          <div><b>{nowPlaying?.upcoming?.length || 0}</b><span>SIRADAKİ YAYIN</span></div>
        </div>
        <div className="azmet-live-console-actions">
          <Link href="/canli-yayin"><Radio size={16} /> CANLI EKRAN</Link>
          <Link href="/yayin-akisi"><CalendarDays size={16} /> YAYIN AKIŞI</Link>
          <Link href="/yayin-arsivi"><Archive size={16} /> ARŞİV</Link>
          <Link href="/yonetim-paneli"><Settings size={16} /> KONTROL</Link>
        </div>
      </section>
      <AdPlacement className="cnr-ad-home-top" slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME_TOP || ""} label="AzMet TV sponsorlu alanı" format="horizontal" />
      <section className="quick-categories"><div className="section-title-row"><div><span className="eyebrow">TARZINI SEÇ</span><h2>Kategoriler</h2></div><Link href="/muzik-listeleri">Tüm listeler <ChevronRight size={15} /></Link></div><div className="category-grid">{categoryNames.slice(1).map((name, i) => <button className={"category-tile cat-color-" + i} key={name} onClick={() => { setSelectedCategory(name); router.push("/muzik-listeleri"); }}><span>{i === 0 ? <Mic2 /> : i === 1 ? <Activity /> : i === 2 ? <Disc3 /> : i === 3 ? <Heart /> : <Trophy />}</span><b>{name}</b><ChevronRight size={15} /></button>)}</div></section>
      <AdPlacement className="cnr-ad-home-mid" slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME_MID || ""} label="Öne çıkan içerikler arasında" format="horizontal" />
      <section className="home-section"><div className="section-title-row"><div><span className="eyebrow">ŞİMDİ YAYINDA</span><h2>Öne Çıkan Klipler</h2></div><Link href="/klip-arsivi">Klip arşivi <ChevronRight size={15} /></Link></div>{clips.length ? <div className="clip-grid">{clips.slice(0, 4).map(renderClipCard)}</div> : <div className="empty-state compact"><Radio size={28} /><b>{catalogError || "Yayın kataloğu yükleniyor"}</b><span>Son başarılı yayın kataloğu varsa otomatik kullanılacaktır.</span></div>}</section>
      <section className="home-section"><div className="section-title-row"><div><span className="eyebrow">SAHNE IŞIKLARI</span><h2>Sanatçılar</h2></div><Link href="/sanatcilar">Tüm sanatçılar <ChevronRight size={15} /></Link></div><div className="artist-strip">{uniqueArtists.slice(0, 6).map((clip) => <a href="/canli-yayin" key={clip.artist}><Image src={thumb(clip.id, "mqdefault")} alt="" width={90} height={90} unoptimized /><b>{clip.artist}</b><small>{clip.category}</small></a>)}</div></section>
    </>;
  }

  const isHome = pathname === "/";
  return <div className={darkMode ? "tv-app" : "tv-app light-mode"}>
    <header className="top-header">
      <Link href="/" className="brand-lockup"><AzMetWordmark width={230} height={78} /><span>TÜRKİYE'NİN MÜZİK TELEVİZYONU</span></Link>
      <div className="republic-banner"><Image src="/ataturk-flag.webp" alt="Atatürk ve Türk bayrağı" width={180} height={180} unoptimized priority /><span>CUMHURİYETİN IŞIĞINDA</span></div>
      <div className="header-tools"><div className="digital-clock"><b>{h}</b><span>{clock.toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" })}</span></div><button className="header-icon" onClick={() => setSearchOpen(true)} aria-label="Ara"><Search /></button><div className="notification-wrap"><button className="header-icon" onClick={() => setNotificationsOpen((v) => !v)} aria-label="Bildirimler"><Bell /><i /></button>{notificationsOpen && <div className="notification-popover"><b>CNR Bildirimleri</b><p>Yeni program ve klip duyuruları burada görünecek.</p><button onClick={() => setNotificationsOpen(false)}>Tamam</button></div>}</div><Link href="/profil" className="header-icon" aria-label="Profil"><UserCircle2 /></Link></div>
    </header>
    <div className="mobile-titlebar"><button onClick={() => setMobileMenu((v) => !v)} aria-label="Menüyü aç"><Menu /></button><Link href="/"><AzMetWordmark width={154} height={52} /></Link><button onClick={() => setSearchOpen(true)} aria-label="Ara"><Search /></button></div>
    <div className="app-frame">
      <aside className={mobileMenu ? "side-nav mobile-open" : "side-nav"}>
        <div className="sidebar-top"><span>MENÜ</span><button onClick={closeMobileMenu}><X size={16} /></button></div>
        {navItems.map((item) => {
          const Icon = item.icon;
          return <Link href={item.href} key={item.href} onClick={closeMobileMenu} className={pathname === item.href || (item.href === "/sanatcilar" && pathname.startsWith("/sanatci/")) ? "nav-link active" : "nav-link"}><Icon size={17} /><span>{item.label}</span>{pathname === item.href && <i />}</Link>;
        })}
        <div className="sidebar-live"><span className="live-dot"><i /> ON AIR</span><b>{current?.title || "AzMet TV"}</b><small>{current?.artist || "Müzik yayını"}</small><Link href="/canli-yayin">Yayını aç <ArrowUpRight size={14} /></Link></div>
        <div className="sidebar-footer"><span>© 2026 CNR MÜZİK YAPIM®</span><span>VERSION 2.0 · LIVE</span></div>
      </aside>
      <main className="page-area">
        <div className="page-topline"><div className="breadcrumb"><Link href="/">AZMET TV</Link><ChevronRight size={13} /><span>{pageTitle(pathname)}</span></div><div className="topline-right"><span><i /> YAYIN SİSTEMİ AKTİF</span><button onClick={sharePage}><Share2 size={15} /> Paylaş</button></div></div>
        <div className="page-content" data-route={pathname} key={pathname}>{content}</div>
        <footer className="site-footer"><div><AzMetWordmark width={170} height={57} /><span>Türkiye'nin Müzik Televizyonu</span></div><div className="records-signature"><img className="records-brand-art" src="/azmet-records-brand.webp" alt="AzMet Records®" draggable={false} /></div><p>© 2026 CNR Müzik Yapım® · AzMet TV® · Tüm hakları saklıdır.</p><div className="footer-legal"><Link href="/hakkimizda">Hakkımızda</Link><Link href="/gizlilik-politikasi">Gizlilik</Link><Link href="/cerez-politikasi">Çerezler</Link><Link href="/kullanim-kosullari">Kullanım Koşulları</Link><Link href="/reklam-ve-gelir">Reklam & Gelir</Link></div><div className="footer-social"><a href="https://youtube.com/@memetcinar444" target="_blank" rel="noreferrer"><MonitorPlay /></a><a href="https://instagram.com/memetcinarofficial" target="_blank" rel="noreferrer"><Camera /></a><a href="https://open.spotify.com" target="_blank" rel="noreferrer"><Music2 /></a></div></footer>
      </main>
    </div>
        <nav className="mobile-dock" aria-label="Hızlı gezinme"><div className="mobile-dock-inner">{navItems.slice(0, 5).map((item, index) => { const Icon = item.icon; const active = pathname === item.href || (item.href === "/sanatcilar" && pathname.startsWith("/sanatci/")); const labels = ["Ana Sayfa", "Canlı", "Yayın Akışı", "Programlar", "Müzik"]; return <Link key={item.href} href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined} className={active ? "dock-link active" : "dock-link"}><span className="dock-icon"><Icon size={19} strokeWidth={active ? 2.5 : 1.9} /></span><span className="dock-label">{labels[index]}</span></Link>; })}</div></nav>
    {searchOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}><div className="search-modal"><div className="modal-head"><div><span className="eyebrow">CNR MUSIC SEARCH</span><b>Ne dinlemek istersin?</b></div><button onClick={() => setSearchOpen(false)}><X /></button></div><div className="modal-searchbox"><Search size={18} /><input autoFocus value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Sanatçı, şarkı veya kategori ara..." /></div><div className="modal-results">
      {searchLoading && <p className="search-progress">YouTube ve sanatçı dizini aranıyor…</p>}
      {(searchResults?.artists || []).slice(0,5).map((artist)=><Link href={"/sanatci/"+encodeURIComponent(artist.slug)} key={"artist-"+artist.slug} onClick={()=>setSearchOpen(false)}><span className="search-artist-avatar">{artist.name.split(/\s+/).slice(0,2).map((part)=>part[0]).join("").toUpperCase()}</span><span><b>{artist.name}{artist.is_verified&&<BadgeCheck className="artist-red-check" size={15}/>}</b><small>Sanatçı profili · {artist.genre||"Müzik"}</small></span><ChevronRight size={15}/></Link>)}
      {(searchResults?.clips || (searchQuery.trim().length<2?filteredClips:[])).slice(0,8).map((clip)=><a href="/canli-yayin" key={"clip-"+clip.id}><Image src={thumb(clip.id,"mqdefault")} alt="" width={72} height={46} unoptimized/><span><b>{clip.title}</b><small>{clip.artist}</small></span><ExternalLink size={15}/></a>)}
      {!searchLoading&&searchQuery.trim().length>=2&&!searchResults?.artists.length&&!searchResults?.clips.length&&<p className="search-progress">Eşleşme bulunamadı. Başka bir sanatçı veya klip adı dene.</p>}
    </div></div></div>}
    {toast && <div className="toast-message" role="status"><Check size={17} /> {toast}</div>}
  </div>;
}