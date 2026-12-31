"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Activity, ArrowUpRight, Check, Film, ImagePlus, LoaderCircle, MessageCircle, Plus, Send, Sparkles, WandSparkles, X } from "lucide-react";

type Mode = "chat" | "image" | "video" | "animate";
type Attachment = { mimeType: string; data: string; name: string; preview: string };
type Message = { id: string; role: "user" | "assistant"; text: string; mediaUrl?: string; mediaType?: "image" | "video"; time: string };

const modes: Array<{id:Mode;title:string;detail:string;icon:typeof Sparkles}> = [
  {id:"chat",title:"Sohbet",detail:"Sor, araştır, üret",icon:MessageCircle},
  {id:"image",title:"Görsel üret",detail:"Yeni görsel tasarla",icon:ImagePlus},
  {id:"video",title:"Video üret",detail:"Sinematik klip oluştur",icon:Film},
  {id:"animate",title:"Fotoğrafı canlandır",detail:"Bir kareye hareket ver",icon:WandSparkles}
];

function readImage(file: File): Promise<string> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>{const value=String(reader.result||"");resolve(value.split(",")[1]||"");};
    reader.onerror=()=>reject(new Error("Görsel okunamadı."));
    reader.readAsDataURL(file);
  });
}

export default function AzMetAI() {
  const [mode,setMode]=useState<Mode>("chat");
  const [messages,setMessages]=useState<Message[]>([]);
  const [prompt,setPrompt]=useState("");
  const [attachment,setAttachment]=useState<Attachment|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [drawer,setDrawer]=useState(false);
  const scrollRef=useRef<HTMLDivElement|null>(null);
  const fileRef=useRef<HTMLInputElement|null>(null);

  useEffect(()=>{
    try{
      const raw=localStorage.getItem("azmet-ai-session-v1");
      if(raw){
        const saved=JSON.parse(raw);
        if(Array.isArray(saved)){
          const cleaned=saved.filter((item:any)=>!(item?.role==="assistant"&&typeof item?.text==="string"&&/İsteği tamamlayamadım\\. Hata ayrıntısını kontrol edip tekrar deneyebilirsin\\./i.test(item.text)));
          setMessages(cleaned.slice(-40));
          if(cleaned.length!==saved.length)localStorage.setItem("azmet-ai-session-v1",JSON.stringify(cleaned.slice(-40)));
        }
      }
    }catch{}
  },[]);
  useEffect(()=>{
    try{localStorage.setItem("azmet-ai-session-v1",JSON.stringify(messages.slice(-40)));}
    catch{}
  },[messages]);
  useEffect(()=>{scrollRef.current?.scrollTo({top:scrollRef.current.scrollHeight,behavior:"smooth"});},[messages,loading]);

  async function chooseFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];if(!file)return;
    setError("");setNotice("");
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("Referans görsel PNG, JPG veya WebP olmalı.");return;}
    if(file.size>8*1024*1024){setError("Görsel en fazla 8 MB olabilir.");return;}
    try{
      const data=await readImage(file);
      setAttachment({mimeType:file.type,data,name:file.name,preview:URL.createObjectURL(file)});
    }catch(e){setError(e instanceof Error?e.message:"Görsel eklenemedi.");}
    event.target.value="";
  }

  async function submit(event?:FormEvent<HTMLFormElement>){
    event?.preventDefault();
    if(loading)return;
    const query=prompt.trim();
    if(!query){setError("AzMet AI'ye ne yapmasını istediğini yaz.");return;}
    if(mode==="animate"&&!attachment){setError("Fotoğrafı canlandırmak için önce bir görsel ekle.");return;}
    setLoading(true);setError("");setNotice("");
    const userMessage:Message={id:crypto.randomUUID(),role:"user",text:query,time:new Date().toISOString()};
    setMessages(prev=>[...prev,userMessage]);
    setPrompt("");
    try{
      const history=mode==="chat"?messages.filter(m=>m.role==="user"||m.role==="assistant").slice(-12).map(m=>({role:m.role==="assistant"?"model":"user",text:m.text})):undefined;
      const response=await fetch("/api/azmet-ai",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          mode,prompt:query,history,
          image:attachment?{mimeType:attachment.mimeType,data:attachment.data,name:attachment.name}:undefined
        })
      });
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||"AzMet AI isteği tamamlanamadı.");
      const assistantMessage:Message={
        id:crypto.randomUUID(),role:"assistant",
        text:body.text|| (body.mediaType==="video"?"Videon hazır.":body.mediaType==="image"?"Görselin hazır.":"İşlem tamamlandı."),
        mediaUrl:body.mediaUrl,mediaType:body.mediaType,time:new Date().toISOString()
      };
      setMessages(prev=>[...prev,assistantMessage]);
      if(body.mediaUrl)setNotice("Üretim tamamlandı ve kişisel AzMet AI arşivine kaydedildi.");
      else if(body.fallbackUsed)setNotice("Ana model yoğundu; AzMet AI otomatik olarak yedek sohbet modeline geçti.");
      setAttachment(null);
    }catch(e){
      setError(e instanceof Error?e.message.slice(0,420):"AzMet AI bağlantısı şu anda yanıt vermiyor.");
    }finally{setLoading(false);}
  }

  const activeMode=modes.find(m=>m.id===mode)!;
  return <div className="azmet-ai-page">
    <aside className={drawer?"azmet-ai-sidebar is-open":"azmet-ai-sidebar"}>
      <div className="azmet-ai-sidebar-head">
        <img src="/azmet-ai-logo-v2.webp" alt="AzMet AI" width={360} height={270} loading="eager" decoding="async"/>
        <button className="azmet-ai-icon-button azmet-ai-mobile-close" onClick={()=>setDrawer(false)} aria-label="Menüyü kapat"><X size={18}/></button>
      </div>
      <button className="azmet-ai-new" onClick={()=>{setMessages([]);setPrompt("");setAttachment(null);setError("");setDrawer(false);}}>
        <Plus size={17}/> Yeni sohbet
      </button>
      <small className="azmet-ai-label">YARATICI ARAÇLAR</small>
      <div className="azmet-ai-mode-list">
        {modes.map(item=><button key={item.id} className={mode===item.id?"selected":""} onClick={()=>{setMode(item.id);setDrawer(false);setError("");}}>
          <item.icon size={18}/><span><b>{item.title}</b><small>{item.detail}</small></span>
        </button>)}
      </div>
      <div className="azmet-ai-sidebar-bottom">
        <span><i/> AZMET AI HAZIR</span>
        <small>Yaratıcılığın yeni frekansı.</small>
      </div>
    </aside>

    <section className="azmet-ai-workspace">
      <header className="azmet-ai-topbar">
        <button className="azmet-ai-icon-button azmet-ai-menu-button" onClick={()=>setDrawer(true)} aria-label="Menü"><Activity size={18}/></button>
        <div><span>AZMET AI STUDIO</span><b>{activeMode.title}</b></div>
        <div className="azmet-ai-status"><i/> HAZIR</div>
      </header>

      {messages.length===0 ? <section className="azmet-ai-welcome">
        <div className="azmet-ai-logo-stage"><img src="/azmet-ai-logo-v2.webp" alt="AzMet AI" width={360} height={270} loading="eager" decoding="async"/></div>
        <span className="azmet-ai-kicker"><i/> YOUR CREATIVE INTELLIGENCE</span>
        <h1>Hayal et.<br/><em>AzMet'e bırak.</em></h1>
        <p>Fikirlerini konuşmaya, görsele ve hareketli sahnelere dönüştüren yaratıcı çalışma alanın.</p>
        <div className="azmet-ai-quick-grid">
          {modes.map(item=><button key={item.id} className={mode===item.id?"active":""} onClick={()=>setMode(item.id)}>
            <item.icon size={22}/><b>{item.title}</b><small>{item.detail}</small><ArrowUpRight size={15}/>
          </button>)}
        </div>
      </section> : <section className="azmet-ai-chat" ref={scrollRef}>
        {messages.map(message=><article key={message.id} className={message.role==="user"?"azmet-ai-message user":"azmet-ai-message assistant"}>
          <div className="azmet-ai-avatar">{message.role==="assistant"?<Sparkles size={16}/>:<span>Sen</span>}</div>
          <div className="azmet-ai-message-body">
            <small>{message.role==="assistant"?"AZMET AI":"SEN"} · {new Date(message.time).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})}</small>
            <p>{message.text}</p>
            {message.mediaUrl&&<div className="azmet-ai-result-media">
              {message.mediaType==="video"?<video src={message.mediaUrl} controls playsInline preload="metadata"/>:<img src={message.mediaUrl} alt="AzMet AI tarafından oluşturulan görsel"/>}
              <a href={message.mediaUrl} target="_blank" rel="noreferrer">Tam boy aç <ArrowUpRight size={14}/></a>
            </div>}
          </div>
        </article>)}
        {loading&&<div className="azmet-ai-thinking"><span><i/><i/><i/></span><b>{mode==="chat"?"Düşünüyorum…":mode==="image"?"Görsel hazırlanıyor…":mode==="animate"?"Fotoğrafına hareket veriyorum…":"Video sahnen hazırlanıyor…"}</b></div>}
      </section>}

      <section className="azmet-ai-composer-wrap">
        {error&&<div className="azmet-ai-alert">{error}{error.includes("ücretsiz kotaya açık")&&<> <a href="https://aistudio.google.com/billing" target="_blank" rel="noreferrer">AI Studio faturalandırma ayarlarını aç <ArrowUpRight size={13}/></a></>}</div>}
        {notice&&<div className="azmet-ai-notice"><Check size={15}/>{notice}</div>}
        <div className="azmet-ai-active-tools">
          {modes.map(item=><button key={item.id} className={mode===item.id?"active":""} onClick={()=>setMode(item.id)}><item.icon size={15}/>{item.title}</button>)}
        </div>
        <form className="azmet-ai-composer" onSubmit={submit}>
          {attachment&&<div className="azmet-ai-attachment"><img src={attachment.preview} alt="Referans"/><span>{attachment.name}</span><button type="button" onClick={()=>{URL.revokeObjectURL(attachment.preview);setAttachment(null);}} aria-label="Görseli kaldır"><X size={14}/></button></div>}
          <textarea value={prompt} onChange={e=>setPrompt(e.target.value)} rows={3} placeholder={mode==="chat"?"AzMet AI'ye bir şey sor…":mode==="image"?"Nasıl bir görsel oluşturalım?":mode==="animate"?"Fotoğraf nasıl hareket etsin?":"Nasıl bir video sahnesi hayal ediyorsun?"} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void submit();}}}/>
          <div className="azmet-ai-composer-foot">
            <div>
              <button type="button" className="azmet-ai-attach-button" onClick={()=>fileRef.current?.click()}><ImagePlus size={16}/> Referans görsel</button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={chooseFile}/>
              <small>Enter gönderir · Shift + Enter yeni satır</small>
            </div>
            <button className="azmet-ai-send" type="submit" disabled={loading||!prompt.trim()}>{loading?<LoaderCircle className="spin" size={19}/>:<Send size={18}/>}<span>{loading?"Hazırlanıyor":"Gönder"}</span></button>
          </div>
        </form>
        <p className="azmet-ai-disclaimer">AzMet AI içerikleri yapay zekâ tarafından üretilir. Önemli bilgi ve yayın metaverilerini kullanmadan önce kontrol et.</p>
      </section>
    </section>
  </div>;
}
