import sys,json,math
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
target='mesh:ArtMeshLayer'

def profile(u):
    # Source smile follows the character's existing head tilt.
    line=277.8-5.4*u
    top=line-0.7*math.sin(math.pi*u)
    bottom=line+7.9*math.sin(math.pi*u)
    return top,bottom,line

with Client() as c:
    c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Speech-B.psd2live'))
    anchors=[]
    for i in range(17):
        u=i/16;x=564.5+25.8*u;t,b,line=profile(u)
        for y in [t-10,t-6,t-2,t,t+(b-t)*.25,t+(b-t)*.5,t+(b-t)*.75,b,b+2,b+6,b+12]:
            anchors.append({'x':x/1086,'y':y/1448})
    for x in [559.5,595.3]:
        for y in range(260,300,4):anchors.append({'x':x/1086,'y':y/1448})
    c.edit('canvas_topology',id='ArtMeshLayer',action='add_points',anchors=anchors)
    points=[];offset=0
    while True:
        topology,_=c.call('mesh_get_topology',{'target':target,'section':'vertices','offset':offset,'limit':4096})
        points.extend(topology['items'])
        if topology.get('next_offset') is None:break
        offset=topology['next_offset']
    height=topology['bounds'][3]-topology['bounds'][1]
    c.edit('parameter_create',parameter_id='ParamMouthOpenY',name='语音嘴部开合',min=0,max=1,default=0)
    # Copy each approved eye pose independently. No eye keyform reset.
    keys=[]
    for r,l in [(1,1),(0,1),(1,0),(0,0)]:
        source={'ParamEyeROpen':r,'ParamEyeLOpen':l,'ParamMouthOpenY':0}
        keys.extend([{'op':'copy','target':target,'from':source,'key':{**source,'ParamMouthOpenY':1}}])
    c.edit('keyform_apply',changes=keys)
    ops=[]
    for index,px,py in points:
        x,y=px*1086,py*1448;u=(x-564.5)/25.8
        if u<-.2 or u>1.2:continue
        v=max(0,min(1,u));t,b,line=profile(v);b=max(t+.2,b)
        upper=t-10;lower=b+12
        if y<upper or y>lower:continue
        half=.55
        if y<t:new=upper+(y-upper)/(t-upper)*(line-half-upper)
        elif y<=b:new=line-half+(y-t)/(b-t)*half*2
        else:new=line+half+(y-b)/(lower-b)*(lower-line-half)
        taper=min(1,max(0,(u+.2)/.2),max(0,(1.2-u)/.2))
        dy=(new-y)*taper
        if abs(dy)>.005:ops.append({'type':'translate','delta':[0,dy/1448/height],'selection':{'indices':[index]}})
    changes=[]
    for r,l in [(1,1),(0,1),(1,0),(0,0)]:
        key={'ParamEyeROpen':r,'ParamEyeLOpen':l,'ParamMouthOpenY':0}
        for start in range(0,len(ops),16):changes.append({'target':target,'key':key,'operations':ops[start:start+16]})
    result=c.edit('rig_deform',changes=changes)
    c.edit('project_save')
    (root/'evidence/mouth-B-authoring.json').write_text(json.dumps({'mouthAffectedVertices':len(ops),'points':len(points),'result':result},ensure_ascii=False,indent=2),encoding='utf8')
    for name,v in [('closed',0),('half',.5),('open',1)]:
        _,im=c.call('view_render_model',{'parameters':{'ParamMouthOpenY':v,'ParamEyeLOpen':1,'ParamEyeROpen':1},'viewport':{'mode':'canvas_rect','left':472,'top':200,'width':200,'height':125},'target_long_edge':1000,'background':'checkerboard'})
        (root/'evidence'/('mouth-B-'+name+'.png')).write_bytes(im[0])
    print(json.dumps({'mouthVertices':len(ops),'points':len(points),'poses':'closed/half/open','candidate':'GuQingHe-Sofa-Speech-B.psd2live'}),flush=True)
