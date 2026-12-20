# SPDX-License-Identifier: MIT
"""Open a local Voxel Lab GLB in a new Blender scene. See docs/blender.md."""
import argparse
import json
import struct
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="Local GLB from Voxel Lab")
    parser.add_argument("--blend", type=Path, required=True, help="Destination Blender file")
    parser.add_argument("--png", type=Path, help="Render a single preview as well")
    parser.add_argument("--frame", type=int, default=0, help="Zero-based pose to open")
    parser.add_argument("--fps", type=int, default=24, help="Match the source frame rate")
    parser.add_argument("--size", default="864x1080", help="Width x height in pixels")
    parser.add_argument("--samples", type=int, default=32, help="Cycles samples per pixel")
    parser.add_argument("--orbit", action="store_true", help="Circle the character once")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    try:
        args.width, args.height = map(int, args.size.lower().split("x"))
    except ValueError:
        parser.error("Use --size WIDTHxHEIGHT, for example 432x540")
    if not (64 <= args.width <= 8192 and 64 <= args.height <= 8192):
        parser.error("Width and height must each be 64 to 8192")
    if not (1 <= args.fps <= 120 and 1 <= args.samples <= 4096):
        parser.error("Use 1 to 120 fps and 1 to 4096 samples")
    for path, suffix in [(args.input, ".glb"), (args.blend, ".blend"), (args.png, ".png")]:
        if path and path.suffix.lower() != suffix:
            parser.error(f"Expected a {suffix} file")
    # Kit exports have one embedded buffer. Reject external file references.
    with args.input.open("rb") as f:
        magic, version, size, count, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic, version, kind) != (b"glTF", 2, b"JSON") or count > 4_194_304:
            parser.error("Expected a Voxel Lab GLB 2.0")
        if size != args.input.stat().st_size or size > 128 * 1024 * 1024:
            parser.error("Invalid GLB size")
        doc = json.loads(f.read(count))
        buffers = doc.get("buffers", [])
        if len(buffers) != 1 or "uri" in buffers[0] or doc.get("images"):
            parser.error("Only self-contained, vertex-colored GLBs are supported")
    return args


def studio(center, floor_z):
    # A radial cyclorama keeps the horizon out of view, even during a full orbit.
    origin = Vector((center.x, center.y, floor_z))
    profile = [(0.001, 0), (2.3, 0)]
    for i in range(1, 17):
        a = i * pi / 32
        profile.append((2.3 + 1.4 * sin(a), 1.4 * (1 - cos(a))))
    profile.append((3.7, 8))
    sides = 96
    ring = [(cos(2*pi*j/sides), sin(2*pi*j/sides)) for j in range(sides)]
    verts = [(r*x, r*y, z) for r, z in profile for x, y in ring]
    quads = [tuple(range(sides))]
    for i in range(len(profile)-1):
        for j in range(sides):
            a, b = i*sides + j, i*sides + (j+1) % sides
            quads.append((a, a+sides, b+sides, b))
    mesh = bpy.data.meshes.new("Charcoal sweep")
    mesh.from_pydata(verts, [], quads)
    for poly in mesh.polygons:
        poly.use_smooth = True
    sweep = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(sweep)
    sweep.location = origin
    mat = bpy.data.materials.new("Charcoal")
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (.035, .039, .052, 1)
    shader.inputs["Roughness"].default_value = .68
    mesh.materials.append(mat)

    def softbox(name, location, target, color, energy, width):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.shape, lamp.size, lamp.color, lamp.energy = "DISK", width, color, energy
        light = bpy.data.objects.new(name, lamp)
        bpy.context.scene.collection.objects.link(light)
        light.location = origin + Vector(location)
        light.rotation_euler = (origin + Vector(target) - light.location).to_track_quat("-Z", "Y").to_euler()

    softbox("Key", (-2.1, -2.7, 3.6), (0, 0, 1), (1, .88, .72), 250, 2.45)
    softbox("Fill", (2.4, -1.6, 2.0), (0, 0, 1), (.60, .75, 1), 100, 2.25)
    softbox("Golden rim", (1.3, 1.6, 2.8), (0, 0, 1.1), (1, .49, .055), 335, 1.35)
    softbox("Wall wash", (-1.1, 1.8, .65), (-1.2, 3.4, .9), (1, .32, .03), 62, 1.15)


def frame_actor(scene, meshes, orbit):
    # The points are the moving pieces' world-space bounds. Solve one camera
    # distance for the whole take, so a waving hand cannot pump the zoom.
    frames = range(scene.frame_start, scene.frame_end + 1)
    bounds = []
    for frame in frames:
        scene.frame_set(frame)
        bounds.append([m.matrix_world @ Vector(p) for m in meshes for p in m.bound_box])
    axes = list(zip(*(p for corners in bounds for p in corners)))
    center = Vector([(max(axis) + min(axis)) / 2 for axis in axes])
    floor = min(0, min(axes[2]))
    data = bpy.data.cameras.new("Portrait")
    data.sensor_fit, data.sensor_height, data.lens = "VERTICAL", 32, 68
    camera = bpy.data.objects.new("Portrait", data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    aspect = scene.render.resolution_x / scene.render.resolution_y
    distance = .4
    moves = []
    for i, corners in enumerate(bounds):
        t = i / max(1, len(bounds)-1)
        ease = (1 - cos(pi*t))/2
        yaw = radians(14) + (2*pi*i/len(bounds) if orbit else -radians(10)*ease)
        pitch = radians(9 - (0 if orbit else ease*2))
        normal = Vector((sin(yaw)*cos(pitch), -cos(yaw)*cos(pitch), sin(pitch)))
        right = Vector((cos(yaw), sin(yaw), 0))
        up = normal.cross(right)
        moves.append((normal, 1 if orbit else 1.045 - .045*ease))
        for p in corners:
            v = p - center
            extent = max(abs(v.dot(right))/aspect, abs(v.dot(up)))
            distance = max(distance, v.dot(normal) + 2*data.lens*extent/(data.sensor_height*.86))
    # Keep the camera near plane inside the curved backdrop for long lenses.
    data.clip_start = max(.02, distance - 1.9)
    for frame, (normal, scale) in zip(frames, moves):
        camera.location = center + normal*distance*scale
        camera.rotation_euler = (-normal).to_track_quat("-Z", "Y").to_euler("XYZ", camera.rotation_euler)
        camera.keyframe_insert("location", frame=frame)
        camera.keyframe_insert("rotation_euler", frame=frame)
    studio(center, floor)


def main():
    args = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    render = scene.render
    # The importer translates glTF seconds to frames at the current scene FPS.
    render.fps, render.fps_base = args.fps, 1
    render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 1
    scene.cycles.use_denoising = False  # Works on CPU builds without OpenImageDenoise.
    render.resolution_x, render.resolution_y = args.width, args.height
    render.resolution_percentage = 100
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    render.filepath = "//frames/shot-"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("Studio ambience")
    scene.world.color = (.12, .13, .17)
    if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(args.input.resolve())):
        raise RuntimeError("GLB import failed")
    meshes = [o for o in scene.objects if o.type == "MESH"]
    if not meshes:
        raise ValueError("GLB has no mesh parts")
    end = round(max((a.frame_range[1] for a in bpy.data.actions), default=0))
    if end > 7200 or not 0 <= args.frame <= end:
        raise ValueError(f"Choose a frame from 0 to {end}. Maximum clip length is 7201 frames.")
    scene.frame_start, scene.frame_end = 0, end
    frame_actor(scene, meshes, args.orbit)
    scene.frame_set(args.frame)
    bpy.ops.object.select_all(action="DESELECT")
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.overlay.show_overlays = False
    args.blend.parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve())):
        raise RuntimeError("Could not save the Blender scene")
    if args.png:
        args.png.parent.mkdir(parents=True, exist_ok=True)
        render.filepath = str(args.png.resolve())
        if "FINISHED" not in bpy.ops.render.render(write_still=True):
            raise RuntimeError("Could not render the still")


if __name__ == "__main__":
    main()
