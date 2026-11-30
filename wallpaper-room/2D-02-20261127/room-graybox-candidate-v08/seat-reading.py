"""Run in Blender with v07 open. All outputs are local to the v08 candidate."""
from pathlib import Path
from math import cos,sin,pi,radians,exp,atan2,degrees,sqrt
from array import array
import bpy,json,sys,tempfile
import numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view

out=Path(__file__).resolve().parent
preview=out/'previews'
preview.mkdir(exist_ok=True)
draft='--draft' in sys.argv
temp=Path(tempfile.gettempdir())
scene=bpy.context.scene
O=bpy.data.objects
rig=bpy.data.collections['05 阅读受光占位']
report={}
cam=scene.camera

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


def refresh():
    bpy.context.view_layer.update()
    return bpy.context.evaluated_depsgraph_get()


def pixel(point):
    p=world_to_camera_view(scene,cam,Vector(point))
    return Vector((1280*p.x,720*(1-p.y)))


def tree_world(ob, evaluated=True):
    source=ob.evaluated_get(refresh()) if evaluated else ob
    m=source.data
    return BVHTree.FromPolygons([source.matrix_world@v.co for v in m.vertices],
                                [p.vertices[:] for p in m.polygons])


old=json.loads((out.parent/'room-graybox-candidate-v07'/'A-reading-check.json').read_text(encoding='utf-8'))
book0=Vector(old['book_center'])
chest=Vector((px,1.26,book0.z))
shift=Vector((.080,0,0))
book=book0+shift
page=O['坐姿 左页']
def across_leaf():
    m=page.data
    return (page.matrix_world.to_3x3()@(m.vertices[36].co-m.vertices[0].co)).normalized()
right_slide=across_leaf()*.036
grips={'右':shift+right_slide,'左':shift}
for item in list(rig.objects):
    if item.name.startswith(('坐姿 左页','坐姿 右页','坐姿 书封')):
        item.location+=shift
    elif any(k in item.name for k in ('掌','手指','拇指')):
        item.location+=grips['左' if '左' in item.name else '右']
refresh()
report['book_screen_x_px']={'before':pixel(book0).x,'after':pixel(book).x,'body_center':pixel(chest).x}

# Select a reachable pair of elbow positions using their projected outlines.
# All candidates lie on the original upper-arm / forearm length circles.
arm_data={}
options={}
for side,tag in ((-1,'右'),(1,'左')):
    prev=old['arms'][tag]
    sh,old_el,old_wr=[Vector(prev[k]) for k in ('shoulder','elbow','wrist')]
    wrist=old_wr+grips[tag]
    upper,fore=(old_el-sh).length,(old_wr-old_el).length
    sw=wrist-sh
    axis=sw.normalized()
    along=(upper**2-fore**2+sw.length_squared)/(2*sw.length)
    center=sh+along*axis
    r=sqrt(upper**2-along**2)
    bend=(old_el-center-axis*(old_el-center).dot(axis)).normalized()
    arm_data[tag]=(sh,wrist)
    candidates=[]
    for step in range(-90,91):
        el=center+(Matrix.Rotation(radians(step),3,axis)@bend)*r
        if not (.803<el.z<wrist.z-.014 and 1.12<el.y<1.335 and .158<side*(el.x-px)<.274):
            continue
        uv=pixel(el)
        # Include a small downward bend below the lower edge of the book.
        width=side*(uv.x-pixel(chest).x)
        cost=((width-113)/22)**2+((el.y-1.24)/.085)**2*.42+((el.z-.815)/.027)**2*.28
        candidates.append((el,uv,cost))
    options[tag]=candidates
best=min(((a,b) for a in options['右'] for b in options['左']),
         key=lambda pair:pair[0][2]+pair[1][2]+((pair[0][1].y-pair[1][1].y)/5)**2)
report['elbows']={}
old_sweater=O['坐姿 连续肩线与屈肘上衣']
fabric=old_sweater.active_material
# v06 carries the editable chest component used by the welded v07 proxy.
with bpy.data.libraries.load(str(out.parent/'room-graybox-candidate-v06'/'GuQingHe-Room-Graybox-v06.blend')) as (src,dst):
    dst.objects=['坐姿 前倾的胸廓与肩']
torso=dst.objects[0]
rig.objects.link(torso)
for v in torso.data.vertices:
    p=v.co
    band=max(0,1-abs(p.z-.976)/.066)
    outer=min(1,abs(p.x-px)/.149)
    p.z+=.016*outer**1.55*band
    p.x+=.006*(1 if p.x>px else -1)*outer*band
parts=[torso]
for side,tag,row in ((-1,'右',best[0]),(1,'左',best[1])):
    el,uv,_=row
    sh,wrist=arm_data[tag]
    report['elbows'][tag]={'pixel':list(uv),'center':list(el)}
    mid=el.lerp(wrist,.53)
    parts.append(limb('重排 '+tag+'臂',[
      (*tuple(sh+Vector((-side*.045,.003,-.008))),.032,.038),(*sh,.041,.045),
      (*sh.lerp(el,.16),.051,.050),(*sh.lerp(el,.55),.049,.047),
      (*sh.lerp(el,.91),.044,.043),(*el,.044,.043),
      (*el.lerp(mid,.45),.046,.043),(*mid,.041,.038),
      (*el.lerp(wrist,.90),.030,.028),(*wrist,.026,.023)],fabric))
dg=refresh()
verts=[]
faces=[]
for ob in parts:
    ev=ob.evaluated_get(dg)
    geo=ev.to_mesh()
    offset=len(verts)
    verts.extend(ev.matrix_world@v.co for v in geo.vertices)
    faces.extend([offset+i for i in p.vertices] for p in geo.polygons)
    ev.to_mesh_clear()
sweater=mesh('坐姿 居中捧书的肩肘',verts,faces,fabric)
O['右端阅读灯'].light_linking.receiver_collection.objects.link(sweater)
for ob in parts+[old_sweater]:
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
        if w: shoulders.add([v.index],w,'REPLACE')
for f in sweater.data.polygons: f.use_smooth=True
smooth=sweater.modifiers.new('肩袖过渡','SMOOTH')
smooth.vertex_group=shoulders.name
smooth.factor=.80
smooth.iterations=24

# Press the distal pads into the actual evaluated reading surface.
paper_tree=tree_world(page,False)
def digit_tip_gap(ob):
    ev=ob.evaluated_get(refresh())
    geom=ev.data
    root=ob.matrix_world@(sum((v.co for v in ob.data.vertices[:24]),Vector())/24)
    tip=ob.matrix_world@(sum((v.co for v in ob.data.vertices[-24:]),Vector())/24)
    length=(tip-root).length
    direction=(tip-root).normalized()
    distances=[]
    for v in geom.vertices:
        p=ev.matrix_world@v.co
        if (p-root).dot(direction)<.73*length: continue
        closest,n,_,_=paper_tree.find_nearest(p)
        if n.z<0:n=-n
        distances.append(((p-closest).dot(n),n))
    return min(distances,key=lambda t:t[0])
report['right_tip_gaps_mm']={}
for tag in ['手指'+str(i) for i in range(1,5)]+['拇指']:
    ob=O['坐姿 右'+tag]
    before=digit_tip_gap(ob)[0]
    for repeat in range(3):
        gap,n=digit_tip_gap(ob)
        for i,v in enumerate(ob.data.vertices):
            w=(.0,.58,1.0)[i//24]
            v.co-=ob.matrix_world.to_3x3().inverted()@n*(gap+.00012)*w
    report['right_tip_gaps_mm'][tag]=[round(before*1000,2),round(digit_tip_gap(ob)[0]*1000,2)]

# Recalculate gaze only if the previous lines miss the newly centered page.
old_target=Vector(old['eye_target_world'])
gazes={}
for tag in ('右','左'):
    ob=O['阅读 '+tag+'眼']
    coords=np.array([list(ob.matrix_world@v.co) for v in ob.data.vertices])
    origin=coords.mean(axis=0)
    local=coords-origin
    coeff=np.linalg.lstsq(np.column_stack([2*local,np.ones(len(local))]),(local**2).sum(axis=1),rcond=None)[0]
    gazes[tag]=Vector(origin+coeff[:3])
def gaze_hit(tag,target):
    eye=gazes[tag]
    vec=(target-eye).normalized()
    hit,p,_,_,obj,_=scene.ray_cast(refresh(),eye+vec*.022,vec,distance=.70)
    return (obj.name, list(p)) if hit else (None,None)
hits={t:gaze_hit(t,old_target) for t in gazes}
if any(h[0]!='坐姿 左页' for h in hits.values()):
    # Pick the closest clear line on the same leaf, away from its edge.
    target=page.matrix_world@page.data.vertices[9*3].co.lerp(page.data.vertices[9*3+1].co,.28)
    for tag,eye in gazes.items():
        ob=O['阅读 '+tag+'眼']
        direction=(target-eye).normalized()
        for poly in ob.data.polygons:
            dot=(ob.matrix_world@poly.center-eye).normalized().dot(direction)
            poly.material_index=2 if dot>cos(radians(13)) else 1 if dot>cos(radians(27)) else 0
        hits[tag]=gaze_hit(tag,target)
report['gaze_hits']=hits

# Loaded seat: support the pelvis and thighs on a rounded, crowned cushion.
# The unloaded surface is retained as Basis for the empty-room artwork.
hip=O['坐姿 髋部承重点']
legs=[O['坐姿 '+t+'大腿膝与小腿'] for t in ('左','右')]
for obj in [hip]+legs:
    for v in obj.data.vertices:
        y,z=v.co.y,v.co.z
        v.co.z-=.012*min(1,max(0,(y-.905)/.25))*min(1,max(0,(.648-z)/.12))
under=[tree_world(o) for o in [hip]+legs]
seat=O['沙发坐垫_接触Z0.46']
base_mat=seat.active_material
for m in list(seat.modifiers): seat.modifiers.remove(m)
def smooth01(t):
    a=max(0,min(1,t))
    return a*a*(3-2*a)
def loaded(x,y,z):
    hip_q=((x-px)/.270)**2+((y-1.325)/.236)**2
    hip_d=.035*exp(-(hip_q**1.25))
    marks=[((x-(px+s*.110))/.115)**2+((y-1.076)/.280)**2 for s in (-1,1)]
    thigh_d=.023*sum(exp(-q) for q in marks)
    rim=.007*exp(-((sqrt(hip_q)-1.20)/.23)**2)
    result=z-max(hip_d,thigh_d)-.24*min(hip_d,thigh_d)+rim
    # Shallow tension creases leave the loaded thigh, ending in slack fabric.
    for side in (-1,1):
        dx=side*(x-px)-.158
        if 0<dx<.29:
            for oy,slope,amplitude in [(1.16,-.55,.0055),(1.31,.37,.0045)]:
                dy=y-oy-slope*dx
                t=smooth01(dx/.04)*(1-smooth01(dx/.29))
                result+=amplitude*t*(.6*exp(-((dy-.017)/.018)**2)-exp(-(dy/.011)**2))
    if y>=.90:
        underside=[]
        for tree in under:
            pos,_,_,_=tree.ray_cast(Vector((x,y,.33)),Vector((0,0,1)),.20)
            if pos: underside.append(pos.z)
        if underside and min(underside)<z+.011:
            body_z=min(underside)
            result=min(result,body_z+.0015)
    return result
nx,ny=106,54
grid=[]
offsets=[]
polys=[]
outline=[]
for j in range(ny+1):
    fy=2*j/ny-1
    y=1.21+fy*.330
    cut=.027*(1-sqrt(max(0,1-(max(0,(abs(fy)*.330-.303)/.027))**2)))
    for i in range(nx+1):
        fx=2*i/nx-1
        x=-1.05+fx*(.685-cut)
        edge=smooth01((1-abs(fx))/.13)*smooth01((1-abs(fy))/.23)
        z=.456+.025*edge
        grid.append([x,y,z])
        offsets.append(loaded(x,y,z)-z)
        if i<nx and j<ny:
            k=j*(nx+1)+i
            polys.append((k,k+1,k+nx+2,k+nx+1))
surface_offsets=np.array(offsets).reshape(ny+1,nx+1)
for _ in range(2):
    pad=np.pad(surface_offsets,1,mode='edge')
    surface_offsets=(4*surface_offsets+pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,:-2]+pad[1:-1,2:])/8
offsets=surface_offsets.ravel().tolist()
outline=(list(range(nx+1))+[j*(nx+1)+nx for j in range(1,ny+1)]+
         [ny*(nx+1)+i for i in range(nx-1,-1,-1)]+[j*(nx+1) for j in range(ny-1,0,-1)])
ring=outline
for dilation,z,transfer in [(1.009,.449,.92),(1.012,.440,.79),(1.011,.434,.71),(1.014,.432,.70),
                            (1.011,.430,.68),(1.008,.374,.12),(.990,.352,0)]:
    new=[]
    for idx in outline:
        x,y,_=grid[idx]
        new.append(len(grid))
        grid.append([-1.05+(x+1.05)*dilation,1.21+(y-1.21)*dilation,z])
        offsets.append(offsets[idx]*transfer)
    for i,v in enumerate(ring):
        k=(i+1)%len(ring)
        polys.append((v,new[i],new[k],ring[k]))
    ring=new
polys.append(tuple(reversed(ring)))
data=bpy.data.meshes.new('沙发 高密承重坐面')
data.from_pydata([Vector(p)-seat.location for p in grid],[],polys)
data.update()
seat.data=data
seat.data.materials.append(base_mat)
for f in data.polygons: f.use_smooth=True
seat.shape_key_add(name='无人 自然回弹')
key=seat.shape_key_add(name='阅读 臀腿承重')
for pt,d in zip(key.data,offsets):pt.co.z+=d
key.value=1
report['max_compression_mm']=round(-min(offsets)*1000,1)

# This broad seat-only lobe shares the right reading lamp's aperture and
# is occluded by the actual posed geometry, including its contact edge.
source=O['右端阅读灯']
source.rotation_euler=(book-source.location).to_track_quat('-Z','Y').to_euler()
seat_only=bpy.data.collections.new('08 坐垫接收阅读灯')
seat_only.objects.link(seat)
light=bpy.data.lights.new('阅读灯 坐面柔光','SPOT')
light.energy=24
light.color=(1,.81,.64)
light.spot_size=radians(94)
light.spot_blend=.77
light.shadow_soft_size=.16
light.use_nodes=True
light_nodes=light.node_tree.nodes
attenuation=light_nodes.new('ShaderNodeMapRange')
attenuation.interpolation_type='SMOOTHERSTEP'
for n,value in [('From Min',1.22),('From Max',1.76),('To Min',1.),('To Max',.12)]:
    attenuation.inputs[n].default_value=value
light.node_tree.links.new(light_nodes.new('ShaderNodeLightPath').outputs['Ray Length'],attenuation.inputs['Value'])
light.node_tree.links.new(attenuation.outputs['Result'],next(n for n in light_nodes if n.type=='EMISSION').inputs['Strength'])
bounce=O.new('右端灯头 坐垫受光',light)
scene.collection.objects.link(bounce)
bounce.location=source.location
bounce.rotation_euler=(Vector((px,1.29,.45))-bounce.location).to_track_quat('-Z','Y').to_euler()
bounce.light_linking.receiver_collection=seat_only
cloth=base_mat.copy()
cloth.name='08 坐垫织物 接触暗部'
seat.active_material=cloth
nodes=cloth.node_tree.nodes
links=cloth.node_tree.links
shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
ao=nodes.new('ShaderNodeAmbientOcclusion')
ao.inputs['Distance'].default_value=.105
ao.inputs['Color'].default_value=shader.inputs['Base Color'].default_value
ao.samples=16
links.new(ao.outputs['Color'],shader.inputs['Base Color'])
fill=O['脸部 眼窝柔光']
fill.location=(-1.43,.56,1.035)
fill.rotation_euler=(Vector((px,1.12,1.114))-fill.location).to_track_quat('-Z','Y').to_euler()
fill.data.size=.68
fill.data.energy=5.0
refresh()


def detail(name,location,target,lens,path,vertical=None):
    data=bpy.data.cameras.new(name)
    camera=O.new(name,data)
    scene.collection.objects.link(camera)
    camera.location=location
    camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()
    if vertical is not None:
        z=(camera.location-Vector(target)).normalized()
        v=(vertical-z*vertical.dot(z)).normalized()
        camera.rotation_euler=Matrix((v.cross(z),v,z)).transposed().to_euler()
    data.lens=lens
    data.clip_start=.015
    scene.camera=camera
    render(scene,path)
    scene.camera=cam
    O.remove(camera,do_unlink=True)

scene.render.resolution_percentage=58 if draft else 100
scene.cycles.samples=14 if draft else 96
dest=temp if draft else preview
render(scene,dest/('qh08-main.png' if draft else 'A-reading.png'))
detail('坐垫承重近景',(-.49,.67,.846),(-1.24,1.255,.505),34,
       dest/('qh08-seat.png' if draft else 'A-seat-contact.png'))
finger=O['坐姿 右手指2']
finger_tip=finger.matrix_world@(sum((v.co for v in finger.data.vertices[-24:]),Vector())/24)
_,paper_n,_,_=paper_tree.find_nearest(finger_tip)
if paper_n.z<0:paper_n=-paper_n
along=(page.matrix_world.to_3x3()@(page.data.vertices[0].co-page.data.vertices[2].co)).normalized()
def unobstructed_hand_view():
    digits=[O['坐姿 右手指'+str(i)] for i in range(1,5)]
    dg=refresh()
    tips=[]
    for o in digits:
        root=o.matrix_world@(sum((v.co for v in o.data.vertices[:24]),Vector())/24)
        end=o.matrix_world@(sum((v.co for v in o.data.vertices[-24:]),Vector())/24)
        axis=(end-root).normalized()
        ev=o.evaluated_get(dg)
        surface=[ev.matrix_world@v.co for v in ev.data.vertices]
        front=max((v-root).dot(axis) for v in surface)
        pad=[v for v in surface if (v-root).dot(axis)>front-.004]
        tips.append(sum(pad,Vector())/len(pad))
    choices=[]
    for normal in (.085,.14,.19,.25):
        for lateral in (-.16,-.08,0,.08,.16,.24):
            for forward in (-.23,-.14,-.065,0,.065,.14,.23):
                pos=finger_tip+paper_n*normal+across_leaf()*lateral+along*forward
                count=0
                for o,t in zip(digits,tips):
                    direction=(t-pos).normalized()
                    hit,pt,_,_,first,_=scene.ray_cast(dg,pos,direction)
                    if hit and first==o and (pt-t).length<.016: count+=1
                score=count*10-abs((pos-finger_tip).length-.235)-abs(normal-.15)*.8
                choices.append((score,count,pos))
    _,visible,pos=max(choices,key=lambda t:t[0])
    report['visible_distal_pads_in_detail']=visible
    return pos
fview=unobstructed_hand_view()
detail('右手纸面接触',fview,finger_tip,38,dest/('qh08-digits.png' if draft else 'A-finger-contact.png'),along)
print('CHECK',json.dumps(report,ensure_ascii=False),flush=True)
if not draft:
    scene['review_stage']='A v08 居中持书、指腹贴纸与坐垫承重'
    scene.render.filepath=str(preview/'A-reading.png')
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'GuQingHe-Room-Graybox-v08.blend'))
    (out/'A-contact-check.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')


