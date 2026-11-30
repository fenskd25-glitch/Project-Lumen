import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 c.edit('keyform_apply',changes=[{'op':'seed','target':'mesh:ArtMeshLayer4','key':{'ParamGreetingArm':v}} for v in [0,.1,1]])
 c.edit('rig_deform',changes=[{'target':'mesh:ArtMeshLayer4','key':{'ParamGreetingArm':0},'operations':[{'type':'scale','factors':[.01,.01],'pivot':[.885,.128]}]}])
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':.96}),('half',{'ParamGreetingArm':.5})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('delivery-'+name+'.png')).write_bytes(ims[0])
 c.edit('project_save')
 for target in ['moc3','cmo3']:c.edit('project_export_target',target=target,output_directory=str(root/'model/runtime'))
 print('Delivery model exported',flush=True)
