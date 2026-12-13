"use client";

import { CircleHelp } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cameraTourKey, getCameraTour } from "@/lib/camera-tour";
import { Button } from "./ui/button";

type Box={left:number;top:number;right:number;bottom:number};
const clamp=(x:number,max:number)=>Math.max(0,Math.min(x,max));

export function CameraTour({member,ready,navigate}:{member:string;ready:boolean;navigate:(view:string)=>void}) {
  const [open,setOpen]=useState(false),[step,setStep]=useState(0),[box,setBox]=useState<Box|null>(null);
  const attempted=useRef(false), trigger=useRef<HTMLButtonElement>(null), title=useRef<HTMLHeadingElement>(null);
  const key=cameraTourKey(member),steps=getCameraTour(member),current=steps[step]!,last=step===steps.length-1;
  const navigateRef=useRef(navigate);
  useEffect(()=>{navigateRef.current=navigate;},[navigate]);

  useEffect(()=>{
    if(!ready||attempted.current)return;
    attempted.current=true;
    try{if(localStorage.getItem(key)==="seen")return;}catch{}
    setOpen(true);
  },[ready,key]);

  function close(){
    try{localStorage.setItem(key,"seen");}catch{}
    setOpen(false);
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
  }
  function move(next:number){
    const item=steps[next]!;
    if(item.view)navigateRef.current(item.view);
    setBox(null);
    setStep(next);
  }
  function advance(){if(last)close();else move(step+1);}

  useLayoutEffect(()=>{
    if(!open)return;
    const target=()=>document.querySelector<HTMLElement>(`[data-camera-guide="${current.target}"]`);
    let raf=0;
    function measure(){
      const el=target();
      if(!el){setBox(null);return;}
      const r=el.getBoundingClientRect();
      const viewport=window.visualViewport;
      const w=Math.min(document.documentElement.clientWidth,viewport?.width??innerWidth);
      const h=viewport?.height??innerHeight;
      const next={left:clamp(r.left-4,w),top:clamp(r.top-4,h),right:clamp(r.right+4,w),bottom:clamp(r.bottom+4,h)};
      setBox(next.right>next.left&&next.bottom>next.top?next:null);
    }
    function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);}
    const el=target();
    el?.scrollIntoView({block:"center",inline:"center",behavior:"instant"});
    measure();
    const observer=new ResizeObserver(schedule);
    if(el)observer.observe(el);
    const main=document.querySelector("main");
    if(main)observer.observe(main);
    window.addEventListener("scroll",schedule,true);
    window.addEventListener("resize",schedule);
    window.visualViewport?.addEventListener("resize",schedule);
    function handleClick(){
      if(current.tapMenu) requestAnimationFrame(()=>advance());
    }
    if(current.tapMenu)el?.addEventListener("click",handleClick);
    return ()=>{
      observer.disconnect();cancelAnimationFrame(raf);
      window.removeEventListener("scroll",schedule,true);
      window.removeEventListener("resize",schedule);
      window.visualViewport?.removeEventListener("resize",schedule);
      el?.removeEventListener("click",handleClick);
    };
  },[open,step,current.target,current.tapMenu]);

  useEffect(()=>{
    if(!open)return;
    title.current?.focus({preventScroll:true});
    function escape(event:KeyboardEvent){if(event.key==="Escape"){event.preventDefault();close();}}
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[open,step,key]);

  const shade="fixed bg-slate-950/60 pointer-events-auto";
  const above=!!box && box.bottom > (window.visualViewport?.height??innerHeight)*.62;
  return <>
    <Button ref={trigger} variant="outline" className="px-3 py-2" onClick={()=>{
      attempted.current=true;setStep(0);setBox(null);setOpen(true);
    }}><CircleHelp size={15} aria-hidden="true"/> Cara Pakai</Button>
    {open&&createPortal(
      <div className="pointer-events-none fixed inset-0 z-[80]">
        {box?<div aria-hidden="true">
          <div className={shade} style={{inset:`0 0 auto 0`,height:box.top}}/>
          <div className={shade} style={{inset:`${box.bottom}px 0 0 0`}}/>
          <div className={shade} style={{left:0,top:box.top,width:box.left,height:box.bottom-box.top}}/>
          <div className={shade} style={{left:box.right,right:0,top:box.top,height:box.bottom-box.top}}/>
          <div data-testid="camera-tour-spotlight" className="fixed rounded-lg ring-2 ring-blue-400" style={{left:box.left,top:box.top,width:box.right-box.left,height:box.bottom-box.top}}/>
        </div>:<div aria-hidden="true" className={shade+" inset-0"}/>}
        <section role="dialog" aria-labelledby="camera-guide-title" aria-describedby="camera-guide-description"
          className="pointer-events-auto fixed inset-x-3 z-10 mx-auto max-h-[min(45dvh,20rem)] max-w-sm overflow-auto rounded-2xl bg-white p-4 text-slate-900 shadow-xl sm:inset-x-6"
          style={above?{top:"max(12px, env(safe-area-inset-top))"}:{bottom:"max(12px, env(safe-area-inset-bottom))"}}>
          <p className="text-xs font-bold text-blue-700">Langkah {step+1} dari {steps.length} · {current.menu}</p>
          <h2 id="camera-guide-title" ref={title} tabIndex={-1} className="mt-1 text-lg font-bold focus:outline-none">{current.title}</h2>
          <p id="camera-guide-description" className="mt-1 text-sm leading-relaxed text-slate-600">{current.description}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
            <Button variant="ghost" className="min-h-11 px-2" onClick={close}>Lewati</Button>
            <div className="flex flex-wrap gap-1.5">
              {step>0&&<Button variant="outline" className="min-h-11 px-3" onClick={()=>move(step-1)}>Kembali</Button>}
              <Button className="min-h-11 px-3" onClick={advance}>{last?"Selesai":"Lanjut"}</Button>
            </div>
          </div>
        </section>
      </div>,document.body
    )}
  </>;
}
