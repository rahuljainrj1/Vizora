"use client";
import {useMemo,useEffect,useRef,useState} from "react";
import {prepareImages} from "@/lib/kitchen-rendering/preview-images";
import {PreviewLoader} from "./preview-loader";
import dynamic from "next/dynamic";
import {cameraPresets,finishFields,finishGroups,layoutLabel,type FinishField,type KitchenDesign} from "../design-studio/designs";
import type {DesignReview} from "@/lib/session/design-approval";
import type {KitchenMaps} from "@/lib/session/kitchen-materials";
import {surfaceRefs,type KitchenPlan} from "@/lib/kitchen-plan";
import {previewMaterial,type MaterialAsset} from "@/lib/product-assets/materials";
import {apiFetch} from "@/lib/client-api";
import {Button} from "@/components/ui/button";
import {Select} from "@/components/ui/select";

const Viewport=dynamic(()=>import("../design-studio/kitchen-viewport"),{ssr:false,loading:()=> <div className="peer absolute inset-0"><PreviewLoader full label="Preparing your 3D kitchen…"/></div>});
type Assets=Awaited<ReturnType<typeof import("@/lib/session/public-kitchen").publicKitchen>>;
export function useKitchenAssets(token:string,version?:string,initial?:Promise<Assets|null>){
  const [response,setResponse]=useState<{key:string;data:Assets|null}>();
  const [attempt,retry]=useState(0);
  const key=token+version+attempt;
  useEffect(()=>{
    if(!version)return;
    const controller=new AbortController();
    const request=initial&&!attempt?initial:apiFetch<Assets>("/api/session/"+encodeURIComponent(token)+"/kitchen",{signal:controller.signal,cache:"no-store"});
    // Offer recovery on a stalled stream. Still accept a late response until retry.
    const timer=setTimeout(()=>setResponse({key,data:null}),8000);
    Promise.resolve(request).catch(()=>null).then(data=>{
      clearTimeout(timer);
      if(!controller.signal.aborted)setResponse({key,data});
    });
    return ()=>{clearTimeout(timer);controller.abort();};
  },[token,version,key,initial,attempt]);
  return {assets:response?.key===key?response.data:undefined,retry:()=>retry(n=>n+1)};
}

function sample(view:KitchenPlan["views"][number],field:FinishField){
  return previewMaterial((finishGroups[field].finishes as Record<string,MaterialAsset>)[view[field]]);
}
type Props={design:DesignReview;index:number;select:(i:number)=>void;assets?:Assets|null;retry:()=>void;
  approved?:boolean;reviewProduct?:(id:string)=>void;save?:(id:string,note:string,done:()=>void)=>void;blocked?:boolean;notes?:string[];error?:string};
export function KitchenReview({design,index,select,assets,retry,approved,reviewProduct,save,blocked,notes,error}:Props){
  const plan=design.kitchen!;
  const root=useRef<HTMLElement>(null);
  const [camera,setCamera]=useState<KitchenDesign["camera"]>("main");
  const [field,setField]=useState<FinishField>("cabinet");
  const [compare,setCompare]=useState(false);
  const [mix,setMix]=useState<Partial<Record<FinishField,number>>>({});
  const [message,setMessage]=useState("");
  const [saved,setSaved]=useState("");
  const [previous,setPrevious]=useState<{version:string;url:string}>();
  useEffect(()=>{
    try{
      const url=sessionStorage.getItem("vizora:kitchen:"+design.version);
      if(url?.startsWith("data:image/jpeg;base64,"))queueMicrotask(()=>setPrevious({version:design.version,url}));
    }catch{/* Storage is optional in private browsing. */}
  },[design.version]);
  const [shots,setShots]=useState<Record<string,string>>({});
  const warm=useMemo(()=>assets?plan.views.slice(0,2).map((view,i)=>{
    const refs=surfaceRefs(plan,i);
    return Object.fromEntries(finishFields.map(k=>[k,refs[k]?assets.maps[i]?.[k]:sample(view,k)]));
  }):undefined,[plan,assets]);
  useEffect(()=>{
    for(const asset of Object.values(warm?.[0]??{})){
      if(asset?.identity.kind==="catalogue")prepareImages(asset);
    }
  },[warm]);
  function choose(i:number){setMix({});select(i);setSaved("");}

  useEffect(()=>{
    const el=root.current!;
    function inspect(event:Event){
      const key=(event as CustomEvent).detail;
      if(finishFields.includes(key))setField(key);
    }
    el.addEventListener("kitchen-pick",inspect);
    return ()=>el.removeEventListener("kitchen-pick",inspect);
  },[]);
  const version=design.version.slice(0,8).toUpperCase();
  const views=plan.views;
  const title=(i:number)=>i===plan.previousView?"Previous proposal":i?"Alternative "+i:plan.previousView?"Revised kitchen":"Proposed kitchen";
  const refs=views.map((_,i)=>surfaceRefs(plan,i));
  const mixed=finishFields.some(k=>mix[k]!==undefined&&mix[k]!==index);
  const source=(k:FinishField)=>mix[k]??index;
  function label(i:number,k:FinishField){
    const ref=refs[i][k];
    const line=design.lines.find(p=>p.id===ref?.id);
    return ref?(assets?.maps[i]?.[k]?.label??ref.name??line?.name??"Catalogue finish"):sample(views[i],k).label+" (sample)";
  }
  function scene(i:number,custom:boolean){
    const view=views[i];
    const overrides:KitchenMaps[number]={};
    const model:KitchenDesign={...view,name:"Kitchen",id:"preview",camera,room:view.layout==="photos"?plan.room:undefined};
    const missing:string[]=[];
    for(const k of finishFields){
      const j=custom?source(k):i;
      Object.assign(model,{[k]:views[j][k]});
      if(refs[j][k]){
        const asset=assets?.maps[j]?.[k];
        overrides[k]=asset??null;
        if(!asset)missing.push(finishGroups[k].label);
      }else overrides[k]=sample(views[j],k);
    }
    const key=design.version+i+camera;
    const original=!custom||!mixed;
    const shot=original?shots[key]:undefined;
    const poster=shot??(original&&camera==="main"?(i===0&&previous?.version===design.version?previous.url:plan.posters?.[i]??undefined):undefined);
    const preferred=notes?.includes("Kitchen "+version+" · Preferred design · "+(custom?summary:title(i)));
    return <div className="grid min-w-0 content-start gap-2">
      <strong>{custom&&mixed?"Your combination":title(i)} · {i===0&&original&&approved?"Approved":preferred?"Preferred · "+(i||!original?"Preview only":"Proposed"):i||!original?"Preview only":layoutLabel(view.layout)}</strong>
      <div className="relative h-[clamp(16rem,52svh,38rem)] overflow-hidden rounded-control bg-[var(--cs-chip)]">
        {!custom&&poster?<button className="relative h-full w-full" onClick={()=>choose(i)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={title(i)} src={poster} className="h-full w-full object-contain"/>
          <span className="absolute bottom-2 right-2 rounded-control bg-black/75 px-3 py-2 text-white">Explore in 3D</span>
        </button>:<Viewport poster={poster} warm={custom?warm:undefined}
          capture={original&&!shot&&!missing.length?(url)=>{if(!url)return;
            setShots(old=>({...old,[key]:url}));
            if(i===0&&camera==="main"){
              try{sessionStorage.setItem("vizora:kitchen:"+design.version,url);}catch{/* Keep the in-memory preview. */}
            }}:undefined}
          workspaceId="public-preview" waiting={!!missing.length&&assets===undefined} reset={0} design={model} overrides={overrides}/>}
        {custom&&poster&&<div className="absolute inset-0 z-10 hidden bg-black peer-[.peer]:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="h-full w-full object-contain" src={poster} alt="Saved kitchen preview"/>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-control bg-canvas p-3"><PreviewLoader label="Preparing 3D…"/></div>
        </div>}
      </div>
      {!!missing.length&&assets!==undefined&&<p role="status">Texture unavailable for {missing.join(", ")}. Check physical samples before approval.</p>}
    </div>;
  }
  const summary=(mixed?"Combination based on ":"")+title(index)+(mixed?" · "+finishFields.filter(k=>source(k)!==index).map(k=>finishGroups[k].label+" from "+title(source(k))).join(", "):"");
  function submit(change:boolean){
    const id=refs[source(field)][field]?.id;
    const product=design.lines.find(p=>p.id===id)??design.lines[0];
    const note="Kitchen "+version+" · "+(change?"Change requested":"Preferred design")+" · "+summary+
      (change?" · "+finishGroups[field].label+" ("+label(source(field),field)+") — "+message.trim():"");
    save?.(product.id,note,()=>{setSaved(change?"Change request saved for the showroom.":"Preference saved for the showroom.");setMessage("");});
  }
  const productId=refs[source(field)][field]?.id;
  const cost=assets?.cost;
  return <section ref={root} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-detail">
    {plan.previousView&&<details><summary>What changed in this revision</summary>
      <p>{layoutLabel(views[plan.previousView].layout)} → {layoutLabel(views[0].layout)} · {views[plan.previousView].lighting} → {views[0].lighting}</p>
      {finishFields.map(k=>{
        const old=plan.previousView!;
        return label(old,k)!==label(0,k)||refs[old][k]?.materialId!==refs[0][k]?.materialId?
          <p key={k} className="break-words">{finishGroups[k].label} · {label(old,k)} → {label(0,k)}</p>:null;
      })}</details>}
    <div className="flex min-w-0 gap-2 min-[768px]:flex-wrap">
      <Select aria-label="Kitchen design" className="min-w-0 flex-1 min-[768px]:hidden" value={index} onChange={e=>choose(Number(e.target.value))}>
        {views.map((_,i)=><option key={i} value={i}>{title(i)}</option>)}
      </Select>
      {views.map((v,i)=>{
      function tile(k:FinishField){
        const finish=refs[i][k]?assets?.maps[i]?.[k]:sample(v,k);
        const crop=finish?.crop;
        if(finish&&crop){
          const [x,y,w,h]=crop;
          return {backgroundImage:'url("'+finish.maps.albedo+'")',backgroundSize:(100/w)+"% "+(100/h)+"%",backgroundPosition:(100*x/(1-w||1))+"% "+(100*y/(1-h||1))+"%"};
        }
        return {backgroundColor:finish?.tint??(finish?"white":"#c5bfb4"),backgroundImage:finish?'url("'+finish.maps.albedo+'")':undefined,backgroundBlendMode:"multiply",backgroundSize:"cover"};
      }
      return <Button className="max-[768px]:hidden" key={i} variant={index===i?"ink":"outline"} aria-pressed={index===i} onClick={()=>choose(i)}>
        <span aria-hidden className="grid h-8 w-12 shrink-0 grid-rows-[1fr_1fr_4px_1fr] overflow-hidden rounded-sm border border-hairline">
          <span style={tile("cabinet")}/><span style={tile("backsplash")}/><span style={tile("worktop")}/><span style={tile("cabinet")}/>
        </span>{title(i)}</Button>;
    })}
    {views.length>1&&<Button variant="outline" aria-pressed={compare} onClick={()=>setCompare(!compare)}>{compare?"Single view":<>Compare<span className="max-[768px]:hidden"> kitchens</span></>}</Button>}</div>
    <div className={compare?"grid grid-cols-1 gap-3 min-[768px]:grid-cols-2":"grid grid-cols-1"}>
      {scene(index,true)}{compare&&scene(index||mixed?0:plan.previousView??1,false)}
    </div>
    {assets===null&&<Button variant="outline" onClick={retry}>Retry loading finishes</Button>}
    <Select aria-label="Camera angle" className="min-[768px]:hidden" value={camera} onChange={e=>setCamera(e.target.value as KitchenDesign["camera"])}>
      {Object.entries(cameraPresets).map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </Select>
    <div className="hidden flex-wrap gap-2 min-[768px]:flex">{Object.entries(cameraPresets).map(([id,name])=><Button key={id} variant={id===camera?"ink":"outline"} onClick={()=>setCamera(id as KitchenDesign["camera"])}>{name}</Button>)}</div>
    <p>Tap a surface to inspect it. Check colours against physical samples before ordering.</p>
    <div className="grid grid-cols-2 gap-2 desktop:grid-cols-5">{finishFields.map(k=>
      <button key={k} aria-pressed={field===k} onClick={()=>setField(k)} className="min-w-0 rounded-control border border-hairline p-3 text-left [overflow-wrap:anywhere] aria-pressed:bg-[var(--cs-chip)] aria-pressed:border-current">
        <strong className="block">{finishGroups[k].label}</strong>{label(source(k),k)}</button>)}</div>
    {reviewProduct&&productId&&design.lines.some(l=>l.id===productId)&&<Button variant="outline" onClick={()=>reviewProduct(productId)}>View product · {label(source(field),field)}</Button>}
    {save&&<>
      {views.length>1&&<label>Use {finishGroups[field].label.toLowerCase()} from
        <Select value={source(field)} onChange={e=>{setMix({...mix,[field]:Number(e.target.value)});setSaved("");}}>
          {views.map((_,i)=><option key={i} value={i}>{title(i)} · {label(i,field)}</option>)}
        </Select></label>}
      {(mixed||index!==0)&&<p>{summary}. Ask the showroom for a revised proposal before approving.</p>}
      <textarea className="w-full rounded-control border border-hairline p-3" maxLength={1500} aria-label="Requested changes" placeholder={"What would you change about the "+finishGroups[field].label.toLowerCase()+"?"} value={message} onChange={e=>{setMessage(e.target.value);setSaved("");}}/>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={blocked||!message.trim()} onClick={()=>submit(true)}>Request changes</Button>
        {views.length>1&&<Button variant="outline" disabled={blocked} onClick={()=>submit(false)}>Save as preferred design</Button>}
      </div>
      {error?<p role="alert">{error}</p>:saved&&<p role="status">{saved}</p>}
      {!!notes?.length&&<details><summary>Design feedback ({notes.length})</summary>{notes.map((n,i)=><p className="break-words py-2" key={i}>{n.replace(/^Kitchen [a-f0-9]{8} · /i,"")}</p>)}</details>}
    </>}
    {cost&&<details><summary>Shared estimate · {cost.title} · {cost.currency} {cost.total}</summary>
      {[...cost.lines,{name:"Additional charges",amount:cost.charges},{name:"Discount",amount:"−"+cost.discount},{name:"Tax",amount:cost.tax}].map((l,i)=><div key={i} className="flex justify-between gap-2 py-1"><span>{l.name}</span><span>{l.amount}</span></div>)}
      <p>Pricing follows the shared estimate. Preview changes do not update it.</p></details>}
  </section>;
}
