import sys,json,math
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
names=['head_skin_cap','mouth_original','iris_left','iris_right','lash_left','lash_right','white_left','white_right']
with Client() as c:
    info,_=c.call('workspace_inspect',{'scope':'layers','limit':32})
    layers={i['id']:i for i in info['items']}
    result=[]
    for name in names:
        bounds=layers[name]['bounds']
        left,top=math.floor(bounds[0])-2,math.floor(bounds[1])-2
        width,height=max(128,math.ceil(bounds[2])-left+2),max(128,math.ceil(bounds[3])-top+2)
        edge=max(width,height)
        data,images=c.call('view_render_model',{'include_layer_ids':[name],'viewport':{'mode':'canvas_rect','left':left,'top':top,'width':width,'height':height},'background':'transparent','target_long_edge':edge})
        if not images:raise RuntimeError('No rendered PNG for '+name)
        dest=root/'sources'/f'{name}.png';dest.write_bytes(images[0])
        (root/'evidence'/f'render-{name}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
        spatial=data.get('spatial',{})
        result.append({'name':name,'path':str(dest),'bounds':bounds,'spatial':spatial,'data':{k:v for k,v in data.items() if k in ['originalWidth','originalHeight','canvasRect']}})
        print(name,'saved',bounds,spatial.get('viewRect'))
    (root/'evidence/raw-parts.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    if '--render-only' not in sys.argv:
        imported=c.edit('material_import',paths=[str(root/'sources/hair-base.png'),str(root/'sources/face-base.png')])
        (root/'evidence/material-import.json').write_text(json.dumps(imported,ensure_ascii=False,indent=2),encoding='utf8')
        print('material_import',json.dumps(imported,ensure_ascii=False)[:1000])
