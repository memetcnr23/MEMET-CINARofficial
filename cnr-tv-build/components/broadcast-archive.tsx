"use client";
import { useEffect,useMemo,useState } from "react";
import Link from "next/link";
import { Archive,CalendarDays,Download,Play,Radio,RefreshCw,Search,Timer } from "lucide-react";
type Recording={id:string;recording_type:string;title:string;recording_date:string;started_at:string;status:string;storage_url?:string;hls_manifest_url?:string;byte_size:number;duration_seconds:number;error_message?:string};
type Segment={id:string;segment_type:string;title:string;started_at:string;status:string;storage_url?:string;byte_size:number;duration_seconds:number;metadata?:Record<string,unknown>};
type Result={recordings:Recording[];segments:Segment[];updated_at:string};
function dateLabel(v:string){return new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",day:"2-digit",month:"long",year:"numeric"}).format(new Date(v+"T12:00:00+03:00"))}
function timeLabel(v:string){return new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"}).format(new Date(v))}
function duration(v:number){if(!v)return "—";const h=Math.floor(v/3600),m=Math.floor(v%3600/60);return h?h+" sa "+m+" dk":m+" dk"}
function size(v:number){return !v?"—":v>=1073741824?(v/1073741824).toFixed(2)+" GB":(v/1048576).toFixed(1)+" MB"}
function safeUrl(v?:string){if(!v)return "";try{const u=new URL(v);return u.protocol==="https:"?u.toString():""}catch{return ""}}
export default function BroadcastArchive(){
 const [result,setResult]=useState<Result|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState(""),[kind,setKind]=useState("all");
 async function load(){setLoading(true);setError("");try{const r=await fetch("/api/archive",{cache:"no-store"});const b=await r.json();if(!r.ok)throw new Error(b.error||"Arşiv yüklenemedi.");setResult(b);}catch(e){setError(e instanceof Error?e.message:"Arşiv servisine erişilemedi.");}finally{setLoading(false);}}
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),30000);return()=>window.clearInterval(timer)},[]);
 const records=useMemo(()=> (result?.recordings||[]).filter(x=>(kind==="all"||x.recording_type===kind)&&(x.title+" "+x.recording_date).toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr"))),[result,kind,query]);
 const groups=useMemo(()=>{const m=new Map<string,Segment[]>();for(const s of result?.segments||[]){const k=s.started_at.slice(0,10);m.set(k,[...(m.get(k)||[]),s]);}return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0]));},[result]);
 return <main className="az-archive">
  <header className="az-archive-header"><Link href="/" className="az-archive-brand"><span><Radio/></span><b>AZMET TV<small>YAYIN ARŞİVİ</small></b></Link><Link href="/yonetim-paneli">Yönetim merkezi ↗</Link></header>
  <section className="az-archive-hero"><div><small><i/> BROADCAST ARCHIVE</small><h1>Yayın geçmişi.<br/><em>Günlük kayıt ve kesitler.</em></h1><p>Sunucu kayıt motoru çalışırken günlük kayıt ve saatlik kesitler burada canlı durumlarıyla izlenir. Tamamlanan dosyalar oynatılabilir ve indirilebilir.</p></div><div className="az-archive-disc"><Archive/><b>24/7</b><small>AZMET TV</small></div></section>
  <section className="az-archive-content">
   <div className="az-archive-title"><div><small>ARŞİV KÜTÜPHANESİ</small><h2>Kaydedilmiş yayınlar</h2></div><button onClick={load} disabled={loading}><RefreshCw size={16}/> Yenile</button></div>
   <div className="az-archive-tools"><div><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tarih veya yayın adı ara…"/></div><select value={kind} onChange={e=>setKind(e.target.value)}><option value="all">Tüm kayıt türleri</option><option value="daily">24 saatlik yayın</option><option value="hourly">Saatlik kesit</option><option value="program">Program kayıtları</option><option value="ad_break">Reklam kuşağı</option><option value="event">Özel etkinlik</option></select></div>
   {error&&<div className="az-archive-error">{error}</div>}{loading&&<div className="az-archive-empty">Arşiv verileri getiriliyor…</div>}
   {!loading&&!error&&records.length===0&&<div className="az-archive-empty"><Archive size={30}/><b>Henüz kayıt oluşturulmamış.</b><span>24 saatlik ve saatlik kayıtların görünmesi için sürekli çalışan yayın worker'ı, MediaMTX kayıt akışı ve Blob depolaması çevrimiçi olmalıdır.</span></div>}
   {!loading&&records.length>0&&<div className="az-recording-grid">{records.map(x=>{const url=safeUrl(x.storage_url||x.hls_manifest_url);const state=x.status==="completed"?"TAMAMLANDI":x.status==="recording"?"KAYITTA":x.status==="processing"?"İŞLENİYOR":"HATA";return <article className={"az-archive-card az-archive-card--"+x.status} key={x.id}><div className="az-card-cover"><Archive/><span>{x.recording_type==="daily"?"24 SAAT":x.recording_type==="hourly"?"SAATLİK":x.recording_type.toUpperCase()}</span><i className={"az-recording-state az-recording-state--"+x.status}>{state}</i></div><div className="az-card-content"><small>{dateLabel(x.recording_date)}</small><b>{x.title}</b><span><Timer size={13}/>{duration(x.duration_seconds)} · {size(x.byte_size)}</span>{x.error_message&&<small className="az-recording-error">{x.error_message}</small>}<div>{url?<><a href={url} target="_blank" rel="noreferrer"><Play size={14}/> İzle</a><a href={url} download><Download size={14}/> İndir</a></>:<em>{x.status==="recording"?"Sunucu kaydı sürüyor…":x.status==="processing"?"Dosya işleniyor…":x.status==="failed"?"Kayıt dosyası tamamlanamadı":"Dosya adresi bekleniyor"}</em>}</div></div></article>})}</div>}
   <div className="az-hourly-section"><div className="az-archive-title"><div><small>AYRINTILI KAYITLAR</small><h2>Saatlik yayın kesitleri</h2></div><span>{result?.segments.length||0} kayıt</span></div>
    {groups.length===0&&!loading?<div className="az-archive-empty compact">Saatlik kesit kaydı bulunmuyor.</div>:groups.map(([day,items])=><section className="az-day-group" key={day}><h3><CalendarDays size={16}/>{dateLabel(day)}</h3>{items.map(s=>{const url=safeUrl(s.storage_url);return <div className="az-hour-row" key={s.id}><b>{timeLabel(s.started_at)}</b><span>{s.title}</span><small>{duration(s.duration_seconds)} · {size(s.byte_size)}</small>{url?<a href={url} target="_blank" rel="noreferrer" aria-label="Kaydı aç"><Play size={15}/></a>:<em>{s.status==="recording"?"KAYITTA":s.status==="failed"?"KAYIT HATASI":s.status==="processing"?"İŞLENİYOR":"DOSYA BEKLENİYOR"}</em>}</div>})}</section>)}
   </div>
   <p className="az-archive-footnote">Yalnızca sunucuda tamamlanmış ve herkese açık kayıtlar listelenir. Arşivin kalıcı olması için depolama alanı ve maliyetleri ayrıca izlenmelidir.</p>
  </section>
  <footer className="az-archive-footer"><b>AZMET TV®</b><span>© {new Date().getFullYear()} · Broadcast Archive</span><Link href="/">Ana sayfa</Link></footer>
 </main>;
}

.az-recording-state{position:absolute;left:10px;top:10px;padding:4px 6px;border-radius:4px;background:rgba(4,7,12,.82);color:#fff;font-style:normal;font-size:9px;font-weight:900;letter-spacing:.08em;border:1px solid rgba(255,255,255,.2)}
.az-recording-state--recording{background:#a20c1e;border-color:#ff5363;box-shadow:0 0 12px rgba(255,32,56,.3)}
.az-recording-state--failed{background:#4a1b1b;border-color:#e36b62}
.az-recording-state--completed{background:#102b21;border-color:#4eaa80}
.az-recording-error{color:#ff9f9b!important;white-space:normal!important}
.az-archive-card--recording .az-card-cover{border-color:rgba(255,53,71,.65)}
