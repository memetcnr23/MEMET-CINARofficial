import { spawn } from "node:child_process";
import { mkdir, openAsBlob, readdir, stat, unlink, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { put } from "@vercel/blob";

const APP=(process.env.APP_BASE_URL||"").replace(/\/+$/,"");
const TOKEN=process.env.AZMET_BROADCAST_WORKER_TOKEN||"";
const WORKER_ID=process.env.AZMET_WORKER_ID||"azmet-tv-primary";
const RTMP=process.env.AZMET_RTMP_PUBLISH_URL||"rtmp://127.0.0.1:1935/azmet-live";
const RECORD_INPUT=process.env.AZMET_RECORD_INPUT_URL||"http://127.0.0.1:8888/azmet-live/index.m3u8";
const RECORD_DIR=process.env.AZMET_RECORD_DIR||"/data";
const LOGO=process.env.AZMET_LOGO_PATH||"";
const FONT="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
const LOWER_THIRD=join(RECORD_DIR,"lower-third.txt");
if(!APP||!TOKEN){console.error("APP_BASE_URL ve AZMET_BROADCAST_WORKER_TOKEN zorunludur.");process.exit(1);}
await mkdir(RECORD_DIR,{recursive:true});
let stopping=false,currentPlayout=null,dailyRecorder=null,hourlyRecorder=null,lastQueueRefresh=0,cachedState=null,lastError="";

function log(message){console.log(new Date().toISOString()+" "+message);}
function istanbulParts(date=new Date()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
 const get=type=>parts.find(x=>x.type===type)?.value||"00";
 return {date:get("year")+"-"+get("month")+"-"+get("day"),hour:get("hour"),minute:get("minute"),time:get("hour")+":"+get("minute"),weekday:new Intl.DateTimeFormat("en-US",{timeZone:"Europe/Istanbul",weekday:"short"}).format(date)};
}
function dayIndex(day){return ({Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6})[day]??-1;}
async function api(path,options={}){
 const response=await fetch(APP+path,{...options,headers:{Authorization:"Bearer "+TOKEN,"Content-Type":"application/json",...(options.headers||{})},signal:AbortSignal.timeout(20000),cache:"no-store"});
 const raw=await response.text();let body={};try{body=raw?JSON.parse(raw):{};}catch{body={error:raw};}
 if(!response.ok)throw new Error(body.error||("API HTTP "+response.status));return body;
}
async function refreshState(force=false){
 if(!force&&cachedState&&Date.now()-lastQueueRefresh<30000)return cachedState;
 cachedState=await api("/api/broadcast/worker/state");lastQueueRefresh=Date.now();return cachedState;
}
function activeSchedule(state){
 const p=istanbulParts(),day=dayIndex(p.weekday);
 const matches=(state.schedule||[]).filter(slot=>{
  const start=String(slot.local_start_time||"").slice(0,5),days=Array.isArray(slot.days_of_week)?slot.days_of_week:[0,1,2,3,4,5,6];
  const validDate=(!slot.starts_on||p.date>=slot.starts_on)&&(!slot.ends_on||p.date<=slot.ends_on);
  if(!slot.is_active||!days.includes(day)||!validDate||start>p.time)return false;
  if(Number(slot.duration_seconds)>0){
   const [h,m]=start.split(":").map(Number),now=Number(p.hour)*3600+Number(p.minute)*60,begin=h*3600+m*60;
   if(now-begin>Number(slot.duration_seconds))return false;
  }
  return true;
 });
 matches.sort((a,b)=>String(b.local_start_time).localeCompare(String(a.local_start_time))||(a.priority||100)-(b.priority||100));
 return matches[0]||null;
}
function dailyShuffle(items,dateKey){
 const text=String(dateKey||new Date().toISOString().slice(0,10));
 let seed=2166136261;
 for(let i=0;i<text.length;i++){seed^=text.charCodeAt(i);seed=Math.imul(seed,16777619);}
 const result=[...items];
 for(let i=result.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=seed%(i+1);[result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}
function scheduledAssets(state){
 // This station now plays only its uploaded AzMet TV clip library.
 // No external catalog, YouTube ID, or old broadcast asset can enter this queue.
 return dailyShuffle((state.clips||[])
  // The database RPC already returns only active, uploaded and HTTPS-verified rows.
  .filter(c=>typeof c.storage_url==="string"&&c.storage_url.startsWith("https://")&&
    typeof c.artist==="string"&&typeof c.song_title==="string")
  .map(c=>({
   id:c.id,
   title:String(c.song_title||c.title||"Müzik klibi"),
   artist:String(c.artist||""),
   song_title:String(c.song_title||""),
   playback_url:c.storage_url,
   duration_seconds:Number(c.duration_seconds)||0,
   license_status:"cleared",
   asset_type:"music_video",
   source:"internal_clip_library"
  })),new Date().toISOString().slice(0,10));
}
async function probeClipDuration(url){
 return new Promise(resolve=>{
  let output="",settled=false;
  const finish=value=>{
   if(settled)return;settled=true;clearTimeout(timer);
   resolve(Number.isFinite(value)&&value>=60&&value<=7200?Math.round(value):0);
  };
  const child=spawn("ffprobe",[
   "-v","error","-rw_timeout","15000000",
   "-show_entries","format=duration",
   "-of","default=noprint_wrappers=1:nokey=1",url
  ],{stdio:["ignore","pipe","ignore"]});
  const timer=setTimeout(()=>{try{child.kill("SIGKILL");}catch{}finish(0);},25000);
  child.stdout.on("data",chunk=>{if(output.length<128)output+=String(chunk);});
  child.once("error",()=>finish(0));
  child.once("close",code=>finish(code===0?Number(output.trim()):0));
 });
}
async function fillMissingClipDurations(state){
 const clips=Array.isArray(state.clips)?state.clips:[];
 const pending=clips.filter(clip=>
  (!Number(clip.duration_seconds)||Number(clip.duration_seconds)<=0)&&
  typeof clip.storage_url==="string"&&clip.storage_url.startsWith("https://")
 );
 const updates=await Promise.all(pending.map(async clip=>{
  const duration=await probeClipDuration(clip.storage_url);
  if(duration<60)return null;
  clip.duration_seconds=duration;
  try{
   await api("/api/clips/duration",{method:"POST",body:JSON.stringify({id:clip.id,duration_seconds:duration})});
  }catch(error){
   log("Klip süresi veritabanına yazılamadı: "+String(error).slice(0,160));
  }
  return {title:clip.song_title||clip.title,duration};
 }));
 for(const item of updates.filter(Boolean))log("Klip süresi algılandı: "+item.title+" · "+item.duration+" sn");
}
function getDailyPlaybackPosition(queue,date=new Date()){
 const durations=queue.map(asset=>Math.max(60,Number(asset.duration_seconds)||240));
 const total=durations.reduce((sum,value)=>sum+value,0);
 const sinceUtcMidnight=(date.getUTCHours()*3600)+(date.getUTCMinutes()*60)+date.getUTCSeconds();
 let position=total>0?sinceUtcMidnight%total:0;
 let index=0;
 while(index<durations.length-1&&position>=durations[index]){
  position-=durations[index];index++;
 }
 return {index,offsetSeconds:position};
}
async function updateLowerThird(asset){
 const title=String(asset.title||"Müzik yayını").replace(/[\r\n\t]/g," ").slice(0,140);
 const rawArtist=String(asset.artist||"").replace(/[\r\n\t]/g," ").trim();
 const placeholder=/^(sanatçı bilgisi yok|artist unknown|unknown|bilinmiyor|n\/a|azmet tv(?:®)?|azmet tv on air|-)$/i.test(rawArtist);
 const parts=title.split(/\s+[–—-]\s+/).map(x=>x.trim()).filter(Boolean);
 const artist=!placeholder&&rawArtist?rawArtist:(parts.length>1?parts[0]:"SANATÇI BİLGİSİ GİRİLMEDİ");
 const song=parts.length>1?parts.slice(1).join(" — "):title;
 await writeFile(LOWER_THIRD,artist+"  |  "+song,"utf8");
}
function playoutArgs(asset,offsetSeconds=0){
 const filters=[
  "scale=1920:1080:force_original_aspect_ratio=decrease",
  "pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black",
  "drawbox=x=0:y=ih-132:w=iw:h=132:color=0x080a10@0.78:t=fill",
  "drawbox=x=0:y=ih-132:w=10:h=132:color=0xef3154@1:t=fill",
  "drawtext=fontfile="+FONT+":text='AZMET TV':fontcolor=white:fontsize=29:x=70:y=38:box=1:boxcolor=black@0.35:boxborderw=10",
  "drawtext=fontfile="+FONT+":textfile="+LOWER_THIRD+":reload=1:fontcolor=white:fontsize=31:x=70:y=h-88"
 ];
 const args=["-hide_banner","-loglevel","warning","-re","-rw_timeout","15000000"];
 if(offsetSeconds>1)args.push("-ss",String(offsetSeconds));
 args.push("-i",asset.playback_url);
 if(LOGO){
  args.push("-loop","1","-i",LOGO);
  args.push("-filter_complex","[0:v]"+filters.slice(0,4).join(",")+"[base];[1:v]scale=150:-1[brand];[base][brand]overlay=main_w-overlay_w-60:40:shortest=1,"+filters.slice(4).join(",")+"[v]");
  args.push("-map","[v]","-map","0:a?");
 }else{
  args.push("-vf",filters.join(","),"-map","0:v:0","-map","0:a?");
 }
 args.push("-r","25","-c:v","libx264","-preset","veryfast","-tune","zerolatency","-pix_fmt","yuv420p","-b:v","3500k","-maxrate","4000k","-bufsize","7000k","-g","50","-c:a","aac","-b:a","128k","-ar","48000","-f","flv",RTMP);
 return args;
}
function spawnTracked(label,args,file){
 const child=spawn("ffmpeg",args,{stdio:["ignore","ignore","pipe"]});
 child.stderr.on("data",chunk=>{const line=String(chunk).trim();if(line)log(label+": "+line.slice(-350));});
 child.once("error",error=>{lastError=label+": "+error.message;log(lastError);});
 child.once("close",(code,signal)=>log(label+" kapandı; code="+code+" signal="+signal+(file?" file="+file:"")));
 return child;
}
async function playoutLoop(){
 while(!stopping){
  try{
   const state=await refreshState(true);
   await fillMissingClipDurations(state);
   const queue=scheduledAssets(state);
   if(!queue.length){lastError="AzMet TV iç klip kütüphanesinde oynatılabilir video bulunmuyor.";log(lastError);await new Promise(r=>setTimeout(r,15000));continue;}
   const aligned=getDailyPlaybackPosition(queue);
   const ordered=queue.slice(aligned.index).concat(queue.slice(0,aligned.index));
   for(let index=0;index<ordered.length;index++){
    const asset=ordered[index];
    if(stopping)break;if(!asset.playback_url||!asset.playback_url.startsWith("https://"))continue;
    const offset=index===0?aligned.offsetSeconds:0;
    await updateLowerThird(asset);log("Yayına alınıyor: "+asset.artist+" — "+asset.title+(offset>1?" · başlama "+Math.floor(offset)+" sn":""));
    await new Promise(resolve=>{
     const child=spawnTracked("playout",playoutArgs(asset,offset));currentPlayout=child;
     child.once("close",()=>{if(currentPlayout===child)currentPlayout=null;resolve();});
    });
   }
  }catch(error){lastError=error instanceof Error?error.message:String(error);log("Playout hatası: "+lastError);await heartbeat("error","error",lastError).catch(()=>{});await new Promise(r=>setTimeout(r,5000));}
 }
}
function recorderArgs(file){
 return ["-hide_banner","-loglevel","warning","-rw_timeout","15000000","-i",RECORD_INPUT,"-map","0:v:0","-map","0:a:0?","-c","copy","-movflags","+frag_keyframe+empty_moov+default_base_moof","-y",file];
}
function stopProcess(child){
 return new Promise(resolve=>{
  if(!child||child.exitCode!==null||child.killed)return resolve();
  const timeout=setTimeout(()=>{try{child.kill("SIGKILL");}catch{}},25000);
  child.once("close",()=>{clearTimeout(timeout);resolve();});child.kill("SIGINT");
 });
}
async function updateRecordingRow(recording,type,status,endTime,errorMessage=""){
 const ended=endTime?.toISOString()||"";
 const seconds=endTime?Math.max(0,Math.floor((endTime.getTime()-recording.startedAt.getTime())/1000)):0;
 return api("/api/broadcast/worker/recordings",{method:"POST",body:JSON.stringify({
  type,status,title:recording.title,recording_date:recording.date,
  started_at:recording.startedAt.toISOString(),ended_at:ended||null,
  recording_id:recording.recordingId||undefined,
  recording_id_parent:recording.parentRecordingId||undefined,
  recording_key:recording.recordingKey,
  byte_size:0,duration_seconds:seconds,error_message:errorMessage
 })});
}
async function markRecordingFailed(recording,type,message){
 try{await updateRecordingRow(recording,type,"failed",new Date(),message);}
 catch(error){log("Kayıt hata durumu veritabanına yazılamadı: "+(error instanceof Error?error.message:String(error)));}
}
async function uploadRecording(recording,type,endTime){
 if(!recording?.file)return;
 try{
  await stopProcess(recording.child);
  const info=await stat(recording.file).catch(()=>null);
  if(!info||info.size<1048576){
   const reason="Kayıt dosyası boş veya eksik.";
   log(reason+" "+recording.file);
   await markRecordingFailed(recording,type,reason);
   return;
  }
  if(!process.env.BLOB_READ_WRITE_TOKEN){
   const reason="BLOB_READ_WRITE_TOKEN eksik; kayıt dosyası yerel diskte korundu.";
   log(reason+" "+recording.file);
   await markRecordingFailed(recording,type,reason);
   return;
  }
  const objectPath="azmet-tv/archive/"+recording.date.replace(/-/g,"/")+"/"+basename(recording.file);
  const blob=await put(objectPath,await openAsBlob(recording.file),{access:"public",addRandomSuffix:false,allowOverwrite:true,contentType:"video/mp4",multipart:true});
  const ended=endTime.toISOString(),seconds=Math.max(0,Math.floor((endTime.getTime()-recording.startedAt.getTime())/1000));
  await api("/api/broadcast/worker/recordings",{method:"POST",body:JSON.stringify({
   type,status:"completed",title:recording.title,recording_date:recording.date,
   started_at:recording.startedAt.toISOString(),ended_at:ended,storage_url:blob.url,
   object_path:objectPath,byte_size:info.size,duration_seconds:seconds,
   recording_id:recording.recordingId||undefined,
   recording_id_parent:recording.parentRecordingId||undefined,
   recording_key:recording.recordingKey
  })});
  await unlink(recording.file).catch(()=>{});
  log("Arşiv yüklendi: "+objectPath+" ("+Math.round(info.size/1048576)+" MB)");
 }catch(error){
  lastError="Kayıt arşivleme hatası: "+(error instanceof Error?error.message:String(error));
  log(lastError+". Dosya diskte korundu: "+recording.file);
  await markRecordingFailed(recording,type,lastError);
 }
}
async function startDaily(date){
 const startedAt=new Date();
 const file=join(RECORD_DIR,"azmet-daily-"+date+".mp4");
 const recordingKey="azmet-daily-"+date;
 const entry={file,date,title:date+" — 24 Saatlik Yayın",startedAt,recordingKey,child:null,recordingId:null};
 try{
  const saved=await api("/api/broadcast/worker/recordings",{method:"POST",body:JSON.stringify({
   type:"daily",status:"recording",title:entry.title,recording_date:date,
   started_at:startedAt.toISOString(),recording_key:recordingKey,byte_size:0,duration_seconds:0
  })});
  entry.recordingId=saved.recording?.id||null;
 }catch(error){log("Günlük kayıt başlangıcı arşive yazılamadı: "+(error instanceof Error?error.message:String(error)));}
 entry.child=spawnTracked("daily-recorder",recorderArgs(file),file);
 dailyRecorder=entry;
 log("Günlük kayıt başlatıldı: "+file);
}
async function startHourly(date,hour){
 const startedAt=new Date();
 const file=join(RECORD_DIR,"azmet-hourly-"+date+"-"+hour+".mp4");
 const recordingKey="azmet-hourly-"+date+"-"+hour;
 const entry={file,date,hour,title:date+" — "+hour+":00–"+hour+":59",startedAt,recordingKey,child:null,recordingId:null,parentRecordingId:dailyRecorder?.recordingId||null};
 try{
  const saved=await api("/api/broadcast/worker/recordings",{method:"POST",body:JSON.stringify({
   type:"hourly",status:"recording",title:entry.title,recording_date:date,
   started_at:startedAt.toISOString(),recording_key:recordingKey,
   recording_id_parent:entry.parentRecordingId||undefined,byte_size:0,duration_seconds:0
  })});
  entry.recordingId=saved.recording?.id||null;
 }catch(error){log("Saatlik kesit başlangıcı arşive yazılamadı: "+(error instanceof Error?error.message:String(error)));}
 entry.child=spawnTracked("hourly-recorder",recorderArgs(file),file);
 hourlyRecorder=entry;
 log("Saatlik kayıt başlatıldı: "+file);
}
async function streamReady(){
 try{const r=await fetch(RECORD_INPUT,{signal:AbortSignal.timeout(3000)});return r.ok;}catch{return false;}
}
async function maintainRecorders(){
 const p=istanbulParts();if(!(await streamReady()))return;
 if(!dailyRecorder||dailyRecorder.date!==p.date||dailyRecorder.child.exitCode!==null){
  const old=dailyRecorder;dailyRecorder=null;if(old)await uploadRecording(old,"daily",new Date());await startDaily(p.date);
 }
 if(!hourlyRecorder||hourlyRecorder.date!==p.date||hourlyRecorder.hour!==p.hour||hourlyRecorder.child.exitCode!==null){
  const old=hourlyRecorder;hourlyRecorder=null;if(old)await uploadRecording(old,"hourly",new Date());await startHourly(p.date,p.hour);
 }
}
async function heartbeat(streamStatus,recorderStatus,message=""){
 await api("/api/broadcast/worker/heartbeat",{method:"POST",body:JSON.stringify({worker_id:WORKER_ID,stream_status:streamStatus,recorder_status:recorderStatus,message:message||lastError})});
}
async function retryPendingUploads(){
 if(!process.env.BLOB_READ_WRITE_TOKEN)return;
 const files=await readdir(RECORD_DIR).catch(()=>[]);
 for(const name of files.filter(x=>/^azmet-(daily|hourly)-.*\.mp4$/.test(x))){
  const file=join(RECORD_DIR,name);if([dailyRecorder?.file,hourlyRecorder?.file].includes(file))continue;
  const info=await stat(file).catch(()=>null);if(!info||info.size<1048576)continue;
  const match=/^azmet-(daily|hourly)-(\d{4}-\d{2}-\d{2})(?:-(\d{2}))?\.mp4$/.exec(name);if(!match)continue;
  const type=match[1],startedAt=new Date(info.birthtimeMs||info.mtimeMs);
  const title=type==="daily"?match[2]+" — 24 Saatlik Yayın":match[2]+" — "+match[3]+":00 Saatlik Kayıt";
  const recordingKey=type==="daily"?"azmet-daily-"+match[2]:"azmet-hourly-"+match[2]+"-"+match[3];
  await uploadRecording({file,date:match[2],startedAt,title,recordingKey,child:null},type,new Date(info.mtimeMs));
 }
}
async function main(){
 log("AzMet TV worker başladı: "+WORKER_ID);log("RTMP: "+RTMP);log("Kayıt kaynağı: "+RECORD_INPUT);
 void playoutLoop();
 let lastBeat=0,lastRetry=0;
 while(!stopping){
  const now=Date.now();
  try{
   await refreshState();await maintainRecorders();
   if(now-lastBeat>20000){
    const stream=currentPlayout&&currentPlayout.exitCode===null?"online":"starting";
    const recorder=dailyRecorder&&dailyRecorder.child.exitCode===null?"recording":"offline";
    await heartbeat(stream,recorder);lastBeat=now;
   }
   if(now-lastRetry>300000){await retryPendingUploads();lastRetry=now;}
  }catch(error){lastError=error instanceof Error?error.message:String(error);log("Worker döngüsü hatası: "+lastError);await heartbeat("error","error",lastError).catch(()=>{});}
  await new Promise(r=>setTimeout(r,10000));
 }
}
async function shutdown(signal){
 if(stopping)return;stopping=true;log("Kapanış sinyali: "+signal);
 if(currentPlayout)currentPlayout.kill("SIGINT");
 await Promise.all([dailyRecorder?uploadRecording(dailyRecorder,"daily",new Date()):Promise.resolve(),hourlyRecorder?uploadRecording(hourlyRecorder,"hourly",new Date()):Promise.resolve()]);
 process.exit(0);
}
process.on("SIGTERM",()=>void shutdown("SIGTERM"));process.on("SIGINT",()=>void shutdown("SIGINT"));
main().catch(error=>{console.error("Worker fatal:",error);process.exit(1);});
