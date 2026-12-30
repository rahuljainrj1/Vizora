import { railGroup } from "./catalogue/railing.mjs";

export type VisualPart = {name:string; sku:string|null; finish:string; basis:string; swatch?:string};

export function finishSwatch(value?:string|null) {
  const hex = value?.trim();
  return hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : undefined;
}

function sample(label:string) {
  if (/dark|black|charcoal/i.test(label)) return "#302e2b";
  if (/wood|oak|teak/i.test(label)) return "#986341";
  if (/bronze|copper/i.test(label)) return "#975f40";
  if (/gold|brass/i.test(label)) return "#bb9456";
  if (/metallic|silver|chrome|steel/i.test(label)) return "#a4adb5";
  if (/white/i.test(label)) return "#ecebe6";
}

export function railAppearance(lines:VisualPart[]) {
  const active=lines.filter(line=>line.basis!=="Reference only");
  function part(category:string) {
    const matches=active.filter(line=>railGroup(line,true)===category);
    return matches.length===1 ? matches[0] : undefined;
  }
  const hand=part("Handrails"), base=part("Base profiles") ?? part("Railing systems");
  const glass=part("Glass panels");
  const color=(item?:VisualPart)=>item && (item.swatch ?? finishSwatch(item.finish) ?? sample(item.finish));
  return {
    hand:color(hand), base:color(base), glass:color(glass),
    oval:/oval|round/i.test(hand?.name ?? ""),
    endCaps:active.some(line=>/end ?cap/i.test(line.name)),
    clamps:active.some(line=>/clamp/i.test(line.name)),
  };
}
