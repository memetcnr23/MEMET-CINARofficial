import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import AnalyticsTracker from "@/components/analytics-tracker";
import { isTelevisionBrowser } from "@/components/tv-browser-compat";
import "./globals.css";
import "./cnr-studio.css";
import "./azmet-broadcast-refresh.css";
import "./azmet-synchronized-lower-third.css";

export const metadata: Metadata = {
  title: "AzMet TV® | Ritmin Adresi",
  description: "AzMet TV® — 7/24 dijital müzik televizyonu. Canlı yayın, programlar, müzik listeleri, sanatçılar ve klip arşivi.",
  applicationName: "AzMet TV®",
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
      <body>
        {!isTV ? <AnalyticsTracker /> : null}
        {children}
      </body>
    </html>
  );
}
