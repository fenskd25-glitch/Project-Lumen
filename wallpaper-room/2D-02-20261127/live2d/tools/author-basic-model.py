import sys,json,math
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(__file__).resolve().parents[1]
with Client() as c:
 layers,_=c.call('workspace_inspect',{'scope':'layers','limit':32})
 objects,_=c.call('workspace_inspect',{'scope':'objects','limit':32})
 by_name={o['name']:o for o in objects['items'] if o['target'].startswith('mesh:')}
 frames={}
 for layer in layers['items']:
    info,_=c.call('layer_get_texture',{'layer_id':layer['id']})
    frames[by_name[layer['name']]['target']]=info['canvas_rect']
 params,_=c.call('workspace_inspect',{'scope':'parameters','limit':32})
 for parameter in params['items']:
    if parameter['id']=='ParamEyeROpen':c.edit('parameter_delete',parameter_id='ParamEyeROpen')
 def normalized(target,point):
    r=frames[target];return [(point[0]-r['left'])/r['width'],(point[1]-r['top'])/r['height']]
 def axis(parameter,shapes,mirror=False):
    result=c.edit('author_axis',parameter=parameter,shapes=shapes,mirror=mirror,summary='禾禾坐姿基础连续形变：'+parameter['id'])
    (root/'evidence'/('axis-'+parameter['id']+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(parameter['id'],'authored',flush=True)
 for side in ['R','L']:
    right=side=='R';b=(480,207,72,42) if right else (580,181,65,47)
    def closed(x):return 233-10*x+9*math.sin(math.pi*x) if right else 207-11*x+13*math.sin(math.pi*x)
    def opened(x):return 233-60*x+50*x*x if right else 207-52*x+41*x*x
    shapes=[]
    for target,lash in [('mesh:ArtMeshLayer'+side,False),('mesh:ArtMeshEyelash'+side,True)]:
        start=[];end=[]
        for y in [0,.5,1]:
            for x in [0,.5,1]:
                point=[b[0]+x*b[2],b[1]+y*b[3]]
                new_y=point[1]+closed(x)-opened(x) if lash else closed(x)+(point[1]-closed(x))*.04
                start.append(normalized(target,point));end.append(normalized(target,[point[0],new_y]))
        shapes.append({'target':target,'value':0,'operations':[{'type':'landmarks','from':start,'to':end}]})
    axis({'id':'ParamEye'+side+'Open','name':('右' if right else '左')+'眼开合','min':0,'max':1,'default':1},shapes)
 c.edit('rig_edit_structure',edits=[{'action':'static','kind':'mesh','id':'ArtMeshIridesR','masked_by':['ArtMeshLayerR']},{'action':'static','kind':'mesh','id':'ArtMeshIridesL','masked_by':['ArtMeshLayerL']}])
 # Additive native keyforms keep eyelid shapes independent of idle motion.
 targets=list(frames)
 shapes=[{'target':t,'value':1,'operations':[{'type':'scale','factors':[1.0025,1.003],'pivot':normalized(t,[543,1430])}]} for t in targets]
 axis({'id':'ParamBreath','name':'呼吸','min':0,'max':1,'default':0,'kind':'blend_shape'},shapes)
 head=[t for t in targets if by_name['body_seated']['target']!=t]
 shapes=[{'target':t,'value':5,'operations':[{'type':'rotate','degrees':2.5,'pivot':normalized(t,[585,318])}]} for t in head]
 axis({'id':'ParamAngleZ','name':'头部轻侧倾','min':-5,'max':5,'default':0,'kind':'blend_shape'},shapes,True)
 shapes=[{'target':t,'value':10,'operations':[{'type':'scale','factors':[1,.99],'pivot':normalized(t,[585,318])}]} for t in head]
 axis({'id':'ParamAngleY','name':'抬眼与低头','min':-10,'max':10,'default':0,'kind':'blend_shape'},shapes,True)
 shapes=[{'target':t,'value':10,'operations':[{'type':'translate','delta':[3/frames[t]['width'],0]}]} for t in head]
 axis({'id':'ParamAngleX','name':'头部轻微跟随','min':-10,'max':10,'default':0,'kind':'blend_shape'},shapes,True)
 mouth=by_name['mouth_original']['target']
 axis({'id':'ParamMouthOpenY','name':'嘴巴开合','min':0,'max':1,'default':1},[{'target':mouth,'value':0,'operations':[{'type':'scale','factors':[1,.12],'pivot':normalized(mouth,[576,277])}]}])
 c.edit('parameter_update',parameter_id='ParamMouthOpenY',default=0)
 for side,name in [('L','hair_side_left'),('R','hair_side_right')]:
    axis({'id':'ParamHair'+side,'name':('左' if side=='L' else '右')+'侧发梢','min':-1,'max':1,'default':0,'kind':'blend_shape'},[{'target':by_name[name]['target'],'value':1,'operations':[{'type':'arc','degrees':3.5,'root':[.5,0],'tip':[.5,1],'root_pin':.65}]}],True)
 irises=[by_name['iris_left']['target'],by_name['iris_right']['target']]
 axis({'id':'ParamEyeBallY','name':'阅读注视','min':-1,'max':1,'default':0,'kind':'blend_shape'},[{'target':t,'value':1,'operations':[{'type':'translate','delta':[0,2/frames[t]['height']]}]} for t in irises],True)
 c.edit('atlas_set_budget',page_size=2048,max_pages=1,padding=2);c.edit('atlas_pack',shape='mesh')
 c.edit('project_save_as',path=str(root/'project/GuQingHe-Sofa-Live2D-v01.psd2live'))
 exported=c.edit('project_export_target',target='cmo3',output_directory=str(root/'exports'))
 (root/'evidence/cmo3-export.json').write_text(json.dumps(exported,ensure_ascii=False,indent=2),encoding='utf8')
 overview,_=c.call('workspace_overview',{'limit':32});(root/'evidence/model-overview.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2),encoding='utf8')
 for name,values in [('open',{}),('half',{'ParamEyeLOpen':.5,'ParamEyeROpen':.5}),('closed',{'ParamEyeLOpen':0,'ParamEyeROpen':0}),('mouth',{'ParamMouthOpenY':.5}),('hair',{'ParamHairL':.8,'ParamHairR':-.8}),('tilt',{'ParamAngleZ':3})]:
    data,images=c.call('view_render_model',{'parameters':values,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
    if images:(root/'evidence'/f'authored-{name}.png').write_bytes(images[0])
 print('Editable Live2D model and six actual poses saved',flush=True)
