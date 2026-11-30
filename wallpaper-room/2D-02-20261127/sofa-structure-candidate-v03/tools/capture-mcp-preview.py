import json, sys
from pathlib import Path
sys.path.insert(0, r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
poses=json.loads((root/'evidence/poses.json').read_text(encoding='utf-8-sig'))
label=sys.argv[1]
pose=poses[sys.argv[2]]
with Client() as client:
    result, images=client.call('view_render_model', {
        'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},
        'parameters':pose,'target_long_edge':1086,'background':'transparent'
    })
    for i, data in enumerate(images):
        (root/'evidence'/f'{label}{"" if i==0 else "-"+str(i)}.png').write_bytes(data)
    (root/'evidence'/f'{label}.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'label':label,'images':len(images)},ensure_ascii=False))
