import type { Metadata, Viewport } from "next";
import AnalyticsTracker from "@/components/analytics-tracker";
import "./globals.css";
import "./cnr-studio.css";
export const metadata: Metadata = { title: "AzMet TV® | Ritmin Adresi", description: "AzMet TV® — 7/24 dijital müzik televizyonu. Canlı yayın, programlar, müzik listeleri, sanatçılar ve klip arşivi.", applicationName: "AzMet TV®", icons: { icon: "/azmet-symbol.webp" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#08090c" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="tr"><body><AnalyticsTracker />{children}</body></html>; }