import * as T from "three";

// Millimetres read from the supplier sections. Only the envelope is dimensioned.
// Webs, fasteners, rail, returns and installation spacing are display geometry.
export const systems = {
  "CBP-01": {
    supplier: "CORE", page: 3, width: 68, height: 103, glass: 12,
    parts: ["CBP 01 BRT", "CBP 01 Cover", "CBP 01 EC Bottom", "CBP 01 EC Slotted"],
  },
  "BRCV 63100": {
    supplier: "TRUE LINE", page: 6, width: 68.8, height: 103, glass: 12,
    parts: ["BR 63100", "SC 63100", "EC 63100 F", "EC 63100 SL"],
  },
  "BRCV 82100": {
    supplier: "TRUE LINE", page: 7, width: 84.5, height: 101.5, glass: 15,
    parts: ["BR 82100", "SC 82100", "EC 82100 F", "EC 82100 SL"],
  },
};
export const partLabels = ["Bracket", "Cover", "Full end cap", "Slotted end cap"];

/** Extrude a transverse section along the run. Coordinates in mm, world in m. */
function profile(points, length, openings = []) {
  const outline = new T.Shape(points.map(([z,y]) => new T.Vector2(-z,y)));
  for (const polygon of openings) {
    outline.holes.push(new T.Path(polygon.map(([z,y]) => new T.Vector2(-z,y))));
  }
  const geometry = new T.ExtrudeGeometry(outline, {
    depth: length-0.3, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 2,
  });
  geometry.translate(0,0,-(length-0.3)/2);
  geometry.rotateY(Math.PI/2);
  geometry.scale(0.001,0.001,0.001);
  geometry.clearGroups();
  return geometry;
}

export function assembleRail(rail, code, part, metal, gasket, pane, edge, box) {
  const system = systems[code];
  const {height:h, width, glass, parts} = system;
  const r = width/2, gap = glass/2+1, wide = width > 80;
  const shoulder = wide ? r-8 : r-10;
  const seat = code === "CBP-01" ? 38 : 42;
  rail.userData = {code, page:system.page, supplier:system.supplier, part};
  function add(parent, name, geometry, material, x=0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.x = x;
    parent.add(mesh);
    return mesh;
  }
  function insert(index, x) {
    const group = new T.Group();
    group.name = parts[index];
    group.position.x = x;
    group.userData = {sku:parts[index], parent:code, page:system.page};
    rail.add(group);
    return group;
  }
  function bracket(x) {
    const parent = insert(0,x);
    const length = code === "CBP-01" ? 70 : 100;
    const outer = code === "BRCV 63100" ? 31.5 : wide ? 41 : 32;
    const b = outer-1;
    const boltY = seat-9;
    const foot = wide ? 10 : 7;
    add(parent,"Extruded base channel",profile([[-outer,0],[outer,0],[outer,foot],[-outer,foot]],length),metal);
    for (const sign of [-1,1]) {
      // Trace the clamp shoulder, screw recess, heel and spring lip separately
      // from the outer cover. The diagonal web appears only on page 7.
      const mirror = points => points.map(([z,y])=>[sign*z,y]);
      const shoulderX = shoulder-2;
      const clamp = [
        [gap,seat],[gap,h-7],[gap+2,h-7],[gap+2,h-4],[gap+4,h-2],
        [shoulderX,h-5],[b,seat+1],[b-1,seat],[b-11,seat],
        [b-11,seat-16],[b,seat-16],[b,foot+5],[b-4,foot+5],[b-4,foot],
        [gap+2,foot],[gap+2,foot+3],[gap,foot+3],[gap,seat-15],
        [gap+5,seat-15],[gap+5,seat-4],[gap,seat-4],
      ];
      const heel = [[gap+5,foot+2],[b-7,foot+2],[b-7,seat-19],[gap+5,seat-19]];
      const inner = gap+3;
      const cavities = wide ? [
        heel,
        [[inner,seat+7],[inner+2,seat+5],[b-6,seat+5],[b-4,seat+7],[b-5,seat+14],
          [inner+4,h-18],[inner+2,h-16],[inner,h-17]],
        [[inner+3,h-7],[shoulderX-3,h-8],[b-6,seat+25],[b-9,seat+25],[inner+2,h-10]],
      ] : [
        heel, [[inner,seat+4],[b-4,seat+4],[shoulderX-3,h-8],[inner,h-8]],
      ];
      add(parent,"Hollow clamp",profile(mirror(clamp),length,cavities.map(mirror)),metal);
      const seal = [[gap-1,seat+1],[gap,seat+1],[gap,h-9],[gap-1,h-9]];
      add(parent,"Glass liner",profile(mirror(seal),length),gasket);
      const head = add(parent,sign > 0 ? "Socket head" : "Retaining nut",
        new T.CylinderGeometry(0.0062,0.0062,0.006,sign > 0 ? 32 : 6), metal);
      head.rotation.x = Math.PI/2;
      head.position.set(0,boltY/1000,sign*(b-7)/1000);
      const washer = add(parent,"Washer",new T.CylinderGeometry(0.007,0.007,0.001,32),gasket);
      washer.rotation.x = Math.PI/2;
      washer.position.set(0,boltY/1000,sign*(b-10.5)/1000);
    }
    const bolt = add(parent,"Clamp bolt",new T.CylinderGeometry(0.004,0.004,(2*b-14)/1000,24),gasket);
    bolt.rotation.x = Math.PI/2;
    bolt.position.y = boltY/1000;
    const socket = add(parent,"Hex socket",new T.CylinderGeometry(0.003,0.003,0.0005,6),gasket);
    socket.rotation.x = Math.PI/2;
    socket.position.set(0,boltY/1000,(b-4)/1000);
  }
  function cover(side) {
    const outline = [[r,0],[r,seat],[shoulder,h-3],[gap,h],[gap,h-5],[gap+2,h-5],
      [gap+2,h-2],[shoulder-1.5,h-5],[r-2,seat],[r-2,0]];
    add(insert(1,0),"Snap-on cover",profile(outline.map(([z,y])=>[side*z,y]),part ? 140 : 2980),metal);
  }
  function end(slotted, x) {
    const outline = [[-r,0],[r,0],[r,seat],[shoulder,h-3],[gap,h]];
    if (slotted) outline.push([gap,seat],[-gap,seat]);
    outline.push([-gap,h],[-shoulder,h-3],[-r,seat]);
    const holes = [-1,1].map(sign => Array.from({length:20},(_,i)=>[
      sign*(gap+8)+2*Math.cos(i*Math.PI/10),seat+9+2*Math.sin(i*Math.PI/10),
    ]));
    add(insert(slotted?3:2,x),"End plate",profile(outline,4,holes),metal);
  }
  if (part) {
    const index = parts.indexOf(part);
    if (index === 0) bracket(0);
    else if (index === 1) cover(1);
    else if (index >= 2) end(index === 3,0);
    return;
  }
  for (let i=0; i<9; i++) bracket((i-4)*0.354);
  cover(-1);
  cover(1);
  end(false,-1.492);
  end(true,1.492);
  const center = (seat+450)/1000;
  for (const x of [-0.99,0,0.99]) {
    box(rail,"Laminated glass panel",[x,center,0],[0.978,0.9,glass/1000],pane,0.0008);
    for (const sign of [-1,1]) {
      box(rail,"Polished pane edge",[x+sign*0.489,center,0],[0.001,0.9,glass/1000],edge,0.0002);
    }
  }
  for (const sign of [-1,1]) {
    box(rail,"Glazing wedge",[0,h/1000,sign*gap/1000],[2.98,0.005,0.002],gasket,0.0003);
  }
  const top = (seat+900)/1000;
  if (wide) box(rail,"Continuous handrail",[0,top,0],[3,0.042,0.063],metal);
  else {
    const handrail = add(rail,"Continuous handrail",new T.CylinderGeometry(0.025,0.025,3,48),metal);
    handrail.position.y = top;
    handrail.rotation.z = Math.PI/2;
  }
}
