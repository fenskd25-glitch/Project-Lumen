from pathlib import Path
import shutil
root=Path(__file__).resolve().parents[1]
script=(root/'tools/retain-topology.py').read_text(encoding='utf-8-sig')
start=script.index(' # Preserve the original topology')
end=script.index(' meshes=[]',start)
script=script[:start]+''' # Keep every source pixel and keyform of the original body untouched.
 masks=[]
 for src,name in [('OriginalGreetingForearm','RestArmMask'),('OriginalGreetingHand','RestHandMask')]:
  file=root/'assets'/(name+'.png');shutil.copyfile(root/'assets'/(src+'.png'),file)
  size,b=alpha_bounds(file.read_bytes())
  edit('layer_import_images',paths=[str(file)],parent_deformer_id='WarpHead',at=[147+(b[0]+b[2])/2,17+(b[1]+b[3])/2])
  obj=next(x for x in c.call('workspace_inspect',{'scope':'objects','limit':40})[0]['items'] if x['name']==name and x['target'].startswith('mesh:'))
  masks.append(obj['target'].split(':')[1]);edit('layer_draw_order',target=obj['target'],order=1)
 edit('rig_edit_structure',edits=[{'action':'static','kind':'mesh','id':'ArtMeshLayer','masked_by':masks,'invert_mask':True}])
''' +script[end:]
script=script.replace("('topology-'+name+'.png')","('clipped-'+name+'.png')")
exec(script)
