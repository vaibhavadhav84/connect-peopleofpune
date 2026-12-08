"""Run with Blender 5.2 LTS's Python from any directory. All geometry is original."""
import hashlib
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'apps/web/public/world'
DATA = ROOT / 'packages/world-data/src'
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {
    'sand': 'e6cfaa', 'kerb': 'fae9cb', 'road': '747675', 'brick': 'be6446',
    'clay': 'e79b70', 'timber': '876344', 'sun': 'e3ae45', 'cream': 'fff0c9',
    'jade': '437668', 'glass': '52858a', 'iron': '314c49', 'leaf': '71904e',
    'lime': '94ae68', 'green': '567b52', 'grass': 'abb886', 'blue': '709db1',
}
materials = {}
for name, color in palette.items():
    material = bpy.data.materials.new(name)
    rgb = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    material.diffuse_color = [((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in rgb] + [1]
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Roughness"].default_value = .85
    materials[name] = material
solids = []
def finish(name, color, point, size):
    x, y, z = point
    obj = bpy.context.object
    obj.name = name
    obj.location = (x, -z, y)
    obj.dimensions = (size[0], size[2], size[1])
    obj.data.materials.append(materials[color])
    return obj

def box(name, color, point, size, solid=False):
    bpy.ops.mesh.primitive_cube_add(size=1)
    if solid:
        solids.append(dict(name=name, center=point, size=size))
    return finish(name, color, point, size)

def round_prop(name, color, point, size, crown=False):
    if crown:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
    else:
        bpy.ops.mesh.primitive_cylinder_add(vertices=10)
    return finish(name, color, point, size)

# A level promenade and a service road, surrounded by a planted boundary.
box('Foundation', 'timber', (0,-.55,0), (25,.8,32))
box('Promenade', 'sand', (0,-.15,0), (25,.3,32), True)
box('Service road', 'road', (-7,.012,0), (4,.024,31))
for z in range(-14, 16, 3):
    box('Lane dash','cream',(-7,.03,z),(.09,.02,1.3))
for x in (-12,12):
    box('Side planter', 'grass', (x,.42,0), (1,.84,30.4), True)
for z in (-15.6,15.6):
    box('End planter', 'grass', (0,.42,z), (25,.84,.8), True)

# Campus gateway, ochre lintel with a geometric sun motif facing the spawn.
for x in (-2.6,2.6):
    box('Gate column','brick',(x,1.7,5.8),(.7,3.4,.9),True)
    box('Gate plinth','clay',(x,.25,5.8),(.94,.5,1.1),True)
box('Campus lintel','brick',(0,3.48,5.8),(6.1,.65,1.05),True)
for x in (-2,-1.6,-1.2,1.2,1.6,2):
    box('Gate inlay','clay',(x,3.48,6.336),(.14,.45,.04))
round_prop('Gate emblem','sun',(0,3.5,6.36),(.47,.47,.16),True)

# Tea stall: scalloped striped canopy, serving ledge, tins and a clay kettle.
box('Tea kiosk','jade',(4.4,1,0),(2.4,2,3.6),True)
box('Serving hatch','iron',(3.18,1.43,0),(.08,1,2.9))
box('Tea counter','timber',(3.02,.94,0),(.5,.13,3.2),True)
for i in range(9):
    z=-1.6+i*.4
    box('Awning stripe', 'brick' if i%2 else 'cream',(4,2.22,z),(3.4,.2,.4))
    box('Awning valance','brick' if i%2 else 'cream',(2.35,2.04,z),(.1,.26,.4))
for z in (-.9,-.55,.85):
    round_prop('Chai tin','sun',(3.02,1.14,z),(.18,.25,.18))
round_prop('Kettle','iron',(2.95,1.24,0),(.32,.45,.32),True)

# Bus shelter, slatted bench and stop flag.
box('Shelter wall','glass',(-3.7,1.3,-7),(.16,2.6,4.6),True)
for z in (-9.2,-4.8):
    box('Shelter mast','iron',(-2.35,1.4,z),(.13,2.8,.13),True)
box('Shelter canopy','jade',(-3,2.8,-7),(2.2,.24,5.1),True)
box('Bench','timber',(-3.2,.58,-7),(.7,.18,3.7),True)
for z in (-8.5,-5.5):
    box('Bench foot','iron',(-3.2,.26,z),(.4,.52,.16))
box('Stop pole','iron',(-2,1.55,-9.7),(.13,3.1,.13),True)
box('Stop flag','sun',(-2,2.9,-9.7),(.92,.75,.17))
box('Bus icon','cream',(-2,2.96,-9.59),(.62,.31,.08))
for x in (-2.21,-1.79):
    box('Bus wheel','iron',(x,2.77,-9.58),(.12,.12,.08))

# Mid-rise campus facades, ribbon windows and recessed rooftop plant rooms.
for x,z,w,h,d,color in [(-9.9,-7,2.8,6,7,'kerb'),(8.7,-7,4.8,7,6,'clay'),
                         (8.7,6,4.7,4.5,5,'kerb'),(-9.9,6,2.8,4.8,6,'clay')]:
    box('Campus block',color,(x,h/2,z),(w,h,d),True)
    for level in range(1, int(h)):
        if level%2==1:
            box('Ribbon glazing','glass',(x,level+.1,z),(w+.04,.57,d+.04))
            box('Window shade','cream',(x,level+.45,z),(w+.27,.09,d+.27))
    box('Parapet','cream',(x,h+.14,z),(w+.2,.28,d+.2))
    box('Rooftop services','jade',(x,h+.55,z),(w*.5,.8,d*.45))
for i,(x,z) in enumerate([(-4,11),(-4,1),(-4,-12),(4,10),(5,-12),(8,12),(9,-1)]):
    box('Tree bed','kerb',(x,.16,z),(1.5,.32,1.5),True)
    round_prop('Trunk','timber',(x,1.45,z),(.4,2.6,.4))
    for dx,dy,dz in [(0,3.4,0),(.65,2.9,.25),(-.5,3,-.5)]:
        round_prop('Crown',['leaf','green','lime'][i%3],(x+dx,dy,z+dz),(2.2,2.5,2.3),True)

# Batch the static meshes into material primitives at export.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
bpy.context.object.name='Hinjewadi'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
target = PUBLIC / 'export.glb'
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_yup=True,
                          export_animations=False, export_texcoords=False, export_cameras=False)
digest=hashlib.sha256(target.read_bytes()).hexdigest()
path=PUBLIC / f'hinjewadi-{digest[:12]}.glb'
target.replace(path)
manifest=dict(metresPerUnit=1, model='/world/'+path.name, sha256=digest, bounds=[-12.5,12.5,-16,16],
              spawn=[0,1,10], yaw=0, radius=.32, halfHeight=.52, speed=3, tick=.05, colliders=solids,
              landmarks=[dict(name='Campus gate',z=5.8,x=0),dict(name='Tea stall',z=0,x=0),
                         dict(name='Transit stop',z=-7,x=0)])
manifest['revision']=hashlib.sha256(json.dumps(manifest,sort_keys=True).encode()).hexdigest()
(DATA/'hinjewadi.json').write_text(json.dumps(manifest,indent=2)+'\n')

# Orthographic cover rendered from the shipping geometry with diffuse daylight.
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.world=bpy.data.worlds.new('Daylight')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.85,.90,.96,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.85
bpy.ops.object.light_add(type='SUN',rotation=(.48,-.58,-.32))
bpy.context.object.data.energy=3
bpy.context.object.data.angle=math.radians(15)
bpy.ops.object.camera_add(location=(31,-41,30))
cam=bpy.context.object
cam.rotation_euler=(Vector((0,0,1.7))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO'
cam.data.ortho_scale=49
scene.camera=cam
scene.render.resolution_percentage=100
scene.render.resolution_x,scene.render.resolution_y=1120,760
scene.render.film_transparent=True
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=88
scene.render.filepath=str(PUBLIC/'hinjewadi.webp')
bpy.ops.render.render(write_still=True)
