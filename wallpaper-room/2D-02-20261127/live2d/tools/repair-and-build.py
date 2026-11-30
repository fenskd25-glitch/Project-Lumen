import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
layout=json.loads((root/'evidence/final-layer-layout.json').read_text(encoding='utf8'))
folder='hehe_sofa_20261127_parts'
with Client() as c:
 c.edit('project_open',path=str(root/'project/source-extraction.psd2live'))
 library,_=c.call('material_list',{'folder_id':folder})
 by_name={i['name']:i['id'] for i in library['items']}
 for name,start,end in [('white_right',[25,7],[60,42]),('white_left',[16,11],[51,46])]:
    c.edit('material_paint',id=by_name[name],mode='shape',shape='ellipse',**{'from':start,'to':end},filled=True,color=[255,246,243,255],opacity=1)
 c.edit('material_paint',id=by_name['head_skin_cap'],gestures=[{'mode':'eraser','points':[[2,301],[124,301]],'radius':9,'hardness':0},{'mode':'eraser','points':[[235,301],[371,301]],'radius':9,'hardness':0}])
 psd=str(root/'sources/GuQingHe-Sofa-Live2D-source.psd')
 c.edit('material_export_psd',folder_id=folder,path=psd);c.edit('project_save')
 print('Eye support repaired in source materials',flush=True)
 c.edit('project_import_psd',path=psd,modifiers='empty')
 info,_=c.call('workspace_inspect',{'scope':'layers','limit':32})
 edits=[]
 for layer in layout:
    current=next(i for i in info['items'] if i['name']==layer['name'])
    edits.append({'operation':'layer_classify','request':{'layer_id':current['id'],'role':layer['role'],'side':layer['side']}})
 c.edit('workspace_apply_edits',edits=edits,summary='按部位指定连续变形的图层归属')
 c.edit('rig_generate',preset_group='modern-minimal')
 c.edit('atlas_set_budget',page_size=2048,max_pages=1,padding=2);c.edit('atlas_pack',shape='mesh')
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Live2D-v01.psd2live'))
 c.edit('project_export_target',target='cmo3',output_directory=str(root/'exports'))
 print('Editable model and CMO3 updated',flush=True)
 for name,values,viewport in [
  ('neutral',{},[0,0,1086,1448]),
  ('eyes-open',{'ParamEyeLOpen':1,'ParamEyeROpen':1},[440,170,250,155]),
  ('eyes-half',{'ParamEyeLOpen':.5,'ParamEyeROpen':.5},[440,170,250,155]),
  ('eyes-closed',{'ParamEyeLOpen':0,'ParamEyeROpen':0},[440,170,250,155]),
  ('mouth-half',{'ParamMouthOpenY':.5},[520,245,100,70]),
 ]:
    data,images=c.call('view_render_model',{'parameters':values,'viewport':dict(zip(['mode','left','top','width','height'],['canvas_rect']+viewport)),'target_long_edge':1448 if name=='neutral' else 1000,'background':'transparent' if name=='neutral' else 'checkerboard'})
    if images:(root/'evidence'/f'model-{name}.png').write_bytes(images[0])
    print(name,'rendered',flush=True)
