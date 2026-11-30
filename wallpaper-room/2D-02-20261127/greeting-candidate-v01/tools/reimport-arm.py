import sys,json,struct,zlib
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
def alpha_bounds(data):
 # Read-only PNG alpha bounds; no pixel editing or image re-encoding.
 w,h,depth,kind=struct.unpack('>IIBB',data[16:26]);assert (depth,kind)==(8,6)
 pos=8;parts=[]
 while pos<len(data):
  n=struct.unpack('>I',data[pos:pos+4])[0]
  if data[pos+4:pos+8]==b'IDAT':parts.append(data[pos+8:pos+8+n])
  pos+=n+12
 raw=zlib.decompress(b''.join(parts));stride=w*4;prev=bytearray(stride);bounds=[w,h,0,0]
 for y in range(h):
  offset=y*(stride+1);f=raw[offset];row=bytearray(raw[offset+1:offset+1+stride])
  for i in range(stride):
   a=row[i-4] if i>=4 else 0;b=prev[i];d=prev[i-4] if i>=4 else 0
   if f==1:v=a
   elif f==2:v=b
   elif f==3:v=(a+b)//2
   elif f==4:
    p=a+b-d;pa,pb,pc=abs(p-a),abs(p-b),abs(p-d);v=a if pa<=pb and pa<=pc else b if pb<=pc else d
   else:v=0
   row[i]=(row[i]+v)&255
  xs=[x for x in range(w) if row[x*4+3]]
  if xs:bounds=[min(bounds[0],xs[0]),min(bounds[1],y),max(bounds[2],xs[-1]+1),max(bounds[3],y+1)]
  prev=row
 return (w,h),bounds
with Client() as c:
 def layers():return c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items']
 def lid(name):return next(x['id'] for x in layers() if x['name']==name)
 new=[]
 for name in ['GreetingForearm','GreetingHand']:
  _,images=c.call('view_render_layer',{'layer_id':lid(name),'target_long_edge':1419,'background':'transparent'})
  file=root/'assets'/('Original'+name+'.png');file.write_bytes(images[0]);size,b=alpha_bounds(images[0]);center=[147+(b[0]+b[2])/2,17+(b[1]+b[3])/2]
  c.edit('layer_import_images',paths=[str(file)],parent_deformer_id='WarpBodyBreath',at=center,anchor_layer_id=lid('BodyFaceRetained'),in_front=True)
  print('Reimported',name,size,b,center,flush=True)
  objs=c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'];new.append(next(x['target'].split(':')[1] for x in objs if x['name']=='Original'+name and x['target'].startswith('mesh:')))
 c.edit('object_edit_appearance',edits=[{'action':'visibility','kind':'mesh','id':id,'visible':False} for id in ['ArtMeshLayer4','ArtMeshLayer6']])
 c.edit('canvas_rotation',id='RotateGreetingForearmV2',name='招呼：原像素前臂',meshes=new,origin=[790,540],angle=0,handle_length=140,preservePose=True)
 c.edit('canvas_rotation',id='RotateGreetingHandV2',name='招呼：原像素手腕',meshes=[new[1]],origin=[629,599],angle=0,handle_length=60,preservePose=True)
 c.edit('keyform_apply',changes=[{'op':'seed','target':'rotation:RotateGreetingForearmV2','key':{'ParamGreetingArm':v}} for v in [0,1]]+[{'op':'seed','target':'rotation:RotateGreetingHandV2','key':{'ParamGreetingWrist':v}} for v in [-1,0,1]])
 c.edit('keyform_apply',changes=[{'op':'set','target':'rotation:RotateGreetingForearmV2','key':{'ParamGreetingArm':1},'geometry':{'angle':95}},{'op':'set','target':'rotation:RotateGreetingHandV2','key':{'ParamGreetingWrist':1},'geometry':{'angle':8}},{'op':'set','target':'rotation:RotateGreetingHandV2','key':{'ParamGreetingWrist':-1},'geometry':{'angle':-8}}])
 for name,pose in {'rest':{},'half':{'ParamGreetingArm':.5},'up':{'ParamGreetingArm':1},'wrist':{'ParamGreetingArm':1,'ParamGreetingWrist':1}}.items():
  _,images=c.call('view_render_model',{'parameters':pose,'viewport':{'mode':'canvas_rect','left':430,'top':280,'width':600,'height':500},'target_long_edge':1000,'background':'transparent'})
  (root/'evidence'/('reimport-'+name+'.png')).write_bytes(images[0]);print(name,flush=True)
 c.edit('project_save')
