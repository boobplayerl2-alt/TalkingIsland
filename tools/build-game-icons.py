"""Пересобирает атлас. После -- параметр --archer обновляет пять ячеек лучника."""
import json
import struct
import subprocess
import sys
import tempfile
import zlib

import bpy
import bmesh
import math
import numpy as np
from pathlib import Path
import re
from mathutils import Euler, Matrix, Vector


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "art" / "icons"
PACK = ROOT / "The Complete KayKit Collection v8"
ADVENTURERS = PACK / "KayKit Adventurers 2.0" / "Assets" / "gltf"
RESOURCES = PACK / "KayKit Resource Bits 1.0" / "Assets" / "gltf"
TOOLS = PACK / "KayKit RPG Tools Bits 1.0" / "Assets" / "gltf"
bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, rgb, glow=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb,1)
    shader.inputs["Roughness"].default_value = .66
    if glow:
        shader.inputs["Emission Color"].default_value = (*rgb,1)
        shader.inputs["Emission Strength"].default_value = glow
    return material


orange = mat("Янтарь", (.98,.28,.036), .18)
red = mat("Алое пламя", (.74,.063,.021), .12)
gold = mat("Золото", (1,.61,.09), .22)
cream = mat("Свет", (1,.91,.35), .45)
ice = mat("Голубой лёд", (.07,.50,.80))
mint = mat("Бирюзовый лёд", (.20,.79,.80))
snow = mat("Блики на льду", (.49,.93,1), .14)
blue = mat("Синий лёд", (.057,.29,.60))
streak = mat("След стрелы", (.96,.63,.24), .18)
arrow_amber = mat("Насыщенная бронза", (.63,.24,.020), .06)
arrow_amethyst = mat("Аметистовые наконечники", (.31,.12,.58), .055)
arrow_jade = mat("Нефритовые наконечники", (.12,.44,.17), .045)
ivory = mat("Слоновая кость", (.89,.80,.62))
steel = mat("Сталь", (.38,.52,.62))
graphite = mat("Тёмная сталь", (.11,.18,.23))
leather = mat("Коричневая кожа", (.35,.18,.095))
stone = mat("Камень", (.22,.23,.27))
green = mat("Листва", (.26,.60,.23))
lime = mat("Светлая листва", (.52,.75,.22))
violet = mat("Аметист", (.52,.22,.77), .10)
lilac = mat("Светлый аметист", (.71,.52,.94), .16)
pink = mat("Киноварь", (.74,.21,.23))
pearl = mat("Эмаль", (.77,.86,.89))
METALS = [steel, mat("Бронза", (.55,.32,.19)), mat("Воронёная сталь", (.27,.41,.58)),
          mat("Серебро", (.64,.72,.76)), mat("Позолота", (.83,.58,.23))]
CLOTHS = [leather, mat("Охотничье сукно", (.29,.39,.23)), mat("Синее сукно", (.24,.35,.55)),
          mat("Багряное сукно", (.52,.19,.23)), mat("Лиловое сукно", (.39,.27,.54))]
GEMS = [mint, lime, ice, pink, lilac]


def imported(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    objects = set(bpy.data.objects) - before
    assert objects, path
    return objects


def move(objects, transform):
    for obj in objects:
        if obj.parent not in objects:
            obj.matrix_world = transform @ obj.matrix_world
    bpy.context.view_layer.update()


def box(objects):
    points = [obj.matrix_world @ Vector(vertex) for obj in objects if obj.type == "MESH" for vertex in obj.bound_box]
    return Vector(tuple(min(p[i] for p in points) for i in range(3))), Vector(tuple(max(p[i] for p in points) for i in range(3)))


def arrange(objects, center, size, rotation=None):
    if rotation is not None:
        move(objects, rotation)
    low, high = box(objects)
    scale = size / max(high.x-low.x,high.y-low.y)
    move(objects, Matrix.Translation(Vector(center)) @ Matrix.Scale(scale,4)
         @ Matrix.Translation(-(low+high)*.5))
    return objects


def rotation(x=0,y=0,z=0):
    return Euler(tuple(map(math.radians,(x,y,z))),"XYZ").to_matrix().to_4x4()


def facet(name, at, size, pigment, detail=1, angle=(0,0,0)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail,radius=1,location=at)
    obj = bpy.context.object
    obj.name = name
    obj.data.transform(rotation(*angle) @ Matrix.Diagonal((*size,1)))
    obj.data.materials.append(pigment)
    return obj


def shard(name, start, end, width, materials, ridge=.36, sides=5):
    a,b = Vector(start),Vector(end)
    forward = (b-a).normalized()
    up = Vector((0,0,1))
    if abs(forward.dot(up)) > .95:
        up = Vector((1,0,0))
    right = forward.cross(up).normalized()
    up = right.cross(forward).normalized()
    vertices = [a]
    vertices.extend(a.lerp(b,ridge) + width*(right*math.cos(t) + up*math.sin(t))
                    for t in (math.tau*i/sides for i in range(sides)))
    vertices.append(b)
    faces = [(0,i+1,(i+1)%sides+1) for i in range(sides)]
    faces += [(sides+1,(i+1)%sides+1,i+1) for i in range(sides)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
    edit.to_mesh(mesh)
    edit.free()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for material in materials:
        mesh.materials.append(material)
    for face in mesh.polygons:
        face.material_index = face.index % len(materials)
    return obj


def fireball():
    return {
        facet("Огненное ядро", (.28,.22,.11), (.44,.41,.30), orange, 2),
        facet("Раскалённая сторона", (.36,.29,.31), (.30,.29,.16), gold, 2),
        facet("Блик", (.46,.36,.427), (.151,.137,.08), cream),
        shard("Главный хвост",(.08,.02,.08),(-.83,-.65,.015),.30,[red,orange,gold],.2),
        shard("Язык пламени",(.18,.27,.11),(-.75,-.10,.052),.18,[red,orange],.25),
        shard("Язык пламени",(.35,.07,.07),(-.24,-.68,.04),.17,[red,orange,gold],.21),
        facet("Искры",(-.73,.19,.05),(.083,.070,.048),gold),
        facet("Искры",(.05,-.62,.06),(.075,.12,.051),orange)
    }


def frost():
    shapes = [
        ((-.52,-.35,.03),(.50,.73,.25),.26,.45),
        ((-.30,-.46,.06),(.77,.37,.31),.22,.47),
        ((-.63,-.28,.05),(-.24,.79,.20),.22,.51),
        ((-.18,-.49,.08),(.81,-.12,.15),.17,.54),
        ((-.66,-.48,.04),(-.41,.18,.51),.21,.50),
        ((-.24,-.60,.02),(.11,-.26,.28),.134,.40),
        ((-.72,.35,.01),(-.60,.64,.20),.078,.43),
    ]
    return {shard("Осколок льда",a,b,w,[ice,mint,snow,blue],l,6) for a,b,w,l in shapes}


def spark():
    return {
        shard("Искра",(0,-.68,.07),(.11,.74,.15),.36,[blue,ice,mint,snow],.5,4),
        shard("Перекрестье",(-.56,.02,.04),(.58,.066,.08),.185,[ice,mint,snow],.50,4),
        shard("Осколок",(.39,.30,.015),(.56,.60,.153),.105,[mint,snow],.57,4),
        shard("Осколок",(-.50,-.37,.029),(-.39,-.07,.146),.10,[ice,snow],.5,4),
        facet("Блик",(.07,.075,.407),(.174,.20,.10),snow),
    }


def fire():
    logs = imported(PACK / "KayKit Mystery Monthly Series 5 (1.1)" / "8 - February 2025 - Caveman"
                    / "assets" / "gltf" / "Campfire_Logs.gltf")
    arrange(logs, (0,-.30,.025), 1.43, rotation(-32,0,-13))
    return logs | {
        shard("Алый язык",(-.19,-.32,.19),(-.46,.49,.30),.29,[red,orange],.35),
        shard("Большое пламя",(-.01,-.36,.21),(.13,.74,.331),.405,[red,orange,gold],.45,7),
        shard("Правое пламя",(.11,-.32,.32),(.46,.395,.40),.26,[red,orange,gold],.42),
        shard("Ядро пламени",(.025,-.36,.49),(.19,.34,.50),.235,[orange,gold,cream],.43,5),
        facet("Уголёк",(.52,.57,.09),(.052,.09,.071),gold)
    }


def slab(name, coords, pigment, z=.03, depth=.13, bevel=.036):
    """Маленькая объёмная пиктограмма с открытой фаской по контуру."""
    n = len(coords)
    points = [(x,y,z+h) for h in (0,depth) for x,y in coords]
    faces = [tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    data = bpy.data.meshes.new(name)
    data.from_pydata(points,[],faces)
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(pigment)
    mod = obj.modifiers.new("Кромка","BEVEL")
    mod.width = bevel
    mod.segments = 1
    return obj


def box_part(name, at, size, pigment, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at)
    obj = bpy.context.object
    obj.name = name
    obj.data.transform(Matrix.Diagonal((*size,1)))
    obj.rotation_euler.z = math.radians(angle)
    obj.data.materials.append(pigment)
    bevel = obj.modifiers.new("Фаска","BEVEL")
    bevel.width = .05
    bevel.segments = 1
    return obj


def bar(name, a, b, width, pigment, z=.1):
    a,b = Vector(a),Vector(b)
    center = (a+b)*.5
    return box_part(name,(*center,z),((b-a).length,width,.12),pigment,
                    math.degrees(math.atan2(b.y-a.y,b.x-a.x)))


def ring_shape(name, center, size, width, pigment, start=0,end=360):
    points = [(center[0]+size*math.cos(math.radians(t)),center[1]+size*math.sin(math.radians(t)))
              for t in np.linspace(start,end, max(3,round((end-start)/23)))]
    return {bar(name,a,b,width,pigment,.12) for a,b in zip(points,points[1:])}


def gem(at, color, size=1):
    return facet("Гранёный камень",at,(size*.21,size*.265,size*.135),color)


def line(points, color, width=.095, z=.32):
    return {bar("Кант",a,b,width,color,z) for a,b in zip(points,points[1:])}


SHIELD = [(-.55,.61),(0,.75),(.55,.61),(.55,.02),(.4,-.39),(0,-.7),(-.4,-.39),(-.55,.02)]
CHEST = [(-.69,.36),(-.47,.66),(-.21,.56),(.21,.56),(.47,.66),(.69,.36),(.48,.13),(.36,.17),(.35,-.61),(-.35,-.61),(-.36,.17),(-.48,.13)]
ARROW = [(-.22,-.50),(.22,-.50),(.22,.05),(.48,.05),(0,.66),(-.48,.05),(-.22,.05)]


def arms(kind, tier, special=""):
    metal, fabric, accent = METALS[tier], CLOTHS[tier], GEMS[tier]
    if kind == "armor":
        if special in ("padded","leather","chain"):
            metal = {"padded": ivory, "leather": leather, "chain": steel}[special]
        if special == "spider_plate":
            metal, accent = graphite, violet
        out = {slab("Нагрудник",CHEST,metal), box_part("Пояс",(0,-.37,.17),(.68,.16,.13),fabric),
               gem((0,.25,.19),accent,.83)}
        for side in (-1,1):
            out |= line([(side*.15,.49),(side*.27,.33),(side*.28,-.35)],ivory,.062,.18)
        if special in ("chain","spider_plate") or tier >= 2:
            for dx in (-.22,0,.22):
                out.add(facet("Заклёпка",(dx,-.02,.198),(.075,.067,.042),metal,1))
        return out | ({box_part("Подкладка",(0,-.51,.045),(.80,.25,.065),fabric)} if tier else set())
    if kind == "helmet":
        points = [(-.57,-.46),(-.57,.14),(-.41,.51),(0,.67),(.41,.51),(.57,.14),(.57,-.46),
                  (.31,-.46),(.31,-.16),(.12,-.16),(.12,-.57),(-.12,-.57),(-.12,-.16),(-.31,-.16),(-.31,-.46)]
        return {slab("Шлем",points,metal),box_part("Гребень",(0,.25,.18),(.16,.71,.12),accent),
                box_part("Козырёк",(0,.02,.20),(.99,.16,.18),ivory)}
    if kind == "shoulders":
        sides = []
        for s in (-1,1):
            sides.append(slab("Наплечник",[(s*x,y) for x,y in [(.09,.40),(.29,.57),(.49,.53),(.72,.19),(.69,-.26),(.44,-.38),(.21,-.19)]],metal))
            sides.append(box_part("Кант",(s*.43,-.14,.18),(.35,.15,.13),accent, s*-30))
        return set(sides)
    if kind in ("boots","legs","gloves"):
        variants = {
            "boots": [(-.20,.46),(.15,.43),(.16,-.05),(.33,-.15),(.38,-.39),(.25,-.51),(-.22,-.51),(-.27,-.23)],
            "legs": [(-.22,.54),(.24,.54),(.26,.08),(.20,-.52),(-.15,-.52),(-.23,-.19)],
            "gloves": [(-.2,.57),(.16,.50),(.14,.02),(.32,.16),(.40,-.01),(.22,-.27),(.17,-.50),(-.16,-.49),(-.27,-.23),(-.26,.19)]
        }
        out = set()
        for s in (-1,1):
            dx = .32*s
            out.add(slab(kind,[(dx+s*x*.78,y+.06*s) for x,y in variants[kind]],fabric if kind=="boots" else metal))
            out.add(box_part("Кант",(dx,.24+.06*s,.18),(.36,.15,.13),accent, s*8))
            out.add(box_part("Подкладка",(dx,-.31+.06*s,.11),(.34,.17,.13),metal,s*8))
        return out
    if kind == "belt":
        return {box_part("Ремень",(0,0,.10),(1.39,.38,.16),fabric,14),
                box_part("Пряжка",(0,0,.24),(.48,.48,.20),metal,14),
                gem((0,0,.43),accent,.88)}
    if kind == "cloak":
        return {slab("Плащ",[(-.30,.64),(.30,.64),(.61,-.58),(.17,-.67),(0,-.59),(-.21,-.67),(-.61,-.56)],fabric),
                slab("Складка",[(-.16,.52),(.08,.57),(.4,-.55),(.12,-.6)],metal,.13,.06),
                gem((0,.44,.28),accent,.66)}
    if kind in ("ring","bracelet","earring","necklace"):
        widths = {"ring":.16,"bracelet":.24,"earring":.10,"necklace":.099}
        radius = {"ring":.41,"bracelet":.53,"earring":.39,"necklace":.52}[kind]
        out = ring_shape("Оправа",(0,.04),radius,widths[kind],metal)
        y = {"ring":.46,"bracelet":.53,"earring":-.40,"necklace":-.51}[kind]
        out.add(gem((0,y,.27),accent,1.10 if kind in ("ring","necklace") else .83))
        if kind == "earring":
            out.add(bar("Крючок",(-.06,.39),(.09,.63),.079,metal))
        return out
    if kind == "quiver":
        return {box_part("Колчан",(-.05,-.03,.12),(.45,1.07,.26),fabric,-20),
                box_part("Ободок",(-.19,.385,.24),(.47,.16,.13),metal,-20),
                *[bar("Стрела",(x,.23),(x-.13,.67),.076,accent,.28) for x in (-.17,-.045,.086)]}
    if kind == "tome":
        return {box_part("Тетрадь",(0,0,.065),(.94,1.18,.19),ivory,14),
                box_part("Обложка",(0,0,.223),(.99,1.23,.12),fabric,14),
                box_part("Корешок",(-.47,-.114,.30),(.15,1.24,.15),metal,14), gem((.04,.055,.38),accent,1.21)}
    if kind == "bracer":
        return {box_part("Наруч",(0,0,.11),(.61,1.09,.24),metal,-22),
                box_part("Ремешок",(.13,.25,.27),(.65,.18,.16),fabric,-22),
                gem((0,-.11,.32),accent,.91)}
    return {slab("Щит",SHIELD,metal), gem((0,.05,.23),accent,1.32)}


def load_asset(path, angle):
    objects = imported(path)
    move(objects,rotation(*angle))
    return objects


def game_model(key):
    if key.startswith("w_bow"):
        angle = (-18,-12,26)
    elif key.startswith("w_shield"):
        angle = (-67,-10,-14)
    else:
        angle = (-72,0,-33)
    return load_asset(ROOT/"models"/(key+".glb"),angle)


def item_icon(key, item):
    if key.startswith("totem_"):
        tier = int(key[-1])-1
        shade = (lime,green,mint,gold,lilac)[tier]
        root = line([(-.46,-.57),(-.21,-.19),(.03,.06),(.24,.41)],leather,.16)
        root |= {shard("Остриё корня",(.14,.28,.14),(.48,.68,.14),.17,[leather,shade],.35)}
        for i in range(tier+1):
            x,y = -.25+.10*i,-.19+.108*i
            sign = (-1)**i
            root |= line([(x,y),(x-sign*.19,y+.13),(x-sign*.24,y+.28)],shade,.069,.17)
        return root
    if key.startswith("off_druid_"):
        tier = int(key[-1])-1
        shade = (lime,green,mint,gold,lilac)[tier]
        return ring_shape("Петля оберега",(0,.3),.24,.08,leather) | {
            shard("Лист оберега",(-.11,-.54,.12),(.18,.39,.12),.34,[green,shade],.41),
            gem((.04,-.15,.42),shade,.68+tier*.12)
        }
    if item.get("model"):
        return game_model(item["model"])
    tier = min(4,max(0,(item["level"]-1)//2))
    kind = item["slot"]
    if kind == "offhand":
        kind = {"berserker":"bracer","archer":"quiver","mage":"tome","paladin":"shield"}[item["cls"]]
    return arms(kind,tier,key)


def bolt(points, material):
    return {slab("Заряд",points,material,.08,.23,.055)}


def arrows(layout, color):
    result = set()
    for angle, x, y, size in layout:
        group = {bar("Древко",(0,-.50),(0,.44),.085,leather,.06),
                 slab("Наконечник",[(-.132,.24),(0,.60),(.132,.24)],color,.09,.13),
                 slab("Оперение",[(-.133,-.46),(0,-.32),(.133,-.46),(.096,-.59),(-.096,-.59)],ivory,.08,.10)}
        move(group,Matrix.Translation(Vector((x,y,0))) @ rotation(0,0,angle) @ Matrix.Scale(size,4))
        result |= group
    return result


def slash(color):
    return {slab("Рассекающая дуга",[(-.68,-.46),(-.45,.16),(.01,.56),(.59,.62),(.72,.36),
                                   (.21,.28),(-.14,-.02),(-.38,-.51)],color)}


def star(color, scale=1):
    pts = [(math.sin(a)*r*scale,math.cos(a)*r*scale)
           for a,r in [(i*math.pi/4,.67 if i%2==0 else .19) for i in range(8)]]
    return {slab("Звезда",pts,color,.14,.12)}


def ore(color):
    return {facet("Кусок породы",(-.28,-.12,.06),(.39,.34,.19),stone,1),
            facet("Кусок породы",(.28,-.19,.08),(.36,.3,.22),graphite,1),
            facet("Кусок породы",(.09,.23,.10),(.45,.37,.27),steel,1),
            gem((.19,.19,.32),color,.74), gem((-.26,-.04,.20),color,.51)}


ARCHER_ICONS = ("volley", "tumble", "arrowrain", "fan", "focus")


def archer_arrow(tail, tip, crystal, width=.145, z=.18):
    a, b = Vector(tail), Vector(tip)
    aim = (b-a).normalized()
    normal = Vector((-aim.y,aim.x))
    heel = b - aim * width * 2.45
    feather_root = a + aim * width * 1.65
    return {
        bar("Древко стрелы", a, heel + aim * .06, width * .50, METALS[3], z),
        slab("Наконечник стрелы", [b, heel+normal*width, heel+aim*.08, heel-normal*width], crystal, z+.04,.115,.023),
        slab("Оперение стрелы", [a+normal*width*.78, feather_root+normal*width*.96, feather_root+aim*.10,
                                 feather_root-normal*width*.96, a-normal*width*.78, a+aim*.08],
             ivory, z+.01,.10,.018),
    }


def sweep(name, center, radius, start, end, width, color, z=.08):
    angles = np.linspace(math.radians(start),math.radians(end),17)
    half_widths = [width * (.14 + .86 * math.sin(math.pi*i/16)**.72) / 2 for i in range(17)]
    def contour(sign):
        return [(center[0]+(radius+sign*w)*math.cos(a),center[1]+(radius+sign*w)*math.sin(a))
                for a,w in zip(angles,half_widths)]
    return slab(name, contour(1)+contour(-1)[::-1], color,z,.115,.025)


def archer_icon(key):
    if key == "volley":
        return {
            sweep("Расколотый щит", (.02,.01), .45, 28, 186, .19, steel),
            sweep("Расколотый щит", (.02,.01), .45, 206, 347, .19, ice),
            bar("След выстрела", (-.66,-.47), (.04,-.03), .054, orange, .10),
            facet("Обломок щита",(.55,-.15,.12),(.087,.073,.047), mint,angle=(0,0,17)),
            facet("Обломок щита",(-.11,.48,.12),(.061,.087,.047), steel,angle=(0,0,-10)),
        } | archer_arrow((-.70,-.34),(.68,.41),arrow_amber,.185,.27)
    if key == "tumble":
        boot = {
            slab("Кожаный сапог",[(-.36,-.37),(.50,-.37),(.52,-.20),(.44,-.11),(.14,-.07),(.09,.40),
                 (-.11,.49),(-.39,.42),(-.37,.05),(-.46,-.15),(-.46,-.30)],leather,.21,.23,.055),
            slab("Подошва",[(-.46,-.32),(.50,-.31),(.49,-.41),(-.45,-.42)],ivory,.23,.12,.028),
            slab("Манжета",[(-.41,.30),(.10,.29),(.10,.45),(-.40,.48)],snow,.25,.23,.035),
        }
        move(boot,rotation(0,0,25))
        return boot | {sweep("Дуга переката", (0,0), .63, 26, 329, .26, ice),
                       sweep("След переката", (0,0), .71, 134, 290, .075, snow,.13)}
    if key == "arrowrain":
        out = {sweep("Круг попадания", (0,-.38), .43, 186, 356, .14, violet),
               sweep("Круг попадания", (0,-.38), .35, 18, 163, .13, lilac)}
        for x, height, size in [(-.39,.49,.103),(0,.66,.143),(.39,.54,.103)]:
            out |= archer_arrow((x+.10,height),(x-.08,-.32 if x == 0 else -.20),arrow_amethyst,size,.24)
        return out
    if key == "fan":
        out = {sweep("Зона веера", (0,-.49), .30, 26, 154, .10, green)}
        for i in range(-2,3):
            out |= archer_arrow((i*.065,-.49+abs(i)*.055),
                                (i*.325,.59-abs(i)**1.4*.18),arrow_jade,.10 if i else .14,.20-abs(i)*.035)
        return out
    # Голова ястреба в профиль, акцент на глазе и клюве.
    return {
        slab("Силуэт ястреба",[(-.67,.43),(-.21,.56),(.19,.51),(.50,.32),(.57,.03),(.41,-.09),(.30,-.30),
              (-.27,-.55),(-.12,-.29),(-.61,-.37),(-.42,-.08),(-.65,.04),(-.49,.20)],METALS[1],.10,.19,.044),
        slab("Светлое перо",[(-.64,.42),(-.20,.55),(.19,.49),(.47,.32),(.33,.13),(.00,.08),(-.52,.17),(-.34,.27)],ivory,.23,.18,.04),
        slab("Метка под глазом",[(-.31,-.15),(.28,.11),(.41,.10),(.26,-.13),(-.20,-.37)],cream,.27,.11,.027),
        slab("Клюв",[(.41,.23),(.69,.09),(.71,-.11),(.55,-.23),(.55,-.08),(.30,.02)],gold,.29,.12,.033),
        facet("Янтарный глаз",(.13,.21,.43),(.16,.135,.077),orange,2),
        facet("Зрачок",(.18,.219,.495),(.058,.077,.025),graphite,2),
    }


def icon_skill(key):
    if key in ARCHER_ICONS:
        return archer_icon(key)
    if key == "thornbolt":
        return arrows([(-65,-.22,.04,.94),(-38,.07,.08,1.19),(-14,.32,.08,.86)],lime)
    if key == "rootgrasp":
        return line([(-.65,-.35),(-.39,-.07),(-.12,-.17),(.11,.18),(.51,.42)],leather,.17) | line(
            [(-.12,-.17),(-.11,.16),(-.36,.41)],green,.15) | line([(.11,.18),(.24,-.05),(.58,-.12)],mint,.12)
    if key == "wildleap":
        return {facet("Подушечка лапы",(0,-.22,.12),(.37,.30,.15),gold,2),
                *[facet("След когтя",(x,y,.11),(.14,.22,.11),lime,1) for x,y in [(-.41,.10),(-.16,.33),(.16,.33),(.41,.1)]]}
    if key == "thornstorm":
        return ring_shape("Круг шипов",(0,0),.48,.14,green) | {
            shard("Шип",(math.cos(a)*.38,math.sin(a)*.38,.13),(math.cos(a)*.67,math.sin(a)*.67,.2),.12,[green,lime],.35)
            for a in [i*math.tau/8 for i in range(8)]
        }
    if key == "grovepower":
        return {shard("Живой лист",(-.38,-.46,.11),(.42,.54,.11),.41,[green,lime,mint],.47),gem((.07,.06,.47),gold,.82)} | ring_shape("Сияние рощи",(0,0),.65,.075,mint)
    if key == "cleave": return slash(orange) | {bar("Секира",(-.42,-.50),(.39,.37),.125,leather), slab("Лезвие",[(.16,.24),(.24,.62),(.64,.53),(.66,.09)],steel,.22)}
    if key in ("charge","dash","onslaught","blink"):
        colors = {"charge":(orange,gold),"dash":(mint,ivory),"onslaught":(gold,cream),"blink":(violet,lilac)}
        shade, glow = colors[key]
        if key == "blink":
            return ring_shape("Портал",(0,0),.55,.12,shade,36,330) | star(glow,.66)
        out = {slab("Рывок",ARROW,shade),bar("След",(-.34,-.48),(-.34,-.11),.092,glow),bar("След",(.34,-.47),(.34,-.11),.092,glow)}
        if key == "onslaught":
            out |= {slab("Щит",[(x*.57,y*.57+.11) for x,y in SHIELD],glow,.17)}
        move(out,rotation(0,0,-39))
        return out
    if key == "whirlwind":
        return ring_shape("Вихрь",(0,0),.60,.16,orange,3,155) | ring_shape("Вихрь",(0,0),.60,.16,gold,182,339) | {bar("Лезвие",(-.43,-.37),(.42,.39),.175,steel)}
    if key == "earthshatter":
        return ore(orange) | bolt([(-.09,-.65),(.11,-.18),(-.19,.00),(.12,.58),(.04,.11),(.34,-.09),(.06,-.66)],gold)
    if key == "rage":
        return fireball() | {slab("Ядро ярости",[(-.29,.40),(.29,.40),(.44,-.06),(.23,-.51),(-.24,-.51),(-.43,-.04)],red,.45),gem((.02,.07,.63),cream,1)}
    if key == "fireball": return fireball()
    if key == "frostwave": return frost()
    if key == "meteor":
        return {facet("Метеор",(.26,-.27,.20),(.43,.36,.25),stone,2),gem((.28,-.20,.39),gold,1.31),
                shard("Хвост метеора",(.11,-.14,.10),(-.54,.70,.08),.30,[orange,red,gold],.35),
                facet("Обломок",(.65,-.40,.11),(.13,.09,.08),red),facet("Обломок",(-.63,-.44,.05),(.12,.1,.07),orange)}
    if key == "arcane":
        out = ring_shape("Чары",(0,0),.61,.14,violet,20,333)
        out |= {gem((0,0,.25),lilac,2),gem((.49,.28,.11),violet,.7),gem((-.43,-.30,.11),violet,.64)}
        return out
    if key in ("shieldbash","toughness","safe"):
        color = {"shieldbash":gold,"toughness":green,"safe":mint}[key]
        out = {slab("Щит",SHIELD,color), slab("Свет щита",[(x*.77,y*.76) for x,y in SHIELD],ivory,.14,.08)}
        return out | ({bar("Удар",(-.68,-.08),(.69,.18),.13,gold,.34)} if key == "shieldbash" else star(color,.62))
    if key in ("consecrate","blessing"):
        return ring_shape("Ореол",(0,0),.59,.111,gold,0,360) | star(cream, .92 if key=="consecrate" else 1.08) | ({gem((0,.01,.32),mint,.6)} if key=="blessing" else set())
    if key == "lighthammer":
        return {bar("Рукоять",(-.50,-.54),(.29,.31),.14,leather,.12),box_part("Молот",(.29,.29,.21),(.68,.40,.26),gold,-41),gem((.30,.31,.40),cream,.96)}
    if key == "bloodlust":
        return {slab("Капля",[(-.38,-.12),(0,.69),(.38,-.12),(.3,-.49),(0,-.67),(-.3,-.49)],pink)} | slash(red)
    if key == "mastery":
        return game_model("w_axe3") | {gem((-.42,.48,.15),gold,.82)}
    raise KeyError(key)


def coin_stack():
    out = set()
    for i,(x,y) in enumerate([(-.27,-.18),(.25,-.08),(-.08,.32)]):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=.32,depth=.11,location=(x,y,.10+i*.075))
        coin = bpy.context.object
        coin.name = "Монета"
        coin.data.materials.append(gold)
        out.add(coin)
        out |= {bar("Чеканка",(x-.08,y),(x+.08,y),.07,cream,.17+i*.075)}
    return out


def material_icon(key):
    if key == "wood": return load_asset(RESOURCES/"Wood_Log_Stack.gltf",(-30,4,-21))
    if key == "ore": return ore(gold)
    if key == "shard": return {shard("Железо",(-.56,-.56,.04),(.22,.62,.18),.25,[graphite,steel,pearl],.46),
                               shard("Железо",(.04,-.54,.02),(.51,.28,.14),.205,[steel,pearl,graphite],.45)}
    if key == "spark": return spark()
    if key == "fish":
        return {slab("Рыба",[(-.68,.37),(-.39,.26),(-.21,.36),(.26,.39),(.62,.10),(.62,-.13),
                             (.24,-.36),(-.21,-.33),(-.39,-.21),(-.68,-.3),(-.62,.01)],ice),
                slab("Плавник",[(-.23,-.20),(.08,.02),(.20,-.27),(.02,-.43)],mint,.16),
                gem((.40,.13,.23),graphite,.35)}
    if key == "herb":
        parts = line([(-.33,-.60),(-.11,-.15),(.20,.62)],leather,.088,.08)
        for i,(x,y) in enumerate([(-.48,.06),(.19,.02),(-.25,.36),(.33,.31),(.26,.55)]):
            parts.add(shard("Лист",(x*.5,y-.23,.063),(x,y+.22,.15),.166,[green,lime,green],.45,4))
        return parts
    if key == "pelt":
        pelt = [(-.33,.68),(.34,.62),(.22,.40),(.67,.47),(.56,.08),(.30,.01),(.40,-.44),
                (.69,-.61),(.27,-.71),(.01,-.53),(-.33,-.69),(-.69,-.59),(-.39,-.41),(-.31,-.02),(-.60,.07),(-.68,.44),(-.24,.40)]
        return {slab("Шкура",pelt,leather), slab("Подбивка",[(x*.70,y*.68) for x,y in pelt],ivory,.13,.07)}
    if key == "tusk":
        return {slab("Клык",[(-.45,.57),(-.05,.60),(.22,.37),(.29,.11),(.22,-.28),(-.20,-.62),(-.12,-.22),(-.19,.06),(-.43,.28)],ivory),
                bar("Основание",(-.37,.46),(-.05,.52),.18,streak,.21)}
    if key == "amulet": return ring_shape("Кольцо амулета",(0,.38),.21,.098,gold) | {gem((.03,-.20,.17),lime,2.1)}
    if key == "silk":
        out = {facet("Кокон",(0,0,.11),(.46,.69,.24),pearl,2)}
        for y in (-.38,-.16,.06,.29):
            out.add(bar("Волокно",(-.32,y),(.32,y+.10),.093,ivory,.297))
        return out
    if key == "coinpurse": return bag(leather) | {gem((.38,-.38,.26),gold,1),gem((.58,-.19,.18),gold,.73)}
    if key == "coins": return coin_stack()
    raise KeyError(key)


def bag(color):
    return {slab("Торба",[(-.33,.60),(.31,.60),(.24,.31),(.40,.16),(.60,-.41),(.42,-.57),(-.43,-.57),(-.58,-.40),(-.37,.17),(-.20,.31)],color),
            bar("Обвязка",(-.31,.275),(.33,.275),.15,gold,.19)}


def book():
    return {box_part("Летопись",(0,0,.10),(1.05,1.3,.19),leather,11),
            box_part("Листы",(.039,.035,.23),(.86,1.15,.16),ivory,11),
            box_part("Тесьма",(.22,-.30,.35),(.13,.60,.09),pink,11)}


def building(gate=False):
    if gate:
        body = [(-.68,-.56),(-.68,.53),(-.44,.53),(-.44,.34),(-.24,.34),(-.24,.53),(.02,.53),(.02,.35),(.24,.35),(.24,.53),(.68,.53),(.68,-.56),(.22,-.56),(.22,-.1),(0,.08),(-.22,-.1),(-.22,-.56)]
        return {slab("Ворота",body,steel),box_part("Карниз",(0,.26,.193),(1.21,.11,.10),ivory)}
    return {box_part("Дом",(0,-.17,.09),(1.02,.68,.155),ivory),
            slab("Крыша",[(-.68,.13),(0,.68),(.68,.13),(.44,.07),(-.44,.07)],pink,.18),
            box_part("Дверь",(0,-.32,.19),(.23,.36,.15),leather)}


def nav(key):
    if key in ("bag","inventory"): return bag(leather)
    if key in ("journal","board"): return book()
    if key in ("map","cartographer"): return load_asset(TOOLS/"map.gltf",(0,-16,11))
    if key in ("fire","rest"): return fire()
    if key in ("camp","home","city","gate"): return building(key in ("city","gate"))
    if key in ("menu","all"):
        return {box_part("Полоса",(0,y,.10),(1.19,.15,.13),c) for y,c in [(-.39,steel),(0,ivory),(.39,ivory)]}
    if key in ("close","reset"):
        return {bar("Крест",(-.5,-.5),(.5,.5),.17,ivory),bar("Крест",(.5,-.5),(-.5,.5),.17,ivory)}
    if key in ("teleport","skills","vulnerable","stun"):
        color = {"teleport":violet,"skills":gold,"vulnerable":pink,"stun":gold}[key]
        return star(color) | ({gem((0,0,.34),cream,.65)} if key!="vulnerable" else set())
    if key in ("locked","lock"):
        return ring_shape("Дужка",(0,.28),.30,.13,steel,0,180) | {box_part("Замок",(0,-.145,.128),(.88,.63,.24),gold),
                                                                 gem((0,-.11,.28),graphite,.64)}
    if key == "gear": return arms("armor",2)
    if key == "materials": return ore(ice)
    if key == "use": return load_asset(ADVENTURERS/"potion_large_blue.gltf",(-62,-11,-17))
    if key == "help":
        return {box_part("Клавиатура",(0,0,.10),(1.34,.83,.16),graphite),
                *[box_part("Клавиша",(x,y,.235),(.163,.132,.075),ivory)
                  for y in (-.21,.015,.24) for x in (-.43,-.215,0,.215,.43)]}
    if key == "quality":
        return ring_shape("Шестерёнка",(0,0),.46,.17,steel) | {
            box_part("Зуб",(.48*math.cos(i*math.tau/8),.48*math.sin(i*math.tau/8),.12),
                     (.24,.22,.11),ivory,i*45) for i in range(8)
        }
    if key in ("ready","bossquest","quest"):
        color = {"ready":green,"bossquest":red,"quest":gold}[key]
        out = {slab("Метка",[(0,-.72),(.58,0),(0,.72),(-.58,0)],color)}
        if key == "ready": return out | line([(-.23,0),(-.06,-.17),(.25,.25)],ivory,.13)
        return out | {bar("Знак",(0,.02),(0,.32),.127,ivory,.24),gem((0,-.24,.23),ivory,.47)}
    if key == "target":
        return ring_shape("Цель",(0,0),.57,.14,red) | {gem((0,0,.26),pearl,.81)}
    if key in ("hero","pointer"):
        return {slab("Стрелка",[(0,.73),(.49,-.55),(0,-.30),(-.49,-.55)],ivory)}
    if key == "talk":
        return {slab("Реплика",[(-.63,-.25),(-.63,.32),(-.43,.53),(.44,.53),(.63,.34),(.63,-.25),(.44,-.42),(.08,-.42),(-.24,-.65),(-.23,-.42),(-.48,-.42)],mint),
                *[gem((x,.06,.21),ivory,.44) for x in (-.29,0,.29)]}
    if key in ("smith","attack"):
        return game_model("w_hammer") if key=="smith" else game_model("w_sword")
    if key == "poison":
        return {slab("Капля",[(0,.65),(.49,-.13),(.41,-.49),(0,-.63),(-.45,-.49),(-.52,-.13)],green),
                gem((-.16,-.16,.22),lime,.79),gem((.16,-.34,.2),lime,.49)}
    if key == "lake": return line([(-.65,.20),(-.35,.32),(-.08,.19),(.23,.32),(.57,.19)],ice,.17) | line([(-.60,-.19),(-.35,-.07),(-.08,-.20),(.23,-.07),(.6,-.21)],mint,.17)
    if key == "brand":
        return {slab("Море",[(-.77,0),(-.58,.50),(-.19,.72),(.37,.69),(.72,.38),(.77,-.32),(.42,-.61),(-.39,-.65),(-.72,-.34)],ice),
                slab("Остров",[(-.56,-.04),(-.33,.33),(.18,.50),(.51,.21),(.49,-.26),(.08,-.43),(-.31,-.36)],lime,.14)} | {
                facet("Гора",(.11,.07,.29),(.34,.31,.22),steel,1)}
    raise KeyError(key)


def spider():
    out = {facet("Панцирь",(0,.12,.17),(.57,.46,.25),violet,2),facet("Голова",(0,-.26,.19),(.37,.29,.26),graphite,2)}
    for s in (-1,1):
        for x,y,w in [(.15,-.34,.65),(.30,-.24,.51),(.24,-.10,.50)]:
            out.add(gem((s*x,y,.394),pink,w))
        out.add(shard("Клык",(s*.23,-.40,.19),(s*.14,-.69,.13),.12,[ivory,steel],.37))
    return out


def portrait(key):
    all_objects = imported(ROOT/"models"/(key+".glb"))
    face = {o for o in all_objects if o.type=="MESH" and re.search(r"head|helm|hat|beard|hood|hair",o.name,re.I)}
    if not face:
        face = {max((o for o in all_objects if o.type=="MESH"), key=lambda o: o.location.z)}
    bpy.context.view_layer.update()
    for obj in face:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world
        for mod in list(obj.modifiers):
            if mod.type=="ARMATURE": obj.modifiers.remove(mod)
    for obj in all_objects-face:
        bpy.data.objects.remove(obj,do_unlink=True)
    move(face,rotation(-69,-8,3))
    return face


def read_game():
    code = """import { ITEMS, SKILLS, MATS } from './js/data.js';
console.log(JSON.stringify({ items: ITEMS, skills: Object.keys(SKILLS), materials: Object.keys(MATS) }));"""
    return json.loads(subprocess.check_output(["node","--input-type=module","-e",code],cwd=ROOT))


def palette():
    data = read_game()
    icons = {key: (lambda key=key,item=item: item_icon(key,item)) for key,item in data["items"].items()}
    icons.update({key: (lambda key=key: icon_skill(key)) for key in [*data["skills"],"dash","safe"]})
    icons.update({key: (lambda key=key: material_icon(key)) for key in [*data["materials"],"coins"]})
    for key, color in [("hp","red"),("mp","blue")]:
        icons[key] = lambda color=color: load_asset(ADVENTURERS/f"potion_large_{color}.gltf",(-62,-11,-17))
    for key in ("bag","journal","board","map","cartographer","fire","rest","camp","home","city","gate","menu","all",
                "close","reset","teleport","skills","vulnerable","stun","locked","gear","materials","use","help","quality",
                "ready","bossquest","quest","target","hero","pointer","talk","smith","attack","poison","lake","brand"):
        icons[key] = lambda key=key: nav(key)
    for key in ("helmet","shoulders","armor","gloves","belt","legs","boots","cloak","necklace","earring","ring","bracelet"):
        icons["slot-"+key] = lambda key=key: arms(key,2)
    icons["slot-weapon"] = lambda: game_model("w_axe")
    icons["slot-offhand"] = lambda: game_model("w_shield")
    for key, model in {
        "portrait-berserker":"k_Barbarian","portrait-archer":"k_Ranger","portrait-mage":"k_Mage","portrait-paladin":"k_Knight","portrait-druid":"k_Druid",
        "boss-gremlin_king":"k_OrcBrute","boss-gnome_lord":"k_Hoarder","boss-ringmaster":"k_Clown","boss-bonelord":"k_Necromancer"
    }.items():
        icons[key] = lambda model=model: portrait(model)
    icons["boss-spider_queen"] = spider
    for key, model in [("berserker","w_axe"),("archer","w_bow2"),("mage","w_staff3"),("paladin","w_shield2")]:
        icons["class-"+key] = lambda model=model: game_model(model)
    icons["class-druid"] = lambda: icon_skill("grovepower")
    return icons


TILE = 128
COLUMNS = 16
BATCH_X, BATCH_Y, BATCH_TILE = 6, 5, 144


def make_scene():
    # Свет одинаковый для всех ячеек. Лишнее пространство вокруг камеры не участвует в атласе.
    for location, power, size, color in [
        ((-5,6,12),3500,10,(1,.91,.80)), ((5,-5,11),2700,10,(.77,.89,1)), ((0,6,8),1360,8,(.83,.91,1))
    ]:
        bpy.ops.object.light_add(type="AREA",location=location)
        obj = bpy.context.object
        obj.data.energy = power
        obj.data.shape = "DISK"
        obj.data.size = size
        obj.data.color = color
        obj.rotation_euler = (-obj.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(0,0,23))
    camera = bpy.context.object
    camera.rotation_euler = (0,0,0)
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = BATCH_X*2
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = BATCH_X*BATCH_TILE
    scene.render.resolution_y = BATCH_Y*BATCH_TILE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    return scene


def center_art(tile, size=TILE, content=106):
    # Геометрические границы используют и выступы вне силуэта. Центр берём по видимым пикселям.
    y,x = np.nonzero(tile[:,:,3] > 4)
    if not x.size:
        raise ValueError("Пустая ячейка атласа")
    cropped = tile[y.min():y.max()+1,x.min():x.max()+1]
    h,w = cropped.shape[:2]
    scale = content / max(w,h)
    width,height = max(1,round(w*scale)),max(1,round(h*scale))
    xx = np.linspace(0,w-1,width)
    yy = np.linspace(0,h-1,height)
    X,Y = np.meshgrid(xx,yy)
    x0,y0 = X.astype(int),Y.astype(int)
    x1,y1 = np.minimum(x0+1,w-1),np.minimum(y0+1,h-1)
    dx,dy = (X-x0)[...,None],(Y-y0)[...,None]
    pixels = cropped.astype(np.float32)
    pixels[:,:,:3] *= pixels[:,:,3:4]/255
    scaled = (pixels[y0,x0]*(1-dx)+pixels[y0,x1]*dx)*(1-dy) + (pixels[y1,x0]*(1-dx)+pixels[y1,x1]*dx)*dy
    scaled[:,:,:3] *= 255/np.maximum(scaled[:,:,3:4],1e-6)
    left,top = (size-width)//2,(size-height)//2
    canvas = np.zeros((size,size,4),dtype=np.uint8)
    canvas[top:top+height,left:left+width] = np.clip(np.round(scaled),0,255).astype(np.uint8)
    return canvas


def save_png(path, pixels):
    def chunk(tag,data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data))

    h,w = pixels.shape[:2]
    # PNG Sub хорошо сжимает большие блоки одинакового цвета и гладкие градиенты.
    rows = pixels.reshape(h,w*4).copy()
    rows[:,4:] -= rows[:,:-4]
    scanlines = b"".join(b"\x01"+row.tobytes() for row in rows)
    header = struct.pack(">IIBBBBB",w,h,8,6,0,0,0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",header)+chunk(b"sRGB",b"\x00")
                     +chunk(b"IDAT",zlib.compress(scanlines,9))+chunk(b"IEND",b""))


def image_pixels(path):
    source = bpy.data.images.load(str(path),check_existing=False)
    width,height = source.size
    buffer = np.empty(len(source.pixels),dtype=np.float32)
    source.pixels.foreach_get(buffer)
    bpy.data.images.remove(source)
    return np.rint(buffer.reshape(height,width,4)[::-1]*255).clip(0,255).astype(np.uint8)


def build(archer_only=False):
    OUT.mkdir(parents=True,exist_ok=True)
    scene = make_scene()
    studio = set(bpy.data.objects)
    if archer_only:
        info = subprocess.check_output(["node","--input-type=module","-e",
            "import {KEYS,TILE,COLUMNS,ROWS} from './js/icon-index.js';"
            "console.log(JSON.stringify({KEYS,TILE,COLUMNS,ROWS}));"],cwd=ROOT)
        index = json.loads(info)
        keys, rows = index["KEYS"], index["ROWS"]
        atlas = image_pixels(OUT/"kaykit.png")
        if (index["COLUMNS"],index["TILE"]) != (COLUMNS,TILE) or atlas.shape != (rows*TILE,COLUMNS*TILE,4):
            raise ValueError("Размеры индекса и существующего атласа расходятся.")
        icons = [(key,lambda key=key: archer_icon(key)) for key in ARCHER_ICONS]
        for key in ARCHER_ICONS:
            if key not in keys:
                raise ValueError(f"{key}: нет ячейки в существующем атласе.")
    else:
        icons = list(palette().items())
        keys = [key for key,_ in icons]
        rows = math.ceil(len(keys)/COLUMNS)
        atlas = np.zeros((rows*TILE,COLUMNS*TILE,4),dtype=np.uint8)
    positions = {key:i for i,key in enumerate(keys)}
    extra = {"brand":("favicon.png",128),"pointer":("cursor.png",32),
             "attack":("cursor-attack.png",32),"talk":("cursor-talk.png",32)}

    with tempfile.TemporaryDirectory() as work:
        for offset in range(0,len(icons),BATCH_X*BATCH_Y):
            group = icons[offset:offset+BATCH_X*BATCH_Y]
            for i,(key,draw) in enumerate(group):
                icon = draw()
                if key in ARCHER_ICONS:
                    bpy.context.view_layer.update()
                arrange(icon,((i%BATCH_X-(BATCH_X-1)/2)*2,((BATCH_Y-1)/2-i//BATCH_X)*2,0),1.71)
            path = Path(work)/"batch.png"
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            rendered = image_pixels(path)
            for i,(key,_) in enumerate(group):
                y,x = divmod(i,BATCH_X)
                tile = rendered[y*BATCH_TILE:(y+1)*BATCH_TILE,x*BATCH_TILE:(x+1)*BATCH_TILE]
                dest_y,dest_x = divmod(positions[key],COLUMNS)
                try:
                    icon = center_art(tile)
                except ValueError as error:
                    raise ValueError(f"{key}: {error}") from error
                atlas[dest_y*TILE:(dest_y+1)*TILE,dest_x*TILE:(dest_x+1)*TILE] = icon
                if key in extra:
                    filename,size = extra[key]
                    save_png(OUT/filename,center_art(tile,size,round(size*.81)))
            for obj in set(bpy.data.objects)-studio:
                bpy.data.objects.remove(obj,do_unlink=True)
            print(f"Готово иконок: {offset+len(group)} / {len(icons)}",flush=True)
    save_png(OUT/"kaykit.png",atlas)
    if archer_only:
        return
    (ROOT/"js"/"icon-index.js").write_text(
        "// Создано tools/build-game-icons.py\n"
        f"export const TILE = {TILE};\nexport const COLUMNS = {COLUMNS};\nexport const ROWS = {rows};\n"
        + "export const KEYS = [\n" + "\n".join("  " + ", ".join(json.dumps(key) for key in keys[i:i+10]) + ","
                                                 for i in range(0,len(keys),10)) + "\n];\n",
        encoding="utf-8")


if __name__ == "__main__":
    options = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    build(archer_only="--archer" in options)
