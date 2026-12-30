import {catalog,dimensions,finishes,money,price,type Project} from "./catalog";
import {selectedFurnishings} from "./furnishings";
import {estimate} from "./ideas";
import type {ReviewImage} from "./quality";

export function proposal(p:Project,images:ReviewImage[],before:string,photo:boolean,origin:string){
 const esc=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const hash=encodeURIComponent(JSON.stringify({...p,supplier:undefined}));
 const url=origin+"/showroom/v2";
 const figure=(src:string,label:string)=>`<figure><img src="${esc(src)}" alt="${esc(label)}"><figcaption>${esc(label)}</figcaption></figure>`;
 const row=(name:string,details:string,cost:number)=>`<article><b>${esc(name)}</b><strong>${money(cost)}</strong><div>${esc(details)}</div></article>`;
 return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(p.name)}</title>
<style>body{max-width:960px;margin:auto;padding:5%;font:16px/1.55 system-ui;color:#352c26;overflow-wrap:anywhere}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:18px}figure{margin:0}img{width:100%;aspect-ratio:16/9;object-fit:contain;background:#f6f4ef}article,figure{break-inside:avoid}article{padding:14px 0;border-bottom:1px solid #ddd}strong{float:right}a{display:inline-block;margin:12px 16px 12px 0;color:#794729;font-weight:bold}div,figcaption{color:#685e56}h2{margin-top:2em}</style>
<header>VIZORA / DESIGN PROPOSAL</header><h1>${esc(p.name)}</h1>
<section>${figure(before,photo?"Original reference":"Before · baseline model")}${images.map((i,n)=>figure(i.src,(n?i.view:"Proposed design")+(i.warning?" · "+i.warning:""))).join("")}</section>
<a href="${url}?tour=guided#${hash}">Play walkthrough</a><a href="${url}#${hash}">Open shared design</a>
${Object.keys(p.supplier??{}).length?"<p>Interactive links use samples in place of private supplier materials.</p>":""}
<h2>Estimated quotation · ${money(estimate(p))}</h2>
${catalog(p.space).map((item,i)=>{
 const c=p.items[i],dims=dimensions(item,c);
 return row(item.name,[p.supplier?.[item.id]?.label??item.options[c[0]].label,finishes[c[1]],c[2],dims.length?dims.join(" × ")+" mm":""].filter(Boolean).join(" · "),price(item,c))
}).join("")}
${selectedFurnishings(p).map(f=>row(f.name,"Furnishing",f.price)).join("")}
<p>Indicative demo rates. Appliances, installation and taxes excluded. Confirm measurements and fixings on site before ordering.</p>`;
}
export async function reference(file:File){
 const image=await createImageBitmap(file);
 try{
 const c=document.createElement("canvas"),scale=Math.min(1,1600/Math.max(image.width,image.height));
 c.width=image.width*scale;c.height=image.height*scale;
 c.getContext("2d")!.drawImage(image,0,0,c.width,c.height);
 return c.toDataURL("image/jpeg",.9);
 }finally{image.close()}
}
