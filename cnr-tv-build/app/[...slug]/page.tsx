import { headers } from "next/headers";
import BroadcastApp from "@/components/broadcast-app";
import { isTelevisionBrowser, TelevisionBrowserPage } from "@/components/tv-browser-compat";

// Any old or unknown TV link should recover to a simple, navigable AzMet TV screen.
export default async function SectionPage() {
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent") || "";
  return isTelevisionBrowser(userAgent) ? <TelevisionBrowserPage /> : <BroadcastApp />;
}
