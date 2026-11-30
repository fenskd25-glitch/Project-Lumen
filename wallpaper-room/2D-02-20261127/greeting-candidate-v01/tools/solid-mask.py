import sys
from pathlib import Path
sys.path.insert(0,r'E:\dhs提示词\wallpaper-room\P2-A-08\psd2live-mcp-experiment-20261117\tools')
from mcp_proxy import Client
root=Path(r'E:\dhs提示词\wallpaper-room\2D-02-20261127\greeting-candidate-v01')
with Client() as c:
 svg='<svg xmlns="http://www.w3.org/2000/svg" width="1086" height="1448" viewBox="0 0 1086 1448"><polygon fill="white" points="513,530 645,530 652,562 742,548 790,514 820,550 826,655 792,715 699,717 632,685 606,639 513,623"/></svg>'
 c.edit('material_draw',id='GreetingRemovalMask',name='招呼：静态手臂裁剪蒙版',svg=svg,density=1)
 c.edit('layer_place',material_id='GreetingRemovalMask',rect={'left':0,'top':0,'width':1086,'height':1448},layer_id='GreetingRemovalMaskLayer')
 objs=c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'];print([(x.get('target'),x.get('name')) for x in objs if '蒙版' in x.get('name','') or 'MaskLayer' in x.get('name','')],flush=True)
 ls=c.call('workspace_inspect',{'scope':'layers','limit':40})[0]['items'];lid=next(x['id'] for x in ls if x['id']=='GreetingRemovalMaskLayer');obj=next(x for x in objs if x.get('layerId')==lid and x['target'].startswith('mesh:'));mid=obj['target'].split(':')[1]
 c.edit('object_edit_appearance',edits=[{'action':'bind','kind':'mesh','id':mid,'parent_id':'WarpHead','space':'canvas'}])
 c.edit('rig_edit_structure',edits=[{'action':'static','kind':'mesh','id':'ArtMeshLayer','masked_by':[mid],'invert_mask':True},{'action':'static','kind':'mesh','id':mid,'opacity':0,'draw_order':0}])
 for name,p in [('rest',{}),('up',{'ParamGreetingArm':1}),('half',{'ParamGreetingArm':.5})]:
  _,ims=c.call('view_render_model',{'parameters':p,'viewport':{'mode':'canvas_rect','left':0,'top':0,'width':1086,'height':1448},'target_long_edge':1448,'background':'transparent'})
  (root/'evidence'/('solidmask-'+name+'.png')).write_bytes(ims[0])
 c.edit('atlas_pack',shape='rect');c.edit('project_save')
 for target in ['moc3','cmo3']:c.edit('project_export_target',target=target,output_directory=str(root/'model/runtime'))
 print('Solid mask final export complete',flush=True)
