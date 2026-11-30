import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 for name,layers in [('body',['split:d43231c36dea']),('patch',['split:9b5650c09108'])]:
  _,ims=c.call('view_render_model',{'include_layer_ids':layers,'viewport':{'mode':'canvas_rect','left':450,'top':460,'width':450,'height':300},'target_long_edge':900,'background':'checkerboard'})
  (root/'evidence'/('isolate-'+name+'.png')).write_bytes(ims[0])
 c.edit('layer_draw_order',target='mesh:ArtMeshLayer10',order=31)
 c.edit('atlas_pack',shape='mesh')
 _,ims=c.call('view_render_model',{'parameters':{'ParamGreetingArm':1},'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
 (root/'evidence/repacked-up.png').write_bytes(ims[0])
 c.edit('project_save')
