import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
function config(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/,"");const key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;return url&&key?{url:url+"/rest/v1",key}:null;}
function text(value:unknown,max=180){return typeof value==="string"?value.trim().slice(0,max):"";}
function safeHttps(value:unknown){if(typeof value!=="string")return"";try{const url=new URL(value);return url.protocol==="https:"?url.toString():"";}catch{return"";}}
export async function POST(request:Request){
 const token=process.env.AZMET_BROADCAST_WORKER_TOKEN;
 if(!token||request.headers.get("authorization")!=="Bearer "+token)return NextResponse.json({error:"Worker kimlik doğrulaması başarısız."},{status:401});
 const cfg=config();if(!cfg)return NextResponse.json({error:"Supabase sunucu anahtarı yapılandırılmamış."},{status:503});
 try{
  const body=await request.json() as Record<string,unknown>;
  const type=text(body.type,20),title=text(body.title),url=safeHttps(body.storage_url),objectPath=text(body.object_path,500);
  const startedAt=text(body.started_at,40),endedAt=text(body.ended_at,40),recordingDate=text(body.recording_date,10);
  const bytes=Number(body.byte_size),duration=Number(body.duration_seconds);
  if(!["daily","hourly","program","ad_break","event"].includes(type)||!title||!url||!objectPath||!/^\\d{4}-\\d{2}-\\d{2}$/.test(recordingDate)||!Number.isFinite(Date.parse(startedAt))||!Number.isFinite(Date.parse(endedAt))||!Number.isFinite(bytes)||bytes<0||!Number.isFinite(duration)||duration<0)return NextResponse.json({error:"Kayıt bilgileri geçersiz."},{status:400});
  const segment=["hourly","program","ad_break","event"].includes(type),table=segment?"azmet_tv_recording_segments":"azmet_tv_recordings";
  const payload=segment?{segment_type:type,title,started_at:new Date(startedAt).toISOString(),ended_at:new Date(endedAt).toISOString(),storage_url:url,byte_size:Math.floor(bytes),duration_seconds:Math.floor(duration),status:"completed",is_public:true,metadata:{object_path:objectPath}}:{recording_type:type,title,recording_date:recordingDate,started_at:new Date(startedAt).toISOString(),ended_at:new Date(endedAt).toISOString(),storage_url:url,object_path:objectPath,byte_size:Math.floor(bytes),duration_seconds:Math.floor(duration),status:"completed",is_public:true,metadata:{}};
  const response=await fetch(cfg.url+"/"+table,{method:"POST",headers:{apikey:cfg.key,Authorization:"Bearer "+cfg.key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(payload),cache:"no-store"});
  if(!response.ok){const detail=await response.text();console.error("AzMet recording metadata insert failed",response.status,detail.slice(0,400));return NextResponse.json({error:"Arşiv kaydı veritabanına yazılamadı."},{status:502});}
  const rows=await response.json();return NextResponse.json({ok:true,recording:Array.isArray(rows)?rows[0]:rows},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Kayıt arşiv isteği işlenemedi."},{status:400});}
}
