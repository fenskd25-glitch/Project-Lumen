import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 c.edit('layer_transform',layer_id='import:550f1234d0dc',scale=1.08,pivot=[710.5,612])
 c.edit('layer_transform',layer_id='import:2fb3b88a039e',scale=1.16,pivot=[580,579])
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':1}),('half',{'ParamGreetingArm':.5})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('review-'+name+'.png')).write_bytes(ims[0])
 c.edit('atlas_set_budget',page_size=2048,max_pages=2,padding=4);c.edit('atlas_pack',shape='rect');c.edit('project_save')
 for target in ['moc3','cmo3']:c.edit('project_export_target',target=target,output_directory=str(root/'model/runtime'))
 print('Final clipped candidate exported',flush=True)
