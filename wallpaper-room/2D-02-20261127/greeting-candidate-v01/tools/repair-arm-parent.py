import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 c.edit('object_edit_appearance',edits=[{'action':'bind','kind':'mesh','id':id,'parent_id':'WarpBodyBreath','space':'canvas'} for id in ['ArtMeshLayer4','ArtMeshLayer6']])
 print('Arm meshes moved with canvas appearance preserved',flush=True)
 c.edit('canvas_rotation',id='RotateArmGreetingClean',name='招呼：独立前臂',meshes=['ArtMeshLayer4','ArtMeshLayer6'],origin=[790,540],angle=0,handle_length=140,preservePose=True)
 c.edit('canvas_rotation',id='RotateWristGreetingClean',name='招呼：独立手腕',meshes=['ArtMeshLayer4'],origin=[629,599],angle=0,handle_length=60,preservePose=True)
 c.edit('keyform_apply',changes=[{'op':'seed','target':'rotation:RotateArmGreetingClean','key':{'ParamGreetingArm':v}} for v in [0,1]]+[{'op':'seed','target':'rotation:RotateWristGreetingClean','key':{'ParamGreetingWrist':v}} for v in [-1,0,1]])
 c.edit('keyform_apply',changes=[{'op':'set','target':'rotation:RotateArmGreetingClean','key':{'ParamGreetingArm':1},'geometry':{'angle':95}},{'op':'set','target':'rotation:RotateWristGreetingClean','key':{'ParamGreetingWrist':1},'geometry':{'angle':8}},{'op':'set','target':'rotation:RotateWristGreetingClean','key':{'ParamGreetingWrist':-1},'geometry':{'angle':-8}}])
 for name,pose in {'rest':{},'half':{'ParamGreetingArm':.5},'up':{'ParamGreetingArm':1},'wrist':{'ParamGreetingArm':1,'ParamGreetingWrist':1}}.items():
  _,images=c.call('view_render_model',{'parameters':pose,'viewport':{'mode':'canvas_rect','left':430,'top':280,'width':600,'height':500},'target_long_edge':1000,'background':'transparent'})
  (root/'evidence'/('reparent-'+name+'.png')).write_bytes(images[0]);print(name,flush=True)
 c.edit('project_save')
