import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
exec((root/'tools/reimport-arm.py').read_text(encoding='utf-8-sig').split('with Client()')[0])
with Client() as c:
 _,ims=c.call('view_render_layer',{'layer_id':'split:9b5650c09108','target_long_edge':1419,'background':'transparent'})
 file=root/'assets/UnderArmBookRepairPixels.png';file.write_bytes(ims[0]);size,b=alpha_bounds(ims[0]);print(size,b,flush=True)
 c.edit('layer_import_images',paths=[str(file)],parent_deformer_id='WarpBodyBreath',at=[147+(b[0]+b[2])/2,17+(b[1]+b[3])/2])
 objs=c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'];obj=next(x for x in objs if x['name']=='UnderArmBookRepairPixels' and x['target'].startswith('mesh:'))
 c.edit('layer_draw_order',target=obj['target'],order=31)
 c.edit('layer_delete',layer_id='split:9b5650c09108')
 for name,p in [('up',{'ParamGreetingArm':1}),('rest',{}),('half',{'ParamGreetingArm':.5})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('freshpatch-'+name+'.png')).write_bytes(ims[0])
 c.edit('project_save')

