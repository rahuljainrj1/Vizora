from pathlib import Path
root=Path('lib/catalogue/client')
def edit(path,*pairs):
 p=root/path
 s=p.read_text()
 for a,b in pairs:
  assert a in s,a
  s=s.replace(a,b)
 p.write_text(s)
edit('parsers/editorial.ts',('import { type Context','import type { Box } from "../pdf-reader";\nimport { type Context'),('        box: heading.box,','''        box: heading.box,
        // Paired captions describe the composite on their side of the spread.
        // A single caption instead belongs to the panel directly above it.
        photo: pair.length === 2
          ? layout.images.find(([x,y,r,b]) =>
              x <= pair[0].box[0] && pair[0].box[0] - x < 80 &&
              r >= pair[1].box[2] && y < pair[0].box[1] && b >= pair[0].box[1])
            ?.map((v,j)=>j===3 ? pair[0].box[1]-8 : v) as Box | undefined
          : layout.images.find(([x,,r,b])=>x<=heading.box[0] && r>=heading.box[2] &&
              b<heading.box[1] && heading.box[1]-b<160),'''),('    const name = title ?? running!.text;', '''    const name = title ?? running!.text;
    const panels = layout.images.filter(([x,y,r,b]) =>
      x <= line.box[0]+3 && r >= detail.box[2]-3 && y<line.box[1] &&
      Math.abs(b-line.box[1])<70 && b-y>100);
    const panel = panels.length === 1 ? panels[0] : undefined;
    // Keep the photo above an overlaid footer, excluding caption and page furniture.
    const photo: Box | undefined = panel && panel[3] > line.box[1]
      ? [panel[0], panel[1], panel[2], line.box[1]-10] : panel;'''),('      box: [line.box','      photo,\n      box: [line.box'),('        box: photo,','        box: photo,\n        photo,'))
edit('confidence.ts',('!["table", "configuration"].includes(method)','method !== "table"'))
edit('parsers/technical.ts',('    const aligned = photo && Math.abs((photo[0] + photo[2]) / 2 - mid) < 66 && prices.length > 0;', '''    // A standalone price block can sit between a part and an installation view.
    const side = !photo && same.length === 1 && prices.length >= 2 && description &&
      images.some(([a,t,,b])=>a>=right && a-right<60 && t<y && b>=bottom)
      ? images.filter(([a,t,c,b]) => c<=left && left-c<45 && c-a<280 &&
        t<=y && b>=bottom-5 && b-t<200) : [];
    if (side.length === 1) photo=side[0];
    const aligned = photo && (side.length===1 || Math.abs((photo[0] + photo[2]) / 2 - mid) < 66) && prices.length > 0;'''),('!!(parent || shared','!!(side.length===1 || parent || shared'),('Math.floor(left),','Math.floor(Math.min(left,photo?.[0]??left)),'))
edit('types.ts',('sku: string; name: string; page: number','sku: string; name: string; page: number; raw?: string'))
edit('document-analyser.ts',('sku: m[1], name, page','sku: m[1], name, page, raw: l.text'))
edit('extraction.worker.ts',('        } finally {\n          canvas.width = 0;\n          page.cleanup();\n        }\n      }\n      if (layout.scan && !layout.inset && layout.lines.some',r'''          // A scanned S in the alphabetic prefix often reads as 5 in the index.
          // Require two independent crops, plus the full number and suffix in the index.
          const ref = map.index.get(i);
          if (ref?.raw && ref === ctx.index) {
            const headers = layout.lines.filter(l=>l.box[1]<75 && l.box[2]<440 && (l.quality??0)>=70)
              .map(l=>l.text.replace(/^[^A-Z]+/,"")).filter(t=>/^[A-Z]{2,8} *\d+(?: *\([A-Z]\))?$/.test(t));
            const header=headers[0];
            if(header && headers.filter(h=>h===header).length>=2){
              const prefix=header.match(/^[A-Z]+/)![0];
              const printed=ref.raw.replace(/\s/g,"");
              const code=header.replace(/\s/g,"");
              const candidate=printed.slice(0,prefix.length).replaceAll("5","S")+printed.slice(prefix.length);
              if(candidate.startsWith(code) && !/[\d(]/.test(candidate[code.length]??"") &&
                  printed.slice(0,prefix.length).includes("5")) ref.sku=header;
            }
          }
        } finally {
          canvas.width = 0;
          page.cleanup();
        }
      }
      if (layout.scan && !layout.inset && layout.lines.some'''))
edit('checkpoint-store.ts',('const prefix = "catalogue:"','const prefix = "catalogue:r2:"'))
edit('engine.ts',('extract.js?v=', 'extract.js?r=2&v='))
