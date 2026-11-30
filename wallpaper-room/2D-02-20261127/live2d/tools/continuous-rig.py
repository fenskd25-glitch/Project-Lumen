import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
with Client() as c:
 layers,_=c.call('workspace_inspect',{'scope':'layers','limit':16})
 layout=[]
 for layer in layers['items']:
  info,_=c.call('layer_get_texture',{'layer_id':layer['id']});rect=info['canvas_rect']
  layout.append({'path':str(root/'sources'/(layer['name']+'.png')),'name':layer['name'],'role':'unknown','x':round(rect['left']),'y':round(rect['top'])})
 c.edit('project_create_artwork',discard_unsaved=True,width=1086,height=1448,layers=layout)
 stack,_=c.call('modifier_stack',{})
 if stack.get('entries'):c.edit('workspace_apply_edits',edits=[{'operation':'modifier_remove','request':{'id':x['id']}} for x in reversed(stack['entries'])],summary='只保留最小手工连续变形')
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Continuous.psd2live'))
 objects,_=c.call('workspace_inspect',{'scope':'objects','limit':16})
 meshes={x['name']:x['target'] for x in objects['items'] if x['target'].startswith('mesh:')}
 def warp(id,name,targets,rows=6,cols=6):
  r=c.edit('rig_create_warp',id=id,name=name,targets=targets,rows=rows,columns=cols)
  print(id,'warp',r.get('applied'),flush=True)
 r=c.edit('canvas_warp',id='WarpBodyBreath',name='全身呼吸',meshes=[x.split(':')[1] for x in meshes.values()],rows=6,columns=6,bounds={'x':0,'y':0,'w':1086,'h':1448})
 print('Root warp',r.get('applied'),flush=True)
 warp('WarpHairL','左侧发梢',[meshes['HairLeftOriginal']])
 warp('WarpHairR','右侧发梢',[meshes['HairRightOriginal']])
 warp('WarpHead','头部轻动',[meshes['BodyFaceOriginal']],6,6)
 print('warps created',flush=True)
 def axis(id,name,min,max,default,target,ops,mirror=False):
  r=c.edit('author_axis',parameter={'id':id,'name':name,'min':min,'max':max,'default':default},shapes=[{'target':target,'value':max,'operations':ops}],mirror=mirror)
  print(id,'axis',r.get('applied'),flush=True)
 axis('ParamBreath','呼吸',0,1,0,'warp:WarpBodyBreath',[{'type':'scale','factors':[1.004,1.004],'pivot':[.5,1]}])
 for side in ['L','R']:
  axis('ParamHair'+side,('左' if side=='L' else '右')+'侧发梢',-1,1,0,'warp:WarpHair'+side,[{'type':'arc','degrees':1.5,'root':[.5,0],'tip':[.5,1],'root_pin':.5}],True)
 axis('ParamAngleZ','头部轻倾',-1,1,0,'warp:WarpHead',[{'type':'rotate','degrees':1.4,'pivot':[.58,.22],'selection':{'center':[.55,.12],'radius':.22,'feather':.08}}],True)
 c.edit('atlas_set_budget',page_size=2048,max_pages=1,padding=2);c.edit('atlas_pack',shape='mesh')
 c.edit('project_save')
 for target in ['cmo3','moc3']:
  r=c.edit('project_export_target',target=target,output_directory=str(root/'runtime'))
  (root/'evidence'/('continuous-'+target+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf8')
  print(target,'exported',flush=True)
 overview,_=c.call('workspace_overview',{'limit':24})
 (root/'evidence/continuous-overview.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2),encoding='utf8')
 for name,params in [('neutral',{}),('motion',{'ParamBreath':1,'ParamAngleZ':1,'ParamHairL':1,'ParamHairR':-1})]:
  d,im=c.call('view_render_model',{'parameters':params,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('continuous-'+name+'.png')).write_bytes(im[0])
 print('actual poses exported',flush=True)
