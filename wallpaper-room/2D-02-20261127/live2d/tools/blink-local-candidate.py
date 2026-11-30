import sys,json,math
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
target='mesh:ArtMeshLayer'
def curves(side,u):
 if side=='R':return 233-60*u+50*u*u,233-10*u+21*math.sin(math.pi*u),233-10*u+8*math.sin(math.pi*u)
 return 207-52*u+41*u*u,207-11*u+21*math.sin(math.pi*u),207-11*u+8*math.sin(math.pi*u)
regions={'R':(480,552),'L':(579,647)}
with Client() as c:
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Blink-A2.psd2live'))
 anchors=[]
 for side,(x0,x1) in regions.items():
  for i in range(13):
   u=i/12;x=x0+(x1-x0)*u;top,bottom,closed=curves(side,u)
   if bottom-top<2:bottom=top+2
   ys=[top-16,top-10,top-4,top,top+(bottom-top)*.25,top+(bottom-top)*.5,top+(bottom-top)*.75,bottom,bottom+5,bottom+12]
   for y in ys:anchors.append({'x':x/1086,'y':y/1448})
  for x in [x0-7,x1+7]:
   for y in range(170 if side=='L' else 195,246 if side=='L' else 270,6):anchors.append({'x':x/1086,'y':y/1448})
 c.edit('canvas_topology',id='ArtMeshLayer',action='add_points',anchors=anchors)
 all_points=[]
 offset=0
 while True:
  topology,_=c.call('mesh_get_topology',{'target':target,'section':'vertices','offset':offset,'limit':4096})
  all_points.extend(topology['items'])
  if topology.get('next_offset') is None:break
  offset=topology['next_offset']
 bounds=topology['bounds'];height=bounds[3]-bounds[1]
 print('Eye support vertices',len(all_points),'bounds',bounds,flush=True)
 for side in ['R','L']:
  c.edit('parameter_create',parameter_id='ParamEye'+side+'Open',name=('右' if side=='R' else '左')+'眼开合',min=0,max=1,default=1)
 keys=[{'ParamEyeROpen':r,'ParamEyeLOpen':l} for r,l in [(1,1),(0,1),(1,0),(0,0)]]
 c.edit('keyform_apply',changes=[{'op':'seed','target':target,'key':key} for key in keys])
 movements={}
 for side,(x0,x1) in regions.items():
  ops=[]
  for index,px,py in all_points:
   x,y=px*1086,py*1448
   u=(x-x0)/(x1-x0)
   if u<-.1 or u>1.1:continue
   t,b,closed=curves(side,max(0,min(1,u)));b=max(t+2,b)
   topSkin=t-16;bottomSkin=b+12
   if y<topSkin or y>bottomSkin:continue
   if y<t:newY=topSkin+(y-topSkin)/(t-topSkin)*(closed-.6-topSkin)
   elif y<=b:newY=closed-.6+(y-t)/(b-t)*1.2
   else:newY=closed+.6+(y-b)/(bottomSkin-b)*(bottomSkin-closed-.6)
   taper=1
   if u<0:taper=max(0,1+u/.1)
   if u>1:taper=max(0,1-(u-1)/.1)
   dy=(newY-y)*taper
   if abs(dy)<.01:continue
   ops.append({'type':'translate','delta':[0,dy/1448/height],'selection':{'indices':[index]}})
  movements[side]=ops
  print(side,'moving points',len(ops),flush=True)
 changes=[]
 for key in keys[1:]:
  ops=[]
  for side in ['R','L']:
   if key['ParamEye'+side+'Open']==0:ops.extend(movements[side])
  for start in range(0,len(ops),16):changes.append({'target':target,'key':key,'operations':ops[start:start+16]})
 result=c.edit('rig_deform',changes=changes)
 print('Local keyforms applied',result.get('applied'),flush=True)
 c.edit('project_save')
 (root/'evidence/blink-A2-authoring.json').write_text(json.dumps({'parameters':keys,'regionPoints':{s:len(movements[s]) for s in movements},'result':result},ensure_ascii=False,indent=2),encoding='utf8')
 for name,v in [('open',1),('half',.5),('closed',0)]:
  d,im=c.call('view_render_model',{'parameters':{'ParamEyeROpen':v,'ParamEyeLOpen':v},'viewport':{'mode':'canvas_rect','left':450,'top':155,'width':235,'height':135},'target_long_edge':1175,'background':'checkerboard'})
  (root/'evidence'/('blink-A2-'+name+'.png')).write_bytes(im[0])
 print('Three actual eye poses saved',flush=True)
