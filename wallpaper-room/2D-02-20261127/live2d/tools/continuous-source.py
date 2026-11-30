import sys,json,math
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\live2d')
with Client() as c:
 c.edit('project_save')
 c.edit('project_create_artwork',discard_unsaved=True,width=1086,height=1448,layers=[{'path':str(root.parent/'assets/hehe-attentive.png'),'name':'HeheOriginal','role':'unknown'}])
 s,_=c.call('modifier_stack',{})
 entries=s.get('entries',[])
 if entries:c.edit('workspace_apply_edits',edits=[{'operation':'modifier_remove','request':{'id':i['id']}} for i in reversed(entries)],summary='原画网格保持空预设，手动设置基础连续变形')
 layers,_=c.call('workspace_inspect',{'scope':'layers','limit':24})
 original=layers['items'][0]['id']
 polygon=[[0,320],[424,320],[426,354],[431,388],[413,420],[395,435],[371,440],[350,442],[0,442]]
 c.edit('source_split_polygon',layer_id=original,polygon=polygon,names=['HairRightOriginal','MainRemaining'],piece_ids=['HairRightOriginal','MainRemaining'])
 polygon=[[692,320],[1086,320],[1086,800],[861,800],[861,744],[852,688],[835,648],[814,620],[812,584],[803,543],[785,512],[761,479],[729,444],[710,405],[693,360]]
 c.edit('source_split_polygon',layer_id='MainRemaining',polygon=polygon,names=['HairLeftOriginal','BodyFaceOriginal'],piece_ids=['HairLeftOriginal','BodyFaceOriginal'])
 layers,_=c.call('workspace_inspect',{'scope':'layers','limit':24})
 layout=[]
 for layer in layers['items']:
  name=layer['name'];b=layer['bounds'];left,top=math.floor(b[0])-2,math.floor(b[1])-2
  width,height=max(128,math.ceil(b[2])-left+2),max(128,math.ceil(b[3])-top+2)
  d,ims=c.call('view_render_model',{'include_layer_ids':[layer['id']],'viewport':{'mode':'canvas_rect','left':left,'top':top,'width':width,'height':height},'target_long_edge':max(width,height),'background':'transparent'})
  file=root/'sources'/(name+'.png');file.write_bytes(ims[0])
  layout.append({'path':str(file),'name':name,'role':'unknown','x':left,'y':top})
 c.edit('project_save_as',path=str(root/'project/Original-Art-Split.psd2live'))
 c.edit('project_create_artwork',discard_unsaved=True,width=1086,height=1448,layers=layout)
 s,_=c.call('modifier_stack',{})
 if s.get('entries'):c.edit('workspace_apply_edits',edits=[{'operation':'modifier_remove','request':{'id':i['id']}} for i in reversed(s['entries'])],summary='原画模型只保留手工参数')
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Continuous.psd2live'))
 overview,_=c.call('workspace_overview',{'limit':24});print(json.dumps(overview,ensure_ascii=False))
