import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import AnalyticsTracker from "@/components/analytics-tracker";
import { isTelevisionBrowser } from "@/components/tv-browser-compat";
import "./globals.css";
import "./cnr-studio.css";
import "./azmet-broadcast-refresh.css";
import "./azmet-global-redesign.css";
import "./azmet-noir-edition.css";
import "./azmet-player-fix.css";
import "./azmet-premium-lower-third.css";
import "./azmet-brand-assets.css";
import "./azmet-tv-broadcast-frame.css";
import "./azmet-total-redesign.css";

export const metadata: Metadata = {
  title: "AzMet TV® | Ritmin Adresi",
  description: "AzMet TV® — 7/24 dijital müzik televizyonu. Canlı yayın, programlar, müzik listeleri, sanatçılar ve klip arşivi.",
  applicationName: "AzMet TV®",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AzMet TV", statusBarStyle: "black-translucent" },
  icons: { icon: "/azmet-symbol.webp" }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#08090c"
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent") || "";
  const isTV = isTelevisionBrowser(userAgent);
  return (
    <html lang="tr">
      <head><meta name="referrer" content="strict-origin-when-cross-origin" /></head>
      <body className="azmet-noir-edition">
        {!isTV ? <AnalyticsTracker /> : null}
        {children}
      </body>
    </html>
  );
}
