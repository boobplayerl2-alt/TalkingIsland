"""Собирает три оригинальных GLB с анимациями тела и песка."""
from math import cos, hypot, pi, sin, tau
from pathlib import Path
from random import Random
from runpy import run_path
import struct
import zlib

import bpy
import numpy as np
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "models" / "catalog"
SHOTS = ROOT / "shots" / "sand-golems"
LIB = run_path(str(ROOT / "tools" / "build-starter-beasts.py"))
Beast = LIB["Beast"]
ATLAS_CELL = 128

VARIANTS = [
    ("golem_dune_guard", "Страж дюн", "guard", (.91, .94, .94), {
        "hide": ("9f5731", "cb8550"), "stripe": ("ac7044", "eab782"),
        "bristle": ("513032", "764d39"), "amber": ("e78022", "ffdc80"),
        "trim": ("733f28", "ce8a4c"),
    }),
    ("golem_sand_whirl", "Песчаный вихрь", "whirl", (.83, .86, .98), {
        "hide": ("6c4a48", "ac785f"), "stripe": ("aa7f55", "e4b780"),
        "bristle": ("3b303b", "60434b"), "amber": ("159982", "adffe0"),
        "trim": ("3a554e", "668778"),
    }),
    ("golem_salt_colossus", "Соляной колосс", "colossus", (1.19, 1.05, 1.19), {
        "hide": ("985d41", "deb887"), "stripe": ("b99c76", "ffebc5"),
        "bristle": ("5d3940", "926252"), "amber": ("cd5b34", "ffa66a"),
        "trim": ("927d73", "edddd2"),
    }),
]


def noise_field(rng, grid):
    lattice = rng.random((grid + 1, grid + 1))
    sample = np.linspace(0, grid, ATLAS_CELL, endpoint=False)
    index = sample.astype(int)
    t = sample - index
    t = t * t * (3 - 2 * t)
    across = lattice[:, index] * (1 - t) + lattice[:, index + 1] * t
    return across[index, :] * (1 - t[:, None]) + across[index + 1, :] * t[:, None] - .5


def packed_texture(name, pixels):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    width = pixels.shape[1]
    rows = b"".join(b"\0" + row.tobytes() for row in pixels)
    path = SHOTS / (name + ".png")
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, width, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(rows, 7)) + chunk(b"IEND", b""))
    image = bpy.data.images.load(str(path))
    image.pack()
    return image


def stone_material(title, colors):
    size = 4 * ATLAS_CELL
    albedo = np.empty((size, size, 3), dtype=np.uint8)
    normals = np.empty_like(albedo)
    rng = np.random.default_rng(sum(ord(c) for c in title))
    yy, xx = np.mgrid[0:1:complex(0, ATLAS_CELL), 0:1:complex(0, ATLAS_CELL)]
    for slot, (pigment, (low, high)) in enumerate((LIB["PALETTE"] | colors).items()):
        patches = noise_field(rng, 6)
        pores = noise_field(rng, 30)
        grains = rng.random((ATLAS_CELL, ATLAS_CELL)) - .5
        layers = np.sin(tau * (4.4 * yy + .51 * xx + .16 * patches))
        relief = .32 * patches + .14 * pores + .075 * grains + .11 * layers
        if pigment in ("amber", "iris", "trim"):
            relief *= .35
        light = np.clip(.82 - .59 * yy + relief, 0, 1)
        lower = np.array(list(bytes.fromhex(low)))
        upper = np.array(list(bytes.fromhex(high)))
        dy, dx = np.gradient(relief)
        x, y = slot % 4 * ATLAS_CELL, slot // 4 * ATLAS_CELL
        bounds = np.s_[y:y+ATLAS_CELL, x:x+ATLAS_CELL]
        albedo[bounds] = lower + (upper - lower) * light[:, :, None]
        normals[bounds] = np.clip(np.dstack((128 - dx * 280, 128 + dy * 280, np.full_like(dx, 252))), 0, 255)
    material = bpy.data.materials.new("Слоистый песчаник и соль")
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .83
    base = tree.nodes.new("ShaderNodeTexImage")
    base.name = "Альбедо песчаника"
    base.image = packed_texture(title + " — цвет", albedo)
    fine = tree.nodes.new("ShaderNodeTexImage")
    fine.image = packed_texture(title + " — рельеф", normals)
    fine.image.colorspace_settings.name = "Non-Color"
    normal = tree.nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value = .42
    tree.links.new(base.outputs["Color"], shader.inputs["Base Color"])
    tree.links.new(fine.outputs["Color"], normal.inputs["Color"])
    tree.links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    return material


class Golem(Beast):
    bevel_segments = 3

    def __init__(self, title, size, colors):
        material = stone_material(title, colors)
        super().__init__(title, size, material)
        self.glow = material.copy()
        self.glow.name = "Светящиеся руны"
        nodes = self.glow.node_tree.nodes
        shader = nodes.get("Principled BSDF")
        shader.inputs["Emission Strength"].default_value = .85
        texture = nodes["Альбедо песчаника"]
        self.glow.node_tree.links.new(texture.outputs["Color"], shader.inputs["Emission Color"])

    def paint(self, obj, pigment, bone, bands=None):
        super().paint(obj, pigment, bone, bands)
        uv = obj.data.uv_layers.active
        coords = np.array([vertex.co[:] for vertex in obj.data.vertices])
        low = coords.min(axis=0)
        span = np.maximum(.001, coords.max(axis=0) - low)
        unit = (coords - low) / span
        slot = LIB["SLOTS"][pigment]
        for face in obj.data.polygons:
            axis = max(range(3), key=lambda i: abs(face.normal[i]))
            horizontal, vertical = ((1, 2), (0, 2), (0, 1))[axis]
            for index in face.loop_indices:
                vert = unit[obj.data.loops[index].vertex_index]
                u, v = vert[horizontal] * .86 + .07, vert[vertical] * .86 + .07
                uv.data[index].uv = ((slot % 4 + u) / 4, 1 - (slot // 4 + 1 - v) / 4)
        if pigment == "amber":
            obj.data.materials[0] = self.glow

    def stone(self, name, cuts, pigment, bone="Body"):
        """Высотный профиль камня: высота, центр, полуширина, передний и задний края."""
        rim = ((-.72, 0), (.72, 0), (1, .23), (.96, .77),
               (.69, 1), (-.75, 1), (-1, .76), (-1, .23))
        points = [(x + spread * u, front + (back - front) * v, z)
                  for z, x, spread, front, back in cuts for u, v in rim]
        width = len(rim)
        faces = [tuple(reversed(range(width))), tuple(range(len(points) - width, len(points)))]
        for layer in range(len(cuts) - 1):
            low = layer * width
            for i in range(width):
                j = (i + 1) % width
                faces.append((low + i, low + j, low + j + width, low + i + width))
        self.mesh(name, points, faces, pigment, bone)
        obj = self.parts[-1]
        bpy.context.view_layer.objects.active = obj
        bevel = obj.modifiers.new("Скруглённые сколы", "BEVEL")
        bevel.width, bevel.segments, bevel.angle_limit = .024, self.bevel_segments, .18
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        normals = obj.modifiers.new("Плоскости среза", "WEIGHTED_NORMAL")
        normals.keep_sharp = True
        for face in obj.data.polygons:
            face.use_smooth = True
        bpy.ops.object.modifier_apply(modifier=normals.name)

    def trace(self, name, path, width, pigment, bone="Body"):
        """Узкая полоса повторяет лицевую поверхность камня."""
        edges = []
        for i, (x, y, z) in enumerate(path):
            a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
            dx, dz = b[0] - a[0], b[2] - a[2]
            scale = width / (2 * hypot(dx, dz))
            edges.extend(((x + dz * scale, y, z - dx * scale), (x - dz * scale, y, z + dx * scale)))
        self.mesh(name, edges, [(i, i + 1, i + 3, i + 2) for i in range(0, len(edges) - 2, 2)],
                  pigment, bone)

    def crystal(self, base, tip, radius, pigment, bone):
        foot, end = Vector(base), Vector(tip)
        direction = (end - foot).normalized()
        across = direction.cross(Vector((0, 1, 0))).normalized()
        depth = direction.cross(across)
        corners = [cos(i * tau / 5) * across + .83 * sin(i * tau / 5) * depth for i in range(5)]
        points = [foot + (end - foot) * spread + corner * radius * width
                  for spread, width in ((0, .66), (.34, 1), (.78, .54)) for corner in corners]
        points.append(end)
        faces = [(4, 3, 2, 1, 0)]
        for i in range(5):
            j = (i + 1) % 5
            faces.extend(((i, j, j+5, i+5), (i+5, j+5, j+10, i+10), (i+10, j+10, 15)))
        self.mesh("Соляной кристалл", points, faces, pigment, bone)


SIDES = (("L", -1), ("R", 1))


def visor(model, side, z, front, slope=.032):
    eye = [(side * .079, front, z - slope), (side * .249, front, z), (side * .295, front + .007, z + .018)]
    model.trace("Каменное углубление", eye, .096, "iris", "Head")
    model.trace("Свечение из-под козырька",
                [(x, y - .001, h) for x, y, h in eye], .042, "amber", "Head")


def ground_leg(model, label, side, heavy=False):
    bone = "Leg." + label
    scale = 1.14 if heavy else 1
    x = .48 * side * scale
    model.bone(bone, (x * .80, 0, .89), "Body")
    model.stone("Ступня и голень", [
        (.015, x, .27 * scale, -.46, .22), (.15, x, .34 * scale, -.54, .275),
        (.29, x, .32 * scale, -.49, .245), (.43, x * .99, .27 * scale, -.29, .222),
        (.74, x * .93, .237 * scale, -.245, .20), (.91, x * .83, .18, -.156, .18),
    ], "hide", bone)
    model.trace("Пласт у основания", [(x - .19, -.514, .228), (x + .02, -.517, .223),
                                      (x + .21, -.532, .17)], .052, "stripe", bone)
    model.stone("Край коленной плиты", [(.42, x, .20, -.32, -.21),
        (.52, x * .96, .232 * scale, -.337, -.206), (.69, x * .94, .21, -.28, -.182)], "stripe", bone)


def guard(model):
    stone = model.stone
    stone("Многослойный корпус", [(.72, 0, .33, -.24, .29), (.94, 0, .48, -.35, .345),
        (1.11, 0, .52, -.405, .37), (1.58, -.02, .73, -.44, .38),
        (1.75, -.03, .59, -.382, .32), (1.84, -.03, .43, -.31, .27)], "hide")
    stone("Левая наклонная плита", [(1.02, -.21, .22, -.423, -.316),
        (1.26, -.346, .297, -.478, -.345), (1.59, -.40, .273, -.506, -.333),
        (1.72, -.33, .244, -.45, -.291)], "stripe")
    stone("Правая плита", [(1.08, .227, .200, -.422, -.347),
        (1.36, .313, .273, -.482, -.335), (1.63, .37, .249, -.507, -.329),
        (1.72, .346, .17, -.447, -.303)], "hide")
    model.trace("Косой пласт на груди", [(.166, -.490, 1.37), (.29, -.501, 1.48),
        (.511, -.505, 1.49)], .050, "stripe")
    model.trace("Вырезанный шов левой плиты", [(-.451, -.501, 1.48), (-.338, -.499, 1.453),
        (-.268, -.490, 1.38), (-.198, -.487, 1.355)], .027, "bristle")
    stone("Ребро заднего скола", [(1.04, -.118, .376, .304, .377),
        (1.33, -.089, .503, .327, .457), (1.61, -.068, .43, .314, .446),
        (1.72, .011, .283, .282, .375)], "bristle")
    model.trace("След древнего разлома", [(-.31, .440, 1.59), (-.164, .452, 1.47),
        (-.236, .460, 1.36), (-.11, .428, 1.24)], .044, "stripe")
    model.trace("Трещина между пластами", [(.06, -.462, 1.66), (-.034, -.466, 1.52),
        (.064, -.475, 1.42), (.014, -.445, 1.31), (.09, -.432, 1.19)], .052, "bristle")
    model.trace("Тлеющая жила", [(-.030, -.467, 1.53), (.062, -.476, 1.42),
        (.02, -.446, 1.33)], .025, "amber")
    stone("Широкая маска", [(1.76, 0, .275, -.452, .227), (1.90, 0, .407, -.523, .265),
        (2.12, -.016, .451, -.532, .28), (2.27, -.021, .370, -.443, .225),
        (2.35, -.066, .239, -.237, .12)], "hide", "Head")
    stone("Скол над глазами", [(2.05, -.018, .387, -.581, -.375), (2.13, -.05, .455, -.608, -.353),
        (2.25, -.07, .407, -.505, -.31)], "stripe", "Head")
    model.trace("Диагональная зарубка на козырьке", [(-.22, -.565, 2.185), (-.180, -.596, 2.146),
        (-.195, -.602, 2.117)], .033, "bristle", "Head")
    for label, side in SIDES:
        visor(model, side, 1.997, -.533)
        arm, fist = "Arm." + label, "Fist." + label
        model.bone(arm, (side * .69, 0, 1.57), "Body")
        model.bone(fist, (side * .94, -.07, 1.09), arm)
        stone("Скошенный наплечник", [(1.14, side * .801, .181, -.24, .22),
            (1.44, side * .775, .281, -.32, .316), (1.74, side * .788, .313, -.337, .297),
            (1.87 if side > 0 else 1.77, side * .796, .244, -.233, .238)], "hide", arm)
        x, width = (.99, .357) if side > 0 else (-.94, .278)
        stone("Ударная рукавица", [(.48, x, width * .7, -.34, .14),
            (.59, x, width, -.483, .247), (.89, x, width, -.493, .235),
            (1.12, x - .07 * side, width * .67, -.291, .193)], "hide", fist)
        stone("Кромка рукавицы", [(.50, x, width * .74, -.398, -.281),
            (.58, x - .018, width * .87, -.508, -.354), (.679, x, width * .86, -.513, -.393),
            (.71, x + .008, width * .74, -.492, -.38)], "trim", fist)
        for groove in (-.43, .02, .44):
            gx = x + width * groove
            model.trace("Зарубка передней кромки", [(gx + .022, -.513, .667),
                (gx, -.515, .628)], .029, "stripe", fist)
        if side > 0:
            model.trace("Узор ударной плиты", [(x - .185, -.495, .793), (x - .039, -.497, .846),
                (x + .09, -.498, .797), (x + .185, -.497, .833)], .037, "amber", fist)
        ground_leg(model, label, side)


def whirl(model):
    stone = model.stone
    stone("Сужающийся обломок", [(.35, .14, .065, -.11, .073), (.61, .10, .208, -.245, .193),
        (.97, .04, .362, -.324, .303), (1.32, 0, .51, -.37, .342),
        (1.68, 0, .618, -.39, .382), (1.82, 0, .40, -.315, .29)], "hide")
    stone("Лицевая плита вихря", [(.86, .05, .139, -.352, -.26),
        (1.22, .01, .329, -.420, -.30), (1.63, 0, .450, -.461, -.30),
        (1.75, 0, .352, -.43, -.275)], "stripe")
    model.trace("Высеченный знак ветра", [(-.24, -.466, 1.62), (0, -.457, 1.49),
        (.23, -.465, 1.58), (.14, -.444, 1.34), (.012, -.426, 1.18)], .050, "bristle")
    model.trace("Свечение в знаке", [(-.212, -.466, 1.604), (0, -.458, 1.49),
        (.207, -.466, 1.57)], .023, "amber")
    stone("Высокая песчаная корона", [(1.74, 0, .264, -.38, .173), (2.00, 0, .487, -.45, .289),
        (2.32, 0, .475, -.409, .348), (2.62, .08, .262, -.207, .273),
        (2.76, .152, .086, -.049, .094)], "hide", "Head")
    stone("Тёмная клиновидная маска", [(1.81, 0, .107, -.46, -.29), (2.043, 0, .363, -.536, -.31),
        (2.23, 0, .390, -.514, -.29), (2.33, 0, .256, -.452, -.285)], "bristle", "Head")
    stone("Каменный налобник", [(2.315, 0, .137, -.420, -.273), (2.402, .03, .207, -.387, -.225),
        (2.54, .058, .142, -.294, -.170), (2.613, .085, .064, -.228, -.136)], "trim", "Head")
    model.trace("Линия ветра на налобнике", [(.064, -.306, 2.529), (.023, -.363, 2.445),
        (-.048, -.399, 2.385), (.079, -.415, 2.337)], .035, "stripe", "Head")
    model.trace("Центральная насечка", [(0, -.532, 2.15), (-.021, -.538, 2.065),
        (.014, -.526, 2.00), (0, -.493, 1.89)], .035, "amber", "Head")
    for label, side in SIDES:
        visor(model, side, 2.117, -.531, .055)
        arm, fist = "Arm." + label, "Fist." + label
        model.bone(arm, (side * .69, .055, 1.61), "Body")
        model.bone(fist, (side * 1.06, -.02, 1.22), arm)
        stone("Летящая плечевая плита", [(1.27, side * .81, .112, -.15, .16),
            (1.53, side * .784, .209, -.199, .268), (1.84, side * .83, .183, -.155, .296),
            (2.04, side * .93, .111, -.055, .179)], "stripe", arm)
        stone("Боковой скол плечевой плиты", [(1.47, side * .977, .053, -.11, .143),
            (1.65, side * .997, .076, -.119, .164), (1.85, side * 1.023, .06, -.071, .122),
            (1.936, side * 1.036, .025, -.011, .067)], "trim", arm)
        stone("Ладонь-осколок", [(.83, side * 1.16, .081, -.264, .042),
            (1.01, side * 1.117, .201, -.365, .078), (1.32, side * 1.066, .212, -.352, .157),
            (1.52, side * 1.01, .129, -.206, .105)], "hide", fist)
        model.trace("Жила ладони", [(side * 1.17, -.366, 1.045),
            (side * 1.10, -.360, 1.188), (side * 1.033, -.355, 1.286)], .038, "amber", fist)
        model.trace("Высеченный завиток на спине", [(side * .282, .372, 1.588),
            (side * .084, .364, 1.508), (side * .241, .348, 1.336),
            (side * .112, .335, 1.22), (side * .040, .315, 1.065)], .042, "trim")
    for offset in (0, pi):
        ribbon = []
        for i in range(20):
            t = i / 19
            angle = offset + t * 1.47 * pi
            r = .55 - .31 * t
            z = .8 - .62 * t
            thickness = .055 * sin(pi * t)
            ribbon.extend(((r * cos(angle), r * sin(angle), z + thickness),
                           ((r + .062) * cos(angle), (r + .062) * sin(angle), z - thickness)))
        model.mesh("Песчаный шлейф", ribbon,
                   [face for i in range(0, len(ribbon) - 2, 2)
                    for face in ((i, i + 1, i + 3, i + 2), (i + 2, i + 3, i + 1, i))], "stripe")


def colossus(model):
    stone = model.stone
    stone("Массив песчаника", [(.68, 0, .46, -.283, .315), (.92, 0, .621, -.352, .439),
        (1.27, 0, .755, -.455, .461), (1.65, 0, .801, -.493, .435),
        (1.84, 0, .647, -.445, .366), (1.95, 0, .508, -.35, .282)], "bristle")
    stone("Соляной уступ", [(.93, 0, .47, -.394, -.29), (1.06, .021, .611, -.467, -.288),
        (1.24, .022, .671, -.519, -.32), (1.38, -.033, .606, -.495, -.359)], "stripe")
    stone("Выветренная верхняя плита", [(1.38, -.024, .572, -.527, -.33),
        (1.56, 0, .686, -.568, -.331), (1.777, .04, .603, -.556, -.346),
        (1.853, -.014, .489, -.471, -.325)], "hide")
    model.trace("Разлом на груди", [(-.287, -.524, 1.30), (-.171, -.564, 1.50),
        (-.011, -.575, 1.55), (.052, -.568, 1.695), (.27, -.56, 1.76)], .046, "bristle")
    model.trace("Горячая кромка разлома", [(-.166, -.565, 1.50), (-.008, -.576, 1.55),
        (.055, -.569, 1.693)], .019, "amber")
    model.trace("Ответвление разлома", [(-.013, -.576, 1.552), (-.114, -.568, 1.616),
        (-.26, -.569, 1.621), (-.341, -.565, 1.686)], .028, "bristle")
    stone("Соляной наст на спине", [(1.07, .07, .524, .345, .469), (1.3, .054, .641, .352, .497),
        (1.53, .028, .591, .345, .501), (1.706, -.034, .475, .323, .45)], "trim")
    stone("Низкая монолитная голова", [(1.83, 0, .301, -.462, .236),
        (1.961, 0, .381, -.518, .287), (2.22, .018, .396, -.524, .262),
        (2.351, -.039, .306, -.396, .197)], "hide", "Head")
    stone("Соляной козырёк", [(2.104, 0, .355, -.544, -.389), (2.184, 0, .42, -.562, -.32),
        (2.285, -.046, .367, -.515, -.235)], "stripe", "Head")
    for label, side in SIDES:
        visor(model, side, 2.056, -.525)
        arm, fist = "Arm." + label, "Fist." + label
        model.bone(arm, (side * .82, 0, 1.61), "Body")
        model.bone(fist, (side * 1.05, -.05, 1.07), arm)
        stone("Камень плеча", [(1.23, side * .975, .256, -.292, .29),
            (1.49, side * 1.005, .346, -.357, .338), (1.878, side * .958, .359, -.363, .370),
            (2.009, side * .913, .265, -.273, .295)], "hide", arm)
        stone("Соляная шапка", [(1.73, side * .958, .322, -.376, .304),
            (1.87, side * .945, .397, -.407, .366), (2.056, side * .875, .333, -.308, .326),
            (2.18 if side < 0 else 2.25, side * .788, .193, -.207, .227)], "stripe", arm)
        stone("Верхний соляной уступ", [(2.00, side * .95, .144, -.107, .267),
            (2.23, side * .888, .132, -.074, .256), (2.42 if side < 0 else 2.51, side * .848, .065, .04, .18)],
            "stripe", arm)
        model.crystal((side * .99, -.21, 2.067), (side * 1.13, -.21, 2.27), .102, "trim", arm)
        model.crystal((side * .82, -.205, 2.1), (side * .73, -.221, 2.27), .077, "stripe", arm)
        model.crystal((side * 1.105, -.17, 1.974), (side * 1.23, -.13, 2.118), .082, "stripe", arm)
        model.crystal((side * .89, .22, 2.04), (side * .99, .342, 2.285), .093, "trim", arm)
        x = 1.074 * side
        stone("Кулак из соляного валуна", [(.443, x, .28, -.388, .188),
            (.565, x, .384, -.539, .243), (.827, x, .391, -.522, .247),
            (1.123, x * .96, .318, -.343, .254)], "hide", fist)
        model.trace("Кристаллический пласт", [(x - .239, -.533, .68), (x - .048, -.530, .75),
            (x + .239, -.526, .80)], .102, "stripe", fist)
        model.trace("Ломаный край пласта", [(x - .246, -.535, .643), (x - .053, -.533, .706),
            (x + .065, -.536, .646)], .030, "bristle", fist)
        ground_leg(model, label, side, heavy=True)


def build(model, kind):
    model.bone("Body", (0, 0, .85))
    model.bone("Head", (0, -.05, 1.78), "Body")
    {"guard": guard, "whirl": whirl, "colossus": colossus}[kind](model)
    return make_effects(model)


def make_effects(model):
    rng = Random(53)
    particles = []
    for i in range(14):
        name, angle = f"Sand_{i:02}", i * tau / 14
        model.bone(name, (0, 0, 0))
        radius = rng.uniform(.048, .11)
        model.gem("Песчинка" if i % 3 else "Обломок", (0, 0, 0),
                  (radius, radius * .7, radius * 1.23), "stripe" if i % 3 else "bristle", name, 1)
        particles.append((name, angle, rng.uniform(.77, 1.22)))
    model.bone("Shockwave", (0, 0, 0))
    for i in range(4):
        angle = i * tau / 4
        points = [((.48 * cos(angle + a), .48 * sin(angle + a), .018), r)
                  for a, r in ((-.47, .004), (-.22, .019), (.07, .014), (.41, .003))]
        model.tube("Кромка ударной волны", points, "stripe", "Shockwave")
    return particles


def set_pose(bone, frame, rotation=(0, 0, 0), location=(0, 0, 0), scale=(1, 1, 1)):
    bone.rotation_euler = rotation
    bone.location = bone.bone.matrix_local.to_3x3().inverted() @ Vector(location)
    bone.scale = scale
    for channel in ("rotation_euler", "location", "scale"):
        bone.keyframe_insert(data_path=channel, frame=frame, group=bone.name)


def animate(model, rig, kind, particles):
    rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = "XYZ"
    flying, heavy = kind == "whirl", kind == "colossus"
    attack = "Sand_Whirl" if flying else "Sand_Slam" if heavy else "Sand_Punch"
    clips = (("Idle", 60), ("Fly" if flying else "Run", 28 if heavy else 24), (attack, 46), ("Death", 40))
    layers = {}

    def put(name, frame, angle=(0, 0, 0), offset=(0, 0, 0), scale=(1, 1, 1)):
        if name in bones:
            set_pose(bones[name], frame, angle, model.point(offset), scale)

    for clip, length in clips:
        for frame in sorted(set(range(0, length, 2)) | {length}):
            progress = frame / length
            cycle = progress * tau
            moving = clip in ("Run", "Fly")
            attacking = clip == attack
            dying = clip == "Death"
            strike = max(0, 1-abs(progress - .45) / .16) if attacking else 0
            wind = max(0, 1-abs(progress - .26) / .23) if attacking else 0
            collapse = progress * progress if dying else 0
            lift = (.11 + cos(cycle)*.07 if flying else .035 * (1-cos(cycle))) if not attacking else .17 * wind
            put("Body", frame, (.10 * moving - .23 * strike + .07 * wind, .27 * sin(cycle) * flying, .57 * collapse),
                (0, .12 * wind - .22 * strike, lift - .65 * collapse),
                (1 - .72 * collapse,) * 3)
            put("Head", frame, (-.12 * strike, .12 * sin(cycle) * (not attacking), 0))
            for label, sign in (("L", -1), ("R", 1)):
                stride = sin(cycle) * sign if moving else .07 * sin(cycle) * sign
                swings = heavy or flying or sign == 1
                arm = .43 * stride + (.72 * strike - .64 * wind) * swings
                reach = (.45 * strike + .20 * wind) * swings
                put("Arm." + label, frame, (arm, 0, sign * (.31 * wind - .24 * strike)),
                    (0, -reach, .36 * wind * swings))
                put("Fist." + label, frame, (.18 * wind, 0, 0), (0, -.22 * strike * swings, 0))
                put("Leg." + label, frame, (-.42 * stride, 0, 0),
                    (0, 0, .105 * max(0, stride) * moving))
            burst = max(0, (progress - .38) / .62) if attacking else max(0, (progress - .22) / .78) if dying else 0
            spark = sin(pi * burst) ** .65
            for i, (name, angle, speed) in enumerate(particles):
                turn = angle + (cycle if flying and not dying else .30 * burst)
                if attacking or dying:
                    spread = (.36 + burst * (1.78 if heavy else 1.35)) * speed
                    center = -.19 - (.42 if not flying else 0) * strike
                    z = .08 + spark * (.57 + (i % 3) * .22) * speed
                    grain = spark * (1.12 if heavy else .95)
                else:
                    spread = (1.03 if flying else .29 + .27 * moving) * speed
                    center = .0
                    z = .12 + ((i % 5) * .22 if flying else .035) + (1 + sin(turn * 2)) * .055
                    grain = (.66 if flying else .27 + .21 * moving) * (.77 + .23 * cos(turn + cycle))
                put(name, frame, (turn, angle, cycle), (cos(turn) * spread, center + sin(turn) * spread, z),
                    (max(.001, grain),) * 3)
            ripple = sin(pi * burst) if not flying else .86 * spark
            wave = .001 + (6.2 if heavy else 4.7) * burst if ripple > .001 else .001
            put("Shockwave", frame, (0, .58 * burst, 0), (0, -.22, .028), (wave, max(.001, ripple), wave))
        action = rig.animation_data.action
        action.name = f"{model.title} · {clip}"
        rig.animation_data.action = None
        layer = rig.animation_data.nla_tracks.new()
        layer.name = clip
        layer.strips.new(clip, 0, action)
        layers[clip] = layer
    return layers, attack


def preview(lineup, *, spacing=3.65, pedestal=1.62, width=11.6, frame=23):
    scene = bpy.context.scene
    ground = bpy.data.materials.new("Песчаная площадка")
    ground.use_nodes = True
    ground.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.20, .122, .078, 1)
    for i, (rig, layers, attack) in enumerate(lineup):
        rig.location.x = (i - 1) * spacing
        rig.rotation_euler.z = (-.27, .12, .29)[i]
        for key, layer in layers.items():
            layer.mute = key != attack
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=pedestal, depth=.13,
                                           location=(rig.location.x, -.04, -.082))
        bpy.context.object.data.materials.append(ground)
        bevel = bpy.context.object.modifiers.new("Мягкий край", "BEVEL")
        bevel.width, bevel.segments = .053, 3
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.153))
    floor = bpy.data.materials.new("Фон")
    floor.use_nodes = True
    floor.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.035, .031, .047, 1)
    bpy.context.object.data.materials.append(floor)
    scene.world = bpy.data.worlds.new("Среда")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.20, .146, .14, 1)
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = .35
    for point, energy, color in [((-6,-6,9), 2150, (1,.79,.53)), ((3,-5,6), 1450, (.70,.80,1)), ((0,6,6), 1900, (1,.60,.34))]:
        bpy.ops.object.light_add(type="AREA", location=point)
        light = bpy.context.object
        light.data.energy, light.data.shape, light.data.size, light.data.color = energy, "DISK", 6, color
        light.rotation_euler = (-light.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(0, -15.5, 6.7))
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (Vector((0,0,1.3))-scene.camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera.data.type, scene.camera.data.ortho_scale = "ORTHO", width
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1500, 670, 100
    scene.render.filepath = str(SHOTS / "preview.png")
    scene.frame_set(frame)
    bpy.ops.render.render(write_still=True)


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.context.scene.frame_start = 0
    lineup = []
    for key, title, kind, size, colors in VARIANTS:
        model = Golem(title, size, colors)
        particles = build(model, kind)
        rig, skin = model.frame()
        layers, attack = animate(model, rig, kind, particles)
        bpy.ops.object.select_all(action="DESELECT")
        rig.select_set(True)
        skin.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.export_scene.gltf(
            filepath=str(OUT / (key + ".glb")), use_selection=True,
            export_format="GLB", export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        )
        lineup.append((rig, layers, attack))
    preview(lineup)


if __name__ == "__main__":
    main()
