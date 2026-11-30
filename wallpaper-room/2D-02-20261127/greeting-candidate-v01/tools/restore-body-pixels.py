import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 c.edit('history_checkout',node_id='history-2d7a0d10-5e0f-4d4a-9fb9-f83918e69d94')
 _,ims=c.call('view_render_layer',{'layer_id':'split:d43231c36dea','target_long_edge':1415,'background':'transparent'})
 file=root/'assets/BodyRetainedBeforePaint.png';file.write_bytes(ims[0])
 c.edit('history_checkout',node_id='history-ef5c098c-026a-4b6c-83e4-6ca78cff039a')
 c.edit('layer_replace_image',layer_id='split:d43231c36dea',path=str(file),rebuild_mesh=False)
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':1}),('half',{'ParamGreetingArm':.5})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('narrow-'+name+'.png')).write_bytes(ims[0])
 c.edit('project_save')
