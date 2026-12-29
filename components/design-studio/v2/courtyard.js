import * as T from "three";

export function breakfast({
  decor,
  box,
  disc,
  shape,
  material,
  resources,
  timber,
  porcelain,
  metal,
  cloth,
}) {
  const steel = material(0xc7c6bf, { metalness: 0.89, roughness: 0.28 });
  const coffee = material(0x402316, { roughness: 0.22 });
  const ceramic = material(0x607365, { roughness: 0.29 });
  const machine = new T.Group();
  machine.name = "Espresso machine";
  machine.position.set(-2.694, 0.925, -1.777);
  machine.rotation.y = 0.095;
  decor.add(machine);
  box(machine, metal, 0, 0.18, -0.095, 0.33, 0.36, 0.182, 0.022);
  box(machine, steel, 0, 0.295, 0.042, 0.34, 0.138, 0.287, 0.025);
  box(machine, metal, 0, 0.302, 0.185, 0.3, 0.083, 0.012, 0.006);
  box(machine, steel, 0, 0.023, 0.026, 0.331, 0.046, 0.378, 0.016);
  for (let i = 0; i < 9; i++)
    box(machine, metal, 0, 0.046, 0.05 + i * 0.018, 0.286, 0.002, 0.007, 0.001);
  for (const x of [-0.114, 0, 0.114]) {
    disc(machine, steel, x, 0.302, 0.199, 0.026, 0.021).rotation.x =
      Math.PI / 2;
    disc(machine, metal, x, 0.302, 0.21, 0.019, 0.002).rotation.x = Math.PI / 2;
    box(machine, porcelain, x, 0.314, 0.212, 0.002, 0.009, 0.001);
  }
  disc(machine, steel, 0, 0.206, 0.102, 0.057, 0.04, 0.047);
  disc(machine, metal, 0, 0.179, 0.103, 0.009, 0.018);
  const handle = disc(machine, metal, -0.091, 0.201, 0.145, 0.013, 0.16, 0.019);
  handle.rotation.set(0, 0.42, Math.PI / 2);
  disc(machine, metal, -0.067, 0.374, -0.055, 0.069, 0.022);
  disc(machine, coffee, -0.067, 0.418, -0.055, 0.076, 0.072, 0.054);
  disc(machine, metal, -0.067, 0.461, -0.055, 0.08, 0.014);
  function cup(parent, m, x, y, z, r) {
    const g = new T.LatheGeometry(
      [
        [0, 0],
        [0.024, 0],
        [0.029, 0.006],
        [0.039, 0.052],
        [0.04, 0.068],
        [0.036, 0.068],
        [0.033, 0.017],
        [0, 0.012],
      ].map(([a, b]) => new T.Vector2(a, b)),
      32,
    );
    resources.add(g);
    const body = shape(parent, g, m, x, y, z);
    body.rotation.y = r;
    const loop = new T.TorusGeometry(0.019, 0.0045, 8, 28);
    resources.add(loop);
    shape(body, loop, m, 0.041, 0.041, 0);
    disc(body, coffee, 0, 0.056, 0, 0.035, 0.001);
  }
  cup(machine, porcelain, 0, 0.048, 0.11, -0.18);
  cup(decor, ceramic, 0.852, 0.925, 0.89, 0.8);
  // Two bread boards with different profiles, leaned against the backsplash.
  const board = new T.Group();
  board.position.set(1.593, 0.927, -1.92);
  board.rotation.set(-0.235, -0.12, -0.1);
  decor.add(board);
  disc(board, timber, 0, 0.152, 0, 0.153, 0.024).rotation.x = Math.PI / 2;
  box(board, timber, 0, 0.321, 0, 0.056, 0.14, 0.022, 0.01);
  box(
    decor,
    timber,
    1.43,
    1.041,
    -1.848,
    0.235,
    0.242,
    0.019,
    0.009,
  ).rotation.set(-0.25, 0.135, 0.04);
  // Folded linen follows the eased edge of the worktop with a free hanging end.
  const mesh = new T.PlaneGeometry(1, 1, 42, 40);
  const { position, uv: coords } = mesh.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = coords.getX(i),
      v = coords.getY(i),
      s = v * 0.537;
    const crease =
      0.006 * Math.sin(u * 18 + v * 3) + 0.003 * Math.sin(u * 48 - v * 3);
    const turn = Math.min(Math.PI / 2, Math.max(0, (s - 0.29) / 0.024));
    const drop = Math.max(0, s - 0.29 - (0.024 * Math.PI) / 2);
    const y =
      0.937 -
      0.024 * (1 - Math.cos(turn)) -
      drop * (0.95 + 0.08 * u) +
      crease * Math.cos(turn);
    const z =
      -1.681 +
      Math.min(s, 0.29) +
      (0.024 + crease) * Math.sin(turn) +
      drop * 0.06;
    position.setXYZ(i, 1.104 + 0.235 * u + 0.035 * v, y, z);
    coords.setXY(i, u * 0.235, v * 0.537);
  }
  mesh.computeVertexNormals();
  const linen = cloth.clone();
  linen.color.set(0xb8afa0);
  linen.roughness = 0.97;
  linen.side = T.DoubleSide;
  resources.add(linen);
  resources.add(mesh);
  shape(decor, mesh, linen, 0, 0, 0).name = "Linen tea towel";
}
