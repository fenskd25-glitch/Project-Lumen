import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
raw={i['name']:i for i in json.loads((root/'evidence/raw-parts.json').read_text(encoding='utf8'))}
cropped={i['name']:i for i in json.loads((root/'evidence/cropped-parts.json').read_text(encoding='utf8'))}
layers=[]
def add_crop(name,role,side='none'):
 i=cropped[name];layers.append({'path':i['path'],'name':name,'role':role,'side':side,'x':i['x'],'y':i['y']})
def add_raw(name,role,side='none'):
 i=raw[name];r=i['spatial']['viewRect'];layers.append({'path':i['path'],'name':name,'role':role,'side':side,'x':round(r['left']),'y':round(r['top'])})
add_crop('hair_side_right','back_hair','right');add_crop('hair_side_left','back_hair','left')
layers.append({'path':str(root/'sources/body-base.png'),'name':'body_seated','role':'topwear','side':'none','x':0,'y':0})
for name in ['skin_right','skin_left','skin_mouth']:add_crop(name,'face_detail')
add_raw('head_skin_cap','face')
for name,role,side in [('white_right','eyewhite','right'),('white_left','eyewhite','left'),('iris_right','irides','right'),('iris_left','irides','left'),('lash_right','eyelash','right'),('lash_left','eyelash','left'),('mouth_original','mouth','none')]:add_raw(name,role,side)
(root/'evidence/final-layer-layout.json').write_text(json.dumps(layers,ensure_ascii=False,indent=2),encoding='utf8')
with Client() as c:
 print('Creating independently editable model',flush=True)
 created=c.edit('project_create_artwork',width=1086,height=1448,layers=layers)
 (root/'evidence/model-created.json').write_text(json.dumps(created,ensure_ascii=False,indent=2),encoding='utf8')
 print('Model created',created.get('project_id'),flush=True)
 overview,_=c.call('workspace_overview',{'limit':40})
 (root/'evidence/model-overview.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2),encoding='utf8')
 print('Meshes',overview.get('meshes'),'parameters',overview.get('parameters',{}).get('total'),flush=True)
 stack,_=c.call('modifier_stack',{})
 for item in stack.get('entries',[]):
    if item.get('type')=='physics' and item.get('config',{}).get('id')=='PhysicsEyeJelly':
        c.edit('modifier_remove',id=item['id']);print('Unneeded eye jelly preset removed',flush=True)
 c.edit('atlas_set_budget',page_size=2048,max_pages=1,padding=2)
 packed=c.edit('atlas_pack',shape='mesh')
 (root/'evidence/atlas-packed.json').write_text(json.dumps(packed,ensure_ascii=False,indent=2),encoding='utf8')
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Live2D-v01.psd2live'))
 print('Editable source saved',flush=True)
 exported=c.edit('project_export_target',target='cmo3',output_directory=str(root/'exports'))
 (root/'evidence/cmo3-export.json').write_text(json.dumps(exported,ensure_ascii=False,indent=2),encoding='utf8')
 print('Cubism project exported',json.dumps(exported,ensure_ascii=False)[:1000],flush=True)
 data,images=c.call('view_render_model',{'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
 if images:(root/'evidence/model-neutral.png').write_bytes(images[0])
 data,images=c.call('view_render_poses',{'poses':[]}) if False else ({},[])
