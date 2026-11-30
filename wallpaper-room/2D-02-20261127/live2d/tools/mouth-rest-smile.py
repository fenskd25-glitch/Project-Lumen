import sys,math
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
with Client() as c:
    points=[];offset=0
    while True:
        d,_=c.call('mesh_get_topology',{'target':'mesh:ArtMeshLayer','section':'vertices','offset':offset,'limit':4096})
        points.extend(d['items'])
        if d.get('next_offset') is None:break
        offset=d['next_offset']
    height=d['bounds'][3]-d['bounds'][1];ops=[]
    for index,px,py in points:
        x,y=px*1086,py*1448;u=(x-564.5)/25.8
        if u<0 or u>1:continue
        line=277.8-5.4*u;t=line-.7*math.sin(math.pi*u);b=max(t+.2,line+7.9*math.sin(math.pi*u))
        upper,lower=t-10,b+12
        if y<upper or y>lower:continue
        w=(y-upper)/(t-upper) if y<t else (lower-y)/(lower-b) if y>b else 1
        dy=2.2*math.sin(math.pi*u)*w
        if dy>.005:ops.append({'type':'translate','delta':[0,dy/1448/height],'selection':{'indices':[index]}})
    changes=[]
    for r,l in [(1,1),(0,1),(1,0),(0,0)]:
        for start in range(0,len(ops),16):changes.append({'target':'mesh:ArtMeshLayer','key':{'ParamEyeROpen':r,'ParamEyeLOpen':l,'ParamMouthOpenY':0},'operations':ops[start:start+16]})
    c.edit('rig_deform',changes=changes);c.edit('project_save')
    c.edit('project_export_target',target='moc3',output_directory=str(root/'runtime-speech-B-final'))
    print('Closed smile refined; exported final normal-axis model',flush=True)
