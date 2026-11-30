import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
with Client() as c:
 for pid in ['ParamEyeROpen','ParamEyeLOpen']:c.edit('parameter_delete',parameter_id=pid)
 r=c.edit('author_axis',parameter={'id':'ParamEyeROpen','min':0,'max':1,'default':1},shapes=[{'target':'mesh:ArtMeshLayerR','value':0,'operations':[{'type':'scale','factors':[1,.04],'pivot':[.5,.75]}]},{'target':'mesh:ArtMeshEyelashR','value':0,'operations':[{'type':'translate','delta':[0,.65]}]}])
 print('author',r.get('applied'),r.get('state'))
 for v in [1,.5,0]:
  d,im=c.call('view_render_model',{'parameters':{'ParamEyeROpen':v},'viewport':{'mode':'canvas_rect','left':440,'top':170,'width':250,'height':165},'target_long_edge':1000,'background':'checkerboard'})
  (root/'evidence'/('eye-test-'+str(v)+'.png')).write_bytes(im[0])
  print('render',v,{k:x for k,x in d.items() if k in ['appliedParameters','visibleBounds','bounds','layers']})
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Live2D-manual.psd2live'))
