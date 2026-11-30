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


# Compact revision. Furniture retains human-scale heights; the room is not
# obtained by scaling every object. +Y remains the fixed window wall.
W, D, H = 4.2, 3.8, 2.7
box('地板_4.2m乘3.8m', (0, 0, -.075), (W, D, .15), 'floor', architecture)
box('左墙', (-2.16, 0, H / 2), (.12, D, H), 'wall', architecture)
box('右墙', (2.16, 0, H / 2), (.12, D, H), 'wall', architecture)
box('后墙_窗左', (-1.65, 1.96, H/2), (.9, .12, H), 'wall', architecture)
box('后墙_窗右', (1.30, 1.96, H/2), (1.6, .12, H), 'wall', architecture)
box('后墙_窗下', (-.35, 1.96, .525), (1.7, .12, 1.05), 'wall', architecture)
box('后墙_窗上', (-.35, 1.96, 2.50), (1.7, .12, .40), 'wall', architecture)
box('窗外占位_非最终窗景', (-.35, 2.005, 1.675), (1.7, .015, 1.25), 'window', architecture)
for x in (-1.2, -.35, .5):
    box('窗框_竖', (x, 1.88, 1.675), (.055, .12, 1.30), 'frame', architecture)
for z in (1.05, 1.675, 2.3):
    box('窗框_横', (-.35, 1.88, z), (1.75, .12, .055), 'frame', architecture)
box('窗台', (-.35, 1.84, 1.015), (1.83, .30, .06), 'desk')

sofa_center = Vector((-.05, .10, 0))
sofa_angle = math.radians(-25)
def sofa_point(x, y, z):
    return (sofa_center.x + x * math.cos(sofa_angle) - y * math.sin(sofa_angle),
            sofa_center.y + x * math.sin(sofa_angle) + y * math.cos(sofa_angle), z)

def sofa_box(name, loc, dims, bevel=0):
    obj = box(name, sofa_point(*loc), dims, 'sofa', bevel=bevel)
    obj.rotation_euler.z = sofa_angle
    return obj

# 1.65 m compact two-seat sofa. Seating plane stays at 0.46 m.
sofa_box('沙发底座_转向25度', (0, 0, .24), (1.65, .90, .29), .04)
sofa_box('沙发坐垫_接触Z0.46', (0, -.12, .405), (1.37, .66, .11), .045)
sofa_box('沙发靠背', (0, .36, .76), (1.65, .18, .63), .05)
for x in (-.755, .755):
    sofa_box('沙发扶手', (x, -.04, .54), (.14, .80, .42), .04)
for x in (-.62, .62):
    for y in (-.27, .28):
        obj = box('沙发脚', sofa_point(x, y, .075), (.08, .08, .15), 'frame')
        obj.rotation_euler.z = sofa_angle

# Offset the coffee table clear of the desk, with a continuous rug reaching
# the bed-foot zone. No invented use-history props are added.
table = box('小茶几桌面', (.05, -.95, .44), (.90, .46, .06), 'desk', bevel=.025)
table.rotation_euler.z = sofa_angle
for x in (-.32, .32):
    for y in (-.14, .14):
        px = .05 + x*math.cos(sofa_angle) - y*math.sin(sofa_angle)
        py = -.95 + x*math.sin(sofa_angle) + y*math.cos(sofa_angle)
        box('茶几脚', (px, py, .215), (.065, .065, .43), 'desk')
box('地毯_连接沙发与床前', (.25, -.45, .008), (2.65, 2.25, .016), 'rug')

# The desk sitter faces +X. Camera B looks west, so the wall and shelves
# become the background without a chair back covering the face.
box('书桌桌面_Z0.74', (-1.20, -1.25, .705), (.65, 1.15, .07), 'desk', bevel=.015)
for x in (-1.435, -.965):
    for y in (-1.73, -.77):
        box('书桌脚', (x, y, .35), (.07, .07, .70), 'desk')
box('书桌椅坐面_Z0.46', (-1.80, -1.25, .43), (.50, .50, .06), 'cloth', bevel=.025)
box('书桌椅靠背_面向房间内', (-2.07, -1.25, .76), (.065, .50, .62), 'cloth', bevel=.02)
for x in (-1.98, -1.62):
    for y in (-1.43, -1.07):
        box('书桌椅脚', (x, y, .21), (.045, .045, .42), 'desk')
box('桌上纸本_接触占位', (-1.20, -1.25, .751), (.30, .37, .014), 'bed')
for z in (1.45, 1.93):
    box('左墙书架_层板', (-2.005, -.85, z), (.19, 1.72, .055), 'desk')
    for i, y in enumerate((-1.5, -1.28, -1.05, -.82, -.6, -.38, -.15)):
        height = (.23, .28, .20)[i % 3]
        box('书架书本占位', (-1.99, y, z+.0275+height/2), (.15, .12, height),
            'cloth' if i % 2 else 'sofa')

box('窗边座底', (-.45, 1.60, .23), (1.45, .60, .46), 'desk', bevel=.02)
box('窗边坐垫_Z0.52', (-.45, 1.60, .49), (1.42, .57, .06), 'cloth', bevel=.025)
box('床架_仅作中景', (1.50, .65, .24), (1.10, 2.10, .32), 'desk', bevel=.02)
box('床垫', (1.50, .65, .47), (1.08, 2.07, .20), 'bed', bevel=.04)
box('床头', (1.50, 1.76, .75), (1.12, .08, .80), 'desk')
box('枕头占位', (1.50, 1.35, .62), (.77, .40, .14), 'cloth', bevel=.05)
box('床边矮柜', (.67, 1.55, .31), (.42, .47, .62), 'desk', bevel=.015)

def lamp(name, xy, base_z, height):
    x, y = xy
    cylinder(name+'_底座', (x, y, base_z+.015), .09, .03, 'frame')
    cylinder(name+'_灯杆', (x, y, base_z+height*.43), .016, height*.82, 'frame')
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=.14, radius2=.09,
                                  depth=.18, location=(x, y, base_z+height))
    obj = bpy.context.object
    obj.name = name+'_灯罩'
    obj.color = palette['lamp']
    move_collection(obj, furniture)
    return [x, y, base_z+height-.02]

light_anchors = {
    'window_cool': [-.35, 1.90, 1.675],
    'desk_warm': lamp('书桌暖灯', (-1.20, -.83), .74, .4),
    'bedside_warm': lamp('床边暖灯', (.67, 1.55), .62, .43),
}
for name, loc in light_anchors.items():
    data = bpy.data.lights.new(name, 'AREA' if name == 'window_cool' else 'POINT')
    data.color = (.55, .70, 1) if name == 'window_cool' else (1, .73, .43)
    data.energy = 60
    obj = bpy.data.objects.new(name, data)
    guides.objects.link(obj)
    obj.location = loc

camera_specs = {
    'A_sofa': {'label': 'A 窗向侧面阅读', 'location': [1.30, -1.35, 1.45],
               'target': [-.05, .03, .92], 'lens_mm': 32,
               'purpose': '看向后窗，以约侧面角度观察沙发阅读位置'},
    'B_desk': {'label': 'B 左墙书桌', 'location': [.50, -1.45, 1.40],
               'target': [-1.80, -1.25, 1.02], 'lens_mm': 38,
               'purpose': '朝左墙，背景为墙面与书架，前景为书桌'},
    'C_depth': {'label': 'C 斜穿室内纵深', 'location': [-.60, -1.55, 1.65],
                'target': [.85, .85, .80], 'lens_mm': 25,
                'purpose': '斜看室内，沙发侧面前景、床与窗边中景'},
    'D_overview': {'label': 'D 总览参考', 'location': [0, -4.50, 2.25],
                   'target': [0, .20, .90], 'lens_mm': 30,
                   'purpose': '仅交代整体布局，不作为日常唯一画面'},
}
cameras = {}
for key, spec in camera_specs.items():
    data = bpy.data.cameras.new(spec['label'])
    data.lens, data.sensor_width = spec['lens_mm'], 36
    data.clip_start, data.clip_end = .02, 100
    obj = bpy.data.objects.new(key, data)
    guides.objects.link(obj)
    obj.location = spec['location']
    obj.rotation_euler = (Vector(spec['target'])-obj.location).to_track_quat('-Z','Y').to_euler()
    obj['purpose'] = spec['purpose']
    cameras[key] = obj

# Plan arrows identify camera directions and sofa facing unambiguously.
for label, xy in [('沙发 -25°', (-.05, .10)), ('书桌', (-1.20, -1.25)),
                  ('窗边', (-.45, 1.60)), ('床／中景', (1.50, .65))]:
    plan_text('标注_'+label, label, (*xy, 2.9), .14)
plan_text('窗口朝向', '窗／后侧 +Y', (-.35, 2.17, 2.9), .14)
plan_text('尺寸', '4.2 m × 3.8 m  /  15.96 m²', (0, -2.23, 2.9), .14)
facing = Vector((math.sin(sofa_angle), -math.cos(sofa_angle), 0))
arrow = box('沙发朝向', sofa_center+facing*.45+Vector((0,0,2.87)),
            (.055,.45,.025), 'A', plan_only)
arrow.rotation_euler.z = sofa_angle
plan_text('沙发朝向说明', '坐向', (*sofa_point(0,-.8,2.94)[:2],2.94), .12, 'A')
for key in ('A_sofa','B_desk','C_depth'):
    x,y,_ = camera_specs[key]['location']
    cylinder(key+'_平面机位',(x,y,2.88),.075,.025,key[0],plan_only)
    target = Vector(camera_specs[key]['target'])
    direction = Vector((target.x-x,target.y-y,0)).normalized()
    arrow = box(key+'_平面朝向',Vector((x,y,2.88))+direction*.24,
                (.045,.42,.025),key[0],plan_only)
    arrow.rotation_euler.z = math.atan2(-direction.x,direction.y)
    plan_text(key+'_文字',key[0],(x+.15,y-.06,2.95),.16,key[0])

top_data = bpy.data.cameras.new('平面正交')
top_data.type, top_data.ortho_scale = 'ORTHO', 5.05
top = bpy.data.objects.new('00_plan',top_data)
guides.objects.link(top)
top.location = (0,-.1,8)
top.rotation_euler = (Vector((0,-.1,0))-top.location).to_track_quat('-Z','Y').to_euler()

head = Vector(sofa_point(0,-.12,1.4))
viewer = Vector(camera_specs['A_sofa']['location'])-head
viewer.z = 0
view_angle = math.degrees(math.acos(max(-1,min(1,viewer.normalized().dot(facing)))))
manifest = {
    'status': 'Independent greybox v02; static layout review only',
    'room_dimensions_m': [W,D,H], 'floor_area_m2': W*D,
    'v01_floor_area_m2': 19.2,
    'floor_area_reduction_percent': round((1-W*D/19.2)*100,2),
    'coordinate_system': '+X right, +Y window wall, +Z up; meters',
    'fixed_light_positions': light_anchors, 'cameras': camera_specs,
    'contact_planes_m': {'sofa_seat':.46,'desk_surface':.74,'desk_chair_seat':.46,'window_seat':.52},
    'sofa': {'center': list(sofa_center),'width_m':1.65,'rotation_z_deg':-25,
             'facing_vector': list(facing),'A_horizontal_face_view_angle_deg':round(view_angle,2)},
    'bed_policy': 'Midground furnishing only; no bed character/activity camera added',
    'floor_treatment': 'Continuous rug across sofa and bed-foot area; no fabricated activity traces',
    'window_opening': {'x_min':-1.2,'x_max':.5,'y':1.9,'z_min':1.05,'z_max':2.3},
    'note': 'Workbench composition previews. No character, contact anatomy or final cold/warm lighting created.'
}
(OUT/'layout-and-cameras.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
scene['review_stage'] = '灰盒v02：紧凑布局与机位方向审阅'
scene['character_policy'] = '未创建人物，未修改冻结模型或正式壁纸'
plan_only.hide_render = False
scene.camera = top
scene.render.resolution_x, scene.render.resolution_y = 1600,1500
scene.render.filepath = str(PREVIEWS/'00-plan.png')
sh.show_shadows = sh.show_cavity = False
bpy.ops.render.render(write_still=True)
sh.show_shadows = sh.show_cavity = True
plan_only.hide_render = True
for key in camera_specs:
    scene.camera = cameras[key]
    scene.render.resolution_x, scene.render.resolution_y = 1600,900
    scene.render.filepath = str(PREVIEWS/(key+'.png'))
    bpy.ops.render.render(write_still=True)
scene.camera = cameras['A_sofa']
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_perspective = 'CAMERA'
            area.spaces.active.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'GuQingHe-Room-Graybox-v02.blend'))
print('GRAYBOX_V02_SAVED', OUT)
