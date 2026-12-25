export function isTelevisionBrowser(userAgent: string): boolean {
  const ua = (userAgent || "").toLowerCase();
  // Include Smart-TV platforms and Yandex/YaBrowser used by TV app stores.
  return /smart\s?tv|smarttv|hbbtv|tizen|web0s|webos|netcast|bravia|google\s?tv|android\s?tv|aftb|aftt|viera|hisense|vidaa|roku|ce-html|opera tv|yandex|yabrowser|ya-browser/i.test(ua);
}

export function TelevisionBrowserPage() {
  const actionStyle = {
    display: "inline-block",
    minWidth: 210,
    margin: "8px",
    padding: "20px 24px",
    background: "#20212a",
    border: "2px solid #484955",
    borderRadius: 10,
    color: "#ffffff",
    fontFamily: "Arial, sans-serif",
    fontSize: 22,
    fontWeight: 700,
    textAlign: "center" as const,
    textDecoration: "none",
  };

  return (
    <main style={{ minHeight: "100vh", boxSizing: "border-box", padding: "30px 22px", background: "#08090c", color: "#ffffff", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <div style={{ color: "#ff4058", fontSize: 18, fontWeight: 800, letterSpacing: 4 }}>AZMET TV®</div>
        <h1 style={{ margin: "18px 0 8px", fontSize: 42, lineHeight: 1.15 }}>Türkiye’nin Müzik Televizyonu</h1>
        <p style={{ margin: "0 0 28px", color: "#c9c9d1", fontSize: 21, lineHeight: 1.5 }}>Televizyon uyumlu yayın ekranı</p>
        <div>
          <a href="/canli-yayin" style={{ ...actionStyle, background: "#c90d32", borderColor: "#ff4058" }}>CANLI YAYIN</a>
          <a href="/yayin-akisi" style={actionStyle}>YAYIN AKIŞI</a>
          <a href="/programlar" style={actionStyle}>PROGRAMLAR</a>
          <a href="/muzik-listeleri" style={actionStyle}>MÜZİK LİSTELERİ</a>
          <a href="/sanatcilar" style={actionStyle}>SANATÇILAR</a>
          <a href="/" style={actionStyle}>ANA SAYFA</a>
        </div>
        <p style={{ marginTop: 34, color: "#9696a2", fontSize: 16, lineHeight: 1.6 }}>
          Bu sayfa Yandex ve eski televizyon internet tarayıcıları için sade hazırlanmıştır. Menüleri kumandanızın yön tuşlarıyla seçip OK tuşuna basın.
        </p>
      </div>
    </main>
  );
}
