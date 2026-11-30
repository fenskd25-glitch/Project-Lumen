"""Called from build-graybox.py. Linked geometry keeps both scenes registered."""
layout = scene
layout.name = '01 房间灰盒'
night = bpy.data.scenes.new('02 A夜景光位')
for group in (architecture, furniture, guides):
    night.collection.children.link(group)
night.camera = cameras['A_sofa']
night.render.engine = 'BLENDER_EEVEE'
night.render.resolution_x, night.render.resolution_y = 1280, 720
night.render.resolution_percentage = 100
night.render.image_settings.file_format = 'PNG'
night.view_settings.view_transform = 'AgX'
night.world = bpy.data.worlds.new('夜间室内环境')
night.world.use_nodes = True
bg = night.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value = (.11, .13, .20, 1)
bg.inputs['Strength'].default_value = .23

def matte(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Roughness'].default_value = .85
    return mat

surfaces = {}
for group in (architecture, furniture):
    for obj in group.objects:
        if obj.type != 'MESH':
            continue
        color = tuple(obj.color)
        if color not in surfaces:
            surfaces[color] = matte(obj.name + '_灰盒材质', color)
        obj.data.materials.append(surfaces[color])

# The glazing proxy depicts the dim exterior behind the light source.
glass = bpy.data.objects['窗外占位_非最终窗景']
window_material = matte('夜空占位', (.018, .04, .09, 1))
window_shader = window_material.node_tree.nodes.get('Principled BSDF')
window_shader.inputs['Emission Color'].default_value = (.045, .11, .28, 1)
window_shader.inputs['Emission Strength'].default_value = .65
glass.data.materials[0] = window_material

bpy.context.window.scene = night
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.122,
                                    location=face_anchor)
probe = bpy.context.object
probe.name = '中性受光球_脸部中心'
for polygon in probe.data.polygons:
    polygon.use_smooth = True
probe.data.materials.append(matte('中性灰球', (.42, .42, .42, 1)))
lights = {name: bpy.data.objects[name] for name in light_anchors}
for output, enabled in (
        ('A-key', {'desk_warm_key'}),
        ('A-rim', {'window_cool'}),
        ('A-night', set(lights))):
    for name, light in lights.items():
        light.hide_render = name not in enabled
    night.render.filepath = str(PREVIEWS/(output + '.png'))
    bpy.ops.render.render(write_still=True, scene=night.name)

# Open the saved candidate on the normal layout. The light study is a
# separate scene so the sphere never appears in the layout shots.
bpy.context.window.scene = layout
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'GuQingHe-Room-Graybox-v03.blend'))
