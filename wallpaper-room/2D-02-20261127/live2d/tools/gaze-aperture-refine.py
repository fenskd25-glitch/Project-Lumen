import sys,json,math,itertools
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d');target='mesh:ArtMeshLayer'
with Client() as c:
    points=[];offset=0
    while True:
        d,_=c.call('mesh_get_topology',{'target':target,'section':'vertices','offset':offset,'limit':4096})
        points.extend(d['items'])
        if d.get('next_offset') is None:break
        offset=d['next_offset']
    bw=(d['bounds'][2]-d['bounds'][0])*1086;bh=(d['bounds'][3]-d['bounds'][1])*1448
    keys=[{'ParamEyeROpen':r,'ParamEyeLOpen':l,'ParamMouthOpenY':m,'ParamMouthForm':f,'ParamBrowForm':b,'ParamGaze':g} for r,l,m,f,b,g in itertools.product([1,0],[1,0],[0,1],[0,1,-1],[0,1],[1,-1])]
    c.edit('keyform_apply',changes=[{'op':'copy','target':target,'from':{**key,'ParamGaze':0},'key':key} for key in keys])
    changes=[]
    for key in keys:
        groups={}
        for index,px,py in points:
            x,y=px*1086,py*1448;dx=dy=0
            for side,x0,x1 in [('R',488,543),('L',585,635)]:
                u=(x-x0)/(x1-x0)
                if not 0<u<1:continue
                t=234-48*u+36*u*u if side=='R' else 214-50*u+34*u*u
                b=234-12*u+15*math.sin(math.pi*u) if side=='R' else 212-14*u+17*math.sin(math.pi*u)
                if b-t<1:continue
                v=(y-t)/(b-t)
                if not 0<v<1:continue
                w=math.sin(math.pi*v)**2*min(1,u/.23,(1-u)/.23)*key['ParamEye'+side+'Open']
                if key['ParamGaze']>0:dx-=1.5*w;dy+=(3.8 if side=='R' else 4.5)*w
                else:dx+=1.8*w;dy-=.9*w
            dx,dy=round(dx,2),round(dy,2)
            if abs(dx)+abs(dy)>.025:groups.setdefault((dx,dy),[]).append(index)
        ops=[{'type':'translate','delta':[dx/bw,dy/bh],'selection':{'indices':indices}} for (dx,dy),indices in groups.items()]
        for start in range(0,len(ops),16):changes.append({'target':target,'key':key,'operations':ops[start:start+16]})
    for start in range(0,len(changes),128):c.edit('rig_deform',changes=changes[start:start+128])
    c.edit('project_save')
    for name,g in [('book',1),('viewer',0),('room',-1)]:
        _,images=c.call('view_render_model',{'parameters':{'ParamGaze':g,'ParamEyeLOpen':1,'ParamEyeROpen':1},'viewport':{'mode':'canvas_rect','left':450,'top':150,'width':235,'height':160},'target_long_edge':940,'background':'checkerboard'})
        (root/'evidence'/('face-C-'+name+'.png')).write_bytes(images[0])
    c.edit('project_export_target',target='moc3',output_directory=str(root/'runtime-face-C-final'))
    print('Gaze restricted to visible eyeball interiors; lashes and aperture retained',flush=True)
