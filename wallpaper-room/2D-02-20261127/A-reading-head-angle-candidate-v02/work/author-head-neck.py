from pathlib import Path
import json,math,sys,shutil
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
B=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\A-reading-head-angle-candidate-v01')
R=B.with_name('A-reading-head-angle-candidate-v02')
for part in ['model','evidence','sources','work']: (R/part).mkdir(parents=True,exist_ok=True)
for f in (B/'sources').iterdir():
 if f.is_file() and not (R/'sources'/f.name).exists(): shutil.copy2(f,R/'sources'/f.name)
src=B/'model/GuQingHe-A-HeadAngle-v01.psd2live'
dst=R/'model/GuQingHe-A-HeadAngle-v02.psd2live'
if not dst.exists():shutil.copy2(src,dst)
core=json.loads((B/'evidence/flat-core-vertices.json').read_text(encoding='utf-8'))
objects=json.loads((B/'evidence/flat-objects.json').read_text(encoding='utf-8'))['items']
layers={l['id']:l for l in json.loads((B/'evidence/flat-layers.json').read_text(encoding='utf-8'))['items']}
names={o['target'].split(':',1)[1]:o for o in objects if o['target'].startswith('mesh:')}
PPU=core['canvas']['PixelsPerUnit'];OX=core['canvas']['CanvasOriginX'];OY=core['canvas']['CanvasOriginY']
def smooth(a,b,x):
 t=max(0.,min(1.,(x-a)/(b-a)));return t*t*(3-2*t)
def selected(n):
 return any(s in n for s in ['发','脸底','耳 ·','眉','眼 ·','唇','口腔']) or n=='颈部'
def project(x,y,angle,name):
 # Rodrigues yaw around an inclined neck axis; all points share this frame.
 # Artwork has a lowered head; axis projects 0.06 toward the viewer.
 th=math.radians(angle);co=math.cos(th);si=math.sin(th)
 az=.06;ay=math.sqrt(1-az*az);cx=797.;cy=436.
 X=x-cx;Y=y-cy
 nx=(x-797.)/79.;ny=(min(y,410.)-317.)/100.
 front=24.*math.sqrt(max(0.,1.-nx*nx-ny*ny))
 front+=5.*math.exp(-((x-796.)/15)**2-((y-381.)/17)**2)
 z=28.+front
 if '耳 ·' in name:z=27.
 if name.startswith('后发'):
  # Root coincides with the crown, rear volume recedes below the crown.
  z=28.+front*(1.-smooth(275.,375.,y))-10.*smooth(320.,415.,y)
 if '发' in name:
  weight=1.-smooth(420.,650.,y)
 elif name=='颈部':
  weight=1.-smooth(397.,438.,y);z=28.
 else:weight=1.-smooth(418.,446.,y)
 dx=(co-1.)*X+si*(ay*z-az*Y)
 dy=si*az*X+(co-1.)*az*az*Y+(1.-co)*ay*az*z
 return dx*weight,dy*weight
changes=[];targets=[];counts={}
for d in core['drawables']:
 o=names[d['id']];n=o['name']
 if not selected(n):continue
 targets.append(o['target'])
 rest=[(d['vertices'][2*i]*PPU+OX, OY-d['vertices'][2*i+1]*PPU) for i in range(len(d['vertices'])//2)]
 for angle in [-30,30]:
  moves=[]
  for i,(x,y) in enumerate(rest):
   dx,dy=project(x,y,angle,n)
   if abs(dx)+abs(dy)<.00001:continue
   moves.append((i,dx,dy))
  counts[n]=len(moves)
  current=[list(p) for p in rest]
  for start in range(0,len(moves),16):
   # rig_deform fixes the input bounds per change, not across successive changes.
   width=max(p[0] for p in current)-min(p[0] for p in current)
   height=max(p[1] for p in current)-min(p[1] for p in current)
   ops=[]
   for i,dx,dy in moves[start:start+16]:
    ops.append({'type':'translate','delta':[dx/width,dy/height],'selection':{'indices':[i]}})
    current[i][0]+=dx;current[i][1]+=dy
   changes.append({'target':o['target'],'key':{'ParamAngleX':angle},'operations':ops})
metrics={}
for tag,x,y,n in [('发顶中心',797,200,'前发 · 刘海'),('前发根',797,270,'前发 · 刘海'),('眼线中部',787,356,'左眼 · 虹膜'),('鼻尖',796,381,'脸底 · 含额头与头皮'),('下巴',799,408,'脸底 · 含额头与头皮'),('颈根',797,438,'颈部'),('后脑轮廓',875,300,'后发 · 发根与后部发束'),('后发梢',938,632,'后发 · 发根与后部发束')]:
 metrics[tag]={'rest':[x,y],'delta':{str(a):list(project(x,y,a,n)) for a in [-30,0,30]}}
(R/'evidence/authored-control-landmarks.json').write_text(json.dumps(metrics,ensure_ascii=False,indent=2),encoding='utf-8')
(R/'evidence/exact-vertex-counts.json').write_text(json.dumps(counts,ensure_ascii=False,indent=2),encoding='utf-8')
print('head targets',len(targets),'vertices',sum(counts.values()),'changes',len(changes),flush=True)
with Client() as c:
 c.edit('project_open',path=str(dst))
 overview,_=c.call('workspace_overview',{'limit':64})
 (R/'evidence/source-workspace-overview.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2),encoding='utf-8')
 c.edit('keyform_apply',changes=[{'op':'reset','target':t,'all_keys':True,'to':'default'} for t in targets])
 for start in range(0,len(changes),96):
  c.edit('rig_deform',changes=changes[start:start+96])
  print('authored batch',start,len(changes),flush=True)
 c.edit('project_save')
 for tag,v in [('minus30',-30),('minus15',-15),('zero',0),('plus15',15),('plus30',30)]:
  meta,ims=c.call('view_render_model',{'parameters':{'ParamAngleX':v},'viewport':{'mode':'canvas_rect','left':650,'top':175,'width':415,'height':350},'target_long_edge':1245,'background':'transparent'})
  if ims:(R/'evidence'/('head-'+tag+'.png')).write_bytes(ims[0])
  (R/'evidence'/('head-'+tag+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
  print('rendered',tag,flush=True)

