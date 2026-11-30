import bpy
import json
import math
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

root = Path(__file__).resolve().parent
scene = bpy.context.scene
angle = math.radians(-25)
def sofa(x,y,z):
    return [-.05+x*math.cos(angle)-y*math.sin(angle),
            .1+x*math.sin(angle)+y*math.cos(angle),z]
anchors = {
    'A_sofa': {'head_guide':sofa(0,-.12,1.40),
               'shoulder_guide':sofa(0,-.12,1.15),
               'book_on_lap_guide':sofa(0,-.40,.63),
               'knee_guide':sofa(0,-.65,.50)},
    'B_desk': {'head_guide':[-1.8,-1.25,1.40],
               'shoulder_guide':[-1.8,-1.25,1.15],
               'hand_guide':[-1.5,-1.25,.82],
               'paper_guide':[-1.2,-1.25,.75]},
    'C_depth': {'sofa_head_guide':sofa(0,-.12,1.40),
                'bed_midground_guide':[1.5,.65,.57],
                'window_seat_guide':[-.45,1.6,.52]},
}
result={'scope':'New v02 camera framing guides only; no character anatomy or final lighting validated',
        'roomFile':bpy.data.filepath,'guides':{}}
for camera,items in anchors.items():
    result['guides'][camera]={}
    for name,position in items.items():
        p=world_to_camera_view(scene,bpy.data.objects[camera],Vector(position))
        result['guides'][camera][name]={'uv':[round(p.x,4),round(p.y,4)],
                                       'in_frame':0<=p.x<=1 and 0<=p.y<=1 and p.z>0}
result['all_guides_in_frame']=all(p['in_frame'] for items in result['guides'].values() for p in items.values())
(root/'camera-framing-check.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(result,ensure_ascii=False))
