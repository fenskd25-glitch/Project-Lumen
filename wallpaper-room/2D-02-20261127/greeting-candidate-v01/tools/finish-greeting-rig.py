import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 def edit(op,**kwargs):
  r=c.edit(op,**kwargs);print(op,'done',flush=True);return r
 edit('canvas_rotation',id='RotateGreetingArm',name='招呼：肘部抬臂',meshes=[],add_to='parent_of_deformer',deformer_id='WarpGreetingArm',origin=[790,540],angle=0,handle_length=140,preservePose=True)
 edit('parameter_create',parameter_id='ParamGreetingArm',name='招呼：抬手',min=0,max=1,default=0)
 edit('parameter_create',parameter_id='ParamGreetingWrist',name='招呼：手腕',min=-1,max=1,default=0)
 edit('keyform_apply',changes=[{'op':'seed','target':'rotation:RotateGreetingArm','key':{'ParamGreetingArm':v}} for v in [0,1]]+[{'op':'seed','target':'rotation:RotateGreetingWrist','key':{'ParamGreetingWrist':v}} for v in [-1,0,1]])
 edit('keyform_apply',changes=[{'op':'set','target':'rotation:RotateGreetingArm','key':{'ParamGreetingArm':1},'geometry':{'angle':100}},{'op':'set','target':'rotation:RotateGreetingWrist','key':{'ParamGreetingWrist':1},'geometry':{'angle':9}},{'op':'set','target':'rotation:RotateGreetingWrist','key':{'ParamGreetingWrist':-1},'geometry':{'angle':-9}}])
 view={'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448}
 poses={'neutral':{},'notice':{'ParamGreetingHead':1},'lean':{'ParamGreetingHead':1,'ParamGreetingBody':1},'half-arm':{'ParamGreetingHead':1,'ParamGreetingBody':1,'ParamGreetingArm':.5},'greeting':{'ParamGreetingHead':1,'ParamGreetingBody':1,'ParamGreetingArm':1,'ParamGreetingWrist':.6},'combined':{'ParamGreetingHead':1,'ParamGreetingBody':1,'ParamGreetingArm':1,'ParamEyeLOpen':.2,'ParamEyeROpen':.2,'ParamMouthOpenY':.6,'ParamMouthForm':.6}}
 for name,pose in poses.items():
  _,images=c.call('view_render_model',{'parameters':pose,'viewport':view,'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('rig-'+name+'.png')).write_bytes(images[0]);print('rendered',name,flush=True)
 edit('atlas_set_budget',page_size=2048,max_pages=2,padding=3);edit('atlas_pack',shape='mesh')
 edit('project_save')
 for target in ['moc3','cmo3']:
  r=edit('project_export_target',target=target,output_directory=str(root/'model/runtime'))
  (root/'evidence'/('export-'+target+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf8')
 overview,_=c.call('workspace_overview',{'limit':40})
 (root/'evidence/rig-overview.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2),encoding='utf8')
 print('Greeting rig saved and exported',flush=True)
