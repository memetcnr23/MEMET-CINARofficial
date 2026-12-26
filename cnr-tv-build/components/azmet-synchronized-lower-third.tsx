"use client";

import Image from "next/image";
import { useEffect, useRef, type MutableRefObject } from "react";

export type LowerThirdClip = {
  id: string; title: string; artist: string; category?: string; videoType?: string;
  publishedAt?: string | null; album?: string | null; recordLabel?: string | null; creditLine?: string | null;
};

const OPEN_MS = 3200;
const HOLD_MS = 4500;
const CLOSE_MS = 3200;
const TOTAL_MS = OPEN_MS + HOLD_MS + CLOSE_MS;
type Nodes = MutableRefObject<Record<string, HTMLDivElement | null>>;

function clamp(value: number) { return Math.max(0, Math.min(1, value)); }
function seg(value: number, from: number, to: number) { return clamp((value - from) / (to - from)); }
function lerp(from: number, to: number, amount: number) { return from + (to - from) * amount; }
function outCubic(v: number) { const x = clamp(v); return 1 - Math.pow(1 - x, 3); }
function outQuint(v: number) { const x = clamp(v); return 1 - Math.pow(1 - x, 5); }
function inOutCubic(v: number) { const x = clamp(v); return x < .5 ? 4*x*x*x : 1-Math.pow(-2*x+2,3)/2; }
function inOutQuart(v: number) { const x = clamp(v); return x < .5 ? 8*x*x*x*x : 1-Math.pow(-2*x+2,4)/2; }
function outBack(v: number) { const x = clamp(v), c1 = 1.25, c3 = c1 + 1; return 1 + c3*Math.pow(x-1,3) + c1*Math.pow(x-1,2); }
function style(nodes: Nodes, key: string, values: Partial<CSSStyleDeclaration>) {
  const node = nodes.current[key];
  if (node) Object.assign(node.style, values);
}
function dateText(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", { day:"2-digit", month:"2-digit", year:"numeric", timeZone:"Europe/Istanbul" }).format(date);
}

export default function AzMetSynchronizedLowerThird({ clip, cycleKey }: { clip: LowerThirdClip; cycleKey: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const nodes = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const host = hostRef.current, canvas = canvasRef.current;
    if (!host || !canvas) return;
    let raf = 0, startedAt = 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const resize = () => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const scale = Math.min(r.width / 1280, r.height / 720);
      canvas.style.transform = "translate3d(" + ((r.width-1280*scale)/2) + "px," + ((r.height-720*scale)/2) + "px,0) scale(" + scale + ")";
    };
    const render = (raw: number, time: number) => {
      const p = clamp(raw), holdEnv = inOutCubic(seg(p,.90,1));
      const logoVis = outCubic(seg(p,0,.08)), logoIn = outBack(seg(p,0,.26));
      const twist = inOutCubic(seg(p,.20,.34)), lock = inOutCubic(seg(p,.50,.78));
      const logoY = lerp(-72,0,clamp(logoIn)) + lerp(0,-14,twist) + lerp(0,17,lock);
      const logoX = lerp(18,0,clamp(logoIn));
      const logoScale = lerp(.56,1,logoIn) * lerp(1,.96,twist) * lerp(1,1.04,lock);
      style(nodes,"logo",{opacity:String(logoVis),transform:"translate3d(0,0,"+lerp(-210,0,clamp(logoIn))+"px) rotateX("+logoX+"deg) rotateY("+logoY+"deg) scale("+logoScale+")"});

      const panelOpen = outQuint(seg(p,.34,.66)), panelMask = inOutQuart(seg(p,.33,.63));
      style(nodes,"panelAssembly",{opacity:String(seg(p,.33,.37)),transform:"translateZ("+lerp(-24,0,panelOpen)+"px) scaleX("+panelMask+") rotateY("+lerp(-62,0,panelOpen)+"deg)"});
      const spine = inOutQuart(seg(p,.23,.46));
      style(nodes,"spineWrap",{opacity:String(seg(p,.22,.27)),transform:"scaleX("+spine+")"});
      style(nodes,"spineTip",{opacity:String(spine>.01&&spine<.99?Math.sin(spine*Math.PI):0),transform:"translateX("+(spine*780)+"px)"});
      const split = outQuint(seg(p,.34,.52)), rail = inOutQuart(seg(p,.29,.52));
      style(nodes,"topRail",{opacity:String(seg(p,.29,.33)),transform:"translateY("+lerp(37,0,split)+"px) scaleX("+rail+")"});
      style(nodes,"bottomRail",{opacity:String(seg(p,.29,.33)),transform:"translateY("+lerp(-53,0,split)+"px) scaleX("+rail+")"});
      const spec = seg(p,.54,.74);
      style(nodes,"specular",{opacity:String(spec>0&&spec<1?Math.sin(spec*Math.PI)*.92:0),transform:"translateX("+lerp(-180,860,inOutCubic(spec))+"px) skewX(-20deg)"});
      const deck = outQuint(seg(p,.34,.66));
      style(nodes,"deck",{opacity:String(seg(p,.33,.37)),transform:"rotateY("+lerp(-62,0,deck)+"deg) scaleY("+lerp(.08,1,outQuint(seg(p,.34,.54)))+")"});
      const upper = outQuint(seg(p,.48,.68));
      style(nodes,"upperHinge",{opacity:String(seg(p,.47,.52)),transform:"rotateX("+lerp(89,0,upper)+"deg) scaleX("+lerp(.45,1,upper)+")"});
      const lower = outQuint(seg(p,.52,.72));
      style(nodes,"lowerHinge",{opacity:String(seg(p,.51,.56)),transform:"rotateX("+lerp(-89,0,lower)+"deg) scaleX("+lerp(.42,1,lower)+")"});
      const cap = outBack(seg(p,.60,.76));
      style(nodes,"endCap",{opacity:String(seg(p,.59,.64)),transform:"translateX("+lerp(-32,0,cap)+"px) scaleY("+lerp(.25,1,outCubic(seg(p,.59,.72)))+")"});
      const stamp = outCubic(seg(p,.68,.84));
      style(nodes,"brandStamp",{opacity:String(stamp),transform:"translateX("+lerp(-18,0,stamp)+"px)"});

      const artist = outQuint(seg(p,.58,.78));
      style(nodes,"artist",{opacity:String(seg(p,.57,.62)),transform:"translateX("+lerp(-42,0,artist)+"px)",clipPath:"inset(0% "+lerp(100,0,artist)+"% 0% 0%)"});
      const tag = outQuint(seg(p,.60,.78));
      style(nodes,"tag",{opacity:String(seg(p,.59,.64)),transform:"translateX("+lerp(-28,0,tag)+"px)",clipPath:"inset(0% "+lerp(100,0,tag)+"% 0% 0%)"});
      const divider = inOutQuart(seg(p,.61,.79));
      style(nodes,"divider",{opacity:String(seg(p,.60,.65)),transform:"scaleX("+divider+")"});
      const song = outQuint(seg(p,.65,.86));
      style(nodes,"song",{opacity:String(seg(p,.64,.69)),transform:"translate3d("+lerp(-26,0,song)+"px,"+lerp(28,0,song)+"px,0)",clipPath:"inset(0% "+lerp(80,0,song)+"% 0% 0%)"});
      const info = outQuint(seg(p,.72,.92));
      style(nodes,"info",{opacity:String(seg(p,.71,.76)),transform:"translateX("+lerp(-40,0,info)+"px)",clipPath:"inset(0% "+lerp(100,0,info)+"% 0% 0%)"});
      const eq = outCubic(seg(p,.76,.92));
      style(nodes,"equalizer",{opacity:String(eq),transform:"translateX("+lerp(-16,0,eq)+"px)"});
      host.querySelectorAll<HTMLElement>(".azmet-lt-eq-bar").forEach((bar,index) => {
        const wave=.5+.5*Math.sin(time*(5.2+index*1.15)+index*1.6);
        bar.style.height=lerp(4,4+wave*16,holdEnv)+"px";
      });
      const pulse=.55+.45*Math.sin(time*4.5);
      style(nodes,"liveDot",{opacity:String(lerp(1,pulse,holdEnv))});
      style(nodes,"rig",{opacity:p<=.001?"0":"1"});
    };
    const tick = (now: number) => {
      if (!startedAt) startedAt = now;
      const elapsed = now-startedAt;
      let progress: number;
      if (reduce) progress = elapsed<TOTAL_MS ? 1 : 0;
      else if (elapsed<OPEN_MS) progress=elapsed/OPEN_MS;
      else if (elapsed<OPEN_MS+HOLD_MS) progress=1;
      else progress=1-(elapsed-OPEN_MS-HOLD_MS)/CLOSE_MS;
      render(progress,elapsed/1000);
      if (elapsed<TOTAL_MS) raf=window.requestAnimationFrame(tick);
      else render(0,elapsed/1000);
    };
    const observer = typeof ResizeObserver!=="undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(host); window.addEventListener("resize",resize); resize();
    raf=window.requestAnimationFrame(tick);
    return () => { window.cancelAnimationFrame(raf); observer?.disconnect(); window.removeEventListener("resize",resize); };
  },[cycleKey]);

  const published = dateText(clip.publishedAt);
  const line1 = [clip.videoType || "Müzik Videosu", published ? "YOUTUBE YAYINI: "+published : null].filter(Boolean).join("  •  ");
  const line2 = [clip.album ? "ALBÜM: "+clip.album : null, clip.recordLabel ? "YAPIM: "+clip.recordLabel : null, clip.creditLine || (!clip.album&&!clip.recordLabel ? "KATEGORİ: "+(clip.category||"Müzik") : null)].filter(Boolean).join("  |  ");
  const bind = (key:string) => (node:HTMLDivElement|null) => { nodes.current[key]=node; };

  return (
    <div className="azmet-lt-stage" ref={hostRef} aria-hidden="true">
      <div className="azmet-lt-canvas" ref={canvasRef}>
        <div className="azmet-lt-scene">
          <div className="azmet-lt-rig" ref={bind("rig")}>
            <div className="azmet-lt-logo-anchor" ref={bind("logo")}><Image src="/azmet-symbol.webp" alt="" width={176} height={220} unoptimized /></div>
            <div className="azmet-lt-panel-assembly" ref={bind("panelAssembly")}>
              <div className="azmet-lt-upper-hinge" ref={bind("upperHinge")}>
                <div className="azmet-lt-upper-shelf"><div className="azmet-lt-tag-track" ref={bind("tag")}><span className="azmet-lt-live-dot" ref={bind("liveDot")} /><span>NOW PLAYING</span></div></div>
              </div>
              <div className="azmet-lt-deck-hinge" ref={bind("deck")}>
                <div className="azmet-lt-main-deck">
                  <div className="azmet-lt-deck-glow" /><div className="azmet-lt-deck-facet" />
                  <div className="azmet-lt-brand-stamp" ref={bind("brandStamp")}>AZMET TV<span>®</span></div>
                  <div className="azmet-lt-specular" ref={bind("specular")} />
                  <div className="azmet-lt-deck-content">
                    <div className="azmet-lt-artist-mask"><div className="azmet-lt-artist-track" ref={bind("artist")}><span className="azmet-lt-artist-pip" /><span className="azmet-lt-artist-text">{clip.artist || "Sanatçı bilgisi yok"}</span></div></div>
                    <div className="azmet-lt-divider" ref={bind("divider")} />
                    <div className="azmet-lt-song-mask"><div className="azmet-lt-song-track" ref={bind("song")}><span className="azmet-lt-song-text">{clip.title || "Şarkı bilgisi yok"}</span></div></div>
                  </div>
                  <div className="azmet-lt-equalizer" ref={bind("equalizer")}>{Array.from({length:6},(_,i)=><i className="azmet-lt-eq-bar" key={i} />)}</div>
                </div>
              </div>
              <div className="azmet-lt-endcap" ref={bind("endCap")} />
              <div className="azmet-lt-lower-hinge" ref={bind("lowerHinge")}>
                <div className="azmet-lt-lower-bar"><div className="azmet-lt-info-track" ref={bind("info")}><span>{line1}</span><i /><span>{line2}</span></div></div>
              </div>
              <div className="azmet-lt-top-rail" ref={bind("topRail")} /><div className="azmet-lt-bottom-rail" ref={bind("bottomRail")} />
              <div className="azmet-lt-spine-wrap" ref={bind("spineWrap")}><div className="azmet-lt-spine-line" /><div className="azmet-lt-spine-tip" ref={bind("spineTip")} /></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
