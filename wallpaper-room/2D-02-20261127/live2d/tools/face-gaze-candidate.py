import sys,json,math,itertools
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
target='mesh:ArtMeshLayer'
def eye(side,u):
    if side=='R':return 233-60*u+50*u*u,233-10*u+21*math.sin(math.pi*u)
    return 207-52*u+41*u*u,207-11*u+21*math.sin(math.pi*u)
eyes={'R':(480,552),'L':(579,647)}
def brow(side,u):
    return 204-31*u+15*u*u if side=='R' else 174-13*u+10*u*u
brows={'R':(478,529),'L':(580,637)}
with Client() as c:
    c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Face-C.psd2live'))
    anchors=[]
    for side,(x0,x1) in eyes.items():
        for i in range(17):
            u=i/16;t,b=eye(side,u);x=x0+(x1-x0)*u
            for v in [.1,.2,.35,.45,.55,.65,.8,.9]:anchors.append({'x':x/1086,'y':(t+(b-t)*v)/1448})
    for side,(x0,x1) in brows.items():
        for i in range(18):
            u=i/17;x=x0+(x1-x0)*u;y=brow(side,u)
            for delta in [-10,-6,-3,0,3,6,10]:anchors.append({'x':x/1086,'y':(y+delta)/1448})
    c.edit('canvas_topology',id='ArtMeshLayer',action='add_points',anchors=anchors)
    points=[];offset=0
    while True:
        topology,_=c.call('mesh_get_topology',{'target':target,'section':'vertices','offset':offset,'limit':4096})
        points.extend(topology['items'])
        if topology.get('next_offset') is None:break
        offset=topology['next_offset']
    bounds=topology['bounds'];bw=(bounds[2]-bounds[0])*1086;bh=(bounds[3]-bounds[1])*1448
    for id,name,lo,hi in [('ParamMouthForm','温柔与轻微撇嘴',-1,1),('ParamBrowForm','疑惑思考眉形',0,1),('ParamGaze','视线：房间／你／书本',-1,1)]:
        c.edit('parameter_create',parameter_id=id,name=name,min=lo,max=hi,default=0)
    keys=[]
    for r,l,m,f,b,g in itertools.product([1,0],[1,0],[0,1],[0,1,-1],[0,1],[0,1,-1]):
        keys.append({'ParamEyeROpen':r,'ParamEyeLOpen':l,'ParamMouthOpenY':m,'ParamMouthForm':f,'ParamBrowForm':b,'ParamGaze':g})
    copies=[]
    for key in keys:
        if key['ParamMouthForm']==key['ParamBrowForm']==key['ParamGaze']==0:continue
        source={**key,'ParamMouthForm':0,'ParamBrowForm':0,'ParamGaze':0}
        copies.append({'op':'copy','target':target,'from':source,'key':key})
    for start in range(0,len(copies),128):c.edit('keyform_apply',changes=copies[start:start+128])
    changes=[];affected=set()
    for key in keys:
        f,b,g=key['ParamMouthForm'],key['ParamBrowForm'],key['ParamGaze']
        if f==b==g==0:continue
        groups={}
        for index,px,py in points:
            x,y=px*1086,py*1448;dx=dy=0
            # Mouth corners change independently from the existing opening axis.
            u=(x-564.5)/25.8
            if -.18<u<1.18:
                v=max(0,min(1,u));line=277.8-5.4*v
                top=line-.7*math.sin(math.pi*v);bottom=line+7.9*math.sin(math.pi*v)
                if top-10<y<bottom+12:
                    vertical=min(1,max(0,(y-(top-10))/10),max(0,(bottom+12-y)/12))
                    corners=math.exp(-(u/.23)**2)+math.exp(-((u-1)/.23)**2)
                    dy+=(-1.75 if f>0 else 2.1 if f<0 else 0)*corners*vertical
            for side,(x0,x1) in eyes.items():
                u=(x-x0)/(x1-x0)
                if 0<u<1:
                    t,bt=eye(side,u);bt=max(t+2,bt);v=(y-t)/(bt-t)
                    opening=key['ParamEye'+side+'Open']
                    if 0<v<1:
                        weight=math.sin(math.pi*v)**2*min(1,u/.22,(1-u)/.22)*opening
                        if g>0:dx-=2.2*weight;dy+=5.0*weight
                        elif g<0:dx+=2.4*weight;dy-=1.4*weight
                    # Very small lower-lid lift softens the smile without writing blink.
                    if f>0 and bt-5<y<bt+8:
                        dy-=.6*math.sin(math.pi*u)*max(0,1-abs(y-bt)/8)*opening
            for side,(x0,x1) in brows.items():
                u=(x-x0)/(x1-x0)
                if 0<u<1:
                    distance=abs(y-brow(side,u))
                    weight=max(0,1-distance/10)*math.sin(math.pi*u)**.7
                    if side=='R':dy-=b*(.9+1.9*u)*weight
                    else:dy+=b*(.6-1.1*(1-u))*weight
                    if f>0:dy-=.4*weight
            dx,dy=round(dx,2),round(dy,2)
            if abs(dx)+abs(dy)<.025:continue
            # Small point groups share the exact same 0.01-pixel displacement.
            groups.setdefault((dx,dy),[]).append(index);affected.add(index)
        ops=[{'type':'translate','delta':[dx/bw,dy/bh],'selection':{'indices':indices}} for (dx,dy),indices in groups.items()]
        for start in range(0,len(ops),16):changes.append({'target':target,'key':key,'operations':ops[start:start+16]})
    print(json.dumps({'vertices':len(points),'affected':len(affected),'keyforms':len(keys),'changeBatches':math.ceil(len(changes)/128)}),flush=True)
    for start in range(0,len(changes),128):
        result=c.edit('rig_deform',changes=changes[start:start+128])
        print('Applied',min(start+128,len(changes)),'/',len(changes),flush=True)
    c.edit('project_save')
    poses={'neutral':{},'smile':{'ParamMouthForm':1},'thinking':{'ParamBrowForm':1},'wry':{'ParamMouthForm':-1,'ParamBrowForm':.65},'book':{'ParamGaze':1},'viewer':{'ParamGaze':0},'room':{'ParamGaze':-1},'combined':{'ParamMouthForm':1,'ParamMouthOpenY':.7,'ParamGaze':.35,'ParamEyeLOpen':.5,'ParamEyeROpen':.5}}
    for name,p in poses.items():
        p={'ParamEyeLOpen':1,'ParamEyeROpen':1,'ParamMouthOpenY':0,'ParamMouthForm':0,'ParamBrowForm':0,'ParamGaze':0,**p}
        _,images=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':450,'top':150,'width':235,'height':160},'target_long_edge':940,'background':'checkerboard'})
        (root/'evidence'/('face-C-'+name+'.png')).write_bytes(images[0])
    c.edit('project_export_target',target='moc3',output_directory=str(root/'runtime-face-C'))
    (root/'evidence/face-C-authoring.json').write_text(json.dumps({'vertices':len(points),'affectedVertices':len(affected),'keyforms':len(keys),'poses':poses,'lastResult':result},ensure_ascii=False,indent=2),encoding='utf8')
    print('Saved expression/gaze candidate and native runtime',flush=True)
