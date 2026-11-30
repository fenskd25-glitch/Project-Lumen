"""Run with Blender and the v05 room file open. A-camera framing is inherited."""
from pathlib import Path
from math import cos, sin, pi, radians, degrees, sqrt, atan2
import json
import sys
import tempfile
from array import array

import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

out = Path(__file__).resolve().parent
preview = out / 'previews'
preview.mkdir(exist_ok=True)
draft = '--draft' in sys.argv
temp = Path(tempfile.gettempdir())
scene = bpy.context.scene
O = bpy.data.objects
rig = bpy.data.collections['05 阅读受光占位']
rig.hide_render = rig.hide_viewport = False
for old in list(rig.objects):
    O.remove(old, do_unlink=True)


def matte(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    node = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    node.inputs['Base Color'].default_value = mat.diffuse_color
    node.inputs['Roughness'].default_value = .85
    node.inputs['Specular IOR Level'].default_value = .22
    return mat


def mesh(name, points, faces, mat, subdiv=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.update()
    ob = O.new(name, data)
    rig.objects.link(ob)
    ob.data.materials.append(mat)
    ob.color = mat.diffuse_color
    for face in data.polygons:
        face.use_smooth = True
    if subdiv:
        mod = ob.modifiers.new('连续体块', 'SUBSURF')
        mod.levels = mod.render_levels = subdiv
    return ob


def join_rings(name, rings, mat):
    n = len(rings[0])
    faces = [tuple(reversed(range(n)))]
    for k in range(len(rings)-1):
        for i in range(n):
            j = (i+1) % n
            faces.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i))
    faces.append(tuple((len(rings)-1)*n+i for i in range(n)))
    return mesh(name,[p for ring in rings for p in ring],faces,mat,1)


angles = [2*pi*i/24 for i in range(24)]
px = -1.28
up = Vector((0,0,1))


def body(name, sections, mat, origin=None, tilt=0):
    rot = Matrix.Rotation(radians(tilt),3,'X')
    origin = Vector(origin or (px,0,0))
    rings = [[origin + rot @ Vector((rx*cos(a), y+ry*sin(a), z)) for a in angles]
             for z,y,rx,ry in sections]
    return join_rings(name, rings, mat)


def limb(name, sections, mat):
    centers = [Vector(s[:3]) for s in sections]
    rings = []
    for i, (_,_,_,width,depth) in enumerate(sections):
        tangent=(centers[min(i+1,len(centers)-1)]-centers[max(i-1,0)]).normalized()
        normal_x = (Vector((1,0,0))-tangent*tangent.x).normalized()
        normal_y = tangent.cross(normal_x)
        rings.append([centers[i]+normal_x*width*cos(a)+normal_y*depth*sin(a) for a in angles])
    return join_rings(name,rings,mat)


skin = matte('06 肤面暖灰占位',(.51,.47,.43))
shirt = matte('06 上衣中性灰占位',(.30,.29,.30))
pants = matte('06 腿部中灰占位',(.26,.245,.25))
shoe = matte('06 足部暗灰占位',(.16,.155,.16))
pages_mat = matte('06 纸面象牙白',(.87,.83,.72))
cover_mat = matte('06 书封灰褐',(.195,.143,.135))
body('坐姿 髋部承重点',[
    (.456,1.341,.103,.077),(.456,1.34,.134,.107),(.474,1.333,.166,.139),
    (.533,1.325,.177,.145),(.601,1.324,.169,.132),(.660,1.324,.135,.110)],pants)
body('坐姿 前倾的胸廓与肩',[
    (.626,1.319,.139,.112),(.645,1.316,.151,.117),(.712,1.299,.134,.100),
    (.805,1.278,.138,.103),(.891,1.253,.150,.108),(.944,1.24,.163,.096),
    (.973,1.236,.171,.085),(.990,1.232,.143,.076),(1.007,1.226,.091,.064),
    (1.014,1.221,.061,.054)],shirt)
body('坐姿 颈',[(.987,1.219,.051,.047),(1.012,1.219,.054,.050),
                (1.053,1.210,.046,.047),(1.096,1.205,.052,.054)],skin)
head_pivot = Vector((px,1.193,1.169))
head_angle = 20
body('坐姿 面部占位',[
    (-.109,-.027,.030,.038),(-.090,-.018,.059,.066),(-.046,-.006,.082,.085),
    (.006,0,.092,.093),(.068,.004,.089,.090),(.107,.008,.060,.065),
    (.126,.012,.020,.028)],skin,head_pivot,head_angle)
rot_head = Matrix.Rotation(radians(head_angle),3,'X')
body('坐姿 鼻梁朝向',[(-.011,0,.010,.008),(0,-.004,.016,.014),
    (.009,-.005,.011,.014),(.028,.005,.008,.007)],skin,
    head_pivot+rot_head@Vector((0,-.084,-.007)),head_angle)

legs = []
for side in (-1,1):
    tag = '左' if side==1 else '右'
    stagger = -.025 if side==1 else .020
    hip_x = px+side*.091
    knee_x = px+side*.124
    ankle_x = px+side*.130
    sections = [
        (hip_x,1.37,.551,.085,.083),(hip_x,1.28,.553,.100,.094),
        (px+side*.102,1.15,.551,.099,.097),(px+side*.112,1.02,.548,.095,.093),
        (knee_x,.901+stagger,.544,.085,.079),(knee_x,.843+stagger,.532,.079,.071),
        (knee_x,.807+stagger,.500,.073,.069),(knee_x,.805+stagger,.453,.066,.061),
        (knee_x,.813+stagger,.363,.069,.064),(ankle_x,.802+stagger,.238,.052,.048),
        (ankle_x,.776+stagger,.123,.038,.040),(ankle_x,.769+stagger,.084,.034,.034)]
    legs.append(limb('坐姿 '+tag+'大腿膝与小腿',sections,pants))
    limb('坐姿 '+tag+'足底',[
        (ankle_x,.794+stagger,.073,.036,.052),(ankle_x,.755+stagger,.070,.049,.060),
        (ankle_x,.691+stagger,.055,.051,.042),(ankle_x,.613+stagger,.046,.047,.031),
        (ankle_x,.574+stagger,.043,.032,.022)],shoe)

bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
thighs = [BVHTree.FromObject(leg,dg) for leg in legs]
book = Vector((-1.31,.990,.70))
tilt = 26
turn = -21
page_rot = Matrix.Rotation(radians(turn),3,'Z') @ Matrix.Rotation(radians(-tilt),3,'X')
width, length = .145,.107


def paper_point(x,y,z=0):
    # A rounded gutter makes the two foreshortened leaves read separately.
    rise = (.18 if x<0 else .13)*abs(x) + .003*(1-cos(abs(x)/width*pi))
    return book + page_rot @ Vector((x,y,rise+z))


def lower_cover_gaps():
    result = []
    for tree in thighs:
        nearest = []
        for i in range(51):
            for j in range(25):
                p=paper_point(width*(i-25)/25,length*(j-12)/12,-.008)
                hit,_,_,_=tree.ray_cast(Vector((p.x,p.y,1.0)),Vector((0,0,-1)),.60)
                if hit:
                    nearest.append((p.z-hit.z,p.copy()))
        result.append(min(nearest,key=lambda t:t[0]))
    return result


# Rest the lower cover on the two thighs, accommodating the staggered knees
# with a small roll about the book's own spine.
for _ in range(2):
    pairs = lower_cover_gaps()
    lateral = (pairs[1][1]-pairs[0][1]).dot(page_rot@Vector((1,0,0)))
    correction = atan2(pairs[1][0]-pairs[0][0],lateral)
    page_rot = page_rot @ Matrix.Rotation(correction,3,'Y')
book.z -= min(g for g,_ in lower_cover_gaps())
gaps = [round(g*1000,1) for g,_ in lower_cover_gaps()]


def leaf(name, side, mat, under=0, expand=1, thickness=.003):
    pts=[]
    faces=[]
    for i in range(13):
        for j in range(3):
            pts.append(tuple(paper_point(side*expand*width*i/12,(j-1)*length*expand,under)))
    for i in range(12):
        for j in range(2):
            k=3*i+j
            f=(k,k+3,k+4,k+1)
            faces.append(f if side>0 else tuple(reversed(f)))
    ob=mesh(name,pts,faces,mat)
    mod=ob.modifiers.new('实体边缘','SOLIDIFY')
    mod.thickness=thickness
    return ob


for side in (-1,1):
    leaf('坐姿 书封',side,cover_mat,-.005,1.015,.003)
    leaf('坐姿 左页' if side<0 else '坐姿 右页',side,pages_mat,0,1,.005)
    tag = '左' if side==1 else '右'
    sh=Vector((px+side*.146,1.233,.967))
    el=Vector((px+side*(.162 if side==1 else .172),1.222,.770 if side==1 else .787))
    # Left palm supports the cover. Right hand settles on the lower margin.
    wrist_inset=0 if side==1 else .041
    wrist=paper_point(side*(.146-wrist_inset),.061,-.006 if side==1 else .014)
    mid=el.lerp(wrist,.55)
    limb('坐姿 '+tag+'肩肘袖管',[
        (*sh,.047,.051),(*sh.lerp(el,.18),.056,.053),(*sh.lerp(el,.60),.051,.049),
        (*el,.046,.046),(*el.lerp(mid,.5),.047,.045),
        (*mid,.042,.041),(*el.lerp(wrist,.9),.031,.028),(*wrist,.027,.024)],shirt)
    def at(x,y,z):
        inward=wrist_inset+(max(0,.06-y)*.28 if side==-1 else 0)
        return tuple(paper_point(side*(x-inward),y,z))
    left = side==1
    za = -.013 if left else .010
    limb('坐姿 '+tag+'掌',[
        (*wrist,.024,.017),(*at(.142,.046,za),.025,.015),
        (*at(.132,.025,za),.028,.013),(*at(.122,.003,za),.020,.009)],skin)
    for n in range(4):
        x=.114+n*.009
        end=(-.032,-.042,-.036,-.020)[n]
        limb('坐姿 '+tag+'手指'+str(n+1),[
            (*at(x,.012,za),.0058,.006),(*at(x,-.007,za),.0057,.0057),
            (*at(x-.002,end,za-.001),.004,.004)],skin)
    limb('坐姿 '+tag+'拇指',[
        (*at(.146,.043,za),.009,.009),(*at(.146 if left else .126,.026,.007),.008,.008),
        (*at(.129 if left else .103,.022,.008),.006,.006)],skin)

# Direct the practical's tight beam to the reading zone. Its indirect
# return can still reach the walls. The secondary lobe is at the same head.
lamp = O['右端阅读灯']
receivers = bpy.data.collections.new('阅读灯直射 沙发阅读区')
for item in rig.objects:
    if '大腿膝' not in item.name and '足底' not in item.name:
        receivers.objects.link(item)
lamp.light_linking.receiver_collection = receivers
lamp.rotation_euler=(book-lamp.location).to_track_quat('-Z','Y').to_euler()
lamp.data.spot_size=radians(24)
lamp.data.spot_blend=.88
lamp.data.shadow_soft_size=.048
upper = O['阅读灯 同灯头柔光']
soft_receivers=bpy.data.collections.new('阅读灯柔光 坐姿和坐垫')
soft_receivers.children.link(rig)
soft_receivers.objects.link(O['沙发坐垫_接触Z0.46'])
upper.light_linking.receiver_collection=soft_receivers
upper.rotation_euler=(Vector((px,1.08,.93))-upper.location).to_track_quat('-Z','Y').to_euler()
upper.data.spot_size=radians(68)
upper.data.spot_blend=.94
upper.data.shadow_soft_size=.14
upper.data.energy=60
# Feather the upper reflector beyond the reader. At the far seam a
# concentrated reflection would otherwise resemble a second practical.
upper.data.use_nodes=True
nodes=upper.data.node_tree.nodes
links=upper.data.node_tree.links
emitter=next(n for n in nodes if n.type=='EMISSION')
distance=nodes.new('ShaderNodeLightPath')
falloff=nodes.new('ShaderNodeMapRange')
falloff.interpolation_type='SMOOTHERSTEP'
falloff.inputs['From Min'].default_value=1.20
falloff.inputs['From Max'].default_value=1.57
falloff.inputs['To Min'].default_value=1.
falloff.inputs['To Max'].default_value=.08
links.new(distance.outputs['Ray Length'],falloff.inputs['Value'])
links.new(falloff.outputs['Result'],emitter.inputs['Strength'])

# The aperture should read as muted amber at the right edge.
diff=O['右端落地灯 漫射片']
disc=matte('06 灯罩 蜜色漫射片',(.34,.19,.082))
sh=next(n for n in disc.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
sh.inputs['Emission Color'].default_value=(.76,.40,.16,1)
sh.inputs['Emission Strength'].default_value=.24
diff.active_material=disc
back=O['沙发靠背']
back.modifiers[0].segments=6
back.modifiers[0].harden_normals=True
normal=back.modifiers.new('靠背布面圆角法线','WEIGHTED_NORMAL')
normal.keep_sharp=True


def render(s,path):
    s.render.filepath=str(path)
    bpy.ops.render.render(write_still=True,scene=s.name)


def light_readback(path):
    image=bpy.data.images.load(str(path),check_existing=False)
    w,h=image.size
    pixels=array('f',[0])*(w*h*4)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    cam=scene.camera
    corners=cam.data.view_frame(scene=scene)
    x0,x1=min(v.x for v in corners),max(v.x for v in corners)
    y0,y1=min(v.y for v in corners),max(v.y for v in corners)
    groups={}
    warm_wall=0
    for row in range(112):
        v=(row+.5)/112
        for col in range(200):
            u=(col+.5)/200
            ray=cam.matrix_world@Vector((x0+u*(x1-x0),y0+v*(y1-y0),corners[0].z))-cam.location
            hit,_,_,_,part,_=scene.ray_cast(dg,cam.location,ray.normalized())
            if not hit:
                continue
            n=part.name
            if n=='左墙':
                tag='left_wall'
            elif n.startswith('沙发扶手'):
                tag='armrest'
            elif n in ('坐姿 左页','坐姿 右页'):
                tag='pages'
            elif n.startswith(('坐姿 面部','坐姿 鼻梁')):
                tag='face'
            elif n.startswith('右端落地灯 漫射片'):
                tag='shade_diffuser'
            else:
                continue
            i=4*(int(v*h)*w+int(u*w))
            r,g,b=pixels[i:i+3]
            y=.2126*r+.7152*g+.0722*b
            groups.setdefault(tag,[]).append(y)
            if tag=='left_wall' and y>.18 and r-b>.025:
                warm_wall+=1
    return {'display_linear_luma_p90':{k:round(sorted(vals)[int(.9*(len(vals)-1))],4) for k,vals in groups.items()},
            'warm_wall_frame_pct':round(warm_wall*100/(112*200),2)}


def profile(path):
    check=bpy.data.scenes.new('诊断侧视 人体与膝上书')
    check.collection.children.link(rig)
    for item in scene.objects:
        if item.name.startswith(('沙发底座','沙发坐垫','沙发靠背','沙发脚','地板_','地毯_')):
            check.collection.objects.link(item)
    camera=bpy.data.cameras.new('检查侧视')
    cam=O.new('检查侧视',camera)
    check.collection.objects.link(cam)
    cam.location=(2.3,.02,1.03)
    cam.rotation_euler=(Vector((px,1.08,.67))-cam.location).to_track_quat('-Z','Y').to_euler()
    camera.type='ORTHO'
    camera.ortho_scale=1.86
    check.camera=cam
    check.render.engine='BLENDER_WORKBENCH'
    check.display.shading.light='STUDIO'
    check.display.shading.color_type='MATERIAL'
    check.display.shading.show_shadows=True
    check.display.shading.show_cavity=True
    check.display.shading.cavity_type='WORLD'
    check.display.shading.background_type='VIEWPORT'
    check.display.shading.background_color=(.13,.14,.16)
    check.render.resolution_x,check.render.resolution_y=900,720
    check.render.resolution_percentage=60 if draft else 100
    render(check,path)
    bpy.data.scenes.remove(check)
    O.remove(cam,do_unlink=True)


scene.render.resolution_percentage=60 if draft else 100
scene.cycles.samples=16 if draft else 80
bpy.context.view_layer.update()
render(scene,temp/'qh06-review.png' if draft else preview/'A-reading.png')
light_result={} if draft else light_readback(preview/'A-reading.png')
profile(temp/'qh06-side.png' if draft else preview/'A-seat-profile.png')
if not draft:
    rig.hide_viewport=rig.hide_render=True
    bpy.context.view_layer.update()
    render(scene,preview/'A-night.png')
    rig.hide_viewport=rig.hide_render=False
    scene['review_stage']='A v06 阅读坐姿与灯光方向'
    scene.render.filepath=str(preview/'A-reading.png')
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'GuQingHe-Room-Graybox-v06.blend'))
    measures={'book_center_m':list(book),'book_travel_toward_body_cm':7,
              'book_pitch_setting_degrees':tilt,'pose_torso_forward_degrees':round(degrees(atan2(1.316-1.236,.973-.645)),1),
              'cover_to_two_thighs_sampled_mm':gaps,'camera_matrix':[list(r) for r in scene.camera.matrix_world],
              'camera_lens':scene.camera.data.lens,'light_readback':light_result}
    (out/'A-pose-check.json').write_text(json.dumps(measures,indent=2),encoding='utf-8')
print('BOOK',list(book),'COVER GAPS MM',gaps,flush=True)
