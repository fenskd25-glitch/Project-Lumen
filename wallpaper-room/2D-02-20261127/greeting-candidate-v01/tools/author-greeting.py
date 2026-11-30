import sys,json
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
hand=[[530,541],[549,543],[572,547],[587,550],[568,539],[569,535],[578,536],[598,548],[608,555],[622,573],[635,585],[638,602],[629,623],[608,613],[588,606],[569,596],[548,584],[538,579],[528,573],[524,568],[526,565],[536,566],[555,572],[565,574],[542,563],[525,557],[522,551],[529,548],[552,553],[566,556],[544,548],[530,547]]
forearm=[[632,566],[649,575],[673,578],[706,573],[739,557],[771,538],[790,521],[805,562],[811,605],[803,653],[789,680],[765,697],[735,703],[702,697],[670,683],[645,668],[627,651],[610,635],[612,626],[627,615],[637,592]]
patch=[[515,525],[640,525],[645,555],[740,550],[790,515],[815,550],[821,650],[790,709],[695,710],[630,676],[600,635],[570,620],[515,580]]
with Client() as c:
 def layers():return c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items']
 def layer(name):return next(x['id'] for x in layers() if x['name']==name)
 def meshes():return {x['name']:x['target'] for x in c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'] if x['target'].startswith('mesh:')}
 def edit(op,**kwargs):
  result=c.edit(op,**kwargs);print(op,'done',flush=True);return result
 if '--resume' not in sys.argv:
  edit('source_split_polygon',layer_id=layer('BodyFaceOriginal'),polygon=hand,names=['GreetingHand','BodyWithoutHand'])
  edit('source_split_polygon',layer_id=layer('BodyWithoutHand'),polygon=forearm,names=['GreetingForearm','BodyFaceRetained'])
  edit('layer_import_images',paths=[str(root/'assets/underarm-source.png')],parent_deformer_id='WarpHead',anchor_layer_id=layer('BodyFaceRetained'),in_front=False)
  edit('layer_set_canvas_rect',layer_id=layer('underarm-source'),rect={'left':147,'top':17,'width':722,'height':1419})
  edit('source_split_polygon',layer_id=layer('underarm-source'),polygon=patch,names=['UnderArmBookPatch','UnusedUnderpaint'])
  edit('layer_delete',layer_id=layer('UnusedUnderpaint'))
 edit('project_save')
 view={'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448}
 _,images=c.call('view_render_model',{'viewport':view,'target_long_edge':1448,'background':'transparent'})
 (root/'evidence/01-neutral-split.png').write_bytes(images[0])
 m=meshes();print(json.dumps(m,ensure_ascii=False),flush=True)
 # Independent parent layers preserve the already-authored eye/mouth forms.
 edit('canvas_warp',id='WarpGreetingBody',name='招呼：上半身前倾',meshes=[],add_to='parent_of_deformer',deformer_id='WarpBodyBreath',bounds={'x':0,'y':0,'w':1086,'h':1448},rows=8,columns=8)
 edit('canvas_warp',id='WarpGreetingHead',name='招呼：抬头',meshes=[],add_to='parent_of_deformer',deformer_id='WarpGreetingBody',bounds={'x':0,'y':0,'w':1086,'h':1448},rows=8,columns=8)
 edit('rig_create_warp',id='WarpGreetingArm',name='招呼：前臂抬起',targets=[m['GreetingHand'],m['GreetingForearm']],rows=8,columns=8)
 edit('canvas_rotation',id='RotateGreetingWrist',name='招呼：手腕轻挥',meshes=[m['GreetingHand'].split(':',1)[1]],origin=[629,599],angle=0,handle_length=60,preservePose=True)
 def axis(id,name,target,ops,min=0,max=1,mirror=False):return edit('author_axis',parameter={'id':id,'name':name,'min':min,'max':max,'default':0},shapes=[{'target':target,'value':max,'operations':ops}],mirror=mirror)
 axis('ParamGreetingBody','招呼：身体前倾','warp:WarpGreetingBody',[{'type':'scale','factors':[1.025,1.015],'pivot':[.55,.55],'selection':{'rect':[.16,0,.9,.63],'feather':.2}},{'type':'translate','delta':[.008,-.006],'selection':{'rect':[.16,0,.9,.52],'feather':.2}}])
 axis('ParamGreetingHead','招呼：抬头','warp:WarpGreetingHead',[{'type':'translate','delta':[.005,-.012],'selection':{'rect':[.23,0,.83,.24],'feather':.15}},{'type':'rotate','degrees':-1.2,'pivot':[.54,.25],'selection':{'rect':[.23,0,.83,.24],'feather':.15}}])
 # Arc keeps the elbow end pinned while lifting the original forearm and hand.
 info=c.call('workspace_inspect',{'scope':'object','target':'warp:WarpGreetingArm'})[0]
 (root/'evidence/arm-warp-structure.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),encoding='utf8')
 # The arm's fitted grid is in canvas-normalized parent space; its bounds are
 # read below before authoring the local root and tip.
 (root/'run/meshes.json').write_text(json.dumps(m,ensure_ascii=False,indent=2),encoding='utf8')
 edit('project_save')
 print('Prepared split model, body and head controls; arm grid ready for fitting.',flush=True)
