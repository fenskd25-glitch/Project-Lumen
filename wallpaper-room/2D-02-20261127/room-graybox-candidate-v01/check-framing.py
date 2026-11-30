import bpy
import json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

root = Path(__file__).resolve().parent
scene = bpy.context.scene
anchors = {
    'A_sofa': {'head_guide': [.1, -.08, 1.40],
               'shoulder_guide': [.1, -.02, 1.15],
               'book_contact_guide': [.1, -.4, .63],
               'knee_guide': [.1, -.62, .50]},
    'B_desk': {'head_guide': [-2, -.78, 1.40],
               'shoulder_guide': [-2, -.78, 1.15],
               'hand_guide': [-1.75, -.78, .82],
               'paper_guide': [-1.45, -.78, .75]},
    'C_window': {'head_guide': [-.45, 1.65, 1.40],
                 'shoulder_guide': [-.45, 1.65, 1.15],
                 'lap_guide': [-.45, 1.22, .70]},
}
result = {'scope': 'Camera framing guides only; no character or contact anatomy is validated',
          'roomFile': bpy.data.filepath,
          'cameraCount': sum(o.type == 'CAMERA' for o in scene.objects), 'guides': {}}
for camera, items in anchors.items():
    result['guides'][camera] = {}
    for name, position in items.items():
        point = world_to_camera_view(scene, bpy.data.objects[camera], Vector(position))
        result['guides'][camera][name] = {
            'uv': [round(point.x, 4), round(point.y, 4)],
            'in_frame': 0 <= point.x <= 1 and 0 <= point.y <= 1 and point.z > 0,
        }
(root / 'camera-framing-check.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(result, ensure_ascii=False))
