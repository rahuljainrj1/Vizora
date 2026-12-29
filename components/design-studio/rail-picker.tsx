"use client";

import {useEffect, useState} from "react";
import {workspaceFetch} from "@/lib/client-api";
import {systems} from "@/lib/kitchen-rendering/railings";
import type {ProductPage} from "@/lib/catalogue/types";
import type {KitchenDesign} from "./designs";
import styles from "./studio.module.css";

export type Rail = {id:string; sku:string; name:string; parent:string|null; supplier:string; documentId:string|null};
type Inventory = {products:Rail[];pending:number};
type Code = keyof typeof systems;
export function linkedRail(product:Rail) {
  const code = (Object.keys(systems) as Code[]).find(key =>
    product.documentId && systems[key].supplier === product.supplier.trim().toUpperCase() &&
    (key === product.sku || (product.parent === key && systems[key].parts.includes(product.sku))));
  return {
    railProduct:{id:product.id, sku:product.sku, documentId:product.documentId, photoOnly:!code},
    railing:code, spare:code && product.sku!==code ? product.sku : undefined, camera:"main" as const,
  };
}

export function useRails(scope:string,enabled:boolean) {
  const [state,setState]=useState<{scope:string;data:Inventory|null}>();
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    workspaceFetch<Inventory>(scope,"/api/design-studio/railings",{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setState({scope,data})})
      .catch(()=>{if(!controller.signal.aborted)setState({scope,data:null})});
    return ()=>controller.abort();
  },[scope,enabled]);
  return state?.scope===scope ? state.data : undefined;
}

export function RailPicker({inventory,design,change}:{inventory:Inventory|null|undefined;design:KitchenDesign;change:(patch:Partial<KitchenDesign>)=>void}){
  const [search,setSearch]=useState("");
  if(!inventory)return <p className="text-detail">{inventory===null?"Catalogue unavailable. Showing local references.":"Checking approved products…"}</p>;
  const {products,pending}=inventory;
  const current=products.find(p=>p.id===design.railProduct?.id);
  const parent=current?.parent ?? current?.sku;
  const family=parent && current?.documentId ? products.filter(p=>p.documentId===current.documentId && p.supplier===current.supplier && (p.parent===parent || p.sku===parent)) : [];
  const matches=products.filter(row=>[row.name,row.sku,row.supplier].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  function pick(id:string){
    const option=products.find(row=>row.id===id);
    if(option){ change(linkedRail(option));setSearch(""); }
  }
  return <div className={styles.picker}>
    <label htmlFor="approved-item">Approved products · {products.length}</label>
    <input type="search" placeholder="Find a SKU or part" aria-label="Search approved railings" value={search} onChange={e=>setSearch(e.target.value)}/>
    <select id="approved-item" value={matches.some(row=>row.id===current?.id)?current?.id:""} onChange={e=>pick(e.target.value)}>
      <option value="" disabled>{matches.length?"Choose a product":"No matching products"}</option>
      {matches.map(row=><option key={row.id} value={row.id}>{row.supplier} · {row.sku} · {row.name}</option>)}
    </select>
    {design.railProduct && !current && <p role="alert">Saved product unavailable. Choose an active replacement.</p>}
    {current && <div className={styles.caption}>{current.name} · {current.documentId?"Approved import":"Standalone record, source unverified"}</div>}
    {family.length>1 && <label>Assembly and linked spares
      <select value={current?.id} onChange={e=>pick(e.target.value)}>
        {family.map(row=><option value={row.id} key={row.id}>{row.sku} · {row.parent?"Spare":"System"}</option>)}
      </select>
    </label>}
    {pending>0 && <small>{pending} codes awaiting review</small>}
  </div>
}

export function ProductPhoto({design,scope}:{design:KitchenDesign;scope:string}){
  const [asset,setAsset]=useState<{url?:string;name?:string}>();
  const ref=design.railProduct!;
  useEffect(()=>{
    const controller=new AbortController();
    workspaceFetch<ProductPage>(scope,"/api/catalogue/active?productId="+ref.id,{signal:controller.signal})
      .then(({products})=>{
        const product=products.find(p=>p.id===ref.id && p.sku===ref.sku && p.status==="active");
        const image=product?.assets.find(a=>a.url && a.is_primary) ?? product?.assets.find(a=>a.url);
        if(!controller.signal.aborted)setAsset({url:image?.url??undefined,name:product?.name});
      }).catch(()=>{if(!controller.signal.aborted)setAsset({})});
    return ()=>controller.abort();
  },[ref.id,ref.sku,scope]);
  return <div className={styles.product}>
    {asset?.url ? <div role="img" aria-label={asset.name} style={{backgroundImage:'url("'+asset.url+'")'}}/> :
      <p>{asset?"Product image unavailable":"Loading product…"}</p>}
    <strong>{ref.sku} · {asset?.name}</strong><span>Supplier image · 3D model unavailable</span>
  </div>
}
