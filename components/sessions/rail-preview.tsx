"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { connectedRuns, projectedRun, type RailView } from "@/lib/railing-plan";
import { railAppearance, type VisualPart } from "@/lib/rail-appearance";

export function RailPreview({plan,lines}: {plan: RailView; lines:VisualPart[]}) {
  const [index,setIndex] = useState(-1);
  const layout=connectedRuns(plan);
  const joined=layout.length>1;
  const current=index<0 && joined ? -1 : Math.max(0,Math.min(index,plan.runs.length-1));
  const run=plan.runs[Math.max(0,current)];
  const {unit,system,mount,heightMm,frameMm,bayMm,glassMm,transparency}=plan;
  const info=current<0 ? "Connected layout · "+layout.length+" runs" :
    [run.label,run.length+" "+unit+" horizontal",run.rise+" "+unit+" rise",
      +run.opening ? run.opening+" "+unit+" opening "+(run.offset ? "at "+run.offset+" "+unit : "centered for preview") : "No opening"].join(" · ");
  const models=current<0 ? layout : [{...projectedRun(run,unit),x:0,y:0,z:0,angle:0}];
  const settings={system,mount,heightMm,frameMm,bayMm,glassMm,transparency};
  const config=JSON.stringify([models,settings,railAppearance(lines)]);
  return <section aria-label="Measured 3D railing" className="grid min-w-0 gap-2 text-detail">
    {plan.runs.length>1 && <div className="flex flex-wrap gap-2">
      {joined && <Button type="button" size="compact" aria-pressed={current<0}
        variant={current<0?"ink":"outline"} onClick={()=>setIndex(-1)}>Full layout</Button>}
      {plan.runs.map((r,i)=><Button type="button" key={i} size="compact" aria-pressed={i===current}
        variant={i===current?"ink":"outline"} onClick={()=>setIndex(i)}>Run {i+1}</Button>)}
    </div>}
    <p aria-live="polite" className="break-words">{info}</p>
    <RailCanvas config={config} info={info}/>
    <div className="grid gap-1 text-caption text-body">
      {!joined && plan.runs.length>1 && <p>Runs shown separately because turn angles are missing.</p>}
      {current<0 && plan.runs.some(r=>+r.opening && !r.offset) && <p>Openings without a position are centered for preview.</p>}
      <p>{heightMm ? heightMm+" mm high" : "Sample height 1000 mm"} · {frameMm ?? "Sample 45"} mm frame
        {system.startsWith("Glass") && " · "+(glassMm ?? "Sample 14")+" mm glass"}</p>
      <p>Fittings and finish colors are visual references. Verify against supplier samples.{system==="Custom" && " Custom systems show the rail path only."}</p>
    </div>
  </section>;
}

function RailCanvas({config,info}:{config:string;info:string}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof import("./rail-scene").showRail> | null>(null);
  const [status,setStatus] = useState<"loading"|"ready"|"error">("loading");
  useEffect(()=>{
    let disposed=false;
    import("./rail-scene").then(({showRail})=>{
      if (disposed || !canvas.current) return;
      const [models,settings,look]=JSON.parse(config);
      scene.current=showRail(canvas.current,models,settings,look);
      setStatus("ready");
    }).catch(()=>{ if(!disposed) setStatus("error"); });
    return ()=>{ disposed=true; scene.current?.dispose(); scene.current=null; };
  },[config]);
  return <>
    <canvas ref={canvas} role="img" aria-label={"3D railing · "+info}
      className="h-[clamp(12rem,32dvh,22rem)] w-full min-w-0 rounded-control bg-surface-soft" />
    {status==="ready" ? <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="compact" onClick={()=>scene.current?.view(true)}>Front view</Button>
      <Button type="button" variant="outline" size="compact" onClick={()=>scene.current?.view(false)}>Reset view</Button>
      <span className="text-caption text-body">Drag to rotate</span>
    </div> : <p role="status">{status==="loading" ? "Preparing 3D preview…" : "3D unavailable. Review the measurements below."}</p>}
  </>;
}
