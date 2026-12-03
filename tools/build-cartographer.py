"""Собирает городского картографа: blender -b --python tools/build-cartographer.py"""
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Quaternion, Vector


ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "The Complete KayKit Collection v8"
OUTPUT = ROOT / "shots" / "cartographer"
LOREKEEPER = PACK / "KayKit Mystery Monthly Series 6 (1.1)" / "1 - July 2025 - Lorekeeper"
MAP = PACK / "KayKit RPG Tools Bits 1.0" / "Assets" / "gltf" / "map_rolled.gltf"


def import_model(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.data.objects) - before


def dye_coat():
    cloth = bpy.data.materials["lorekeeper"].node_tree
    node = next(node for node in cloth.nodes if node.type == "TEX_IMAGE")
    image = node.image
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape((height, width, 4))
    top, bottom = height * 3 // 4, height // 2
    for column, dark, light in [(0, "143243", "4f899d"), (3, "142640", "4a779d"), (7, "594023", "bea569")]:
        rgb = lambda color: np.array(tuple(bytes.fromhex(color)), dtype=np.float32) / 255
        start, end = width * column // 8, width * (column + 1) // 8
        pixels[bottom:top, start:end, :3] = np.linspace(rgb(dark), rgb(light), top - bottom)[:, None, :]
    image.pixels.foreach_set(pixels.reshape(-1))
    image.pack()


def material(name, color, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .73
    shader.inputs["Metallic"].default_value = metallic
    return mat


def bind(obj, rig, bone):
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.matrix_world = world
    obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)), 1.0, "REPLACE")
    modifier = obj.modifiers.new("Кость костюма", "ARMATURE")
    modifier.object = rig
    return obj


def hat(rig):
    navy = material("Промасленная ткань", (.03, .097, .16))
    edge = material("Кант", (.12, .23, .27))
    belt = material("Кожа тульи", (.17, .082, .041))
    brass = material("Латунная роза ветров", (.72, .40, .12), .35)
    # Эллиптический козырёк понижен спереди. Скошенная тулья видна с игровой камеры.
    rings = [
        (.61,.54,1.995,.025), (.727,.655,2.025,-.046), (.722,.647,2.087,-.044),
        (.52,.472,2.093,.0), (.507,.457,2.158,.006), (.497,.449,2.201,.012),
        (.45,.411,2.338,.042), (.367,.355,2.402,.059)
    ]
    count = 12
    points = []
    for rx, ry, z, dy in rings:
        for i in range(count):
            angle = i * math.tau / count
            x, y = math.cos(angle), math.sin(angle)
            drop = min(0, y) * .070 if rx > .60 else 0
            points.append((rx*x, ry*y+dy, z+drop+.030*x))
    faces = [tuple(reversed(range(count)))]
    colors = [0]
    for row in range(len(rings)-1):
        for i in range(count):
            a, b = row*count+i, row*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
            colors.append(1 if row == 1 else 2 if row == 4 else 0)
    faces.append(tuple(range(len(points)-count,len(points))))
    colors.append(0)
    mesh = bpy.data.meshes.new("Штормовая шляпа")
    mesh.from_pydata(points, [], faces)
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat in (navy, edge, belt):
        mesh.materials.append(mat)
    for polygon, color in zip(mesh.polygons, colors):
        polygon.material_index = color
    bind(obj, rig, "head")

    center = Vector((.244,-.388,2.230))
    out = Vector((.50,-.866,0))
    along = Vector((.866,.50,0))
    star = [center]
    for i in range(8):
        a = i * math.tau / 8
        radius = [.086,.026,.057,.026][i % 4]
        star.append(center + along*(radius*math.sin(a)) + Vector((0,0,radius*math.cos(a))))
    medallion = bpy.data.meshes.new("Роза ветров")
    medallion.from_pydata([p+out*.008 for p in star], [], [(0,i+1,(i+1)%8+1) for i in range(8)])
    badge = bpy.data.objects.new(medallion.name, medallion)
    bpy.context.collection.objects.link(badge)
    medallion.materials.append(brass)
    bind(badge, rig, "head")


def charts(rig):
    original = next(obj for obj in import_model(MAP) if obj.type == "MESH")
    bpy.context.view_layer.objects.active = original
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    center = sum((Vector(v) for v in original.bound_box), Vector()) / 8
    axis = max(range(3), key=lambda index: original.dimensions[index])
    normal = Vector(tuple(1 if i == axis else 0 for i in range(3)))
    size = original.dimensions[axis]
    for i, (position, direction, length) in enumerate([
        ((-.331,-.347,.837),(.77,0,.61),.65), ((.312,.481,1.22),(.34,0,1),.71)
    ]):
        obj = original if i == 0 else original.copy()
        if i:
            bpy.context.collection.objects.link(obj)
        obj.name = f"Свёрнутая карта {i+1}"
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = normal.rotation_difference(Vector(direction).normalized())
        obj.scale = (length/size,)*3
        obj.location = Vector(position) - obj.rotation_quaternion @ (center*(length/size))
        bpy.context.view_layer.update()
        bind(obj, rig, "spine")


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    objects = import_model(LOREKEEPER / "characters" / "Lorekeeper.glb")
    rig = next(obj for obj in objects if obj.type == "ARMATURE")
    dye_coat()
    hat(rig)
    charts(rig)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=str(ROOT / "models" / "npc_savva.glb"),
                             use_selection=True, export_format="GLB", export_animations=False)
    preview(rig)


def preview(rig):
    for name, angle in [("upperarm.l",1.20),("upperarm.r",-1.27)]:
        bone = rig.pose.bones[name]
        bind_rotation = bone.bone.matrix_local.to_quaternion()
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = bind_rotation.inverted() @ Quaternion((0,1,0),angle) @ bind_rotation

    def aim(obj, point):
        obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z","Y").to_euler()

    disk = material("Подставка", (.095,.13,.16))
    floor = material("Фон", (.076,.092,.113))
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.95, depth=.15, location=(0,0,-.074))
    obj = bpy.context.object
    obj.data.materials.append(disk)
    bevel = obj.modifiers.new("Кромка", "BEVEL")
    bevel.width = .05
    bevel.segments = 3
    obj.modifiers.new("Нормали", "WEIGHTED_NORMAL")
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.15))
    bpy.context.object.data.materials.append(floor)
    for location, power, size, color in [
        ((-3,-4,5),575,4,(1,.89,.76)), ((3,-3,3),255,4,(.85,.94,1)), ((-1,4,5),640,3,(.64,.81,1))
    ]:
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.data.energy = power
        light.data.shape = "DISK"
        light.data.size = size
        light.data.color = color
        aim(light, (0,0,1))
    bpy.ops.object.camera_add(location=(3,-7,4.2))
    camera = bpy.context.object
    aim(camera,(0,0,1.18))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 3.28
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 896
    scene.render.resolution_y = 896
    scene.render.resolution_percentage = 100
    scene.render.filepath = "//preview.png"
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "savva.blend"))
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
