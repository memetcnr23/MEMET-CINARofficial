import BroadcastArchive from "@/components/broadcast-archive";
import "./archive.css";
export const metadata={title:"AzMet TV® Yayın Arşivi",description:"AzMet TV günlük yayın kayıtları ve saatlik yayın kesitleri."};
export const dynamic="force-dynamic";
export default function BroadcastArchivePage(){return <BroadcastArchive/>;}
