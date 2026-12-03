"""Собирает героев на основе Adventurers 2.0: blender -b --python tools/build-winged-heroes.py."""

import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[1]
COLLECTION = ROOT / "The Complete KayKit Collection v8"
PACK = COLLECTION / "KayKit Adventurers 2.0"
ANIMATIONS = COLLECTION / "KayKit Character Animations 1.1" / "Animations" / "gltf" / "Rig_Medium"
OUT = ROOT / "models" / "catalog"
# У исходных атласов 8×4 столбца оттенков. Справа остаётся место для новых оттенков.
ATLAS_W = 2048
ATLAS_H = 1024
TILE_W = 128
TILE_H = 256
SILVER = (8, 1)
CREAM = (9, 1)
FEATHER_SHADOW = (10, 1)
TEAL = (11, 1)
BRASS = (12, 1)
SLATE = (13, 1)
RUST = (14, 1)
DARK_TEAL = (15, 1)


def import_model(path):
    existing = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path), bone_heuristic="BLENDER")
    bpy.context.view_layer.update()
    return [obj for obj in bpy.context.scene.objects if obj not in existing]


def source_pixels(name):
    image = bpy.data.images.load(str(PACK / "Textures" / f"{name}_texture.png"), check_existing=True)
    pixels = np.empty(1024 * 1024 * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(1024, 1024, 4)


def color(code):
    return [int(code[i:i+2],16)/255 for i in (0,2,4)] + [1]


def make_atlas(name, archer):
    pixels = np.zeros((ATLAS_H,ATLAS_W,4), dtype=np.float32)
    pixels[:,:1024] = source_pixels("ranger" if archer else "knight")
    if archer:
        # Кожа, волосы и глаза головы Rogue используют четыре первые области верхнего ряда.
        pixels[768:1024,1024:1536] = source_pixels("rogue")[768:1024,:512]
    for (column,row), bottom, top in [
        (SILVER,"ADB0BC","F2EEEA"), (CREAM,"B3AC97","FFF2DA"), (FEATHER_SHADOW,"939EB0","E5E8EA"),
        (TEAL,"3E555A","738589"), (BRASS,"9E6836","E2B672"), (SLATE,"3E4F6F","8094AB"),
        (RUST,"7E3D36","BF7256"), (DARK_TEAL,"29393E","4D686A"),
    ]:
        x = column * TILE_W
        y = ATLAS_H - (row+1) * TILE_H
        pixels[y:y+TILE_H,x:x+TILE_W] = np.linspace(color(bottom),color(top),TILE_H)[:,None,:]

    image = bpy.data.images.new(name, width=ATLAS_W, height=ATLAS_H, alpha=False)
    image.pixels.foreach_set(pixels.reshape(-1))
    image.pack()
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .85
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    return material


def use_atlas(obj, material, shades):
    uv = obj.data.uv_layers.active.data
    for polygon in obj.data.polygons:
        loops = polygon.loop_indices
        x = sum(uv[i].uv.x for i in loops) / len(loops)
        y = sum(uv[i].uv.y for i in loops) / len(loops)
        cell = (min(7,max(0,int(8*x))), min(3,max(0,int(4*(1-y)))))
        column,row = shades.get(cell,cell)
        for i in loops:
            point = uv[i].uv
            point.x = (point.x + (column-cell[0])/8)*.5
            point.y += (cell[1]-row)/4
    obj.data.materials.clear()
    obj.data.materials.append(material)


def attach(obj, rig, bone):
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.matrix_world = world
    obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)),1,"REPLACE")
    obj.modifiers.new("Скелет KayKit","ARMATURE").object = rig


def make_wing(rig, material, side):
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bone = rig.data.edit_bones.new("wing")
    bone.head = (side*.23,.26,1.22)
    bone.tail = (side*.23,.26,1.58)
    bone.parent = rig.data.edit_bones["chest"]
    bpy.ops.object.mode_set(mode="OBJECT")

    vertices, faces, tiles, tones = [], [], [], []

    def feather(start, tip, width, shade):
        start, tip = Vector(start), Vector(tip)
        across = Vector((tip.z-start.z,0,start.x-tip.x)).normalized()
        normal = Vector((0,1,0))
        rings = [(0,.46),(.27,1),(.60,.91),(.86,.61),(.99,.075)]
        count = 8
        offset = len(vertices)
        for along,size in rings:
            center = start.lerp(tip,along)
            center.y -= math.sin(math.pi*along) * .063
            for i in range(count):
                phase = i/count*math.tau
                point = center + across*(math.cos(phase)*size*width) + normal*(math.sin(phase)*size*width*.37)
                vertices.append(point)
                tones.append(.49 + along*.27 + math.sin(phase)*.14)
        feather_faces = [tuple(reversed(range(offset,offset+count)))]
        for row in range(len(rings)-1):
            for i in range(count):
                a = offset+row*count+i
                b = offset+row*count+(i+1)%count
                feather_faces.append((a,b,b+count,a+count))
        feather_faces.append(tuple(range(offset+(len(rings)-1)*count,offset+len(rings)*count)))
        # Одинаковое направление внешних нормалей при зеркальной форме крыла.
        f = feather_faces[1]
        a,b,c = (vertices[i] for i in f[:3])
        center = start.lerp(tip,.14)
        if (b-a).cross(c-a).dot((a+b+c)/3-center) < 0:
            feather_faces = [face[::-1] for face in feather_faces]
        faces.extend(feather_faces)
        tiles.extend([shade]*len(feather_faces))

    for row,count in enumerate((8,7,5)):
        for i in range(count):
            frac = i / (count-1)
            x = .29 + frac * (1.12 - row*.12)
            z = 1.21 + math.sin(frac*2.35)*.38 + row*.018
            length = (.42 + frac*.67) * (1-row*.251)
            start = (side*x,.43-row*.074+frac*.06,z)
            tip = (side*(x+.03+frac*(.27-row*.045)),.47+row*.012+frac*.12,z-length)
            feather(start,tip,.114+frac*.017,CREAM if row else FEATHER_SHADOW)

    mesh = bpy.data.meshes.new("Перья")
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj = bpy.data.objects.new("Крыло",mesh)
    bpy.context.collection.objects.link(obj)
    uv = mesh.uv_layers.new().data
    for polygon, (column,row) in zip(mesh.polygons,tiles):
        polygon.use_smooth = polygon.loop_total == 4
        for loop_index in polygon.loop_indices:
            vertex = mesh.loops[loop_index].vertex_index
            uv[loop_index].uv = ((column+.5)/16, 1-(row+1-tones[vertex])/4)
    mesh.materials.append(material)
    attach(obj,rig,"wing")


def get_action(file, clip):
    objects = import_model(file)
    actor = next(obj for obj in objects if obj.type == "ARMATURE")
    strip = next(strip for track in actor.animation_data.nla_tracks for strip in track.strips if track.name == clip)
    action = strip.action.copy()
    action_slot = next(slot for slot in action.slots if slot.identifier == strip.action_slot.identifier)
    for obj in reversed(objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    return action,action_slot


def equip(rig, material, archer, idle):
    filename = "bow_withString" if archer else "shield_badge"
    obj = next(obj for obj in import_model(PACK / "Assets" / "gltf" / (filename+".gltf")) if obj.type=="MESH")
    hand = "handslot.l"
    bones = rig.pose.bones
    rig.animation_data.action, rig.animation_data.action_slot = idle
    bpy.context.scene.frame_set(9)
    socket = bones[hand].matrix.translation
    if archer:
        rotation = Matrix.Rotation(math.pi/2,4,"X")
        size = .66
        shift = Vector((.018,-.012,0))
        shades = {(2,2): SLATE, (1,2): SLATE}
    else:
        rotation = Matrix.Rotation(math.radians(-18),4,"Z")
        size = .88
        shift = Vector((.075,-.17,-.018))
        shades = {(3,1): TEAL, (6,1): BRASS, (5,1): BRASS}
    pose = Matrix.Translation(socket+shift) @ rotation @ Matrix.Scale(size,4)
    obj.matrix_world = rig.data.bones[hand].matrix_local @ bones[hand].matrix.inverted() @ pose @ obj.matrix_world
    rig.animation_data.action = None
    for bone in bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    use_atlas(obj,material,shades)
    attach(obj,rig,hand)


def animate(rig, clips, side):
    idle = clips["Idle"]
    flap = idle[0].copy()
    flap_slot = flap.slots[0]
    rig.animation_data.action = flap
    rig.animation_data.action_slot = flap_slot
    wing = rig.pose.bones["wing"]
    wing.rotation_mode = "XYZ"
    start,end = idle[0].frame_range
    for phase in range(9):
        angle = phase/8*math.tau
        wing.rotation_euler = (.04*math.sin(angle), side*.23*math.sin(angle), side*.44*math.sin(angle))
        wing.keyframe_insert("rotation_euler",frame=start+(end-start)*phase/8,group="wing")
    rig.animation_data.action = None
    clips["Wing_Flap"] = (flap,flap_slot)

    for name,(action,slot) in clips.items():
        action.name = name
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name,0,action)
        strip.action_slot = slot


def build(archer, key):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    base = "Ranger" if archer else "Knight"
    parts = import_model(PACK / "Characters" / "gltf" / f"{base}.glb")
    rig = next(obj for obj in parts if obj.type == "ARMATURE")
    material = make_atlas("Костюм и крыло", archer)
    for obj in parts:
        if obj.type != "MESH":
            continue
        if obj.name.endswith(("_Cape","_Helmet","_HelmetVisor")) or archer and obj.name.endswith("_Head"):
            bpy.data.objects.remove(obj,do_unlink=True)
        elif obj.name.endswith("_Head"):
            use_atlas(obj,material,{(1,0): SILVER})
        else:
            shades = {(0,1): RUST,(3,0): SLATE} if archer else {
                (3,0): TEAL, (7,0): DARK_TEAL, (0,1): BRASS, (1,1): BRASS,
            }
            use_atlas(obj,material,shades)

    if archer:
        rogue = import_model(PACK / "Characters" / "gltf" / "Rogue.glb")
        head = next(obj for obj in rogue if obj.type=="MESH" and obj.name.endswith("_Head"))
        world = head.matrix_world.copy()
        head.parent = rig
        head.matrix_world = world
        for modifier in head.modifiers:
            if modifier.type == "ARMATURE":
                modifier.object = rig
        for obj in reversed(rogue):
            if obj != head:
                bpy.data.objects.remove(obj,do_unlink=True)
        use_atlas(head,material,{(0,0):(8,0), (1,0):SILVER, (2,0):(10,0), (3,0):(11,0)})

    side = 1 if archer else -1
    make_wing(rig,material,side)
    rig.animation_data_create()
    action_specs = [
        ("Idle", "General", "Idle_A"),
        ("Run", "MovementBasic", "Running_A"),
        ("Attack", "CombatRanged" if archer else "CombatMelee", "Ranged_Bow_Release" if archer else "Melee_Block_Attack"),
    ]
    clips = {name:get_action(ANIMATIONS / f"Rig_Medium_{file}.glb", clip) for name,file,clip in action_specs}
    equip(rig,material,archer,clips["Idle"])
    animate(rig,clips,side)
    bpy.context.scene.frame_set(0)
    bpy.ops.export_scene.gltf(filepath=str(OUT / (key+".glb")), export_format="GLB",
                              export_animation_mode="NLA_TRACKS", export_force_sampling=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build(False,"winged_guard")
    build(True,"winged_archer")
