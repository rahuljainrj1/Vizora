import * as T from "three";

// The tucked portion is held by friction. Relax the free fabric with
// Verlet integration and distance constraints, once per module load.
let settled;
export function settleThrow(position, columns) {
  const xyz = position.array;
  if (settled?.length === xyz.length) {
    xyz.set(settled);
    return;
  }
  const first = columns * 42;
  const previous = xyz.slice();
  const links = [];
  for (let i = first; i < position.count; i++) {
    const col = i % columns;
    // Structural, bias and longer bending constraints.
    for (const offset of [columns, 1, columns - 1, columns + 1, 2, columns * 2]) {
      if ((offset <= 2 && col < offset) || (offset === columns - 1 && col === columns - 1)
          || (offset === columns + 1 && !col)) continue;
      const a = 3*i, b = 3*(i-offset);
      const length = Math.hypot(xyz[a]-xyz[b], xyz[a+1]-xyz[b+1], xyz[a+2]-xyz[b+2]);
      links.push(a, b, length, offset === 2 || offset === columns*2 ? 0.24 : 0.88);
    }
  }
  for (let step = 0; step < 32; step++) {
    for (let k = 3*first; k < xyz.length; k++) {
      const old = xyz[k];
      xyz[k] += (old-previous[k])*0.82 - (k%3 === 1 ? 0.00018 : 0);
      previous[k] = old;
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let l = 0; l < links.length; l += 4) {
        const a = links[l], b = links[l+1], fixed = b < 3*first;
        const x = xyz[a]-xyz[b], y = xyz[a+1]-xyz[b+1], z = xyz[a+2]-xyz[b+2];
        const scale = (1-links[l+2]/Math.sqrt(x*x+y*y+z*z+1e-14))*links[l+3]*(fixed ? 1 : 0.5);
        for (let d = 0; d < 3; d++) {
          const shift = (xyz[a+d]-xyz[b+d])*scale;
          xyz[a+d] -= shift;
          if (!fixed) xyz[b+d] += shift;
        }
      }
      // Keep the hanging panel clear of both the arm and cushion front.
      for (let k = first*3+2; k < xyz.length; k += 3)
        xyz[k] = Math.max(xyz[k], 0.443);
    }
  }
  settled = xyz.slice();
}

// Polishing swirls, scattered hairline scuffs and broad hand contact
// change reflected highlights without painting marks on the stone.
export function polishMap() {
  const size = 512;
  const pixels = new Uint8Array(size*size*4);
  let seed = 798;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x/size, v = y/size;
      const r = Math.hypot(u-.62, v-.44);
      const smudge = Math.exp(-110*r*r)*(16+5*Math.cos(430*r));
      const value = 166 + 11*Math.sin(18*u + 3*Math.cos(v*9)) + smudge + random()*18;
      const i = (y*size+x)*4;
      pixels.fill(value, i, i+3);
      pixels[i+3] = 255;
    }
  }
  for (let n = 0; n < 58; n++) {
    const x = random()*size, y = random()*size, angle = random()*Math.PI;
    const length = 4 + random()*28;
    for (let j = 0; j < length; j++) {
      const a = Math.floor(x+j*Math.cos(angle)), b = Math.floor(y+j*Math.sin(angle));
      if (a >= 0 && a < size && b < size) pixels[(b*size+a)*4+1] = 222;
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
