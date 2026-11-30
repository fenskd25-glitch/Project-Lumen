"""Independent room layout and camera guide. No character or production assets."""
import bpy
import json
import math
from mathutils import Vector
from pathlib import Path

OUT = Path(__file__).resolve().parent
PREVIEWS = OUT / 'previews'
PREVIEWS.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'METERS'
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new('GrayboxWorld')
scene.world.color = (0.77, 0.79, 0.82)
sh = scene.display.shading
sh.light = 'STUDIO'
sh.color_type = 'OBJECT'
sh.show_shadows = True
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.curvature_ridge_factor = 1.3
sh.curvature_valley_factor = 1.1
sh.show_object_outline = True
sh.object_outline_color = (0.15, 0.17, 0.20)
sh.background_type = 'WORLD'
scene.view_settings.view_transform = 'Standard'

palette = {
    'wall': (0.76, 0.77, 0.79, 1), 'floor': (0.57, 0.58, 0.60, 1),
    'sofa': (0.66, 0.62, 0.69, 1), 'desk': (0.58, 0.54, 0.50, 1),
    'window': (0.43, 0.58, 0.70, 1), 'frame': (0.31, 0.35, 0.40, 1),
    'bed': (0.74, 0.73, 0.76, 1), 'cloth': (0.66, 0.69, 0.72, 1),
    'rug': (0.71, 0.68, 0.72, 1), 'lamp': (0.86, 0.75, 0.51, 1),
    'A': (0.28, 0.49, 0.80, 1), 'B': (0.26, 0.64, 0.50, 1),
    'C': (0.91, 0.58, 0.22, 1), 'label': (0.08, 0.10, 0.14, 1),
}

def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

architecture = collection('01_房间结构_固定')
furniture = collection('02_家具占位_固定')
guides = collection('03_机位与灯位参考')
plan_only = collection('04_仅平面图标注')

def move_collection(obj, coll):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    coll.objects.link(obj)

def box(name, loc, dims, color, coll=furniture, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.color = palette.get(color, color)
    move_collection(o, coll)
    if bevel:
        mod = o.modifiers.new('仅体块圆角', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    return o

def cylinder(name, loc, radius, depth, color, coll=furniture):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=depth, location=loc)
    o = bpy.context.object
    o.name = name
    o.color = palette.get(color, color)
    move_collection(o, coll)
    return o

font_path = Path('C:/Windows/Fonts/msyh.ttc')
font = bpy.data.fonts.load(str(font_path)) if font_path.exists() else None

def plan_text(name, text, loc, size=0.15, color='label'):
    curve = bpy.data.curves.new(name, 'FONT')
    curve.body = text
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    curve.size = size
    if font:
        curve.font = font
    o = bpy.data.objects.new(name, curve)
    plan_only.objects.link(o)
    o.location = loc
    o.color = palette[color]
    return o

# Coordinates: X left/right, Y toward back wall/window, Z up; all in meters.
box('地板_4.8m乘4.0m', (0, 0, -0.075), (4.8, 4.0, 0.15), 'floor', architecture)
box('左墙', (-2.46, 0, 1.4), (0.12, 4.0, 2.8), 'wall', architecture)
box('右墙', (2.46, 0, 1.4), (0.12, 4.0, 2.8), 'wall', architecture)
# Real opening in the back wall, rather than a picture of a window on a solid wall.
box('后墙_窗左', (-1.875, 2.06, 1.4), (1.05, 0.12, 2.8), 'wall', architecture)
box('后墙_窗右', (1.475, 2.06, 1.4), (1.85, 0.12, 2.8), 'wall', architecture)
box('后墙_窗下', (-0.4, 2.06, 0.5375), (1.9, 0.12, 1.075), 'wall', architecture)
box('后墙_窗上', (-0.4, 2.06, 2.5625), (1.9, 0.12, 0.475), 'wall', architecture)
box('窗外占位_非最终窗景', (-0.4, 2.105, 1.7), (1.9, 0.015, 1.25), 'window', architecture)
for x in (-1.35, -0.4, 0.55):
    box('窗框_竖', (x, 1.98, 1.7), (0.055, 0.12, 1.3), 'frame', architecture)
for z in (1.075, 1.7, 2.325):
    box('窗框_横', (-0.4, 1.98, z), (1.95, 0.12, 0.055), 'frame', architecture)
box('窗台', (-0.4, 1.94, 1.04), (2.03, 0.30, 0.06), 'desk')

# Main reading seat, with the book intended to be supported by the lap in later art.
box('沙发底座', (0.05, 0.15, 0.24), (1.85, 0.90, 0.29), 'sofa', bevel=0.04)
box('沙发坐垫_接触基准Z0.46', (0.05, 0.03, 0.405), (1.57, 0.66, 0.11), 'sofa', bevel=0.045)
box('沙发靠背', (0.05, 0.51, 0.76), (1.85, 0.18, 0.63), 'sofa', bevel=0.05)
for x in (-0.805, 0.905):
    box('沙发扶手', (x, 0.11, 0.54), (0.14, 0.80, 0.42), 'sofa', bevel=0.04)
for x in (-0.65, 0.75):
    for y in (-0.12, 0.43):
        box('沙发脚', (x, y, 0.075), (0.08, 0.08, 0.15), 'frame')
box('茶几桌面', (0.12, -0.86, 0.44), (1.05, 0.52, 0.06), 'desk', bevel=0.025)
for x in (-0.28, 0.52):
    for y in (-1.02, -0.70):
        box('茶几脚', (x, y, 0.215), (0.065, 0.065, 0.43), 'desk')
box('地毯占位', (0.05, -0.32, 0.008), (2.35, 1.95, 0.016), 'rug')

# Desk along the left wall, with an independent chair and visible desk contact plane.
box('书桌桌面_Z0.74', (-1.405, -0.78, 0.705), (0.65, 1.35, 0.07), 'desk', bevel=0.015)
for x in (-1.64, -1.17):
    for y in (-1.34, -0.22):
        box('书桌脚', (x, y, 0.35), (0.07, 0.07, 0.70), 'desk')
box('书桌椅坐面_Z0.46', (-2.00, -0.78, 0.43), (0.50, 0.50, 0.06), 'cloth', bevel=0.025)
box('书桌椅靠背_面向房间内', (-2.27, -0.78, 0.76), (0.065, 0.50, 0.62), 'cloth', bevel=0.02)
for x in (-2.18, -1.82):
    for y in (-0.96, -0.60):
        box('书桌椅脚', (x, y, 0.21), (0.045, 0.045, 0.42), 'desk')
box('桌上纸本_仅物件落点', (-1.45, -0.78, 0.751), (0.30, 0.37, 0.014), 'bed')

# Window nook is accessible behind the sofa, rather than sitting inside its backrest.
box('窗边座底', (-0.45, 1.65, 0.23), (1.60, 0.60, 0.46), 'desk', bevel=0.02)
box('窗边坐垫_Z0.52', (-0.45, 1.65, 0.49), (1.57, 0.57, 0.06), 'cloth', bevel=0.025)

# Existing room elements remain proxies, not new finished furniture or activities.
box('书架柜体', (-1.94, 1.72, 0.91), (0.74, 0.42, 1.82), 'desk')
for z in (0.40, 0.82, 1.22, 1.62):
    box('书架层板', (-1.94, 1.46, z), (0.69, 0.12, 0.035), 'frame')
box('床架_保留原房间床位', (1.70, 0.70, 0.24), (1.10, 2.10, 0.32), 'desk', bevel=0.02)
box('床垫', (1.70, 0.70, 0.47), (1.08, 2.07, 0.20), 'bed', bevel=0.04)
box('床头', (1.70, 1.81, 0.75), (1.12, 0.08, 0.80), 'desk')
box('枕头占位', (1.70, 1.40, 0.62), (0.77, 0.40, 0.14), 'cloth', bevel=0.05)
box('边柜', (0.83, 1.35, 0.31), (0.48, 0.47, 0.62), 'desk', bevel=0.015)

def lamp(name, xy, base_z, height):
    x, y = xy
    cylinder(name + '_底座', (x, y, base_z + 0.015), 0.105, 0.03, 'frame')
    cylinder(name + '_灯杆', (x, y, base_z + height * 0.43), 0.016, height * 0.82, 'frame')
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.15, radius2=0.095,
                                    depth=0.18, location=(x, y, base_z + height))
    o = bpy.context.object
    o.name = name + '_灯罩'
    o.color = palette['lamp']
    move_collection(o, furniture)
    return [x, y, base_z + height - 0.02]

desk_light = lamp('书桌暖灯', (-1.40, -0.28), 0.74, 0.40)
side_light = lamp('沙发侧暖灯', (0.83, 1.35), 0.62, 0.43)
light_anchors = {'window_cool': [-0.4, 2.0, 1.7],
                 'desk_warm': desk_light, 'sofa_side_warm': side_light}
for name, loc in light_anchors.items():
    data = bpy.data.lights.new(name, 'AREA' if name == 'window_cool' else 'POINT')
    data.color = (0.55, 0.70, 1.0) if name == 'window_cool' else (1.0, 0.73, 0.43)
    data.energy = 60
    obj = bpy.data.objects.new(name, data)
    guides.objects.link(obj)
    obj.location = loc

camera_specs = {
    'A_sofa': {'label': 'A 沙发阅读', 'location': [0.15, -2.15, 1.35],
               'target': [0.10, 0.20, 0.80], 'lens_mm': 32},
    'B_desk': {'label': 'B 书桌', 'location': [-0.05, -1.65, 1.35],
               'target': [-1.90, -0.78, 1.02], 'lens_mm': 35},
    'C_window': {'label': 'C 窗边', 'location': [1.10, 0.60, 1.42],
                 'target': [-0.45, 1.62, 1.05], 'lens_mm': 38},
    'D_overview': {'label': 'D 总览参考', 'location': [0.0, -4.80, 2.25],
                   'target': [0.0, 0.25, 0.90], 'lens_mm': 29},
}
cameras = {}
for key, spec in camera_specs.items():
    data = bpy.data.cameras.new(spec['label'])
    data.lens = spec['lens_mm']
    data.sensor_width = 36
    data.clip_start = 0.02
    data.clip_end = 100
    obj = bpy.data.objects.new(key, data)
    guides.objects.link(obj)
    obj.location = spec['location']
    obj.rotation_euler = (Vector(spec['target']) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    obj['purpose'] = spec['label']
    cameras[key] = obj

# Top-down labels and arrows are hidden in actual camera previews.
for label, xy in [('沙发', (0.05, 0.15)), ('书桌', (-1.405, -0.78)),
                  ('窗边坐垫', (-0.45, 1.65)), ('床位保留', (1.70, 0.70)),
                  ('书架', (-1.94, 1.72)), ('茶几', (0.12, -0.86))]:
    plan_text('平面标注_' + label, label, (*xy, 2.9), 0.16)
plan_text('窗朝向', '窗／房间后侧 +Y', (-0.4, 2.23, 2.9), 0.15)
plan_text('宽度', '候选占位 4.8 m', (0, -2.48, 2.9), 0.15)
for key in ('A_sofa', 'B_desk', 'C_window'):
    spec = camera_specs[key]
    x, y, _ = spec['location']
    cylinder(key + '_平面机位', (x, y, 2.88), 0.075, 0.025, key[0], plan_only)
    target = Vector(spec['target'])
    direction = Vector((target.x - x, target.y - y, 0)).normalized()
    midpoint = Vector((x, y, 2.88)) + direction * 0.23
    arrow = box(key + '_平面朝向', midpoint, (0.045, 0.40, 0.025), key[0], plan_only)
    arrow.rotation_euler.z = math.atan2(-direction.x, direction.y)
    plan_text(key + '_文字', key[0], (x + 0.16, y - 0.03, 2.95), 0.16, key[0])

top_data = bpy.data.cameras.new('平面正交')
top_data.type = 'ORTHO'
top_data.ortho_scale = 5.75
top = bpy.data.objects.new('00_plan', top_data)
guides.objects.link(top)
top.location = (0, -0.1, 8)
top.rotation_euler = (Vector((0, -0.1, 0)) - top.location).to_track_quat('-Z', 'Y').to_euler()

manifest = {
    'status': 'Independent editable greybox candidate; not approved final room',
    'room_dimensions_m': [4.8, 4.0, 2.8],
    'coordinate_system': 'X horizontal, +Y back wall/window, +Z up; meters',
    'fixed_light_positions': light_anchors,
    'cameras': camera_specs,
    'contact_planes_m': {'sofa_seat': 0.46, 'desk_surface': 0.74,
                         'desk_chair_seat': 0.46, 'window_seat': 0.52},
    'seating_facing': {'sofa': [0, -1, 0], 'desk': [1, 0, 0],
                       'window': [0, -1, 0]},
    'window_opening': {'x_min': -1.35, 'x_max': 0.55,
                       'y': 2.0, 'z_min': 1.075, 'z_max': 2.325},
    'note': 'No character created. Workbench lighting only; light masks and painted contact corrections are not authored yet.'
}
(OUT / 'layout-and-cameras.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')

scene['review_stage'] = '灰盒布局／透视候选，不是正式效果图'
scene['character_policy'] = '未创建人物，未修改正式人物或壁纸'
plan_only.hide_render = False
scene.camera = top
scene.render.resolution_x = 1600
scene.render.resolution_y = 1500
scene.render.filepath = str(PREVIEWS / '00-plan.png')
sh.show_shadows = False
sh.show_cavity = False
bpy.ops.render.render(write_still=True)
sh.show_shadows = True
sh.show_cavity = True
plan_only.hide_render = True
for key in camera_specs:
    scene.camera = cameras[key]
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.filepath = str(PREVIEWS / (key + '.png'))
    bpy.ops.render.render(write_still=True)

scene.camera = cameras['A_sofa']
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_perspective = 'CAMERA'
            area.spaces.active.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'GuQingHe-Room-Graybox-v01.blend'))
print('GRAYBOX_SAVED', OUT / 'GuQingHe-Room-Graybox-v01.blend')
