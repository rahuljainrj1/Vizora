import sharp from "sharp";
import { basename } from "node:path";

export const area = ([x,y,r,b]) => Math.max(0,r-x)*Math.max(0,b-y);
export function overlap(a,b) {
  return area([Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])]);
}
export function iou(a,b) {
  const common = overlap(a,b);
  return common / (area(a)+area(b)-common || 1);
}

export async function generateMedia(data, box, name, persist, score, evidence) {
  const sources = data.images.filter(i=>iou(i.box,box)>.9);
  const embedded = sources.length===1 && !sources[0].composite ? sources[0] : null;
  const raster = sharp(data.path);
  const {width,height} = await raster.metadata();
  const [left,top,right,bottom] = box.map((n,i)=>Math.round(n*(i%2?height:width)/1000));
  if (right-left < 24 || bottom-top < 24) return null;
  const ratio = (right-left)/(bottom-top);
  // Masks, composited objects and stretched placements need the rendered pixels.
  const original = embedded && Math.abs(embedded.width/embedded.height/ratio-1)<0.06;
  const source = original ? sharp(embedded.src) : raster.extract({left,top,width:right-left,height:bottom-top});
  const preview = await source.flatten({background:"white"}).resize({width:1600,height:1600,fit:"inside",withoutEnlargement:true})
    .jpeg({quality:94}).toBuffer({resolveWithObject:true});
  const thumb = await sharp(preview.data).resize(256,256,{fit:"contain",background:"white"}).jpeg({quality:88}).toBuffer();
  const image = await persist("image",name+".jpg",preview.data,"image/jpeg");
  const thumbnail = await persist("image",name+"-thumb.jpg",thumb,"image/jpeg");
  return { image, thumbnail, page:data.page, box, score, evidence,
    width:preview.info.width,height:preview.info.height, source:original?"embedded":"page_crop",
    reference:embedded ? {object:basename(embedded.src),width:embedded.width,height:embedded.height} : null };
}
