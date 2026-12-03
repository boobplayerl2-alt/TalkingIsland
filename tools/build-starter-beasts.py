"""Собирает зверей и клипы. Запуск из корня: blender -b --python tools/build-starter-beasts.py"""
import math
import struct
import zlib
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[1]
PREVIEW = ROOT / "shots" / "starter-beasts"
PALETTE = {
    "grey": ("45505f", "8f9eaa"), "mane": ("252d3b", "5a6b7b"),
    "cream": ("918476", "e2d4b9"), "dark": ("20212a", "56606d"),
    "pup": ("674838", "b99469"), "pup-dark": ("42313a", "815b4a"),
    "hide": ("513833", "936b4d"), "bristle": ("3d2c2d", "674538"),
    "snout": ("9a615a", "ca9a82"), "ivory": ("aa8b64", "f7e6bf"),
    "amber": ("bd5e24", "ffd484"), "iris": ("161723", "353341"),
    "ear": ("704855", "af7e7b"), "cloth": ("673a8c", "be83c2"),
    "trim": ("9b6333", "ebcc75"), "stripe": ("86634b", "bd9569"),
}
SLOTS = {key: index for index, key in enumerate(PALETTE)}


def create_atlas(palette=PALETTE, filename="beast-atlas.png"):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    colors = [(bytes.fromhex(low), bytes.fromhex(high)) for low, high in palette.values()]
    data = bytearray()
    for y in range(256):
        data.append(0)
        amount = 1 - (y % 64) / 63
        for low, high in colors[(y // 64) * 4:(y // 64 + 1) * 4]:
            color = bytes(round(a + (b - a) * amount) for a, b in zip(low, high))
            data.extend(color * 64)
    path = PREVIEW / filename
    header = struct.pack(">IIBBBBB", 256, 256, 8, 2, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"sRGB", b"\0")
                     + chunk(b"IDAT", zlib.compress(data, 9)) + chunk(b"IEND", b""))
    atlas = bpy.data.images.load(str(path))
    atlas.pack()
    material = bpy.data.materials.new("Атлас зверей")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .83
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = atlas
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    return material


class Beast:
    def __init__(self, title, size, material):
        self.title = title
        self.size = Vector(size)
        self.material = material
        self.parts = []
        self.bones = {}
        self.joints = []

    def point(self, coordinates):
        return Vector(coordinates) * self.size

    def bone(self, name, at, parent=None):
        self.bones[name] = self.point(at), parent

    def paint(self, obj, pigment, bone):
        obj.data.materials.append(self.material)
        uv = obj.data.uv_layers.active or obj.data.uv_layers.new()
        uv.name = "Атлас"
        low = min(v.co.z for v in obj.data.vertices)
        height = max(v.co.z for v in obj.data.vertices) - low
        slot = SLOTS[pigment]
        for loop in obj.data.loops:
            relative = (obj.data.vertices[loop.vertex_index].co.z - low) / max(height, .0001)
            uv.data[loop.index].uv = ((slot % 4 + .50) / 4, 1 - (slot // 4 + .90 - .8 * relative) / 4)
        obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)), 1.0, "REPLACE")
        self.parts.append(obj)

    def mesh(self, name, points, faces, pigment, bone="Body"):
        data = bpy.data.meshes.new(name)
        data.from_pydata([self.point(point) for point in points], [], faces)
        edit = bmesh.new()
        edit.from_mesh(data)
        bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
        edit.to_mesh(data)
        edit.free()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        self.paint(obj, pigment, bone)

    def rings(self, name, rows, pigment, bone):
        width = len(rows[0])
        points = [point for row in rows for point in row]
        faces = [tuple(reversed(range(width))), tuple(range(len(points) - width, len(points)))]
        for row in range(len(rows) - 1):
            start = row * width
            for i in range(width):
                j = (i + 1) % width
                faces.append((start + i, start + j, start + width + j, start + width + i))
        self.mesh(name, points, faces, pigment, bone)

    def loft(self, name, sections, pigment, bone="Body"):
        corners = ((-.58,-1),(.58,-1),(1,-.58),(1,.58),(.58,1),(-.58,1),(-1,.58),(-1,-.58))
        self.rings(name, [[(x * width, y, z + h * height) for x, h in corners]
                          for y, z, width, height in sections], pigment, bone)

    def tube(self, name, points, pigment, bone="Body"):
        points = [(Vector(point), radius) for point, radius in points]
        axis = (points[-1][0] - points[0][0]).normalized()
        ref = Vector((0, 0, 1)) if abs(axis.z) < .75 else Vector((0, 1, 0))
        angles = [i * math.tau / 6 for i in range(6)]
        rows = []
        for i, (point, radius) in enumerate(points):
            direction = (points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]).normalized()
            normal = direction.cross(ref).normalized()
            tangent = direction.cross(normal).normalized()
            rows.append([point + radius * (math.cos(a) * normal + math.sin(a) * tangent) for a in angles])
        self.rings(name, rows, pigment, bone)

    def gem(self, name, at, size, pigment, bone="Body", detail=1):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1)
        obj = bpy.context.object
        obj.name = name
        obj.data.transform(Matrix.Translation(self.point(at)) @ Matrix.Diagonal((*self.point(size), 1)))
        self.paint(obj, pigment, bone)

    def leg(self, side, front, hip, knee, toe, width, pigment, pad):
        sign = -1 if side == 0 else 1
        # Небольшое перекрытие в колене закрывает стык при сгибании.
        upper = f"Leg_{front}_{side}"
        lower = f"Shin_{front}_{side}"
        a, b, c = [Vector((sign * x, y, z)) for x, y, z in (hip, knee, toe)]
        self.bone(upper, a, "Body")
        self.bone(lower, b, upper)
        self.joints.append((upper, lower, front, side))
        self.tube("Бедро", [(a,width), (a.lerp(b,.55),width*.84), (b.lerp(c,.13),width*.60)], pigment, upper)
        self.tube("Голень", [(b.lerp(a,.13),width*.62), (b.lerp(c,.57),width*.58), (c,width*.51)], pigment, lower)
        self.gem("Лапа", (c.x,c.y-.042,.088), (width*.72,width*1.03,.088), pad, lower, 2)

    def frame(self):
        armature = bpy.data.armatures.new(f"Скелет · {self.title}")
        rig = bpy.data.objects.new(self.title, armature)
        bpy.context.collection.objects.link(rig)
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        for name, (at, parent) in self.bones.items():
            bone = armature.edit_bones.new(name)
            bone.head = at
            bone.tail = at + Vector((0,0,.20))
            if parent:
                bone.parent = armature.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.select_all(action="DESELECT")
        for part in self.parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]
        bpy.ops.object.join()
        skin = bpy.context.object
        skin.name = f"Модель · {self.title}"
        skin.parent = rig
        modifier = skin.modifiers.new("Скелет", "ARMATURE")
        modifier.object = rig
        rig.show_in_front = True
        return rig, skin


def wolf(beast, cub=False, circus=False):
    p = "pup" if cub else "grey"
    m = "pup-dark" if cub or circus else "mane"
    head_y = -.76 if cub else -.83
    beast.bone("Body", (0,0,0))
    beast.bone("Head", (0,head_y,1.12), "Body")
    beast.bone("Jaw", (0,-1.08,1.015), "Head")
    beast.bone("Tail", (0,.74,.96), "Body")
    beast.loft("Туловище", [(-.71,.94,.33,.32),(-.38,.98,.38,.38),(.21,.89,.29,.30),(.69,.84,.26,.23),(.80,.85,.16,.17)], p)
    beast.loft("Загривок", [(-.89,1.02,.28,.25),(-.55,1.16,.39,.30),(-.16,1.1,.33,.25),(.22,.99,.24,.15)], m)
    beast.loft("Грудь", [(-.82,.83,.26,.25),(-.54,.75,.30,.23),(-.30,.74,.23,.18)], "cream")
    snout = -1.51 if cub else -1.63
    beast.loft("Голова", [(-1.25,1.17,.23,.19),(-1.03,1.27,.33,.255),(-.82,1.25,.285,.24),(-.70,1.14,.20,.14)], p, "Head")
    beast.loft("Морда", [(snout,1.083,.116,.077),(-1.37,1.11,.171,.105),(-1.14,1.15,.236,.13)], p, "Head")
    beast.loft("Нижняя челюсть", [(snout+.061,1.006,.12,.038),(-1.33,1.004,.145,.05),(-1.11,1.035,.195,.065)], "cream", "Jaw")
    beast.gem("Нос", (0,snout,1.11), (.13,.07,.07), "iris", "Head")
    beast.tube("Хвост", [((0,.74,.96),.105),((.037,1.06,.87),.151),((.089,1.36,.71),.105),((.145,1.58,.57),.014)], m, "Tail")
    for side in (-1, 1):
        ear = 1.86 if cub else 1.76
        beast.mesh("Ухо", [(side*.10,-.97,1.44),(side*.31,-1.025,1.415),
                          (side*.26,-.77,1.43),(side*.29,-.83,ear)],
                   [(0,1,3),(1,2,3),(0,3,2),(0,2,1)], m, "Head")
        beast.mesh("Внутри уха", [(side*.15,-.988,1.466),(side*.28,-1.018,1.452),
                                (side*.282,-.876,ear-.083)], [(0,1,2)], "ear", "Head")
        beast.gem("Скула", (side*.251,-1.044,1.096), (.098,.198,.113), "cream", "Head")
        beast.gem("Бровь", (side*.216,-1.259,1.295), (.077,.123,.065), m, "Head")
        beast.gem("Глаз", (side*.235,-1.316,1.257), (.037,.056,.031), "amber", "Head", 2)
        beast.gem("Зрачок", (side*.254,-1.348,1.258), (.017,.018,.022), "iris", "Head")
        beast.tube("Клык", [((side*.118,-1.365,1.056),.022),((side*.114,-1.389,1.002),.007)], "ivory", "Head")
        index = 0 if side < 0 else 1
        beast.leg(index, 1, (.255,-.53,.92), (.28,-.61,.48), (.29,-.68,.112), .161, p, "dark")
        beast.leg(index, 0, (.225,.51,.84), (.27,.41,.47), (.275,.59,.112), .154, m, "dark")
    if circus:
        for y,z,width,height in [(-.73,1.035,.355,.34),(-.82,1.05,.34,.312)]:
            beast.loft("Ошейник", [(y,z,width,height),(y+.056,z,width+.016,height+.012)], "cloth", "Head")
        for side in (-1,1):
            beast.gem("Пряжка", (side*.348,-.758,1.022), (.043,.078,.073), "trim", "Head")
        beast.gem("Бубенчик", (0,-.77,.68), (.073,.083,.073), "trim", "Head", 2)


def fox(beast):
    beast.bone("Body", (0,0,0))
    beast.bone("Head", (0,-.56,.94), "Body")
    beast.bone("Jaw", (0,-.91,.891), "Head")
    beast.bone("Tail", (0,.59,.79), "Body")
    beast.loft("Туловище", [(-.55,.79,.246,.25),(-.22,.84,.30,.282),(.26,.79,.249,.241),(.65,.73,.208,.18)], "pup")
    beast.loft("Белая грудь", [(-.67,.75,.19,.207),(-.45,.676,.236,.205),(-.21,.65,.199,.168)], "cream")
    beast.loft("Голова", [(-1.07,.965,.195,.16),(-.84,1.05,.263,.20),(-.60,1.015,.248,.18),(-.45,.91,.165,.14)], "pup", "Head")
    beast.loft("Острая морда", [(-1.49,.914,.063,.048),(-1.33,.931,.10,.079),(-1.02,.985,.191,.102)], "pup", "Head")
    beast.loft("Челюсть", [(-1.455,.876,.059,.03),(-1.285,.885,.10,.038),(-1.008,.921,.17,.061)], "cream", "Jaw")
    beast.gem("Нос", (0,-1.477,.931), (.081,.059,.052), "iris", "Head")
    beast.tube("Пушистый хвост", [((0,.58,.80),.081),((.04,.89,.77),.162),((.12,1.17,.73),.23),
                                  ((.19,1.44,.68),.215),((.254,1.61,.62),.169)], "pup", "Tail")
    beast.tube("Белый кончик хвоста", [((.254,1.60,.621),.17),((.31,1.78,.574),.133),
                                      ((.34,1.94,.53),.012)], "cream", "Tail")
    for i, side in enumerate((-1,1)):
        beast.mesh("Ухо", [(side*.092,-.827,1.185),(side*.278,-.889,1.135),
                          (side*.229,-.591,1.147),(side*.304,-.695,1.57)],
                   [(0,1,3),(1,2,3),(0,3,2),(0,2,1)], "pup-dark", "Head")
        beast.mesh("Внутри уха", [(side*.137,-.85,1.196),(side*.251,-.882,1.17),
                                (side*.288,-.758,1.461)], [(0,1,2)], "ear", "Head")
        beast.gem("Белая щека", (side*.193,-.997,.9), (.085,.218,.088), "cream", "Head")
        beast.gem("Глаз", (side*.181,-1.130,1.026), (.028,.045,.026), "iris", "Head", 2)
        beast.leg(i, 1, (.19,-.445,.75), (.223,-.48,.39), (.229,-.53,.112), .109, "pup-dark", "iris")
        beast.leg(i, 0, (.177,.458,.71), (.217,.37,.391), (.218,.507,.112), .115, "pup-dark", "iris")


def badger(beast):
    beast.bone("Body", (0,0,0))
    beast.bone("Head", (0,-.56,.69), "Body")
    beast.bone("Jaw", (0,-.86,.50), "Head")
    beast.bone("Tail", (0,.68,.67), "Body")
    beast.loft("Приземистое туловище", [(-.69,.67,.33,.29),(-.28,.737,.464,.35),
                                       (.24,.72,.454,.34),(.68,.658,.384,.26),(.80,.64,.20,.18)], "grey")
    beast.loft("Грудь", [(-.68,.46,.27,.15),(-.34,.455,.379,.186),(.16,.42,.35,.146)], "dark")
    head = [(-1.26,.545,.092,.082),(-1.07,.592,.142,.133),(-.78,.681,.237,.191),(-.54,.70,.249,.201)]
    beast.loft("Белая голова", head, "ivory", "Head")
    beast.loft("Челюсть", [(-1.24,.491,.085,.044),(-1.058,.48,.13,.064),(-.769,.503,.202,.084)], "dark", "Jaw")
    beast.gem("Нос", (0,-1.247,.567), (.109,.071,.061), "iris", "Head")
    beast.tube("Короткий хвост", [((0,.69,.67),.081),((.044,.894,.633),.071),((.08,1.017,.568),.014)], "grey", "Tail")
    for i, side in enumerate((-1,1)):
        # Полоса повторяет профиль белой головы вдоль грани и скоса.
        stripe = [(side*x, y, z + fraction*height + .009) for y,z,width,height in head
                  for fraction,x in [(0.23,width+.016),(.58,width+.016),(.94,width*.66+.015)]]
        faces = [(a,a+1,a+4,a+3) for row in range(len(head)-1) for a in (row*3,row*3+1)]
        beast.mesh("Чёрная полоса на морде", stripe, faces, "iris", "Head")
        beast.gem("Ухо", (side*.218,-.62,.858), (.078,.085,.108), "dark", "Head", 2)
        beast.gem("Светлая кромка уха", (side*.233,-.667,.906), (.048,.044,.049), "ivory", "Head")
        beast.gem("Глаз", (side*.177,-1.036,.678), (.028,.031,.026), "amber", "Head", 2)
        beast.leg(i, 1, (.289,-.473,.625), (.329,-.516,.299), (.339,-.571,.112), .136, "dark", "iris")
        beast.leg(i, 0, (.291,.483,.617), (.335,.424,.315), (.347,.502,.112), .127, "dark", "iris")
        for offset in (-.053,0,.053):
            beast.gem("Коготь", (side*.33+offset,-.702,.048), (.021,.045,.022), "ivory", f"Shin_1_{i}")


def boar(beast):
    beast.bone("Body", (0,0,0))
    beast.bone("Head", (0,-.54,.76), "Body")
    beast.bone("Jaw", (0,-.72,.52), "Head")
    beast.bone("Tail", (0,.77,.81), "Body")
    beast.loft("Туловище", [(-.63,.69,.34,.33),(-.28,.77,.46,.39),(.26,.72,.44,.35),(.68,.65,.32,.27),(.84,.65,.18,.16)], "hide")
    beast.loft("Грива", [(-.46,1.025,.19,.16),(-.26,1.1,.205,.15),(.20,1.017,.15,.13),(.67,.832,.075,.08)], "bristle")
    beast.loft("Голова", [(-1.17,.56,.27,.25),(-.88,.67,.34,.29),(-.57,.77,.355,.32),(-.38,.80,.25,.22)], "hide", "Head")
    beast.loft("Пятачок", [(-1.29,.53,.238,.137),(-1.22,.55,.262,.15),(-1.05,.59,.246,.15)], "snout", "Head")
    beast.loft("Челюсть", [(-1.22,.414,.178,.076),(-.97,.425,.24,.091),(-.69,.485,.26,.10)], "bristle", "Jaw")
    beast.tube("Хвост", [((0,.75,.81),.054),((.04,.98,.76),.042),((.12,1.063,.86),.026),((.092,1.012,.96),.012)], "bristle", "Tail")
    for side in (-1,1):
        beast.gem("Ноздря", (side*.10,-1.29,.562), (.05,.033,.026), "bristle", "Head")
        beast.gem("Глаз", (side*.317,-1.017,.717), (.044,.047,.034), "amber", "Head")
        beast.gem("Зрачок", (side*.338,-1.041,.72), (.016,.019,.016), "iris", "Head")
        beast.mesh("Ухо", [(side*.135,-.64,1.015),(side*.32,-.72,.98),(side*.34,-.5,.98),
                           (side*.39,-.61,1.27)], [(0,1,3),(1,2,3),(0,3,2),(0,2,1)], "bristle", "Head")
        beast.mesh("Внутри уха", [(side*.184,-.664,1.025),(side*.301,-.710,.996),
                                 (side*.355,-.640,1.189)], [(0,1,2)], "ear", "Head")
        beast.tube("Клык", [((side*.164,-1.02,.411),.053),((side*.248,-1.109,.41),.042),
                            ((side*.305,-1.15,.499),.011)], "ivory", "Jaw")
        for y in (-.22,.10,.41):
            beast.gem("Ювенильная полоска", (side*(.446-abs(y)*.13),y,.853), (.021,.086,.038), "stripe")
        index = 0 if side < 0 else 1
        beast.leg(index, 1, (.276,-.43,.66), (.302,-.46,.325), (.307,-.51,.112), .155, "hide", "bristle")
        beast.leg(index, 0, (.262,.50,.65), (.293,.46,.331), (.302,.55,.112), .154, "hide", "bristle")


def clips(beast, rig, pig=False, cub=False):
    rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = "XYZ"

    def pose(frame, angles, movement=(0,0,0)):
        for bone in bones:
            bone.rotation_euler = angles.get(bone.name, (0,0,0))
            bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=bone.name)
        bones["Body"].location = beast.point(movement)
        bones["Body"].keyframe_insert(data_path="location", frame=frame, group="Body")

    def track(name, poses):
        for frame, angles, movement in poses:
            pose(frame, angles, movement)
        action = rig.animation_data.action
        action.name = f"{beast.title} · {name}"
        rig.animation_data.action = None
        layer = rig.animation_data.nla_tracks.new()
        layer.name = name
        layer.strips.new(name, 0, action)
        layer.mute = True
        return layer

    idle = []
    for frame in range(0, 61, 10):
        phase = frame / 60 * math.tau
        sway = math.sin(phase)
        idle.append((frame, {"Head": (.036*math.sin(phase*2),0,.085*sway),
                             "Tail": (0,0,.24*sway)}, (0,.021*(1-math.cos(phase)),0)))
    run = []
    period = 16 if cub else 18 if pig else 20
    for tick in range(9):
        phase = tick / 8 * math.tau
        angles = {"Body": (.04*math.sin(phase*2),0,0), "Head": (-.09*math.sin(phase),0,0),
                  "Tail": (.12*math.sin(phase),0,.15*math.cos(phase))}
        for upper, lower, front, side in beast.joints:
            local = phase + (front ^ side) * math.pi + (.25 if pig and front else 0)
            stretch = math.sin(local)
            angles[upper] = ((.44 if pig else .60) * stretch,0,0)
            angles[lower] = ((-.43 if front else .55) * max(0,math.cos(local)),0,0)
        run.append((round(tick / 8 * period), angles, (0,.079*(1-math.cos(phase*2)),0)))
    bite = [
        (0, {}, (0,0,0)),
        (5, {"Body": (.11,0,0), "Head": (-.20,0,0), "Jaw": (.48,0,0)}, (0,0,-.16)),
        (8, {"Body": (-.18,0,0), "Head": (.21,0,0), "Jaw": (.10,0,0)}, (0,.13,.33)),
        (11, {"Head": (.08,0,0), "Jaw": (.05,0,0)}, (0,.015,.11)),
        (18, {}, (0,0,0))
    ]
    folded = {name: ((-.43 if front else .54),0,0) for name, _, front, _ in beast.joints}
    death = [
        (0, {}, (0,0,0)),
        (6, {"Body": (.13,0,-.22), "Head": (-.27,0,0)}, (-.08,.09,0)),
        (16, {**folded, "Body": (.03,0,-1.43), "Head": (.22,0,-.08), "Tail": (.16,0,0)}, (-.28,.45,0)),
        (26, {**folded, "Body": (0,0,-1.56), "Head": (.19,0,-.10), "Tail": (.11,0,0)}, (-.28,.39,0))
    ]
    layers = [track(name, poses) for name, poses in (("Idle",idle),("Run",run),("Bite",bite),("Death",death))]
    for layer in layers:
        layer.mute = False
    return layers


def export(beast, filename, pig=False, cub=False):
    rig, skin = beast.frame()
    layers = clips(beast, rig, pig, cub)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    skin.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "models" / f"{filename}.glb"), use_selection=True,
        export_format="GLB", export_animation_mode="NLA_TRACKS", export_force_sampling=True,
    )
    for layer in layers:
        layer.mute = layer.name != "Idle"
    return rig


def studio(rigs):
    def material(name, color):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = (*color, 1)
        shader.inputs["Roughness"].default_value = .82
        return mat

    def aim(obj, point):
        obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()

    pad = material("Пьедестал", (.112,.134,.173))
    floor = material("Фон", (.065,.078,.099))
    for i, rig in enumerate(rigs):
        x = (i - (len(rigs) - 1) / 2) * 3.2
        rig.location = (x,0,.17)
        rig.rotation_euler.z = math.radians(-38)
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.48, depth=.17, location=(x,0,.085))
        platform = bpy.context.object
        platform.data.materials.append(pad)
        bevel = platform.modifiers.new("Кромка", "BEVEL")
        bevel.width = .05
        bevel.segments = 3
        platform.modifiers.new("Нормали", "WEIGHTED_NORMAL")
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.012))
    bpy.context.object.data.materials.append(floor)
    for location, power, size, color in [
        ((-5,-6,8), 2020, 7, (1,.89,.76)), ((5,-5,6),1800,7,(1,.96,.93)),
        ((0,6,7),2700,8,(.67,.81,1))
    ]:
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.data.energy = power
        light.data.shape = "DISK"
        light.data.size = size
        light.data.color = color
        aim(light, (location[0]*.5,0,.5))
    bpy.ops.object.camera_add(location=(0,-16,8.4))
    camera = bpy.context.object
    aim(camera, (0,0,.76))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = max(13.45, len(rigs) * 3.27)
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = max(1600, 400 * len(rigs))
    scene.render.resolution_y = 625
    scene.render.resolution_percentage = 100
    scene.render.filepath = "//preview.png"
    scene.frame_set(12)
    bpy.ops.wm.save_as_mainfile(filepath=str(PREVIEW / "starter-beasts.blend"))
    bpy.ops.render.render(write_still=True)


def main():
    PREVIEW.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start = 0
    material = create_atlas()
    rigs = []
    for title, filename, size, kind in [
        ("Волчонок", "beast_pup", (.76,.72,.69), "cub"),
        ("Кабанчик", "beast_boarlet", (.86,.83,.88), "pig"),
        ("Лесной волк", "beast_forest_wolf", (.86,.84,.83), "wolf"),
        ("Дрессированный волк", "beast_circus_wolf", (.89,.86,.85), "circus"),
    ]:
        beast = Beast(title, size, material)
        if kind == "pig":
            boar(beast)
        else:
            wolf(beast, cub=kind == "cub", circus=kind == "circus")
        rigs.append(export(beast, filename, pig=kind == "pig", cub=kind == "cub"))
    forest_material = create_atlas(PALETTE | {
        "pup": ("983b21", "f9a651"), "pup-dark": ("39242c", "97542f"),
        "grey": ("34363c", "849097"), "cream": ("a59d8c", "f2e8d4")
    }, "forest-beast-atlas.png")
    for title, filename, size, build in [
        ("Лисица", "beast_fox", (.79,.73,.71), fox),
        ("Барсук", "beast_badger", (.88,.81,.88), badger),
    ]:
        beast = Beast(title, size, forest_material)
        build(beast)
        rigs.append(export(beast, filename, cub=build == fox, pig=build == badger))
    studio(rigs)


if __name__ == "__main__":
    main()
