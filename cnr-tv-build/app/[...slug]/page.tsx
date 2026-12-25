import BroadcastApp from "@/components/broadcast-app";

// Keep the broadcast application available on every deep link.
// Unknown or legacy paths should not strand visitors on a framework 404 page.
export default async function SectionPage() {
  return <BroadcastApp />;
}
