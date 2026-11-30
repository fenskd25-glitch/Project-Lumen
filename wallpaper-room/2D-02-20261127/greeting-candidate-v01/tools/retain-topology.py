import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
exec((root/'tools/reimport-arm.py').read_text(encoding='utf-8-sig').split('with Client()')[0])
exec((root/'tools/author-greeting.py').read_text(encoding='utf-8-sig').split('with Client()')[0])
def inside(x,y,p):
 hit=False
 for a,b in zip(p,p[1:]+p[:1]):
  if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
 return hit
with Client() as c:
 def edit(op,**kw):
  r=c.edit(op,**kw);print(op,flush=True);return r
 edit('history_checkout',node_id='history-9a9e21fd-f214-4a33-801c-4acf0cd69aa0')
 # Preserve the original topology and every facial keyform. Only source alpha changes.
 points=[]
 for row,y in enumerate(range(532,706,10)):
  xs=list(range(522,812,10));xs=xs if row%2==0 else xs[::-1]
  points.extend([[x,y] for x in xs if inside(x,y,hand) or inside(x,y,forearm)])
 edit('source_paint_eraser',layer_id='artwork:11a92bf07609',points=points,radius=8,hardness=.8,opacity=1,rebuild_mesh=False)
 meshes=[]
 for name in ['OriginalGreetingForearm','OriginalGreetingHand','UnderArmBookRepairPixels']:
  file=root/'assets'/(name+'.png');size,b=alpha_bounds(file.read_bytes());at=[147+(b[0]+b[2])/2,17+(b[1]+b[3])/2]
  edit('layer_import_images',paths=[str(file)],parent_deformer_id='WarpBodyBreath',at=at)
  obj=next(x for x in c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'] if x['name']==name and x['target'].startswith('mesh:'))
  meshes.append(obj['target'].split(':')[1]);edit('layer_draw_order',target=obj['target'],order=25 if name.startswith('Under') else 60 if name.endswith('Hand') else 50)
 edit('canvas_warp',id='WarpGreetingBody',name='招呼：上半身前倾',meshes=[],add_to='parent_of_deformer',deformer_id='WarpBodyBreath',bounds={'x':0,'y':0,'w':1086,'h':1448},rows=8,columns=8)
 edit('canvas_warp',id='WarpGreetingHead',name='招呼：抬头',meshes=[],add_to='parent_of_deformer',deformer_id='WarpGreetingBody',bounds={'x':0,'y':0,'w':1086,'h':1448},rows=8,columns=8)
 for id,name,target,ops in [
  ('ParamGreetingBody','招呼：身体前倾','warp:WarpGreetingBody',[{'type':'scale','factors':[1.025,1.015],'pivot':[.55,.55],'selection':{'rect':[.16,0,.9,.63],'feather':.2}},{'type':'translate','delta':[.008,-.006],'selection':{'rect':[.16,0,.9,.52],'feather':.2}}]),
  ('ParamGreetingHead','招呼：抬头','warp:WarpGreetingHead',[{'type':'translate','delta':[.005,-.012],'selection':{'rect':[.23,0,.83,.24],'feather':.15}},{'type':'rotate','degrees':-1.2,'pivot':[.54,.25],'selection':{'rect':[.23,0,.83,.24],'feather':.15}}])]:
  edit('author_axis',parameter={'id':id,'name':name,'min':0,'max':1,'default':0},shapes=[{'target':target,'value':1,'operations':ops}])
 edit('canvas_rotation',id='RotateGreetingForearmV2',name='招呼：前臂抬起',meshes=meshes[:2],origin=[790,540],angle=0,handle_length=140,preservePose=True)
 edit('canvas_rotation',id='RotateGreetingHandV2',name='招呼：手腕轻挥',meshes=[meshes[1]],origin=[629,599],angle=0,handle_length=60,preservePose=True)
 for id,name,min,max in [('ParamGreetingArm','招呼：抬手',0,1),('ParamGreetingWrist','招呼：手腕',-1,1)]:edit('parameter_create',parameter_id=id,name=name,min=min,max=max,default=0)
 edit('keyform_apply',changes=[{'op':'seed','target':'rotation:RotateGreetingForearmV2','key':{'ParamGreetingArm':v}} for v in [0,1]]+[{'op':'seed','target':'rotation:RotateGreetingHandV2','key':{'ParamGreetingWrist':v}} for v in [-1,0,1]])
 edit('keyform_apply',changes=[{'op':'set','target':'rotation:RotateGreetingForearmV2','key':{'ParamGreetingArm':1},'geometry':{'angle':95}},{'op':'set','target':'rotation:RotateGreetingHandV2','key':{'ParamGreetingWrist':1},'geometry':{'angle':8}},{'op':'set','target':'rotation:RotateGreetingHandV2','key':{'ParamGreetingWrist':-1},'geometry':{'angle':-8}}])
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':1}),('half',{'ParamGreetingArm':.5})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('topology-'+name+'.png')).write_bytes(ims[0])
 edit('project_save')
