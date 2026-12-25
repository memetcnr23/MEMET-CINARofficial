import { headers } from "next/headers";
import Link from "next/link";
import { isTelevisionBrowser, TelevisionBrowserPage } from "@/components/tv-browser-compat";

export default async function NotFound() {
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent") || "";
  if (isTelevisionBrowser(userAgent)) return <TelevisionBrowserPage />;

  return (
    <main style={{ minHeight: "100vh", padding: 32, background: "#08090c", color: "#fff", fontFamily: "Arial, sans-serif" }}>
      <h1>Bu sayfa bulunamadı.</h1>
      <p>AzMet TV ana sayfasına dönerek yayına devam edebilirsiniz.</p>
      <Link href="/" style={{ display: "inline-block", padding: "14px 22px", background: "#c90d32", color: "#fff", textDecoration: "none", borderRadius: 8 }}>
        AzMet TV ana sayfası
      </Link>
    </main>
  );
}
