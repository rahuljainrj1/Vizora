"use client";

import { apiFetch } from "@/lib/client-api";
import { useState, useEffect, useSyncExternalStore } from "react";
import { z } from "zod";
import { designSchema, sampleDesigns, type KitchenDesign } from "./designs";

const changeEvent = "vizora:design-studio-change";
const savedDesignsSchema = z.array(designSchema);
const storageKey = (workspaceId: string) => `vizora:design-studio:v1:${workspaceId}`;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

function parseDesigns(raw: string) {
  return savedDesignsSchema.parse(JSON.parse(raw));
}

export function useDesigns(workspaceId: string,id?:string) {
  const [cloud,setCloud]=useState<{workspace:string;designs:KitchenDesign[];failed?:boolean}>();
  const remote=cloud?.workspace===workspaceId?cloud:undefined;
  useEffect(()=>{
    if(workspaceId==="visual-fixture")return;
    const controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
    async function sync(){
      const url="/api/design-studio/kitchens?workspace="+encodeURIComponent(workspaceId);
      if(id){
        const designs=await apiFetch<KitchenDesign[]>(url+"&id="+encodeURIComponent(id),{signal});
        if(!signal.aborted)setCloud({workspace:workspaceId,designs});
        return;
      }
      let offset:number|null=0;
      const designs:KitchenDesign[]=[];
      while(offset!==null&&!signal.aborted){
        const page:{designs:KitchenDesign[];next:number|null}=await apiFetch(url+"&offset="+offset,{signal});
        designs.push(...page.designs);
        offset=page.next;
        if(!signal.aborted)setCloud({workspace:workspaceId,designs:[...designs]});
      }
    }
    sync().catch(()=>{if(!controller.signal.aborted)setCloud({workspace:workspaceId,designs:[],failed:true});});
    return ()=>controller.abort();
  },[workspaceId,id]);
  const snapshot = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(storageKey(workspaceId)) ?? "[]";
      } catch {
        return false;
      }
    },
    () => null,
  );

  if (snapshot === null) return { loading: true, designs: sampleDesigns, error: false };

  try {
    if (snapshot === false) throw new Error("Storage unavailable");
    const local=parseDesigns(snapshot);
    const saved=[...local,...(remote?.designs??[]).filter(d=>!local.some(item=>item.id===d.id))];
    return {
      workspaceCopy:remote?.designs.find(d=>d.id===id),
      cloudError:remote?.failed,
      loading: Boolean(id&&!remote&&workspaceId!=="visual-fixture"&&![...saved,...sampleDesigns].some(d=>d.id===id)),
      designs: [...saved, ...sampleDesigns.filter((sample) => !saved.some(({ id }) => id === sample.id))],
      error: false,
    };
  } catch {
    return { loading: false, designs: [...remote?.designs??[],...sampleDesigns], error: true };
  }
}

export function saveDesign(workspaceId: string, design: KitchenDesign) {
  const key = storageKey(workspaceId);
  const saved = parseDesigns(localStorage.getItem(key) ?? "[]");
  localStorage.setItem(key, JSON.stringify([design, ...saved.filter(({ id }) => id !== design.id)]));
  window.dispatchEvent(new Event(changeEvent));
}

const pendingSaves=new Map<string,Promise<boolean>>();
export function saveWorkspaceDesign(workspace:string,design:KitchenDesign){
  const key=workspace+"/"+design.id;
  const save=(pendingSaves.get(key)??Promise.resolve()).catch(()=>false).then(()=>uploadDesign(workspace,design));
  pendingSaves.set(key,save);
  return save.finally(()=>{if(pendingSaves.get(key)===save)pendingSaves.delete(key);});
}

async function uploadDesign(workspace:string,design:KitchenDesign){
  if(workspace==="visual-fixture")return false;
  const result=await apiFetch<{id:string}>("/api/design-studio/kitchens",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workspace,design}),
    signal:AbortSignal.timeout(15000),
  });
  return result.id===design.id;
}
