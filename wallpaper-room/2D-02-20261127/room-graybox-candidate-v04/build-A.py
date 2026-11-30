"""Run in Blender with v03 loaded. Save and render only the v04 candidate."""
import bpy
import math
import json
import tempfile
from pathlib import Path
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view

out = Path(__file__).resolve().parent
previews = out / 'previews'
previews.mkdir(exist_ok=True)
layout = bpy.data.scenes['01 房间灰盒']
scene = bpy.data.scenes['02 A夜景光位']
bpy.context.window.scene = scene
objects = bpy.data.objects
furniture = bpy.data.collections['02_家具占位_固定']
guides = bpy.data.collections['03_机位与灯位参考']
plan = bpy.data.collections['04_仅平面图标注']
for obj in list(plan.objects):
    objects.remove(obj, do_unlink=True)
objects.remove(objects['中性受光球_脸部中心'], do_unlink=True)
sofa_center = Vector((-1.05, 1.33, 0))
rotation = Matrix.Rotation(math.radians(25), 3, 'Z')
for obj in list(furniture.objects):
    if obj.name.startswith('沙发') and '关节' not in obj.name:
        obj.location = sofa_center + rotation @ (obj.location - Vector((-.05,.1,0)))
        obj.rotation_euler.z = 0
        obj.name = obj.name.replace('_转向25度', '_平行窗墙')
    elif obj.name in ('窗边座底', '窗边坐垫_Z0.52'):
        obj.location.x = .32
        obj.dimensions.x = .87 if obj.name == '窗边座底' else .84
    elif obj.name == '床边矮柜' or obj.name.startswith('床边暖灯'):
        obj.location.y -= 1.15
objects['bedside_warm'].location.y -= 1.15
sill = objects['窗台']
sill.location.y, sill.dimensions.y = 1.90, .12
for obj in furniture.objects:
    if obj.name.startswith(('小茶几','茶几脚')):
        obj.location = Vector((-.96,.12,0)) + rotation @ (obj.location - Vector((.05,-.95,0)))
        obj.rotation_euler.z += math.radians(25)
objects['地毯_连接沙发与床前'].location.xy = (-.22,.05)
objects['desk_warm_key'].hide_render = True
objects['bedside_warm'].data.energy = 1
window = objects['window_cool']
window.data.energy = 6

def material(name, color, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color,1)
    m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*color,1)
    shader.inputs['Roughness'].default_value = .78
    if emission:
        shader.inputs['Emission Color'].default_value = (*color,1)
        shader.inputs['Emission Strength'].default_value = emission
    return m

metal = material('落地灯 暗黄铜', (.22,.155,.09))
shade_mat = material('落地灯 哑光外壳', (.47,.36,.245))
lining = material('落地灯 暖白内衬', (.79,.67,.48))
diffuser = material('落地灯 发光面', (1,.71,.42), 2.0)
neutral = material('测光占位 中灰', (.32,.32,.32))
paper = material('书页 暖白漫反射', (.77,.74,.66))
cover = material('书封 灰紫', (.23,.18,.22))
rig = bpy.data.collections.new('05 阅读受光占位')
scene.collection.children.link(rig)
def put(obj, name, collection, mat):
    for group in list(obj.users_collection):
        group.objects.unlink(obj)
    collection.objects.link(obj)
    obj.name = name
    obj.data.materials.append(mat)
    obj.color = mat.diffuse_color
    return obj

def ellipsoid(name, pos, radii, mat, tip=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,location=pos)
    o = put(bpy.context.object,name,rig,mat)
    o.scale, o.rotation_euler.x = radii,tip
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o

def cylinder(name, pos, radius, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=radius,depth=depth,location=pos)
    return put(bpy.context.object,name,furniture,mat)

def mesh(name, vertices, faces, mat, coll):
    m = bpy.data.meshes.new(name)
    m.from_pydata(vertices,[],faces)
    m.update()
    o = objects.new(name,m)
    return put(o,name,coll,mat)

person_x = -1.28
eye = Vector((person_x,1.08,1.16))
book = Vector((-1.31,.92,.709))
shade = Vector((-.52,1.28,1.32))
aim = (book-shade).normalized()
window.rotation_euler = (eye-window.location).to_track_quat('-Z','Y').to_euler()
base = Vector((-.115,1.10,.022))
cylinder('右端落地灯 圆盘底座',base,.096,.044,metal)
curve = bpy.data.curves.new('向人侧探出的弧形灯臂','CURVE')
curve.dimensions='3D'
curve.bevel_depth=.012
curve.bevel_resolution=3
curve.resolution_u=24
spline=curve.splines.new('BEZIER')
points=[base,Vector((base.x,base.y,1.10)),Vector((-.16,1.13,1.39)),
        Vector((-.30,1.20,1.44)),shade-aim*.074]
spline.bezier_points.add(len(points)-1)
for bp,point in zip(spline.bezier_points,points):
    bp.co=point
    bp.handle_left_type=bp.handle_right_type='AUTO'
spline.bezier_points[0].handle_right_type='VECTOR'
put(objects.new('灯臂',curve),'右端落地灯 弧臂',furniture,metal)
# Hollow directional shade. The opening and emitter point along the same ray.
verts=[]
profile=[(-.068,.137),(-.055,.136),(-.018,.129),(.022,.111),(.056,.083),(.079,.043),
         (.075,.039),(.052,.078),(.019,.105),(-.020,.123),(-.055,.129),(-.066,.132)]
for z,r in profile:
    for i in range(64):
        ang=i*math.tau/64
        verts.append((r*math.cos(ang),r*math.sin(ang),z))
faces=[]
for j in range(len(profile)):
    for i in range(64):
        k=(j+1)%len(profile)
        faces.append((64*j+i,64*j+(i+1)%64,64*k+(i+1)%64,64*k+i))
hood=mesh('右端落地灯 可转灯罩',verts,faces,shade_mat,furniture)
hood.data.materials.append(lining)
for poly in hood.data.polygons:
    poly.use_smooth=True
    poly.material_index=int(poly.index//64>=6)
hood.location=shade
hood.rotation_euler=aim.to_track_quat('-Z','Y').to_euler()
disc=cylinder('右端落地灯 漫射片',shade+aim*.057,.112,.003,diffuser)
disc.rotation_euler=hood.rotation_euler
lamp_data=bpy.data.lights.new('右端阅读灯','AREA')
lamp_data.shape='DISK'
lamp_data.size=.225
lamp_data.energy=7
lamp_data.color=(1,.70,.40)
lamp_data.spread=math.radians(55)
lamp=objects.new('右端阅读灯',lamp_data)
guides.objects.link(lamp)
lamp.location=shade+aim*.083
lamp.rotation_euler=hood.rotation_euler

# Neutral seated volumes for shoulder occlusion and a real diffuse page bounce.
ellipsoid('坐姿 髋', (person_x,1.29,.565),(.173,.135,.103),neutral)
ellipsoid('坐姿 躯干',(person_x,1.22,.822),(.174,.117,.267),neutral,-.09)
ellipsoid('坐姿 肩',(person_x,1.20,.975),(.198,.106,.087),neutral)
ellipsoid('坐姿 头颈',(person_x,1.17,1.046),(.064,.061,.092),neutral)
ellipsoid('坐姿 头部测光体',(person_x,1.17,1.159),(.097,.106,.129),neutral,.17)
ellipsoid('坐姿 鼻部朝向',(person_x,1.069,1.14),(.023,.025,.028),neutral,.17)
for side in (-1,1):
    ellipsoid('坐姿 大腿',(person_x+side*.095,1.056,.578),(.094,.262,.083),neutral)
    ellipsoid('坐姿 小腿',(person_x+side*.095,.824,.333),(.061,.071,.239),neutral,-.06)
    elbow=Vector((person_x+side*.188,1.19,.741))
    shoulder=Vector((person_x+side*.158,1.20,.965))
    wrist=Vector((book.x+side*.151,.962,.713))
    for name,start,end,r in [('上臂',shoulder,elbow,.049),('前臂',elbow,wrist,.036)]:
        limb=ellipsoid('坐姿 '+name,(start+end)/2,(r,r,(end-start).length/2+.023),neutral)
        limb.rotation_euler=(end-start).to_track_quat('Z','Y').to_euler()
page_vertices=[]
page_faces=[]
page_centers=[]
for side in (-1,1):
    start=len(page_vertices)
    for x,y in [(0,-.10),(.145*side,-.10),(.145*side,.10),(0,.10)]:
        page_vertices.append(tuple(book+Vector((x,y,abs(x)*.18-y*.37))))
    face=(start,start+1,start+2,start+3)
    page_faces.append(face if side==1 else tuple(reversed(face)))
    page_centers.append(book+Vector((.074*side,0,.014)))
pages=mesh('两页摊开 反光检查',page_vertices,page_faces,paper,rig)
mod=pages.modifiers.new('纸厚','SOLIDIFY')
mod.thickness=.004
cover_obj=mesh('书封',[tuple(book+(Vector(p)-book)*1.045+Vector((0,0,-.009))) for p in page_vertices], page_faces,cover,rig)
cover_obj.modifiers.new('封面厚度','SOLIDIFY').thickness=.004

cam=objects['A_sofa']
cam.location=(-.34,-.32,1.49)
look=Vector((-1.20,1.18,.91))
cam.rotation_euler=(look-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=32
cam.data.shift_x=0
cam.data.shift_y=.015
scene.camera=cam
bpy.context.view_layer.update()
cam.data.shift_x=world_to_camera_view(scene,cam,shade).x-1.020
bpy.context.view_layer.update()
def uv(point):
    p=world_to_camera_view(scene,cam,Vector(point))
    return [round(p.x,4),round(p.y,4)]
def render(filename):
    scene.render.filepath=str(previews/filename)
    bpy.ops.render.render(write_still=True,scene=scene.name)

scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.cycles.diffuse_bounces=4
scene.render.resolution_x,scene.render.resolution_y=1280,720
scene.render.resolution_percentage=100
next(n for n in scene.world.node_tree.nodes if n.type=='BACKGROUND').inputs['Strength'].default_value=.11
scene['review_stage']='A 灰盒光位审阅'
layout['review_stage']=scene['review_stage']
scene.name='02 A夜景 灰盒审阅'
dg=bpy.context.evaluated_depsgraph_get()
probes={}
for name,pt in zip(('left_page','right_page'),page_centers):
    vec=pt-lamp.location
    hit,_,_,_,obj,_=scene.ray_cast(dg,lamp.location,vec.normalized(),distance=vec.length-.006)
    probes[name]={'uv':uv(pt),'obstruction':obj.name if hit else None}
def shade_uv_bounds():
    coords=[uv(hood.matrix_world @ v.co) for v in hood.data.vertices]
    return [[min(v[i] for v in coords),max(v[i] for v in coords)] for i in (0,1)]
measure={'sofa_back_clearance_m':round(1.90-(sofa_center.y+.45),3),
         'sofa_center_m':list(sofa_center),'sofa_yaw_deg':0,
         'camera_front_angle_deg':round(math.degrees(math.atan2(abs(cam.location.x-person_x),eye.y-cam.location.y)),1),
         'lamp_center_m':list(shade),'base_center_m':list(base),'eye_height_m':eye.z,
         'arm_horizontal_reach_m':round((shade-base).xy.length,3),
         'light_depression_deg':round(math.degrees(math.asin(-aim.z)),1),
         'shade_uv_bounds':shade_uv_bounds(),'eye_uv':uv(eye),'book_uv':uv(book),
         'window_uv':uv((-.35,1.9,1.675)),'visibility_from_lamp':probes}
print('REVIEW', json.dumps(measure,ensure_ascii=False),flush=True)
if '--draft' in __import__('sys').argv:
    scene.cycles.samples=8
    scene.render.resolution_percentage=55
    render('draft.png')
else:
    # Measure indirect light at the same visible cheek patch with identical
    # sampling. Only the diffuse reflectance of the two pages changes.
    cheek=Vector((person_x+.050,1.17-.073,1.159-.066))
    cu,cv=uv(cheek)
    scene.render.use_border=True
    scene.render.use_crop_to_border=True
    scene.render.border_min_x,scene.render.border_max_x=cu-.012,cu+.012
    scene.render.border_min_y,scene.render.border_max_y=cv-.018,cv+.018
    scene.cycles.samples=512
    scene.cycles.use_denoising=False
    scene.render.image_settings.file_format='OPEN_EXR'
    sh=next(n for n in paper.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    original_color=tuple(sh.inputs['Base Color'].default_value)
    readings=[]
    with tempfile.TemporaryDirectory() as temp:
        for label,color in [('paper',original_color),('dark',(.01,.01,.01,1))]:
            sh.inputs['Base Color'].default_value=color
            scene.render.filepath=str(Path(temp)/(label+'.exr'))
            bpy.ops.render.render(write_still=True,scene=scene.name)
            probe=bpy.data.images.load(scene.render.filepath)
            px=list(probe.pixels)
            readings.append([sum(px[k::4])/(len(px)//4) for k in range(3)])
            bpy.data.images.remove(probe)
    sh.inputs['Base Color'].default_value=original_color
    measure['cheek_comparison']={'sample_center_uv':[cu,cv],'white_paper_linear_RGB':readings[0],
                                 'dark_paper_linear_RGB':readings[1]}
    scene.render.use_border=scene.render.use_crop_to_border=False
    scene.cycles.samples=64
    scene.cycles.use_denoising=True
    scene.render.image_settings.file_format='PNG'
    render('A-light-study.png')
    rig.hide_render=True
    rig.hide_viewport=True
    render('A-night.png')
    # Re-open on the approved candidate's clean camera composition.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.region_3d.view_perspective='CAMERA'
                area.spaces.active.overlay.show_overlays=False
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'GuQingHe-Room-Graybox-v04.blend'))
    (out/'A-light-check.json').write_text(json.dumps(measure,indent=2,ensure_ascii=False),encoding='utf-8')
