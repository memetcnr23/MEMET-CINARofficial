"use client";

import BroadcastApp from "@/components/broadcast-app";

// Keep every legacy route inside the single AzMet TV design and navigation system.
// BroadcastApp reads usePathname and renders the matching page using the shared theme.
export default function CnrStudio() {
  return <BroadcastApp />;
}
