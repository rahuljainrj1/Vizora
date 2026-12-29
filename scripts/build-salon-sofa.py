"""Rebuild the two-seat salon sofa with Blender 5 in background mode."""
import bpy
from math import sin, cos, pi, exp, copysign
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
for name, color, rough, metal in [
    ("Velour", (0.064, .148, .139), .79, 0),
    ("Cord", (.037, .084, .073), .86, 0),
    ("Walnut", (.065, .027, .012), .34, 0),
    ("Bronze", (.47, .27, .10), .32, .86),
    ("Clay linen", (.36, .112, .055), .93, 0),
    ("Flax", (.54, .37, .23), .94, 0),
]:
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.roughness, m.metallic = rough, metal
    m.use_nodes = True
    inputs = m.node_tree.nodes.get("Principled BSDF").inputs
    inputs["Base Color"].default_value = (*color, 1)
    inputs["Metallic"].default_value = metal
    inputs["Roughness"].default_value = rough
    materials[name] = m


def finish(obj, name, mat):
    obj.name = name
    obj.data.materials.append(materials[mat])
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def padded(name, pos, dims, radius, mat="Velour"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = finish(bpy.context.object, name, mat)
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Rolled edge", 'BEVEL')
    mod.width, mod.segments = radius, 6
    obj.modifiers.new("Panel normals", 'WEIGHTED_NORMAL')
    return obj


def grid(name, mat, nx, ny, sample, size):
    points = [sample(i/nx, j/ny) for j in range(ny+1) for i in range(nx+1)]
    faces = [(i, i+1, i+nx+2, i+nx+1) for i in range(ny*(nx+1)) if i%(nx+1)<nx]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        j, i = divmod(loop.vertex_index, nx+1)
        uv.data[loop.index].uv = (size[0]*i/nx, size[1]*j/ny)
    obj = finish(bpy.data.objects.new(name, mesh), name, mat)
    bpy.context.collection.objects.link(obj)
    return obj


def turned(name, x, y, profile, mat):
    def point(u, v):
        z, r = profile[round(v*(len(profile)-1))]
        return x+r*cos(2*pi*u), y+r*sin(2*pi*u), z
    grid(name, mat, 24, len(profile)-1, point, (.21, .15))


def cord(path, name, mat="Cord", radius=.0028):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth, curve.bevel_resolution = radius, 1
    line = curve.splines.new('POLY')
    line.points.add(len(path)-1)
    for p, point in zip(line.points, path):
        p.co = (*point, 1)
    line.use_cyclic_u = True
    obj = bpy.data.objects.new(name, curve)
    curve.materials.append(materials[mat])
    bpy.context.collection.objects.link(obj)


padded("Recessed apron", (0, 0, .153), (1.88, .81, .054), .018, "Walnut")
padded("Lower rail", (0, 0, .221), (1.936, .85, .115), .038)
padded("Rear shell", (0, .326, .555), (1.926, .215, .652), .085)

# A sprung back with two shallow rows of hand-pulled buttons.
buttons = [(i * .24 + offset, z) for z, offset in [(.588, -.06), (.754, .06)]
           for i in range(-3, 4)]


def tuck(u, v):
    x, z = 1.696*(u-.5), .362+v*.503
    edge = min(1, v*10, (1-v)*10, u*28, (1-u)*28)
    edge = (1 - (1-edge)**2)**.5
    pull = 0
    for cx, cz in buttons:
        dx, dz = x-cx, z-cz
        radial = exp(-390*(dx*dx+dz*dz))
        pinch = exp(-3800*(abs(dx)-1.24*abs(dz))**2)
        pull += radial*(.022 + .006*pinch)
    crown = .028*sin(pi*v) + .002*sin(32*x+3*v)*v**4
    return x, .228-edge*(.133-.077*v+crown-pull), z


grid("Tailored back", "Velour", 192, 80, tuck, (1.7, .54))
for cx, cz in buttons:
    x, y, z = tuck(cx/1.696+.5, (cz-.362)/.503)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.012,
                                         location=(x, y-.011, z))
    finish(bpy.context.object, "Covered button", "Velour").scale.y = .55


def power(t, k):
    return 0 if abs(t) < 1e-10 else copysign(abs(t)**k, t)


for side in (-1, 1):
    for end in (-1, 1):
        x, y = side*.837, end*.326
        turned("Ferrule", x, y, [(0, 0), (0, .026), (.023, .029)], "Bronze")
        turned("Turned oak", x, y, [(.022, .029), (.077, .035), (.084, .04),
               (.091, .033), (.098, .041), (.113, .046), (.135, .047)], "Walnut")
    padded("Arm", (side*.89, .002, .451), (.176, .851, .466), .074)
    # Follow the quarter-round bevel at the front of each arm.
    path = []
    for sx, sz, start in [(1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)]:
        for step in range(13):
            angle = (start + step/12)*pi/2
            path.append((side*.89 + sx*.014 + .061*cos(angle),
                         -.392, .451 + sz*.159 + .061*sin(angle)))
    cord(path, "Arm panel welt", "Cord", .0022)
    # The cushion envelope runs continuously from the underside to the
    # crown. Piping follows the same surface so it cannot float at corners.
    def seat(u, v):
        a, b = 2*pi*u, pi*(v-.5)
        x = power(cos(a), .155)*power(cos(b), .34)
        y = power(sin(a), .168)*power(cos(b), .34)
        z = power(sin(b), .46)
        loft = max(0, z)*(1-x*x)*(1-y*y)
        fold = .004*sin(30*x+side*y*5)*exp(-20*(y+.82)**2)*max(0, z)
        pressure = .032*exp(-5*((x+.24)**2+(y-.03)**2)) if side < 0 else 0
        # Compression below the lumbar pillow and short folds near the welt.
        if side > 0:
            pressure = .027*exp(-6*((x+.08)**2+(y+.09)**2))
        fold += .0045*sin(23*x+side*3*z)*exp(-12*(y+.95)**2-4*(z-.34)**2)
        # The cover gathers where the insert presses into the seat.
        edge = exp(-22*(abs(x)-.66)**2 - 9*y*y)
        fold += .004*edge*sin(35*y + 8*x + side)*max(0, z)
        return side*.399+.397*x, -.113+.322*y, .355+.09*z+(.036-pressure)*loft+fold

    grid("Box cushion", "Velour", 128, 44, seat, (2.8, .87))
    for row in (16, 28):
        cord([seat(i/128, row/44) for i in range(128)], "Welt")

# Two panels share a pinched perimeter. The bottom edge compresses into
# the seat, while short diagonal tension folds radiate from the corners.
def linen(x, z, face):
    edge = max(0, (1-x*x)*(1-z*z))
    tension = .009*sin(31*x+8*z)*z**6 + .007*sin(27*z-6*x)*x**6
    dent = exp(-38*(x+.21)**2)*max(z, 0)**4
    fold = exp(-105*(abs(x)-.66*abs(z)-.20)**2)*abs(x*z)
    depth = .122*edge**.48 + (tension-.042*fold)*min(1, 14*edge)
    height = z*(.166+.017*x*x)-.021*dent-.021*x
    return (-.494+.263*x*(1+.065*z*z)+.026*z,
            -.104+.071*z+.013*x+.011*sin(4*x+z)*z*z+face*depth,
            .615+max(-.174, height))


grid("Flax face", "Flax", 76, 48, lambda u,v: linen(2*u-1, 2*v-1, -1), (.55,.37))
grid("Flax rear", "Flax", 76, 48, lambda u,v: linen(1-2*u, 2*v-1, 1), (.55,.37))
edge = [i/32-1 for i in range(64)]
cord([linen(t,-1,0) for t in edge]+[linen(1,t,0) for t in edge]+
     [linen(-t,1,0) for t in edge]+[linen(-1,-t,0) for t in edge],
     "Flax piping", "Flax", .0026)

# Smaller lumbar cushion, angled away from the throw.
def lumbar(x, z, face):
    fill = max(0, (1-x*x)*(1-z*z))
    crease = .022*exp(-54*(x+.37-.24*z)**2)*max(z, 0)**2
    depth = (.103-crease)*fill**.48 + .006*sin(24*x+5*z)*fill*z*z
    depth += .005*sin(27*z + 7*x)*abs(x)**5*min(1, fill*15)
    return (.366+.259*x-.018*z,
            -.143+.037*x+.045*z+face*depth,
            .586+.127*z+.013*x-.019*exp(-14*(x-.27)**2)*max(z, 0)**3)


grid("Lumbar face", "Clay linen", 56, 32, lambda u,v: lumbar(2*u-1, 2*v-1, -1), (.52,.26))
grid("Lumbar back", "Clay linen", 56, 32, lambda u,v: lumbar(1-2*u, 2*v-1, 1), (.52,.26))
cord([lumbar(t,-1,0) for t in edge]+[lumbar(1,t,0) for t in edge]+
     [lumbar(-t,1,0) for t in edge]+[lumbar(-1,-t,0) for t in edge],
     "Lumbar seam", "Clay linen", .002)

bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.convert(target='MESH')
# Batch by finish for the real-time renderer.
for mat in materials.values():
    bpy.ops.object.select_all(action='DESELECT')
    group = [o for o in bpy.context.scene.objects if o.active_material == mat]
    for o in group:
        o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    bpy.ops.object.join()
    group[0].name = mat.name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

out = Path(__file__).resolve().parents[1] / 'public/models/salon.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True)
