"""Локальная сверка персонажей KayKit в Blender, без изменений исходных ассетов.

Запуск: blender -b --python-exit-code 1 --python tools/analyze-kaykit-figures.py
"""
import csv
import json
import math
import re
import struct
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "The Complete KayKit Collection v8"
OUT = ROOT / "shots" / "kaykit-analysis"
FORMATS = {".glb": 0, ".gltf": 1}
PAGES = {
    "KayKit Adventurers 2.0": "01-adventurers",
    "KayKit Skeletons 1.1": "02-skeletons",
    "KayKit Mystery Monthly Series 4 (1.1)": "03-mystery-4",
    "KayKit Mystery Monthly Series 5 (1.1)": "05-mystery-5",
    "KayKit Mystery Monthly Series 6 (1.1)": "07-mystery-6",
    "KayKit Character Animations 1.1": "09-reference",
    "KayKit Prototype Bits 1.1": "09-reference",
    "KayKit Medieval Hexagon Pack 1.0.1": "10-hexagon",
    "KayKit Holiday Bits 1.0": "13-decor",
    "KayKit Mixed Bag 1": "13-decor",
}


def gltf_json(path):
    if path.suffix.lower() == ".gltf":
        return json.loads(path.read_bytes())
    with path.open("rb") as stream:
        header = stream.read(20)
        if len(header) != 20 or header[:4] != b"glTF":
            raise ValueError(f"Некорректный GLB: {path}")
        return json.loads(stream.read(struct.unpack_from("<I", header, 12)[0]))


def family(path):
    parts = path.relative_to(PACK).parts
    dirs = [part.lower() for part in parts[:-1]]
    name = path.stem
    if {"characters", "character"} & set(dirs) and "animations" not in dirs:
        return "эталон" if name.startswith(("Mannequin", "Dummy")) else "персонаж"
    if "units" in dirs and re.fullmatch(r"(?:unit(?:_\w+)?|horse(?:_[A-G]|_(?:blue|green|red|yellow)_(?:accent|full)))", name, re.I):
        return "ездовое" if name.startswith("horse") else "юнит"
    if re.fullmatch(r"(?:snowman|chicken_plushie)_[AB]", name, re.I):
        return "декор"
    return None


def discover():
    figures, libraries = {}, {}
    other_skinned, non_figures = [], []
    catalog = (ROOT / "js" / "kaykit-catalog-data.js").read_text(encoding="utf-8")
    monsters = {Path(file).stem for file in re.findall(r'\["([^"]+)",\s*"[^"]+",\s*"monster"\]', catalog)}
    for path in sorted(PACK.rglob("*"), key=lambda p: str(p).lower()):
        fmt = path.suffix.lower()
        if fmt not in FORMATS or not path.is_file():
            continue
        rel = path.relative_to(PACK).as_posix()
        identity = re.sub(r"/(?:gltf|glb)/", "/", rel.rsplit(".", 1)[0], flags=re.I).lower()
        kind = family(path)
        data = gltf_json(path)
        skin = any("mesh" in node and "skin" in node for node in data.get("nodes", []))
        if kind:
            if kind == "персонаж" and not skin:
                non_figures.append(rel)
                continue
            if kind == "персонаж" and path.stem in monsters:
                kind = "монстр"
            if identity not in figures or FORMATS[fmt] < FORMATS[figures[identity][0].suffix.lower()]:
                figures[identity] = path, kind
            continue
        if "/animations/" in rel.lower() and data.get("animations"):
            libraries[identity] = (rel, [clip["name"] for clip in data["animations"]])
        elif skin:
            other_skinned.append(rel)
    return figures.values(), sorted(libraries.values()), other_skinned, non_figures


def texture_images(material):
    return [node.image for node in material.node_tree.nodes
            if node.type == "TEX_IMAGE" and node.image] if material.use_nodes else []


def prepare_textures(path, meshes):
    if path.stem != "OrcRaider":
        return
    image = bpy.data.images.load(str(path.parents[1] / "textures" / "orc_texture_A.png"), check_existing=True)
    for mat in {mat for mesh in meshes for mat in mesh.data.materials if mat}:
        if mat.name.split(".")[0] == "orc_texture_A":
            tree = mat.node_tree
            texture = next((node for node in tree.nodes if node.type == "TEX_IMAGE"), None)
            if texture is None:
                texture = tree.nodes.new("ShaderNodeTexImage")
                shader = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
                tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
            texture.image = image


def import_figure(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    added = set(bpy.data.objects) - before
    meshes = [obj for obj in added if obj.type == "MESH"]
    rigs = [obj for obj in added if obj.type == "ARMATURE"]
    skinned = [obj for obj in meshes if obj.find_armature()]
    prepare_textures(path, skinned or meshes)
    return added, meshes, rigs, skinned


def bounds(points):
    if not points:
        return Vector((0, 0, 0)), Vector((0, 0, 0))
    return (Vector(tuple(min(v[i] for v in points) for i in range(3))),
            Vector(tuple(max(v[i] for v in points) for i in range(3))))


def statistics(path, kind, meshes, rigs, skinned):
    raw = gltf_json(path)
    visible = skinned or meshes
    points, head, body = [], [], []
    triangles = varying = weights = multi = biggest = socket_tris = 0
    materials = set()
    extra = []
    for obj in visible:
        mesh = obj.data
        mesh.calc_loop_triangles()
        tris = mesh.loop_triangles
        ortho = [normal.vector.copy() for normal in mesh.corner_normals]
        triangles += len(tris)
        varying += sum(any(ortho[tri.loops[0]].dot(ortho[i]) < .99 for i in tri.loops[1:]) for tri in tris)
        materials.update(mat for mat in mesh.materials if mat)
        socket_count = 0
        obj_points = [obj.matrix_world @ vertex.co for vertex in mesh.vertices]
        slot = {group.index: group.name.lower() for group in obj.vertex_groups}
        for vertex, point in zip(mesh.vertices, obj_points):
            links = [group for group in vertex.groups if group.weight > .0001]
            if links:
                weights += 1
                multi += len(links) > 1
                biggest = max(biggest, len(links))
            top = slot[max(links, key=lambda group: group.weight).group] if links else ""
            if "slot" in top:
                socket_count += 1
            else:
                body.append(point)
                if top.split(".")[0] == "head":
                    head.append(point)
        if socket_count > .93 * len(obj_points):
            socket_tris += len(tris)
            extra.append(obj)
        points.extend(obj_points)
    lo, hi = bounds(body or points)
    head_lo, head_hi = bounds(head)
    size = hi - lo
    images = {image for mat in materials for image in texture_images(mat)}
    normal_maps = sum(mat.use_nodes and any(node.type == "NORMAL_MAP" and node.inputs["Color"].is_linked
                                          for node in mat.node_tree.nodes) for mat in materials)
    rig = rigs[0] if rigs else None
    bones = rig.data.bones if rig else ()
    raw_rigs = [node.get("name", "") for node in raw["nodes"] if node.get("name", "").startswith("Rig_")]
    shoulder = [rig.matrix_world @ bones[name].head_local for name in ("upperarm.l", "upperarm.r")
                if rig and name in bones]
    pelvis = [rig.matrix_world @ bones[name].head_local for name in ("upperleg.l", "upperleg.r")
              if rig and name in bones]
    ratio = lambda n: round(100 * n / size.z, 1) if size.z > 0 else None
    return {
        "модель": path.stem, "группа": kind, "путь": path.relative_to(PACK).as_posix(),
        "риг": ", ".join(sorted(set(raw_rigs))) or ("специальный" if rigs else ""),
        "костей": sum(len(arm.data.bones) for arm in rigs),
        "сеток": len(visible), "треугольников": triangles, "треугольников отдельных предметов": socket_tris,
        "высота": round(size.z, 4), "ширина": round(size.x, 4), "глубина": round(size.y, 4),
        "голова % высоты": ratio(head_hi.z - head_lo.z) if head else None,
        "плечевые узлы % высоты": ratio(abs(shoulder[0].x - shoulder[1].x)) if len(shoulder) == 2 else None,
        "тазобедренные узлы % высоты": ratio(sum(p.z for p in pelvis) / 2 - lo.z) if len(pelvis) == 2 else None,
        "треугольники с градиентом нормалей %": round(100*varying/triangles, 1) if triangles else None,
        "вершины с несколькими костями %": round(100*multi/weights, 1) if weights else None,
        "влияний макс": biggest, "материалов": len(materials), "карт нормалей": normal_maps,
        "текстуры": ", ".join(sorted(f"{im.name} {im.size[0]}×{im.size[1]}" for im in images)),
        "встроенные клипы": ", ".join(anim.get("name", "") for anim in raw.get("animations", [])),
    }, (lo, hi), extra


def page_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def label(text, position, group):
    data = bpy.data.curves.new(text, "FONT")
    data.body, data.align_x, data.size = text, "CENTER", .132
    obj = bpy.data.objects.new(text, data)
    group.objects.link(obj)
    obj.location = position
    obj.rotation_euler.x = math.radians(65)
    return obj


def place(added, meshes, skinned, size, extra, x, y, name, source, page):
    lo, hi = size
    group = bpy.data.collections.new(name)
    page.children.link(group)
    tag = bpy.data.objects.new(name, None)
    group.objects.link(tag)
    for obj in added:
        group.objects.link(obj)
        for owner in list(obj.users_collection):
            if owner != group:
                owner.objects.unlink(obj)
        if not obj.parent:
            obj.parent = tag
    for obj in (set(meshes) - set(skinned) if skinned else set()) | set(extra):
        obj.hide_render = True
        obj.hide_set(True)
    scale = min(1.63 / max(hi.z-lo.z, .001), 2.20/max(hi.x-lo.x, .001))
    tag.scale = (scale, scale, scale)
    tag.location = (x-(hi.x+lo.x)*scale/2, y-(hi.y+lo.y)*scale/2, -lo.z*scale)
    tag["источник"] = source
    label(name, (x, y-1.11, .047), page)


def studio(page_names):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.world = bpy.data.worlds.new("Мягкое окружение")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.20, .178, .235, 1)
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = .40
    stage = page_collection("Свет и камера")
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    stage.objects.link(camera)
    for owner in list(camera.users_collection):
        if owner != stage:
            owner.objects.unlink(camera)
    camera.data.type = "ORTHO"
    scene.camera = camera
    lights = []
    for position, energy, color in [((-6,-6,9), 2700, (1,.87,.74)), ((5,-4,7), 1900, (.73,.83,1)),
                                     ((-2,6,9), 2900, (.83,.72,1))]:
        data = bpy.data.lights.new("Мягкий свет", "AREA")
        data.energy, data.shape, data.size, data.color = energy, "DISK", 7, color
        lamp = bpy.data.objects.new("Мягкий свет", data)
        stage.objects.link(lamp)
        lights.append((lamp, Vector(position)))
    for page_name, (offset, columns, rows) in page_names.items():
        target = Vector((offset,0,.81))
        camera.location = target + Vector((1.7,-18,9.5))
        camera.rotation_euler = (target - camera.location).to_track_quat("-Z","Y").to_euler()
        ratio = max(1.08, min(3.65, columns * 2.66 / (rows * 2.91)))
        camera.data.ortho_scale = columns * 2.72 + .26
        for lamp, position in lights:
            lamp.location = target + position
            lamp.rotation_euler = (target - lamp.location).to_track_quat("-Z","Y").to_euler()
        scene.render.resolution_x = 1750
        scene.render.resolution_y = round(1750/ratio)
        scene.render.filepath = str(OUT / (page_name + ".png"))
        bpy.ops.render.render(write_still=True)
    average = next(iter(page_names.values()))[0]
    camera.location.x += average - offset
    for lamp, _ in lights:
        lamp.location.x += average - offset
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                region = area.spaces.active.region_3d
                region.view_location = (average, 0, .7)
                region.view_distance = 13
                region.view_rotation = camera.rotation_euler.to_quaternion()


def main():
    if not PACK.is_dir():
        raise FileNotFoundError(PACK)
    OUT.mkdir(parents=True, exist_ok=True)
    candidates, libraries, other_skinned, non_figures = discover()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    entries, grouped, frames = [], defaultdict(list), {}
    for path, kind in candidates:
        pack = path.relative_to(PACK).parts[0]
        grouped[PAGES.get(pack, "14-other")].append((path, kind))
    for key, batch in sorted(grouped.items()):
        chunks = [batch[i:i+10] for i in range(0,len(batch),10)]
        for batch_index, chunk in enumerate(chunks, 1):
            page_id = f"{key}-{batch_index}" if len(chunks) > 1 else key
            page = page_collection(page_id)
            columns = min(5, len(chunk))
            rows = math.ceil(len(chunk)/columns)
            offset = len(frames) * 28
            frames[page_id] = (offset, columns, rows)
            for i, (path, kind) in enumerate(chunk):
                added, meshes, rigs, skinned = import_figure(path)
                if not meshes:
                    raise ValueError(f"Нет сеток: {path}")
                stats, size, extra = statistics(path, kind, meshes, rigs, skinned)
                stats["лист"] = page_id
                entries.append(stats)
                x = offset + (i % columns - (min(columns, len(chunk)-i//columns*columns)-1)/2) * 2.61
                y = ((rows-1)/2 - i//columns) * 5.34
                place(added, meshes, skinned, size, extra, x, y, path.stem, stats["путь"], page)
    with (OUT / "figures.csv").open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=entries[0].keys(), delimiter=";")
        writer.writeheader()
        writer.writerows(entries)
    (OUT / "audit.json").write_text(json.dumps({
        "figures": entries, "animation_libraries": libraries, "other_skinned": other_skinned,
        "non_figures_in_character_dirs": non_figures,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    studio(frames)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "kaykit-figures.blend"), compress=True)
    print(f"Моделей: {len(entries)}; библиотек клипов: {len(libraries)}; прочих скинов: {len(other_skinned)}.")


if __name__ == "__main__":
    main()
