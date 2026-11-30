import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 c.edit('rig_edit_structure',edits=[{'action':'static','kind':'mesh','id':id,'opacity':0} for id in ['ArtMeshImage','ArtMeshImage_2']])
 _,ims=c.call('view_render_model',{'parameters':{'ParamGreetingArm':1},'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
 (root/'evidence/invisible-mask.png').write_bytes(ims[0])
