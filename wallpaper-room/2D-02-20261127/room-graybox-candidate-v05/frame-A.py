"""Open the v04 graybox with Blender and run this script to build A v05."""
import json
import math
import sys
import tempfile
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

out = Path(__file__).resolve().parent
views = out / "previews"
views.mkdir(exist_ok=True)
draft = "--draft" in sys.argv
scene = bpy.context.scene
obj = bpy.data.objects
rig = bpy.data.collections["05 阅读受光占位"]
cam = scene.camera
rig.hide_viewport = rig.hide_render = False
bpy.context.view_layer.update()


def refresh():
    bpy.context.view_layer.update()


def uv(point):
    v = world_to_camera_view(scene, cam, Vector(point))
    return v.x, v.y


def surface_material(part, label, color, roughness, specular):
    mat = part.active_material.copy()
    mat.name = label
    mat.diffuse_color = (*color, 1)
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Specular IOR Level"].default_value = specular
    return mat


def render(path):
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True, scene=scene.name)


def composition(image_path):
    # Pair the first visible surface with its actual graybox render pixel.
    im = bpy.data.images.load(str(image_path), check_existing=False)
    w, h = im.size
    pixels = list(im.pixels)
    bpy.data.images.remove(im)
    corners = cam.data.view_frame(scene=scene)
    lo_x, hi_x = min(v.x for v in corners), max(v.x for v in corners)
    lo_y, hi_y = min(v.y for v in corners), max(v.y for v in corners)
    dg = bpy.context.evaluated_depsgraph_get()
    surfaces = {}
    top = 0
    warm_wall = 0
    grid_w, grid_h = 200, 112
    for y in range(grid_h):
        v = (y + .5) / grid_h
        for x in range(grid_w):
            u = (x + .5) / grid_w
            world = cam.matrix_world @ Vector((lo_x + u * (hi_x-lo_x),
                                               lo_y + v * (hi_y-lo_y), corners[0].z))
            hit, _, normal, _, first, _ = scene.ray_cast(dg, cam.location, (world-cam.location).normalized())
            if not hit:
                continue
            name = first.name
            if name.startswith("窗外占位"):
                label = "visible_sky"
            elif name == "左墙":
                label = "left_wall"
            elif name.startswith("沙发扶手"):
                label = "armrest"
            elif name.startswith("沙发坐垫"):
                label = "seat"
            elif name.startswith(("坐姿 头部", "坐姿 鼻部")):
                label = "face_proxy"
                top = max(top, v)
            elif name.startswith("两页摊开"):
                label = "pages"
            else:
                continue
            i = (int(v*h)*w + int(u*w))*4
            lum = sum(a*b for a,b in zip(pixels[i:i+3], (.2126,.7152,.0722)))
            if label == "left_wall" and lum > .18 and pixels[i]-pixels[i+2] > .025:
                warm_wall += 1
            surfaces.setdefault(label, []).append(lum)
            if first.name=="沙发扶手" and normal.z > .55:
                surfaces.setdefault("left_armrest_top", []).append(lum)
    results = {}
    for label, values in surfaces.items():
        values.sort()
        results[label] = dict(frame_pct=round(len(values)*100/(grid_w*grid_h), 2),
                              luminance_p90=round(values[int(.9*(len(values)-1))], 4))
    results["headroom_pct"] = round((1-top)*100, 1)
    results["eye_x_pct"] = round(uv((-1.28,1.08,1.16))[0]*100, 1)
    results["book_x_pct"] = round(uv((-1.31,.92,.709))[0]*100, 1)
    results["warm_left_wall_frame_pct"] = round(warm_wall*100/(grid_w*grid_h),2)
    return results


previous = out.parent / "room-graybox-candidate-v04" / "previews" / "A-light-study.png"
before = {} if draft else composition(previous)
eye = Vector((-1.28,1.08,1.16))
cam.location = (-.77,-.79,1.67)
cam.rotation_euler = (Vector((-1.13,1.15,1.01)) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 32
cam.data.shift_x = cam.data.shift_y = 0
refresh()
ex, ey = uv(eye)
cam.data.shift_x = ex - .463
cam.data.shift_y = (ey - .613)*scene.render.resolution_y/scene.render.resolution_x
refresh()

# Swivel the reading arm about its fixed base to keep the shade at the
# frame edge and light the front of the reader in the wider composition.
lamp = obj["右端阅读灯"]
shade = obj["右端落地灯 可转灯罩"]
disc = obj["右端落地灯 漫射片"]
base = obj["右端落地灯 圆盘底座"].location.copy()
rot = Matrix.Rotation(math.radians(92), 3, "Z")
tip = base + rot @ (shade.location-base)
axis = (Vector((-1.31,.92,.80))-tip).normalized()
# Clock the housing slightly toward the camera so its warm inner lip reads
# against the night window. Both reflectors remain inside the opening.
axis = Matrix.Rotation(math.radians(13), 3, "Z") @ axis
angles = axis.to_track_quat("-Z","Y").to_euler()
shade.location, shade.rotation_euler = tip, angles
disc.location, disc.rotation_euler = tip + axis*.057, angles
lamp.location, lamp.rotation_euler = tip + axis*.083, angles
stem = obj["右端落地灯 弧臂"].data.splines[0].bezier_points
for knot in stem:
    knot.co = base + rot @ (knot.co-base)
stem[-1].co = tip - axis*.074
# Two reflectance lobes originate at the same reading lamp. The central
# beam aims at the paper. The soft upper falloff reaches the cheek.
def reflector(source, name, target, degrees, blend, power, radius):
    source.data = bpy.data.lights.new(name, "SPOT")
    source.data.color = (1,.76,.53)
    source.data.energy = power
    source.data.spot_size = math.radians(degrees)
    source.data.spot_blend = blend
    source.data.shadow_soft_size = radius
    source.rotation_euler = (Vector(target)-source.location).to_track_quat("-Z","Y").to_euler()

reflector(lamp, "阅读灯 纸面主束", (-1.31,.92,.72), 29,.66,165,.035)
upper = lamp.copy()
upper.name = "阅读灯 同灯头柔光"
lamp.users_collection[0].objects.link(upper)
reflector(upper, "阅读灯 上侧柔光", (-1.28,1.09,1.15), 38, .85,59,.09)
upper.light_linking.receiver_collection = rig
diffuser = obj["右端落地灯 漫射片"].active_material
next(n for n in diffuser.node_tree.nodes if n.type=="BSDF_PRINCIPLED").inputs["Emission Strength"].default_value = .36
cloth = surface_material(obj["沙发扶手"], "A05 扶手哑光织物", (.28,.26,.29), .96, .15)
for item in scene.objects:
    if item.name.startswith("沙发扶手"):
        item.active_material = cloth
face = surface_material(obj["坐姿 头部测光体"], "A05 脸部浅灰受光占位", (.54,.54,.54), .82, .26)
for name in ("坐姿 头部测光体", "坐姿 鼻部朝向", "坐姿 头颈"):
    obj[name].active_material = face
fabric = surface_material(obj["坐姿 躯干"], "A05 衣料中灰占位", (.22,.22,.22), .9, .2)
for item in rig.objects:
    if item.name.startswith(("坐姿 躯干", "坐姿 肩", "坐姿 大腿", "坐姿 小腿","坐姿 上臂")):
        item.active_material = fabric
refresh()
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.resolution_percentage = 60 if draft else 100
scene.cycles.samples = 16 if draft else 80
scene.cycles.use_denoising = True
if draft:
    render(Path(tempfile.gettempdir()) / "qh-A05-layout.png")
else:
    study = views / "A-light-study.png"
    render(study)
    after = composition(study)
    dg = bpy.context.evaluated_depsgraph_get()
    page_rays = {}
    for side, offset in (("left",-.074), ("right",.074)):
        vec = Vector((-1.31+offset,.92,.723))-lamp.location
        hit, _, _, _, first, _ = scene.ray_cast(dg, lamp.location, vec.normalized(), distance=vec.length-.006)
        page_rays[side] = first.name if hit else "clear"
    rig.hide_render = rig.hide_viewport = True
    refresh()
    render(views / "A-night.png")
    scene["review_stage"] = "A v05 沙发阅读构图与明暗审阅"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "GuQingHe-Room-Graybox-v05.blend"))
    (out / "A-framing-check.json").write_text(json.dumps({"v04": before, "v05": after,
        "v05_lamp_to_page_centres": page_rays,
        "sample": "200 x 112 camera rays; PNG display-linear Rec.709 luma; warm wall uses Y > 0.18 and R-B > 0.025"},
                                                        indent=2), encoding="utf-8")
