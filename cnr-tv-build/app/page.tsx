import { headers } from "next/headers";
import BroadcastApp from "@/components/broadcast-app";
import { isTelevisionBrowser, TelevisionBrowserPage } from "@/components/tv-browser-compat";

export default async function HomePage() {
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent") || "";
  return isTelevisionBrowser(userAgent) ? <TelevisionBrowserPage /> : <BroadcastApp />;
}
