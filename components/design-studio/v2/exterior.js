import { footprint } from "../../../lib/kitchen-rendering/footprint";
import * as T from "three";


// Context lives outside the measured envelope. It must never enter a quote,
// intercept a finish pick, or block a walk on the actual deck.
export function buildExterior(space, kit) {
  const { shell, box, disc, material, stone, timber, metal, trim, glow } = kit;
  const { width: w, depth: d, height: h } = space.room;
  const rear = -d / 2,
    front = d / 2;
  const attached = !space.edges.includes("Back");
  const balcony = space.type === "Balcony";
  const house = new T.Group();
  house.name = "Building exterior";
  shell.add(house);
  const joint = material(0x302c28, { roughness: 0.87 });
  const glazing = material(0x53605e, { metalness: 0.68, roughness: 0.16 });
  const render = material(0xd5cabe, { roughness: 0.86 });
  const bay = Math.max(3.6, w * 0.75);
  const span = w + 2 * bay;
  for (const strip of footprint(space.room).strips) {
    const {x,z,width,depth}=strip;
    box(house,stone,x,-.178,z,width+.006,.116,depth+.006,.006).name="Stone slab fascia";
    box(house,joint,x,-.245,z,width-.035,.019,depth-.035);
    box(house,trim,x,-.292,z,width-.048,.075,depth-.048,.006);
  }
  // Place the building below the floor even for a perimeter roof terrace.
  const setback = attached ? rear : front - Math.max(space.room.left?.depth ?? 0, space.room.right?.depth ?? 0) - 0.22;
  box(
    house,
    render,
    0,
    -2.3,
    setback - 2.1,
    attached ? span : w - 0.24,
    4.05,
    4.2,
  );
  function windowBay(x, y, z, width, height) {
    box(house, metal, x, y, z, width + 0.1, height + 0.1, 0.068, 0.008);
    // Projecting reveals give each adjacent bay a shadow line and a drip edge.
    for (const sign of [-1, 1])
      box(house, render, x+sign*(width/2+.083), y, z+.044, .082, height+.15, .21, .005);
    box(house, stone, x, y+height/2+.087, z+.092, width+.26, .075, .31, .006).name = "Window lintel";
    box(house, joint, x, y+height/2+.044, z+.185, width+.18, .012, .028);
    box(house, glazing, x, y, z + 0.037, width, height, 0.012);
    for (const side of [-1, 1])
      box(
        house,
        metal,
        x + (side * width) / 6,
        y,
        z + 0.05,
        0.032,
        height,
        0.04,
      );
    box(
      house,
      stone,
      x,
      y - height / 2 - 0.06,
      z + 0.08,
      width + 0.19,
      0.055,
      0.21,
      0.004,
    );
  }
  windowBay(0, -1.82, setback + 0.04, Math.min(w * 0.71, 4.2), 2.14);
  if (attached) {
    // A continuous wall above and below the opening ties the adjoining bays
    // together. The measured rear wall and its glazing remain editable.
    box(house, render, 0, h + 1.85, rear - 0.19, span, 3.7, 0.34);
    box(house, stone, 0, h + 0.082, rear + 0.025, span, 0.164, 0.38, 0.005);
    box(house, joint, 0, h + 0.182, rear + 0.014, span, 0.031, 0.28);
    box(house, render, 0, -0.142, rear - 0.12, span, 0.31, 0.26);
    const hasRearWall = space.room.parts.some(
      (p) =>
        (p.kind === "wall" || p.kind === "window") &&
        p.width > p.depth &&
        p.z < rear + 0.26,
    );
    if (!hasRearWall && !space.doors?.some(p=>p.z-p.depth/2<rear+.26)) box(house, render, 0, h / 2, rear - 0.16, w, h, 0.28);
    for (const side of [-1, 1]) {
      const x = (side * (w + bay)) / 2;
      box(house, render, x, h / 2, rear - 0.23, bay, h, 0.38);
      windowBay(x + side * 0.36, h * 0.5, rear - 0.018, bay * 0.55, h * 0.69);
      windowBay(x + side * 0.36, -1.82, rear + 0.04, bay * 0.55, 2.14);
      const pier = side * (w / 2 + 0.33);
      box(house, joint, pier, h / 2, rear + 0.016, 0.62, h, 0.12);
      for (let i = -4; i <= 4; i++)
        box(
          house,
          timber,
          pier + i * 0.068,
          h / 2,
          rear + 0.107,
          0.048,
          h,
          0.075,
          0.003,
        );
      box(house, metal, pier, 1.63, rear + 0.191, 0.102, 0.29, 0.112, 0.009);
      for (const y of [1.487, 1.773])
        box(house, glow, pier, y, rear + 0.192, 0.085, 0.012, 0.096);
      // Recessed horizontal expansion joints.
      for (const y of [0.19, h - 0.18])
        box(house, joint, x, y, rear - 0.038, bay, 0.011, 0.012);
    }
    if (balcony) {
      const projection = Math.min(d + 0.18, 2.55);
      box(
        house,
        stone,
        0,
        h + 0.096,
        rear + projection / 2,
        w + 0.32,
        0.19,
        projection,
        0.009,
      );
      box(
        house,
        timber,
        0,
        h - 0.012,
        rear + projection / 2,
        w + 0.21,
        0.024,
        projection - 0.06,
      );
      for (const side of [-1, 1]) {
        // Place the light just below the lens, clear of the timber soffit.
        const lamp = new T.PointLight(0xffd5a0, 0, h * 1.5, 2);
        lamp.name = "Balcony downlight";
        lamp.position.set(side * w * .32, h - .065, rear + projection * .48);
        lamp.userData.levels = [0, .18, 3.4, 1.25, .08];
        house.add(lamp);
        disc(
          house,
          metal,
          side * w * 0.32,
          h - 0.029,
          rear + projection * 0.48,
          0.065,
          0.014,
        );
        disc(
          house,
          glow,
          side * w * 0.32,
          h - 0.037,
          rear + projection * 0.48,
          0.049,
          0.006,
        );
      }
    }
  }
}
