import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
with Client() as client:
    for name,request in [('workspace_overview',{'limit':10}),('workspace_list_operations',{'query':'layer','limit':50})]:
        data,images=client.call(name,request)
        (root/'evidence'/f'{name}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
        print(name,json.dumps(data,ensure_ascii=False)[:3000])
    for name in ['project_create_artwork','layer_classify','rig_generate','rig_update_generation','project_export_target','project_save_as','layer_place','layer_replace_image','layer_split','source_extract']:
        try:
            data,_=client.call('workspace_get_operation',{'id':name})
            (root/'evidence'/f'schema-{name}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
            print(name,'schema saved')
        except Exception as error:print(name,str(error)[:180])
