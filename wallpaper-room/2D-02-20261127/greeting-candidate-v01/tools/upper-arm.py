import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
exec((root/'tools/reimport-arm.py').read_text(encoding='utf-8-sig').split('with Client()')[0])
with Client() as c:
 c.edit('layer_import_images',paths=[str(root.parent/'live2d/sources/BodyFaceOriginal.png')],parent_deformer_id='WarpBodyBreath',at=[508,726.5])
 ls=c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items'];lid=next(x['id'] for x in ls if x['name']=='BodyFaceOriginal')
 c.edit('source_split_polygon',layer_id=lid,polygon=[[670,345],[790,345],[820,480],[810,540],[790,560],[745,545],[700,525],[670,480]],names=['OriginalUpperArmPixels','UnusedOriginalBody'])
 c.edit('layer_delete',layer_id=next(x['id'] for x in c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items'] if x['name']=='UnusedOriginalBody'))
 lid=next(x['id'] for x in c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items'] if x['name']=='OriginalUpperArmPixels')
 _,ims=c.call('view_render_layer',{'layer_id':lid,'target_long_edge':1419,'background':'transparent'})
 file=root/'assets/UpperArmOriginal.png';file.write_bytes(ims[0]);size,b=alpha_bounds(ims[0]);print(size,b,flush=True)
 # Native source export keeps the original full-canvas source extent.
 c.edit('layer_import_images',paths=[str(file)],parent_deformer_id='WarpBodyBreath',at=[147+(b[0]+b[2])/2,17+(b[1]+b[3])/2])
 c.edit('layer_delete',layer_id=lid)
 obj=next(x for x in c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'] if x['name']=='UpperArmOriginal' and x['target'].startswith('mesh:'))
 c.edit('layer_draw_order',target=obj['target'],order=40)
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':1})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('upper-'+name+'.png')).write_bytes(ims[0])
 c.edit('project_save')
