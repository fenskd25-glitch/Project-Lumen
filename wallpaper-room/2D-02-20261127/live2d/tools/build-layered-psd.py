import sys,json,struct
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
layout=json.loads((root/'evidence/final-layer-layout.json').read_text(encoding='utf8'))
folder='hehe_sofa_20261127_parts'
with Client() as c:
 c.edit('material_folder_create',id=folder,name='禾禾沙发坐姿-新母版')
 c.edit('material_import',folder_id=folder,paths=[i['path'] for i in layout])
 library,_=c.call('material_list',{'folder_id':folder})
 (root/'evidence/source-library.json').write_text(json.dumps(library,ensure_ascii=False,indent=2),encoding='utf8')
 print('Library keys',list(library.keys()),flush=True)
 items=library.get('items',[])
 for layer in layout:
    stem=Path(layer['path']).stem
    item=next(i for i in items if i.get('name','').removesuffix('.png')==stem)
    width,height=struct.unpack('>II',Path(layer['path']).read_bytes()[16:24])
    c.edit('material_set_placement',id=item['id'],canvas_rect={'left':layer['x'],'top':layer['y'],'width':width,'height':height})
    c.edit('material_rename',id=item['id'],name=layer['name'])
    print('Placed',layer['name'],flush=True)
 psd=str(root/'sources/GuQingHe-Sofa-Live2D-source.psd')
 c.edit('material_export_psd',folder_id=folder,path=psd)
 c.edit('project_save')
 print('Layered PSD saved',flush=True)
 c.edit('project_import_psd',path=psd,modifiers='empty')
 info,_=c.call('workspace_inspect',{'scope':'layers','limit':32})
 edits=[]
 for layer in layout:
    current=next(i for i in info['items'] if i['name']==layer['name'])
    edits.append({'operation':'layer_classify','request':{'layer_id':current['id'],'role':layer['role'],'side':layer['side']}})
 c.edit('workspace_apply_edits',edits=edits,summary='指定新母版的眼白、虹膜、睫毛、头发和身体归属')
 print('Generating minimal continuous rig',flush=True)
 rig=c.edit('rig_generate',preset_group='modern-minimal')
 (root/'evidence/minimal-rig.json').write_text(json.dumps(rig,ensure_ascii=False,indent=2),encoding='utf8')
 overview,_=c.call('workspace_overview',{'limit':40})
 (root/'evidence/model-overview.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2),encoding='utf8')
 print('Model',overview.get('meshes'),'meshes',overview.get('parameters',{}).get('total'),'parameters',flush=True)
 c.edit('atlas_set_budget',page_size=2048,max_pages=1,padding=2)
 c.edit('atlas_pack',shape='mesh')
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Live2D-v01.psd2live'))
 exported=c.edit('project_export_target',target='cmo3',output_directory=str(root/'exports'))
 (root/'evidence/cmo3-export.json').write_text(json.dumps(exported,ensure_ascii=False,indent=2),encoding='utf8')
 print('CMO3 exported',flush=True)
 data,images=c.call('view_render_model',{'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
 if images:(root/'evidence/model-neutral.png').write_bytes(images[0])
