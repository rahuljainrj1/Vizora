"use client";

import { useEffect } from "react";
import { PreviewLoader } from "./preview-loader";

export function KitchenStartup({poster,finishes}:{poster?:string|null;finishes:{surface:string;name:string;image?:string}[]}){
  useEffect(()=>{
    // The final viewport owns the renderer and handles retries.
    void import("../design-studio/kitchen-viewport").catch(()=>undefined);
  },[]);
  return <main className="grid min-h-svh place-content-center justify-items-center gap-6 bg-canvas p-6">
    <h1 className="text-2xl font-medium text-ink">Your kitchen</h1>
    {poster&&<>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={poster} alt="Saved kitchen preview" className="w-full max-w-lg rounded-control" fetchPriority="high"/>
    </>}
    {!!finishes.length&&<dl className="grid w-full max-w-lg gap-3">
      {finishes.map(({surface,name,image})=><div key={surface} className="flex items-center gap-3 rounded-control border border-hairline p-3 text-detail">
        {image&&<span aria-hidden className="size-10 shrink-0 rounded-control bg-cover" style={{backgroundImage:'url("'+image+'")'}}/>}
        <div className="min-w-0"><dt className="text-body">{surface}</dt><dd className="break-words font-medium text-ink">{name}</dd></div>
      </div>)}
    </dl>}
    <PreviewLoader label="Preparing the interactive view…"/>
  </main>;
}
