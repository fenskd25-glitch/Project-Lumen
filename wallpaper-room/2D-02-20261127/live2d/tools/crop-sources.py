import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
parts=[
 ('hair_side_right','mat_27d6f2184c94',[0,270,600,630],[0,270]),
 ('hair_side_left','mat_27d6f2184c94',[600,270,486,630],[600,270]),
 ('skin_right','mat_142970b9daa0',[430,280,72,42],[480,207]),
 ('skin_left','mat_142970b9daa0',[565,260,65,47],[580,181]),
 ('skin_mouth','mat_142970b9daa0',[525,380,33,20],[560,267]),
]
with Client() as c:
 result=[]
 for name,material,rect,position in parts:
    new_id='hehe_'+name
    data=c.edit('material_crop',id=material,new_id=new_id,name=name,rect=dict(zip(['left','top','width','height'],rect)))
    dest=root/'sources'/f'{name}.png'
    c.edit('material_export_png',id=new_id,path=str(dest))
    result.append({'name':name,'path':str(dest),'x':position[0],'y':position[1]})
    print(name,'saved')
 (root/'evidence/cropped-parts.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
 data=c.edit('project_save_as',path=str(root/'project/source-extraction.psd2live'))
 print('source project saved',data.get('path',str(root/'project/source-extraction.psd2live')))
