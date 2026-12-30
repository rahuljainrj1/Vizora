"""Trusted Studio exports only. Run on a render host with
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/studio-render.py -- design.glb output [--video]
"""
import bpy, json, sys, math
from pathlib import Path
from mathutils import Matrix

source, dest, *flags = sys.argv[sys.argv.index("--")+1:]
out = Path(dest).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(source).resolve()))
scene = bpy.context.scene
frames = json.loads(next(o["vizoraFrames"] for o in scene.objects if "vizoraFrames" in o))
if not 1 <= len(frames) <= 1800:
    raise ValueError("Invalid tour length")
scene.world = bpy.data.worlds.new("Daylight")
scene.world.color = (.48,.52,.59)
scene.render.engine = "CYCLES"
preview = "--preview" in flags
scene.cycles.samples = 2 if preview else 96
scene.cycles.use_denoising = not preview
scene.render.resolution_x, scene.render.resolution_y = (320,180) if preview else (1920,1080)
scene.render.resolution_percentage = 100
scene.render.fps = 24
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.clip_start = .025
cam.data.sensor_fit = "VERTICAL"
for i,(matrix,fov) in enumerate(frames,1):
    cam.matrix_world = Matrix.Rotation(math.pi/2,4,'X') @ Matrix([matrix[j:j+4] for j in range(0,16,4)]).transposed()
    cam.data.lens = cam.data.sensor_height/(2*math.tan(math.radians(fov)/2))
    for prop in ("location","rotation_euler"):
        cam.keyframe_insert(data_path=prop,frame=i)
    cam.data.keyframe_insert(data_path="lens",frame=i)
scene.frame_set(len(frames))
scene.render.filepath = str(out/"design.png")
bpy.ops.render.render(write_still=True)
if "--video" in flags:
    scene.frame_end = len(frames)
    if hasattr(scene.render.image_settings,"media_type"):
        scene.render.image_settings.media_type = "VIDEO"
    else:
        scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.filepath = str(out/"tour.mp4")
    bpy.ops.render.render(animation=True)
