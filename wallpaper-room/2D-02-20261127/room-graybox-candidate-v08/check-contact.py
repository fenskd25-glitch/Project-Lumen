"""Read the saved v08 and compare rendered contact and facial light in camera A."""
import json
import math
import tempfile
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

root=Path(__file__).resolve().parent
report_path=root/'A-contact-check.json'
stats=json.loads(report_path.read_text(encoding='utf-8'))
scene=bpy.context.scene
cam=scene.camera
rig=bpy.data.collections['05 阅读受光占位']
seat=bpy.data.objects['沙发坐垫_接触Z0.46']
face=bpy.data.objects['坐姿 面部占位']
temp=Path(tempfile.gettempdir())
dg=bpy.context.evaluated_depsgraph_get()
frame=cam.data.view_frame(scene=scene)
x0,x1=min(v.x for v in frame),max(v.x for v in frame)
y0,y1=min(v.y for v in frame),max(v.y for v in frame)
z=frame[0].z
def surface_at(x,y,w,h):
    direction=cam.matrix_world.to_quaternion()@Vector((x0+(x1-x0)*(x+.5)/w,y1-(y1-y0)*(y+.5)/h,z))
    ok,where,_,_,ob,_=scene.ray_cast(dg,cam.matrix_world.translation,direction.normalized())
    return ob,where

def lum(path):
    image=bpy.data.images.load(str(path),check_existing=False)
    w,h=image.size
    pixels=np.empty(w*h*4,dtype=np.float32)
    image.pixels.foreach_get(pixels)
    out=pixels.reshape(h,w,4)[::-1,:,:3]@np.array([.2126,.7152,.0722],dtype=np.float32)
    bpy.data.images.remove(image)
    return out

old=lum(root.parent/'room-graybox-candidate-v07'/'previews'/'A-reading.png')
new=lum(root/'previews'/'A-reading.png')
h,w=new.shape
rot=Matrix.Rotation(math.radians(-19),3,'Z')@Matrix.Rotation(math.radians(24),3,'X')
origin=Vector((-1.288,1.191,1.158))
regions={'forehead':[],'cheeks':[]}
for y in range(172,342,2):
    for x in range(525,685,2):
        ob,where=surface_at(x,y,w,h)
        if ob!=face: continue
        p=rot.transposed()@(where-origin)
        if not (.021<abs(p.x)<.067 and p.y<-.047): continue
        region='forehead' if .045<p.z<.080 else 'cheeks' if -.058<p.z<-.021 else None
        if region: regions[region].append((y,x))
stats['face_linear_luminance']={}
for key,points in regions.items():
    iy,ix=np.array(points).T
    stats['face_linear_luminance'][key]={'count':len(ix),'median_v07':round(float(np.median(old[iy,ix])),4),'median_v08':round(float(np.median(new[iy,ix])),4),'p90_v07':round(float(np.percentile(old[iy,ix],90)),4),'p90_v08':round(float(np.percentile(new[iy,ix],90)),4)}

def tree(o):
    ev=o.evaluated_get(dg)
    return BVHTree.FromPolygons([ev.matrix_world@v.co for v in ev.data.vertices],[p.vertices[:] for p in ev.data.polygons])
pad=tree(seat)
base=bpy.data.objects
body_trees=[tree(base[k]) for k in ('坐姿 髋部承重点','坐姿 左大腿膝与小腿','坐姿 右大腿膝与小腿')]
support={}
for title,(xstart,xstop,ystart,ystop) in {'pelvis':(-1.376,-1.184,1.232,1.418),'thighs':(-1.46,-1.10,1.015,1.232)}.items():
    gaps=[]
    for x in np.arange(xstart,xstop,.008):
        for y in np.arange(ystart,ystop,.008):
            p=pad.ray_cast(Vector((x,y,.65)),Vector((0,0,-1)),.4)[0]
            hit=[t.ray_cast(Vector((x,y,.33)),Vector((0,0,1)),.32)[0] for t in body_trees]
            if p and any(v for v in hit): gaps.append(1000*(min(v.z for v in hit if v)-p.z))
    support[title]={'nearest_signed_gap_mm':round(min(gaps),2),'samples_within_2mm':sum(abs(g)<=2 for g in gaps),'total_samples':len(gaps)}
stats['support_from_surface_rays']=support

scene.render.resolution_percentage=50
scene.cycles.samples=40
hidden={ob:ob.hide_render for ob in rig.all_objects}
def render(path):
    scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)
shadow_on=temp/'qh08-person-on-shadow.png'
shadow_off=temp/'qh08-person-off-shadow.png'
render(shadow_on)
occupied=lum(shadow_on)
# Select only points where the camera already sees fabric in the occupied frame.
samples={'left':[],'right':[]}
h,w=occupied.shape
for y in range(int(.71*h),h,2):
    for x in range(int(.23*w),int(.77*w),2):
        ob,where=surface_at(x,y,w,h)
        if ob!=seat or not (1.12<where.y<1.42):continue
        offset=where.x+1.28
        side='left' if -.42<offset<-.18 else 'right' if .18<offset<.42 else None
        if side:samples[side].append((y,x))
for ob in hidden:ob.hide_render=True
render(shadow_off)
without=lum(shadow_off)
stats['mannequin_occlusion_same_loaded_cushion']={}
for side,points in samples.items():
    iy,ix=np.array(points).T
    lit=without[iy,ix]
    actual=occupied[iy,ix]
    stats['mannequin_occlusion_same_loaded_cushion'][side]={'pixels':len(ix),'mean_with':round(float(actual.mean()),5),'mean_without':round(float(lit.mean()),5),'mean_reduction_percent':round(float(100*(1-actual.mean()/lit.mean())),1)}
for ob,hidden_value in hidden.items(): ob.hide_render=hidden_value
report_path.write_text(json.dumps(stats,ensure_ascii=False,indent=2),encoding='utf-8')
print('VERIFIED',json.dumps({k:stats[k] for k in ('face_linear_luminance','support_from_surface_rays','mannequin_occlusion_same_loaded_cushion')},ensure_ascii=False),flush=True)
