"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Activity, Archive, CalendarClock, CheckCircle2, CircleAlert, Clapperboard, FileVideo, Film, HardDrive, KeyRound, LogOut, Pencil, Plus, Radio, RefreshCw, Save, Server, ShieldCheck, Sparkles, Trash2, Tv2, UploadCloud, Video, X } from "lucide-react";
import { upload } from "@vercel/blob/client";

type Asset = { id:string; title:string; artist?:string; asset_type:string; duration_seconds:number; license_status:string; is_active:boolean };
type Program = { id:string; title:string; slug:string; status:string; duration_seconds:number; ai_generated:boolean };
type Schedule = { id:string; title:string; slot_type:string; local_start_time:string; days_of_week:number[]; is_active:boolean };
type Recording = { id:string; title:string; recording_type:string; recording_date:string; started_at:string; status:string; storage_url?:string; byte_size:number; duration_seconds:number };
type Segment = { id:string; title:string; segment_type:string; started_at:string; status:string; storage_url?:string; byte_size:number };
type ClipLibraryItem = {
 id:string; title:string; artist:string; song_title:string; source_url?:string|null;
 storage_url?:string|null; blob_pathname?:string|null; file_name?:string; mime_type?:string;
 file_size_bytes?:number; upload_status?:string; upload_error?:string; uploaded_at?:string|null;
 hls_status?:string; hls_manifest_url?:string|null; is_active?:boolean;
 metadata_source?:string;
 album?:string; release_year?:number|null; director?:string; genre?:string; language?:string; credits?:string; video_description?:string;
 analysis_status?:string; analysis_confidence?:number|null; analysis_error?:string; analysis_result?:Record<string,unknown>; analyzed_at?:string|null;
 duration_seconds:number; notes:string; created_at:string
};
type Data = { assets:Asset[]; programs:Program[]; ads:unknown[]; schedule:Schedule[]; recordings:Recording[]; segments:Segment[]; workers:Array<{worker_id:string;last_seen:string;stream_status:string;recorder_status:string}> };
type System = { database:string; worker:string; stream:string; recorder:string; lastHeartbeat:string|null; aiConfigured:boolean; storageConfigured:boolean; workerConfigured:boolean; adminAuthConfigured:boolean; databaseKeyConfigured:boolean };

const days=["Paz","Pzt","Sal","Çar","Per","Cum","Cmt"];
const assetTypes=[["music_video","Müzik klibi"],["concert","Konser / performans"],["program","Program"],["advertisement","Reklam"],["promo","Kanal tanıtımı"],["bumper","Geçiş animasyonu"],["announcement","Duyuru"],["other","Diğer"]];

async function readClipDuration(file:File):Promise<number>{
 return new Promise(resolve=>{
  const video=document.createElement("video");
  const url=URL.createObjectURL(file);
  let settled=false;
  const finish=(duration:number)=>{
   if(settled)return;
   settled=true;
   window.clearTimeout(timer);
   video.onloadedmetadata=null;
   video.onerror=null;
   video.removeAttribute("src");
   video.load();
   URL.revokeObjectURL(url);
   resolve(Number.isFinite(duration)&&duration>=60&&duration<=7200?Math.round(duration):0);
  };
  const timer=window.setTimeout(()=>finish(0),15000);
  video.preload="metadata";
  video.onloadedmetadata=()=>finish(video.duration);
  video.onerror=()=>finish(0);
  video.src=url;
 });
}

export default function BroadcastAdmin(){
 const [authenticated,setAuthenticated]=useState(false),[checking,setChecking]=useState(true),[password,setPassword]=useState(""),[loading,setLoading]=useState(false);
 const [data,setData]=useState<Data|null>(null),[system,setSystem]=useState<System|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[tab,setTab]=useState("overview");
 const [assetTitle,setAssetTitle]=useState(""),[assetArtist,setAssetArtist]=useState(""),[assetUrl,setAssetUrl]=useState(""),[assetType,setAssetType]=useState("music_video"),[assetLicense,setAssetLicense]=useState("pending"),[assetDuration,setAssetDuration]=useState("180");
 const [programTitle,setProgramTitle]=useState(""),[programDescription,setProgramDescription]=useState(""),[programDuration,setProgramDuration]=useState("3600");
 const [scheduleTitle,setScheduleTitle]=useState(""),[scheduleTime,setScheduleTime]=useState("20:00"),[scheduleType,setScheduleType]=useState("asset"),[scheduleAsset,setScheduleAsset]=useState(""),[scheduleProgram,setScheduleProgram]=useState(""),[scheduleDays,setScheduleDays]=useState<number[]>([0,1,2,3,4,5,6]);
 const [clipItems,setClipItems]=useState<ClipLibraryItem[]>([]);
 const [clipArtist,setClipArtist]=useState(""),[clipSongTitle,setClipSongTitle]=useState("");
 const [clipFile,setClipFile]=useState<File|null>(null),[clipProgress,setClipProgress]=useState(0),[clipStage,setClipStage]=useState("");
 const [editingClipId,setEditingClipId]=useState(""),[editingClipArtist,setEditingClipArtist]=useState(""),[editingClipSongTitle,setEditingClipSongTitle]=useState("");
 const [clipActionBusyId,setClipActionBusyId]=useState("");
 const [clipLoading,setClipLoading]=useState(false),[clipSaving,setClipSaving]=useState(false),[clipError,setClipError]=useState(""),[clipNotice,setClipNotice]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/admin/broadcast",{cache:"no-store"});const body=await response.json();if(body.system)setSystem(body.system);if(!response.ok){setData(null);throw new Error(body.error||"Yönetim verisi alınamadı.");}setData(body.data);setSystem(body.system);setAuthenticated(true);}
  catch(e){setError(e instanceof Error?e.message:"Sunucuya erişilemedi.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{let active=true;fetch("/api/admin/session",{cache:"no-store"}).then(async r=>{if(!active)return;if(r.ok){setAuthenticated(true);await load();}}).catch(()=>{}).finally(()=>{if(active)setChecking(false);});return()=>{active=false;};},[load]);
 useEffect(()=>{if(!authenticated)return;const timer=window.setInterval(()=>void load(),15000);return()=>window.clearInterval(timer);},[authenticated,load]);
 const loadClipLibrary=useCallback(async()=>{
  setClipLoading(true);setClipError("");
  try{const r=await fetch("/api/admin/clips",{cache:"no-store"});const b=await r.json();if(!r.ok)throw new Error(b.error||"Klip kütüphanesi alınamadı.");setClipItems(Array.isArray(b.items)?b.items:[]);}
  catch(e){setClipError(e instanceof Error?e.message:"Klip kütüphanesine ulaşılamadı.");}
  finally{setClipLoading(false);}
 },[]);
 useEffect(()=>{if(authenticated&&tab==="clips")void loadClipLibrary();},[authenticated,tab,loadClipLibrary]);

 async function login(e:FormEvent<HTMLFormElement>){e.preventDefault();setLoading(true);setError("");try{const r=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});const b=await r.json();if(!r.ok)throw new Error(b.error||"Giriş başarısız.");setPassword("");setAuthenticated(true);await load();}catch(e){setError(e instanceof Error?e.message:"Giriş başarısız.");}finally{setLoading(false);}}
 async function action(e:FormEvent<HTMLFormElement>,payload:Record<string,unknown>){e.preventDefault();setError("");setNotice("");try{const r=await fetch("/api/admin/broadcast",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const b=await r.json();if(!r.ok)throw new Error(b.error||"İşlem tamamlanamadı.");setNotice("Kayıt veritabanına eklendi.");await load();}catch(e){setError(e instanceof Error?e.message:"İşlem başarısız.");}}
 async function toggle(kind:"asset.toggle"|"schedule.toggle",id:string,isActive:boolean){try{const r=await fetch("/api/admin/broadcast",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:kind,id,is_active:!isActive})});const b=await r.json();if(!r.ok)throw new Error(b.error||"Durum değiştirilemedi.");setNotice("Durum güncellendi.");await load();}catch(e){setError(e instanceof Error?e.message:"İşlem başarısız.");}}
 function startEditClip(item:ClipLibraryItem){
  setEditingClipId(item.id);
  setEditingClipArtist(item.artist||"");
  setEditingClipSongTitle(item.song_title||"");
  setClipError("");setClipNotice("");
 }
 async function saveClipMetadata(id:string){
  const artist=editingClipArtist.trim(),songTitle=editingClipSongTitle.trim();
  if(!artist||!songTitle){setClipError("Sanatçı adı ve şarkı adı boş bırakılamaz.");return;}
  setClipActionBusyId(id);setClipError("");setClipNotice("");
  try{
   const r=await fetch("/api/admin/clips",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"update_metadata",id,artist,song_title:songTitle})});
   const b=await r.json();
   if(!r.ok)throw new Error(b.error||"Klip bilgileri kaydedilemedi.");
   setEditingClipId("");setEditingClipArtist("");setEditingClipSongTitle("");
   setClipNotice("Sanatçı ve şarkı bilgileri kalıcı olarak kaydedildi.");
   await loadClipLibrary();
  }catch(e){setClipError(e instanceof Error?e.message:"Klip bilgileri kaydedilemedi.");}
  finally{setClipActionBusyId("");}
 }
 async function deleteClip(item:ClipLibraryItem){
  const name=(item.artist||"Bilinmeyen sanatçı")+" — "+(item.song_title||item.title);
  if(!window.confirm(name+" kaydını ve depodaki video dosyasını kalıcı olarak silmek istiyor musun? Bu işlem geri alınamaz."))return;
  setClipActionBusyId(item.id);setClipError("");setClipNotice("");
  try{
   const r=await fetch("/api/admin/clips",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:item.id})});
   const b=await r.json();
   if(!r.ok)throw new Error(b.error||"Klip silinemedi.");
   if(editingClipId===item.id)setEditingClipId("");
   setClipNotice("Seçilen klip ve video dosyası kalıcı olarak silindi.");
   await loadClipLibrary();
  }catch(e){setClipError(e instanceof Error?e.message:"Klip silinemedi.");}
  finally{setClipActionBusyId("");}
 }
 async function saveClip(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  setClipError("");setClipNotice("");setClipProgress(0);setClipStage("");
  const file=clipFile;
  if(!file){setClipError("Önce cihazından bir video dosyası seç.");return;}
  const extension=(file.name.split(".").pop()||"").toLowerCase();
  const extensionTypes:Record<string,string>={mp4:"video/mp4",m4v:"video/mp4",mov:"video/quicktime",qt:"video/quicktime",webm:"video/webm",mkv:"video/x-matroska"};
  const mimeType=(file.type||extensionTypes[extension]||"").toLowerCase();
  const allowed=["video/mp4","video/quicktime","video/webm","video/x-matroska"];
  if(!allowed.includes(mimeType)){setClipError("Desteklenen biçimler: MP4, MOV, WebM ve MKV.");return;}
  if(file.size<1||file.size>10*1024*1024*1024){setClipError("Video dosyası boş veya 10 GB sınırını aşıyor.");return;}
  const artist=clipArtist.trim(),songTitle=clipSongTitle.trim();
  if(!artist||!songTitle){setClipError("Klibi kaydetmeden önce sanatçı adı ve şarkı adını gir.");return;}

  let clipId="";
  let uploadComplete=false;
  let durationSeconds=0;
  setClipSaving(true);
  try{
   setClipStage("Video süresi okunuyor…");
   durationSeconds=await readClipDuration(file);
   setClipStage("Klip kaydı açılıyor…");
   const titleFromFile=file.name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").trim().slice(0,180)||"Yeni klip";
   const initResponse=await fetch("/api/admin/clips",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    action:"init",title:titleFromFile,artist,song_title:songTitle,
    file_name:file.name,mime_type:mimeType,file_size_bytes:file.size,
    duration_seconds:durationSeconds,notes:""
   })});
   const initBody=await initResponse.json();
   if(!initResponse.ok)throw new Error(initBody.error||"Klip kaydı açılamadı.");
   clipId=initBody.item?.id||"";
   if(!clipId)throw new Error("Klip kimliği alınamadı.");

   const safeName=file.name.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,150)||("video."+extension);
   const pathname="azmet-tv/clips/"+clipId+"/"+safeName;
   setClipStage("Video dosyası güvenli bağlantıyla depoya yükleniyor…");
   const blob=await upload(pathname,file,{
    access:"public",
    handleUploadUrl:"/api/admin/clips/upload",
    contentType:mimeType,
    multipart:file.size>100*1024*1024,
    clientPayload:JSON.stringify({clipId,mimeType,fileSizeBytes:file.size}),
    onUploadProgress(progress){setClipProgress(Math.min(100,Math.max(0,Math.round(progress.percentage))));}
   });

   setClipStage("Kalıcı video kaydı tamamlanıyor…");
   const finishResponse=await fetch("/api/admin/clips",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    action:"complete",id:clipId,storage_url:blob.url,blob_pathname:blob.pathname,
    mime_type:mimeType,file_size_bytes:file.size
   })});
   const finishBody=await finishResponse.json();
   if(!finishResponse.ok)throw new Error(finishBody.error||"Dosya yüklendi ancak kütüphane kaydı tamamlanamadı.");
   uploadComplete=true;

   setClipFile(null);setClipArtist("");setClipSongTitle("");setClipProgress(100);
   setClipStage("Video ve klip bilgileri kalıcı kütüphaneye kaydedildi.");
   setClipNotice(artist+" — "+songTitle+" kalıcı olarak kaydedildi. Video YouTube yayın akışına bağlanmadı.");
   await loadClipLibrary();
  }catch(e){
   const message=e instanceof Error?e.message:"Video yüklemesi başarısız.";
   setClipError(message);
   setClipStage("Yükleme tamamlanamadı.");
   if(clipId&&!uploadComplete){
    await fetch("/api/admin/clips",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"fail",id:clipId,error:message})}).catch(()=>{});
    await loadClipLibrary();
   }
  }finally{setClipSaving(false);}
 }
 async function logout(){await fetch("/api/admin/session",{method:"DELETE"});setAuthenticated(false);setData(null);setSystem(null);setClipItems([]);}
 const fmtBytes=(v:number)=>v?(v/1073741824>=1?(v/1073741824).toFixed(2)+" GB":(v/1048576).toFixed(1)+" MB"):"—";
 const fmtDate=(v?:string)=>v?new Date(v).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"short",timeStyle:"short"}):"Henüz yok";
 const online=system?.worker==="online";
 const missingConfig = [
  ...(system && system.database!=="connected" ? ["SUPABASE_SERVICE_ROLE_KEY veya SUPABASE_SECRET_KEY"] : []),
  ...(system && !system.adminAuthConfigured ? ["CNR_STATS_PASSWORD","CNR_STATS_SESSION_SECRET"] : []),
  ...(system && !system.workerConfigured ? ["AZMET_BROADCAST_WORKER_TOKEN"] : []),
  ...(system && !system.storageConfigured ? ["BLOB_READ_WRITE_TOKEN"] : []),
  ...(system && !system.aiConfigured ? ["AZMET_AI_API_KEY","AZMET_AI_MODEL"] : [])
 ];

 if(checking)return <main className="az-admin-loading">Yayın merkezi kontrol ediliyor…</main>;
 if(!authenticated)return <main className="az-admin-login"><section className="az-login-card"><div className="az-login-mark"><Tv2 size={30}/></div><small>AZMET TV® · PRIVATE CONTROL</small><h1>Yayın yönetim merkezi</h1><p>Yayın, kayıt ve arşiv kontrolleri için yönetici girişi.</p><form onSubmit={login}><label>Yönetici şifresi</label><div className="az-password"><KeyRound size={18}/><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Şifreni gir" autoComplete="current-password" required/></div><button disabled={loading}>{loading?"Kontrol ediliyor…":"GÜVENLİ GİRİŞ"}</button></form>{error&&<div className="az-error"><CircleAlert size={16}/>{error}</div>}<Link href="/">← Siteye dön</Link></section></main>;

 return <main className="az-admin">
  <aside className="az-admin-side"><Link href="/" className="az-admin-brand"><span><Tv2/></span><b>AZMET TV<small>BROADCAST CONTROL</small></b></Link><div className="az-side-label">YAYIN MERKEZİ</div>
   { [["overview","Genel Bakış",Activity],["assets","Medya Kütüphanesi",Film],["clips","Klip Kütüphanesi",Film],["schedule","Yayın Takvimi",CalendarClock],["programs","Program Stüdyosu",Clapperboard],["archive","Yayın Arşivi",Archive]].map(([id,label,Icon])=>{const I=Icon as typeof Activity;return <button key={id as string} className={tab===id?"active":""} onClick={()=>setTab(id as string)}><I size={18}/>{label as string}</button>;})}
   <div className="az-side-spacer"/><div className="az-side-health"><i className={online?"online":""}/><div><b>{online?"WORKER ONLINE":"WORKER BEKLENİYOR"}</b><small>{fmtDate(system?.lastHeartbeat||undefined)}</small></div></div><button className="az-side-logout" onClick={logout}><LogOut size={17}/> Oturumu kapat</button>
  </aside>
  <section className="az-admin-main">
   <header className="az-admin-top"><div><small>AZMET TV® / CONTROL ROOM</small><h1>{tab==="overview"?"Sistem genel bakışı":tab==="assets"?"Medya kütüphanesi":tab==="clips"?"Kalıcı klip kütüphanesi":tab==="schedule"?"Yayın takvimi":tab==="programs"?"Program stüdyosu":"Yayın arşivi"}</h1></div><button onClick={load} disabled={loading}><RefreshCw size={16}/>{loading?"Yenileniyor":"Yenile"}</button></header>
   {error&&<div className="az-error"><CircleAlert size={16}/>{error}</div>}{notice&&<div className="az-notice"><CheckCircle2 size={16}/>{notice}</div>}
   {tab==="overview"&&<><div className="az-metric-grid">
    <Metric icon={<Server/>} label="Veritabanı" value={system?.database==="connected"?"BAĞLI":"KAPALI"} detail="Supabase sunucu erişimi" good={system?.database==="connected"}/>
    <Metric icon={<Radio/>} label="Yayın motoru" value={online?"ÇALIŞIYOR":"BAĞLI DEĞİL"} detail={fmtDate(system?.lastHeartbeat||undefined)} good={!!online}/>
    <Metric icon={<Video/>} label="Kayıt motoru" value={system?.recorder==="recording"?"KAYITTA":system?.recorder==="starting"?"BAŞLATILIYOR":system?.recorder==="error"?"HATA":"ÇALIŞMIYOR"} detail={system?.lastHeartbeat?fmtDate(system.lastHeartbeat):"Worker heartbeat bekleniyor"} good={system?.recorder==="recording"}/>
    <Metric icon={<Film/>} label="Aktif medya" value={data?String(data.assets.filter(x=>x.is_active).length):"—"} detail={data?"Lisansı uygun varlıklar":"Veritabanı verisi alınamadı"} good={!!data?.assets.length}/>
   </div><div className="az-section-grid">
    <section className="az-panel"><div className="az-panel-head"><div><small>ALTYAPI DURUMU</small><h2>Bağlantılar</h2></div><SettingsIcon/></div>
     <Status label="Supabase yönetim anahtarı" value={system?.database==="connected"?"Veritabanına erişiliyor":"Yapılandırılmalı"} ok={system?.database==="connected"}/>
     <Status label="Yönetici girişi" value={system?.adminAuthConfigured?"Şifre ve oturum anahtarı hazır":"Şifre / oturum anahtarı eksik"} ok={!!system?.adminAuthConfigured}/>
     <Status label="Sürekli yayın worker" value={system?.workerConfigured?(online?"Bağlı":"Bekleniyor"):"Worker anahtarı eksik"} ok={!!online}/>
     <Status label="Video arşiv depolaması" value={system?.storageConfigured?"Blob bağlı":"Blob anahtarı eksik"} ok={!!system?.storageConfigured}/>
     <Status label="Yapay zekâ servisi" value={system?.aiConfigured?"API yapılandırılmış":"API anahtarı/model eksik"} ok={!!system?.aiConfigured}/>
    </section>
    <section className="az-panel"><div className="az-panel-head"><div><small>OPERASYON ÖZETİ</small><h2>Yayın ve arşiv</h2></div><Activity/></div>
     <Stat label="Medya varlıkları" value={data?data.assets.length:"—"}/><Stat label="Haftalık yayın kuralı" value={data?data.schedule.length:"—"}/><Stat label="Program kaydı" value={data?data.programs.length:"—"}/><Stat label="Tamamlanan kayıt" value={data?data.recordings.filter(x=>x.status==="completed").length:"—"}/><Stat label="Saatlik kesit" value={data?data.segments.length:"—"}/>
     <Link className="az-panel-link" href="/yayin-arsivi">Yayın arşivini aç →</Link>
    </section></div>
    {(missingConfig.length>0 || (system?.workerConfigured && !online)) && <section className="az-panel az-warning"><h2><CircleAlert/> {missingConfig.length>0?"Yapılandırılması gereken servisler":"Yayın worker'ı bekleniyor"}</h2><p>Bu liste gerçek Vercel sunucu ortamı kontrollerini gösterir. Yönetim veritabanı erişimi için Supabase sunucu anahtarı; kontrol odası girişi için parola ve oturum imzası gerekir. Gizli değerleri GitHub'a veya tarayıcıya koyma.</p>{missingConfig.length>0&&<div className="az-config-chips">{missingConfig.map(item=><code key={item}>{item}</code>)}</div>}{system?.workerConfigured&&!online&&<p className="az-muted">Worker anahtarı hazır ancak sürekli çalışan Linux/Docker worker henüz çevrimiçi değil veya son 90 saniyede heartbeat göndermedi. Vercel serverless fonksiyonları 24 saatlik FFmpeg kaydının yerini tutmaz.</p>}{system?.storageConfigured&&<p className="az-muted">Blob depolama bağlantısı hazır. Kayıtların oluşması için worker sunucusunun başlatılması gerekir.</p>}</section>}
   </>}
   {tab==="assets"&&<div className="az-content-grid"><section className="az-panel"><div className="az-panel-head"><div><small>YENİ MEDYA EKLE</small><h2>İçerik kaydı</h2></div><Plus/></div><form className="az-form" onSubmit={e=>action(e,{action:"asset.create",title:assetTitle,artist:assetArtist,playback_url:assetUrl,asset_type:assetType,license_status:assetLicense,duration_seconds:Number(assetDuration)})}>
    <label>Başlık<input value={assetTitle} onChange={e=>setAssetTitle(e.target.value)} required/></label><label>Sanatçı / yayın sahibi<input value={assetArtist} onChange={e=>setAssetArtist(e.target.value)}/></label><label>HTTPS medya adresi<input type="url" value={assetUrl} onChange={e=>setAssetUrl(e.target.value)} required placeholder="https://.../video.mp4"/></label>
    <div className="az-form-row"><label>İçerik türü<select value={assetType} onChange={e=>setAssetType(e.target.value)}>{assetTypes.map(x=><option value={x[0]} key={x[0]}>{x[1]}</option>)}</select></label><label>Süre (sn)<input type="number" min="0" max="86400" value={assetDuration} onChange={e=>setAssetDuration(e.target.value)}/></label></div>
    <label>Kullanım hakkı<select value={assetLicense} onChange={e=>setAssetLicense(e.target.value)}><option value="pending">Kontrol bekliyor</option><option value="cleared">Lisansı onaylandı</option><option value="not_required">Lisans gerekmiyor</option><option value="expired">Süresi doldu</option></select></label><p className="az-muted">Worker yalnızca kullanım hakkı uygun içerikleri alır.</p><button className="az-primary" disabled={loading}><Plus size={16}/> Medyayı kaydet</button>
   </form></section><section className="az-panel"><div className="az-panel-head"><div><small>MEDYA KATALOĞU</small><h2>{data?.assets.length||0} içerik</h2></div><Film/></div><div className="az-record-list">{(data?.assets||[]).map(x=><div className="az-record" key={x.id}><div className="az-record-icon"><Film/></div><div className="az-record-info"><b>{x.title}</b><small>{x.artist||"AzMet TV"} · {x.asset_type} · {Math.round(x.duration_seconds/60)} dk · {x.license_status}</small></div><button className={x.is_active?"az-mini active":"az-mini"} onClick={()=>toggle("asset.toggle",x.id,x.is_active)}>{x.is_active?"Aktif":"Pasif"}</button></div>)}{!data?.assets.length&&<Empty>Henüz medya yok.</Empty>}</div></section></div>}
   {tab==="schedule"&&<div className="az-content-grid"><section className="az-panel"><div className="az-panel-head"><div><small>HAFTALIK YAYIN PLANI</small><h2>Yeni yayın kuralı</h2></div><CalendarClock/></div><form className="az-form" onSubmit={e=>action(e,{action:"schedule.create",title:scheduleTitle,slot_type:scheduleType,local_start_time:scheduleTime,days_of_week:scheduleDays,duration_seconds:0,asset_id:scheduleType==="asset"?scheduleAsset:null,program_id:scheduleType==="program"?scheduleProgram:null})}>
    <label>Yayın başlığı<input value={scheduleTitle} onChange={e=>setScheduleTitle(e.target.value)} required/></label><div className="az-form-row"><label>Tür<select value={scheduleType} onChange={e=>setScheduleType(e.target.value)}><option value="asset">Medya içeriği</option><option value="program">Program</option><option value="ad_break">Reklam kuşağı</option><option value="playlist">Oynatma listesi</option><option value="fallback">Yedek yayın</option></select></label><label>Başlangıç (TR)<input type="time" value={scheduleTime} onChange={e=>setScheduleTime(e.target.value)}/></label></div>
    {scheduleType==="asset"&&<label>Medya<select required value={scheduleAsset} onChange={e=>setScheduleAsset(e.target.value)}><option value="">Medya seç</option>{(data?.assets||[]).map(x=><option value={x.id} key={x.id}>{x.title}</option>)}</select></label>}
    {scheduleType==="program"&&<label>Program<select required value={scheduleProgram} onChange={e=>setScheduleProgram(e.target.value)}><option value="">Program seç</option>{(data?.programs||[]).map(x=><option value={x.id} key={x.id}>{x.title}</option>)}</select></label>}
    <div><label>Yayın günleri</label><div className="az-days">{days.map((d,i)=><button type="button" key={d} className={scheduleDays.includes(i)?"selected":""} onClick={()=>setScheduleDays(v=>v.includes(i)?v.filter(n=>n!==i):[...v,i])}>{d}</button>)}</div></div><p className="az-muted">Saat dilimi: Europe/Istanbul. Haftalık tekrar.</p><button className="az-primary" disabled={loading||!scheduleDays.length}><Plus size={16}/> Takvime ekle</button>
   </form></section><section className="az-panel"><div className="az-panel-head"><div><small>OTOMATİK TAKVİM</small><h2>{data?.schedule.length||0} kural</h2></div><CalendarClock/></div><div className="az-record-list">{(data?.schedule||[]).map(x=><div className="az-record" key={x.id}><b className="az-time">{x.local_start_time.slice(0,5)}</b><div className="az-record-info"><b>{x.title}</b><small>{x.slot_type} · {x.days_of_week?.length===7?"Her gün":x.days_of_week?.map(d=>days[d]).join(" · ")}</small></div><button className={x.is_active?"az-mini active":"az-mini"} onClick={()=>toggle("schedule.toggle",x.id,x.is_active)}>{x.is_active?"Aktif":"Pasif"}</button></div>)}{!data?.schedule.length&&<Empty>Henüz yayın kuralı yok.</Empty>}</div></section></div>}
   {tab==="programs"&&<div className="az-content-grid"><section className="az-panel"><div className="az-panel-head"><div><small>PROGRAM OLUŞTUR</small><h2>Yeni program taslağı</h2></div><Clapperboard/></div><form className="az-form" onSubmit={e=>action(e,{action:"program.create",title:programTitle,description:programDescription,slug:programTitle.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),duration_seconds:Number(programDuration)})}><label>Program adı<input value={programTitle} onChange={e=>setProgramTitle(e.target.value)} required/></label><label>Açıklama<textarea rows={4} value={programDescription} onChange={e=>setProgramDescription(e.target.value)}/></label><label>Süre (sn)<input type="number" min="60" max="86400" value={programDuration} onChange={e=>setProgramDuration(e.target.value)}/></label><button className="az-primary"><Plus size={16}/> Taslak oluştur</button></form></section><section className="az-panel"><div className="az-panel-head"><div><small>PROGRAM KÜTÜPHANESİ</small><h2>{data?.programs.length||0} program</h2></div><Sparkles/></div>{(data?.programs||[]).map(x=><div className="az-record" key={x.id}><div className="az-record-icon"><Clapperboard/></div><div className="az-record-info"><b>{x.title}</b><small>{x.slug} · {Math.round(x.duration_seconds/60)} dk · {x.ai_generated?"AI":"Manuel"}</small></div><span className="az-status-pill">{x.status}</span></div>)}<p className="az-muted">AI video üretimi henüz bağlanmadı. Anahtar ve sağlayıcı seçilmeden gerçek video üretilmez.</p></section></div>}
   {tab==="clips"&&<div className="az-clip-library">
    <section className="az-panel az-clip-library__intro"><div className="az-panel-head"><div><small>KALICI VİDEO KÜTÜPHANESİ</small><h2>Cihazından klip yükle</h2></div><UploadCloud/></div>
     <p>Video dosyasını cihazından seç, yalnızca sanatçı adını ve şarkı adını gir. Dosya ile bu iki bilgi kalıcı kütüphaneye kaydedilir. Bu klipler, sen ayrıca etkinleştirene kadar canlı yayın akışını değiştirmez.</p>
     {clipError&&<div className="az-error"><CircleAlert size={16}/>{clipError}</div>}{clipNotice&&<div className="az-notice"><CheckCircle2 size={16}/>{clipNotice}</div>}
     <form className="az-form" onSubmit={saveClip}>
      <div className="az-clip-upload-hint"><b>Yalnızca iki bilgi gir</b><span>Video başlığı dosya adından otomatik alınır. Sanatçı adı ve şarkı adı kayda kalıcı olarak eklenir.</span></div>
      <div className="az-form-row az-clip-metadata-fields">
       <label>Sanatçı adı<input value={clipArtist} onChange={e=>setClipArtist(e.target.value)} maxLength={120} placeholder="MEMET ÇINAR" required/></label>
       <label>Şarkı adı<input value={clipSongTitle} onChange={e=>setClipSongTitle(e.target.value)} maxLength={180} placeholder="Şarkı adı" required/></label>
      </div>
      <div className="az-file-drop">
       <input id="azmet-clip-file" type="file" accept=".mp4,.m4v,.mov,.qt,.webm,.mkv,video/mp4,video/quicktime,video/webm,video/x-matroska" onChange={e=>setClipFile(e.target.files?.[0]||null)} disabled={clipSaving}/>
       <label htmlFor="azmet-clip-file"><span className="az-file-drop__icon"><FileVideo size={25}/></span><b>{clipFile?clipFile.name:"Cihazından video dosyası seç"}</b><small>{clipFile?fmtBytes(clipFile.size)+" · "+(clipFile.type||"Video dosyası"):"MP4 · MOV · WebM · MKV · En fazla 10 GB"}</small><strong><HardDrive size={15}/> DOSYA SEÇ</strong></label>
      </div>
      <div className="az-clip-upload-hint"><b>Otomatik tanıma</b><span>Video ve ses incelenir. Bilgiler belirsizse uydurulmaz; güven puanı düşük alanları sonradan kontrol edebilirsin.</span></div>
      {clipSaving&&<div className="az-upload-progress"><div><b>{clipStage||"Yükleniyor…"}</b><span>{clipProgress}%</span></div><span className="az-upload-progress__track"><i style={{width:clipProgress+"%"}}/></span></div>}
      <button className="az-primary" disabled={clipSaving||!clipFile}><UploadCloud size={16}/>{clipSaving?"DOSYA KAYDEDİLİYOR…":"KLİBİ KALICI KAYDET"}</button>
     </form>
    </section>
    <section className="az-panel"><div className="az-panel-head"><div><small>VERİTABANI + VİDEO DEPOSU</small><h2>{clipItems.length} kalıcı kayıt</h2></div><button onClick={()=>void loadClipLibrary()} disabled={clipLoading}><RefreshCw size={15}/>{clipLoading?"Yükleniyor":"Yenile"}</button></div>
     <div className="az-record-list">{clipItems.map(item=>{
      const uploaded=item.upload_status==="uploaded"||(!item.upload_status&&!!item.source_url);
      const status=item.upload_status==="uploading"?"YÜKLENİYOR":item.upload_status==="upload_failed"?"YÜKLEME HATASI":uploaded?"DOSYA KAYDEDİLDİ":"KAYIT BEKLİYOR";
      const hls=item.hls_status==="ready"?"HLS HAZIR":item.hls_status==="processing"?"HLS İŞLENİYOR":item.hls_status==="failed"?"HLS HATASI":"AKTİVASYON BEKLİYOR";
      return <article className="az-record az-clip-library__item" key={item.id}>
       <div className="az-record-icon"><FileVideo/></div>
       <div className="az-clip-library__content">
        <div className="az-clip-library__topline">
         <div className="az-record-info">
          <b>{item.artist&&item.song_title?item.artist+" — "+item.song_title:item.title}</b>
          <small>{item.title} · {item.file_name||"Video dosyası"} · {fmtBytes(item.file_size_bytes||0)} · {fmtDate(item.uploaded_at||item.created_at)}</small>
          <span className="az-clip-state"><i className={uploaded?"is-done":item.upload_status==="upload_failed"?"is-error":""}/>{status} · {item.metadata_source==="manual"?"SANATÇI / ŞARKI BİLGİSİ KAYITLI":item.analysis_status==="complete"?"AI ANALİZİ TAMAM · %"+Math.round((Number(item.analysis_confidence)||0)*100)+" GÜVEN":item.analysis_status==="analyzing"?"AI ANALİZ EDİYOR":item.analysis_status==="failed"?"AI ANALİZ HATASI":"BİLGİ BEKLİYOR"} · {hls} · YAYIN DIŞI</span>
          {item.analysis_error&&item.metadata_source!=="manual"&&<small className="az-clip-error">{item.analysis_error}</small>}
         </div>
         <div className="az-clip-library__actions">
          <button type="button" className="az-clip-icon-action" title="Sanatçı ve şarkı bilgisini düzenle" aria-label="Düzenle" onClick={()=>startEditClip(item)} disabled={clipActionBusyId===item.id}><Pencil size={16}/></button>
          <button type="button" className="az-clip-icon-action danger" title="Klibi ve dosyasını sil" aria-label="Sil" onClick={()=>void deleteClip(item)} disabled={clipActionBusyId===item.id}>{clipActionBusyId===item.id?<RefreshCw size={15} className="az-clip-spin"/>:<Trash2 size={16}/>}</button>
         </div>
        </div>
        {editingClipId===item.id&&<div className="az-clip-edit-panel">
         <div className="az-clip-edit-title"><b>Klip bilgilerini düzenle</b><button type="button" onClick={()=>setEditingClipId("")} aria-label="Düzenlemeyi kapat"><X size={15}/></button></div>
         <div className="az-form-row">
          <label>Sanatçı adı<input value={editingClipArtist} onChange={e=>setEditingClipArtist(e.target.value)} maxLength={120} placeholder="Sanatçı adı"/></label>
          <label>Şarkı adı<input value={editingClipSongTitle} onChange={e=>setEditingClipSongTitle(e.target.value)} maxLength={180} placeholder="Şarkı adı"/></label>
         </div>
         <div className="az-clip-edit-actions">
          <button type="button" className="az-clip-cancel" onClick={()=>setEditingClipId("")} disabled={clipActionBusyId===item.id}>Vazgeç</button>
          <button type="button" className="az-clip-save" onClick={()=>void saveClipMetadata(item.id)} disabled={clipActionBusyId===item.id}><Save size={15}/>{clipActionBusyId===item.id?"Kaydediliyor…":"Kalıcı kaydet"}</button>
         </div>
        </div>}
       </div>
      </article>;
     })}{!clipLoading&&clipItems.length===0&&<Empty>Henüz video eklenmedi. İlk klibini cihazından seçerek kaydedebilirsin.</Empty>}{clipLoading&&<Empty>Video kütüphanesi yükleniyor…</Empty>}</div>
     <p className="az-muted">Her klibin sanatçı ve şarkı bilgisi veritabanında kalıcıdır. Kalem simgesiyle yalnızca bu iki alanı düzenleyebilir, çöp kutusuyla seçtiğin video dosyasını ve kaydını silebilirsin. Yüklenen klipler sen ayrıca etkinleştirmeden mevcut canlı yayın akışına eklenmez.</p>
    </section>
   </div>}
   {tab==="archive"&&<section className="az-panel"><div className="az-panel-head"><div><small>GÜNLÜK VE SAATLİK YAYIN KAYITLARI</small><h2>Arşiv yönetimi</h2></div><Archive/></div><div className="az-archive-table"><div className="az-table-head"><span>Yayın</span><span>Tarih</span><span>Durum</span><span>Boyut</span><span>Dosya</span></div>{(data?.recordings||[]).map(x=><div className="az-table-row" key={x.id}><b>{x.title}<small>{x.recording_type}</small></b><span>{fmtDate(x.started_at)}</span><span>{x.status}</span><span>{fmtBytes(x.byte_size)}</span><span>{x.storage_url?<a href={x.storage_url} target="_blank" rel="noreferrer">İzle / indir</a>:"Dosya yok"}</span></div>)}</div><h3 className="az-subhead">Saatlik kesitler · {data?.segments.length||0}</h3>{(data?.segments||[]).slice(0,30).map(x=><div className="az-record" key={x.id}><div className="az-record-info"><b>{x.title}</b><small>{fmtDate(x.started_at)} · {fmtBytes(x.byte_size)}</small></div>{x.storage_url?<a className="az-mini active" href={x.storage_url} target="_blank" rel="noreferrer">Aç</a>:<span>{x.status}</span>}</div>)}</section>}
   <footer className="az-admin-footer"><span>AZMET TV® · BROADCAST OPERATIONS</span><span>Türkiye saati · {new Date().toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"})}</span></footer>
  </section>
 </main>;
}

function Metric({icon,label,value,detail,good}:{icon:React.ReactNode;label:string;value:string;detail:string;good:boolean}){return <article className="az-metric"><div className="az-metric-icon">{icon}</div><small>{label}</small><b className={good?"good":""}>{value}</b><span>{detail}</span></article>}
function Status({label,value,ok}:{label:string;value:string;ok:boolean}){return <div className="az-status-line"><span>{label}</span><b className={ok?"good":""}><i className={ok?"online":""}/>{value}</b></div>}
function Stat({label,value}:{label:string;value:number|string}){return <div className="az-summary-row"><span>{label}</span><b>{value}</b></div>}
function Empty({children}:{children:React.ReactNode}){return <div className="az-empty">{children}</div>}
function SettingsIcon(){return <ShieldCheck size={19}/>}
