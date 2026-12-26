import BroadcastAdmin from "@/components/broadcast-admin";
import "./azmet-control.css";

export const metadata = { title: "AzMet TV® Yayın Yönetim Merkezi", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function BroadcastAdminPage(){ return <BroadcastAdmin/>; }
