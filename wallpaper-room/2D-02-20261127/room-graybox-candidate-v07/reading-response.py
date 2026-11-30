"""Load the approved v06 room and run inside Blender for the separate v07 study."""
from pathlib import Path
from math import cos, sin, pi, radians, degrees, sqrt, atan2
from array import array
import json
import sys
import tempfile
import bpy
from mathutils import Vector, Matrix

out=Path(__file__).resolve().parent
preview=out/'previews'
preview.mkdir(exist_ok=True)
temp=Path(tempfile.gettempdir())
draft='--draft' in sys.argv
scene=bpy.context.scene
O=bpy.data.objects
rig=bpy.data.collections['05 阅读受光占位']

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
    guides=profile_guides(check)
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
    for guide in guides:
        O.remove(guide,do_unlink=True)


def stroke(name,points,radius,material,collection=rig):
    data=bpy.data.curves.new(name,'CURVE')
    data.dimensions='3D'
    data.bevel_depth=radius
    data.bevel_resolution=3
    spline=data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for pt,pos in zip(spline.points,points):
        pt.co=(*pos,1)
    ob=O.new(name,data)
    collection.objects.link(ob)
    data.materials.append(material)
    return ob


skin=bpy.data.materials['06 肤面暖灰占位']
shirt=bpy.data.materials['06 上衣中性灰占位']
paper=O['坐姿 左页']
book_before=Vector((-1.31,.990,.6776255369186401))
book=Vector((-1.305,1.036,.882))
book_cross=Matrix.Rotation(radians(-12),3,'Z')@Vector((1,0,0))
book_rot=Matrix.Rotation(radians(-13),3,book_cross)@Matrix.Rotation(radians(9),3,'Z')
book_transform=Matrix.Translation(book)@book_rot.to_4x4()@Matrix.Translation(-book_before)
head_center=Vector((px-.008,1.191,1.158))
pitch=24
rotation=Matrix.Rotation(radians(-19),3,'Z')@Matrix.Rotation(radians(pitch),3,'X')


def head_world(p):
    return head_center+rotation@Vector(p)


def head_loft(name,sections,material):
    return join_rings(name,[[head_world((x+rx*cos(a),y+ry*sin(a),z)) for a in angles]
                            for x,y,z,rx,ry in sections],material)


def ring_center(item,index):
    return sum((item.matrix_world@v.co for v in item.data.vertices[index*24:(index+1)*24]),Vector())/24


arm_stats={}
for side,tag in ((-1,'右'),(1,'左')):
    old=O['坐姿 '+tag+'肩肘袖管']
    old_sh,old_el,old_wr=(ring_center(old,i) for i in (0,3,7))
    wrist=book_transform@old_wr
    sh=Vector((px+side*.146,1.225,.982))
    # Keep the v06 segment lengths; find the elbow on the two-link circle.
    upper_len=(old_sh-old_el).length
    fore_len=(old_el-old_wr).length
    sw=wrist-sh
    axis=sw.normalized()
    along=(upper_len**2-fore_len**2+sw.length_squared)/(2*sw.length)
    center=sh+along*axis
    pole=Vector((px+side*.214,1.184,.804))-center
    bend=(pole-axis*pole.dot(axis)).normalized()
    bend=Matrix.Rotation(radians(13 if side==-1 else -10),3,axis)@bend
    el=center+bend*sqrt(max(0,upper_len**2-along**2))
    arm_stats[tag]={'elbow':list(el),'wrist':list(wrist),'shoulder':list(sh),
                    'elbow_lift_cm':round((el.z-old_el.z)*100,1),
                    'wrist_over_elbow_cm':round((wrist.z-el.z)*100,1)}
    O.remove(old,do_unlink=True)
    mid=el.lerp(wrist,.53)
    cap=sh+Vector((-side*.045,.003,-.008))
    limb('坐姿 '+tag+'肩肘袖管',[
      (*cap,.032,.038),(*sh,.041,.045),(*sh.lerp(el,.16),.051,.050),
      (*sh.lerp(el,.55),.049,.047),(*sh.lerp(el,.91),.044,.043),
      (*el,.044,.043),(*el.lerp(mid,.45),.046,.043),
      (*mid,.041,.038),(*el.lerp(wrist,.90),.030,.028),(*wrist,.026,.023)],shirt)

for ob in list(rig.objects):
    if ob.name.startswith(('坐姿 左页','坐姿 右页','坐姿 书封')) or any(t in ob.name for t in ('掌','手指','拇指')):
        ob.matrix_world=book_transform@ob.matrix_world

torso=O['坐姿 前倾的胸廓与肩']
for vertex in torso.data.vertices:
    v=vertex.co
    # Lift the outer clavicle and extend the acromion into the sleeve cap.
    band=max(0,1-abs(v.z-.976)/.066)
    outer=min(1,abs(v.x-px)/.149)
    v.z+=.016*outer**1.55*band
    v.x+=.006*(1 if v.x>px else -1)*outer*band

# Join the three clay shirt volumes at the shoulder so a sleeve cap does
# not read as a separate ball; soften just the upper seam after the union.
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
shells=[torso]+[O['坐姿 '+t+'肩肘袖管'] for t in ('左','右')]
verts=[]
faces=[]
for ob in shells:
    src=ob.evaluated_get(dg)
    geo=src.to_mesh()
    offset=len(verts)
    verts.extend(src.matrix_world@v.co for v in geo.vertices)
    faces.extend(tuple(offset+i for i in poly.vertices) for poly in geo.polygons)
    src.to_mesh_clear()
sweater=mesh('坐姿 连续肩线与屈肘上衣',verts,faces,shirt)
for ob in shells:
    O.remove(ob,do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=sweater
sweater.select_set(True)
sweater.data.remesh_voxel_size=.0035
bpy.ops.object.voxel_remesh()
shoulders=sweater.vertex_groups.new(name='锁骨与袖山')
for v in sweater.data.vertices:
    if v.co.z>.929:
        w=min(1,(v.co.z-.929)/.034)*min(1,max(0,(abs(v.co.x-px)-.051)/.053))
        if w>0:
            shoulders.add([v.index],w,'REPLACE')
for f in sweater.data.polygons:
    f.use_smooth=True
blend=sweater.modifiers.new('肩线局部柔化','SMOOTH')
blend.vertex_group=shoulders.name
blend.factor=.80
blend.iterations=24
for name in ('坐姿 面部占位','坐姿 鼻梁朝向','坐姿 颈'):
    O.remove(O[name],do_unlink=True)
body('坐姿 颈',[(.988,1.228,.058,.053),(1.014,1.222,.055,.051),
               (1.050,1.208,.047,.047),(1.084,1.198,.054,.052),
               (1.100,1.194,.055,.055)],skin)
head=head_loft('坐姿 面部占位',[(0,y,z,rx,ry) for z,y,rx,ry in [
    (-.108,-.035,.017,.028),(-.099,-.026,.042,.050),(-.078,-.013,.060,.071),
    (-.046,-.003,.081,.083),(-.022,-.002,.088,.088),(.010,0,.093,.092),
    (.052,.001,.093,.095),(.089,.005,.081,.083),(.113,.009,.053,.058),
    (.127,.012,.018,.022)]],skin)
head_loft('坐姿 鼻梁朝向',[(0,y,z,rx,ry) for z,y,rx,ry in [
    (-.035,-.085,.006,.005),(-.024,-.092,.013,.014),(-.013,-.095,.013,.018),
    (.003,-.088,.008,.013),(.024,-.085,.009,.009),(.039,-.082,.010,.006)]],skin)
for side,tag in ((-1,'右'),(1,'左')):
    head_loft('头部 '+tag+'耳廓',[(side*x,.006,z,rx,ry) for z,x,rx,ry in [
        (-.036,.082,.004,.007),(-.025,.087,.009,.013),(.002,.092,.010,.018),
        (.016,.091,.006,.014),(.020,.087,.003,.007)]],skin)

bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
head_eval=head.evaluated_get(dg)
# Aim at a specific line on the far half of the open left page.
def on_page(i,f):
    v=paper.data.vertices
    return paper.matrix_world@(v[i*3].co.lerp(v[i*3+1].co,f))

target=on_page(4,.19)


def surface(x,z):
    hit,where,_,_=head_eval.ray_cast(head_world((x,-.25,z)),rotation@Vector((0,1,0)))
    if not hit:
        raise RuntimeError('Facial surface missing at '+str((x,z)))
    return where


white=matte('07 眼部示向 柔灰眼白',(.62,.57,.52))
iris=matte('07 眼部示向 虹膜',(.080,.061,.054))
pupil=matte('07 眼部示向 瞳孔',(.025,.021,.021))
lid=matte('07 眼睑与眉弓轮廓',(.24,.18,.16))
crease=matte('07 唇部闭合线',(.33,.24,.21))
eyes={}
eye_dirs={}
for side,tag in ((-1,'右'),(1,'左')):
    cx=side*.035
    frame=rotation@Matrix.Rotation(radians(side*18),3,'Z')
    globe=surface(cx,.010)+frame@Vector((0,.0078,0))
    radius=.018
    direction=(target-globe).normalized()
    eyes[tag]=globe
    eye_dirs[tag]=direction
    gaze=frame.transposed()@direction
    drop=radius*gaze.z
    def lens(x,z):
        return Vector((x,-sqrt(max(.0000001,radius**2-x*x-z*z)),z))
    points=[]
    faces=[]
    upper_lid=[]
    lower_lid=[]
    nx,nz=72,24
    for i in range(nx+1):
        u=2*i/nx-1
        arch=(max(0,1-u*u))**.68
        base=drop*.46+.0014*side*u
        hi=base+(.54*drop+.0090)*arch
        lo=base+(.54*drop-.0056)*arch
        a=lens(u*.0152,hi)
        b=lens(u*.0152,lo)
        upper_lid.append(globe+frame@(a.normalized()*(radius+.00030)))
        lower_lid.append(globe+frame@(b.normalized()*(radius+.00012)))
        for j in range(nz+1):
            p=lens(u*.0152,lo+(hi-lo)*j/nz)
            points.append(globe+frame@p)
    for i in range(nx):
        for j in range(nz):
            k=i*(nz+1)+j
            faces.append((k,k+nz+1,k+nz+2,k+1))
    sclera=mesh('阅读 '+tag+'眼',points,faces,white)
    sclera.data.materials.append(iris)
    sclera.data.materials.append(pupil)
    for poly in sclera.data.polygons:
        angle=(poly.center-globe).normalized().dot(direction)
        poly.material_index=2 if angle>cos(radians(13)) else 1 if angle>cos(radians(27)) else 0
    stroke('阅读 '+tag+'上眼睑',upper_lid,.00105,lid)
    stroke('阅读 '+tag+'下眼睑',lower_lid,.00046,skin)
    brow=[]
    for i in range(18):
        u=i/17
        p=surface(side*(.017+.044*u),.032+.006*sin(pi*u)-.002*u)
        brow.append(p+rotation@Vector((0,-.00075,0)))
    stroke('阅读 '+tag+'眉弓',brow,.00128,lid)
mouth=[]
for i in range(21):
    u=2*i/20-1
    mouth.append(surface(.024*u,-.057+.0018*u*u)+rotation@Vector((0,-.00065,0)))
stroke('阅读 放松的闭口',mouth,.0007,crease)

main=O['右端阅读灯']
main.rotation_euler=(book-main.location).to_track_quat('-Z','Y').to_euler()
direct=main.light_linking.receiver_collection
direct.objects.link(sweater)
# A broad reflected fill opens the eye sockets. Only the head receives it.
face_collection=bpy.data.collections.new('07 面部反射柔光接收')
for item in rig.objects:
    if item.name.startswith(('阅读 ','头部 ','坐姿 面部','坐姿 鼻梁','坐姿 颈')):
        face_collection.objects.link(item)
data=bpy.data.lights.new('阅读区 漫反射补光','AREA')
data.shape='DISK'
data.size=.65
data.energy=5
data.color=(1,.85,.73)
fill=O.new('脸部 眼窝柔光',data)
scene.collection.objects.link(fill)
fill.location=(-1.42,.53,1.28)
fill.rotation_euler=(head_center-fill.location).to_track_quat('-Z','Y').to_euler()
fill.light_linking.receiver_collection=face_collection


def profile_guides(check):
    mark=matte('检查视线标记',(.39,.58,.51))
    start=eyes['左']+eye_dirs['左']*.020
    guides=[]
    for i in range(12):
        guides.append(stroke('侧视 视线', [start.lerp(target,i/12),start.lerp(target,(i+.6)/12)],.0017,mark,check.collection))
    return guides


bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
hits={}
for name in eyes:
    direction=eye_dirs[name]
    hit,loc,_,_,part,_=scene.ray_cast(dg,eyes[name]+direction*.021,direction,distance=.70)
    hits[name]=[part.name,round((loc-target).length*1000,2)] if hit else None
print('POSE:',arm_stats,'HITS',hits,flush=True)
scene.render.resolution_percentage=66 if draft else 100
scene.cycles.samples=14 if draft else 80
render(scene,temp/'qh07-draft.png' if draft else preview/'A-reading.png')
stats={} if draft else light_readback(preview/'A-reading.png')
profile(temp/'qh07-profile.png' if draft else preview/'A-profile.png')
if not draft:
    scene['review_stage']='A v07 阅读视线、胸腹持书和面部柔光'
    scene.render.filepath=str(preview/'A-reading.png')
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'GuQingHe-Room-Graybox-v07.blend'))
    result=dict(head_pitch_degrees=pitch,eye_target_world=list(target),first_gaze_hits=hits,
                arms=arm_stats,book_center=list(book),readback=stats)
    (out/'A-reading-check.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')


