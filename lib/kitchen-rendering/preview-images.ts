import type { MaterialAsset } from "../product-assets/materials";

// Share only with the exact asset delivered to this mounted customer view.
// Private images stay out of persistent storage and Three's global cache.
const pending=new WeakMap<MaterialAsset,Map<string,Promise<HTMLImageElement|null>>>();

export function prepareImages(asset:MaterialAsset){
  if(pending.has(asset))return;
  const images=new Map<string,Promise<HTMLImageElement|null>>();
  pending.set(asset,images);
  for(const url of Object.values(asset.maps)){
    if(!url||images.has(url))continue;
    const image=new Image();
    image.crossOrigin="anonymous";
    image.src=url;
    images.set(url,image.decode().then(()=>image,()=>null));
  }
}

export function takeImage(asset:MaterialAsset,url:string){
  const images=pending.get(asset);
  const result=images?.get(url);
  images?.delete(url);
  return result;
}
