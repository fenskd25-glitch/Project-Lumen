import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 c.edit('history_checkout',node_id='history-ef5c098c-026a-4b6c-83e4-6ca78cff039a')
 ls=c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items'];layer=next(x['id'] for x in ls if x['name']=='UnderArmBookRepairPixels')
 # Soft brush only at the overlap boundary; the newly revealed central region stays opaque.
 c.edit('source_paint_eraser',layer_id=layer,points=[[500,500],[840,500],[840,730],[500,730],[500,500]],radius=13,hardness=0,opacity=.85,rebuild_mesh=False)
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':1}),('half',{'ParamGreetingArm':.5}),('combined',{'ParamGreetingArm':.96,'ParamGreetingHead':1,'ParamGreetingBody':.85,'ParamMouthOpenY':.6,'ParamEyeLOpen':.4,'ParamEyeROpen':.4})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('final-'+name+'.png')).write_bytes(ims[0])
 c.edit('atlas_pack',shape='mesh');c.edit('project_save')
 for target in ['moc3','cmo3']:c.edit('project_export_target',target=target,output_directory=str(root/'model/runtime'))
 print('Candidate saved and exported',flush=True)
