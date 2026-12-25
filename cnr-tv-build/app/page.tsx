import { headers } from "next/headers";
import BroadcastApp from "@/components/broadcast-app";

function TelevisionBrowserPage() {
  return (
    <main style={{ minHeight: "100vh", background: "#08090c", color: "#fff", fontFamily: "Arial, sans-serif", padding: "28px", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ color: "#ff304b", fontSize: 14, fontWeight: 700, letterSpacing: 4 }}>AZMET TV®</div>
        <h1 style={{ fontSize: "clamp(30px, 5vw, 54px)", margin: "14px 0 8px" }}>Türkiye’nin Müzik Televizyonu</h1>
        <p style={{ color: "#c5c5ce", fontSize: 20, lineHeight: 1.5 }}>Televizyon tarayıcısı için sade erişim ekranı</p>
        <nav style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 32 }}>
          <a href="/canli-yayin" style={{ display: "inline-block", background: "#d20d31", color: "white", padding: "18px 28px", borderRadius: 8, fontSize: 22, fontWeight: 700, textDecoration: "none" }}>CANLI YAYIN</a>
          <a href="/yayin-akisi" style={{ display: "inline-block", background: "#20212a", color: "white", padding: "18px 28px", borderRadius: 8, fontSize: 22, textDecoration: "none" }}>YAYIN AKIŞI</a>
          <a href="/programlar" style={{ display: "inline-block", background: "#20212a", color: "white", padding: "18px 28px", borderRadius: 8, fontSize: 22, textDecoration: "none" }}>PROGRAMLAR</a>
          <a href="/muzik-listeleri" style={{ display: "inline-block", background: "#20212a", color: "white", padding: "18px 28px", borderRadius: 8, fontSize: 22, textDecoration: "none" }}>MÜZİK LİSTELERİ</a>
        </nav>
        <p style={{ color: "#858591", marginTop: 42, fontSize: 15 }}>Bu sade ekran, televizyonların Yandex ve yerleşik internet tarayıcılarında daha kolay gezinmek için hazırlanmıştır.</p>
        <a href="/" style={{ color: "#ff7588", fontSize: 16 }}>Normal site görünümüne dön</a>
      </div>
    </main>
  );
}

export default async function HomePage() {
  const headerList = await headers();
  const ua = headerList.get("user-agent") || "";
  const isTelevisionBrowser = /smart[- ]?tv|hbbtv|tizen|web0s|webos|netcast|bravia|googletv|google tv|android tv|aftb|aftt|viera|tv safari|yandex.*tv|tv.*yandex/i.test(ua);
  return isTelevisionBrowser ? <TelevisionBrowserPage /> : <BroadcastApp />;
}
