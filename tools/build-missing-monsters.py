"""Blender: первый комплект GLB для 12 противников с процедурной внешностью."""
from math import cos, sin, tau, radians
from pathlib import Path
from runpy import run_path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "models" / "catalog"
SHOTS = ROOT / "shots" / "monster-models"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
lib = run_path(str(ROOT / "tools" / "build-starter-beasts.py"))
Beast = lib["Beast"]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30
bpy.context.scene.frame_start = 0


def atlas(key, **colors):
    return lib["create_atlas"](lib["PALETTE"] | colors, f"{key}.png")


def save(beast, key, *, ranged=False, flying=False):
    rig, skin = beast.frame()
    layers = lib["clips"](beast, rig, pig=True)
    if ranged:
        layers[2].name = "Cast"
    if flying:
        layers[1].name = "Fly"
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    skin.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"monster_{key}.glb"), use_selection=True,
        export_format="GLB", export_animation_mode="NLA_TRACKS", export_force_sampling=True,
    )
    for layer in layers:
        layer.mute = layer.name != "Idle"
    return rig


def ram(b):
    b.bone("Body", (0,0,0))
    b.bone("Head", (0,-.55,.99), "Body")
    b.bone("Jaw", (0,-.79,.88), "Head")
    b.bone("Tail", (0,.66,.9), "Body")
    b.loft("Шерсть", [(-.59,.88,.34,.33),(-.28,.97,.45,.42),(.22,.96,.46,.39),(.65,.88,.30,.29)], "ivory")
    b.loft("Морда", [(-1.04,.89,.16,.126),(-.83,1.0,.235,.20),(-.56,1.04,.254,.235)], "hide", "Head")
    b.gem("Нос", (0,-1.102,.915), (.117,.048,.077), "iris", "Head")
    b.gem("Челюсть", (0,-.92,.814), (.142,.127,.060), "hide", "Jaw")
    b.gem("Хвост", (0,.727,.866), (.114,.172,.143), "ivory", "Tail")
    for i, side in enumerate((-1,1)):
        b.gem("Ухо", (side*.264,-.61,1.075), (.149,.075,.075), "hide", "Head")
        b.gem("Глаз", (side*.204,-.915,1.033), (.037,.044,.040), "iris", "Head")
        b.tube("Скрученный рог", [((side*x,y,z),r) for x,y,z,r in
            [(.19,-.61,1.171,.12),(.32,-.57,1.31,.125),(.42,-.45,1.215,.105),
             (.48,-.48,1.055,.084),(.48,-.625,1.004,.067),(.475,-.74,1.095,.035)]], "trim", "Head")
        b.leg(i,1,(.25,-.40,.83),(.278,-.44,.44),(.29,-.47,.112),.119,"hide","iris")
        b.leg(i,0,(.26,.46,.82),(.31,.44,.44),(.32,.54,.112),.116,"hide","iris")


def spider(b, queen=False, spitter=False):
    b.bone("Body", (0,0,0))
    b.bone("Head", (0,-.53,.61), "Body")
    b.bone("Jaw", (0,-.74,.50), "Head")
    b.bone("Tail", (0,.22,.71), "Body")
    b.gem("Брюшко", (0,.42,.71), (.50,.64,.47 if queen else .39), "hide", "Tail", 3)
    b.gem("Панцирь", (0,.39,.997), (.37,.42,.115), "stripe", "Tail")
    b.gem("Головогрудь", (0,-.33,.589), (.345,.361,.275), "bristle", "Head")
    for i, side in enumerate((-1,1)):
        for n in range(4):
            y = -.47 + n * .235
            reach = (1.03,1.23,1.24,1.02)[n]
            b.leg(i,n,(.26,y,.59),(.68,y+(-.19+n*.12),.86),
                  (reach,y+(-.43+n*.275),.11),.111 if queen else .085,"hide","iris")
        for x,z,w in ((.09,.697,.065),(.20,.676,.048),(.264,.620,.037)):
            b.gem("Глаз", (side*x,-.637+(x-.09)*.30,z), (w,.046,w), "amber", "Head")
        b.tube("Хелицера", [((side*.14,-.61,.51),.072),((side*.19,-.755,.48),.061),
               ((side*.13,-.86,.42),.016)], "stripe" if spitter else "ivory", "Jaw")
        if queen:
            for y in (.22,.48,.73):
                b.gem("Боковая пластина", (side*.36,y,.89), (.137,.122,.082), "stripe", "Tail")


def wisp(b, element):
    for name, at, parent in [("Body",(0,0,0),None),("Head",(0,0,.93),"Body"),("Jaw",(0,-.13,.77),"Head"),("Tail",(0,0,.57),"Body")]:
        b.bone(name,at,parent)
    b.gem("Оболочка", (0,0,.89), (.365,.283,.38), "hide", "Head", 3)
    b.gem("Светлое ядро", (0,-.165,.89), (.268,.19,.276), "stripe", "Head", 3)
    for side in (-1,1):
        b.gem("Глаз", (side*.105,-.335,.92), (.041,.029,.063), "iris", "Head")
        b.gem("Блик", (side*.106-.012,-.359,.942), (.012,.009,.014), "ivory", "Head")
    b.gem("Сердце", (0,-.315,.787), (.072,.041,.045), "amber", "Jaw")
    profiles = {
        "sea": [((0,.03,.69),.23),((.036,.075,.49),.17),((.158,.085,.38),.104),((.24,.099,.46),.018)],
        "mine": [((0,0,.70),.224),((.01,.07,.53),.172),((0,.15,.37),.10),((-.10,.212,.26),.018)],
        "ice": [((0,0,.70),.235),((0,.04,.48),.15),((.02,.04,.26),.019)],
        "forge": [((0,.01,.71),.243),((.03,.04,.51),.17),((-.05,.10,.39),.104),((.06,.166,.23),.019)],
    }
    b.tube("След стихии", profiles[element], "hide", "Tail")
    for side in (-1,1):
        if element == "mine":
            b.gem("Рудный нарост", (side*.323,.05,1.058), (.137,.12,.166), "amber", "Head")
            continue
        tips = {"sea": (side*.481,.12,.997), "ice": (side*.498,.035,1.255), "forge": (side*.427,.16,1.388)}
        points = [((side*.235,.07,.89),.132),((side*.365,.08,1.048),.108),(tips[element],.014)]
        b.tube("Выступ стихии", points, "stripe" if element == "ice" else "hide", "Head")
    crest = {"sea":(-.15,.095,1.34), "mine":(-.04,.10,1.33), "ice":(.06,.03,1.52), "forge":(-.13,.14,1.56)}[element]
    b.tube("Гребень", [((0,0,1.16),.14),((-.018,.04,1.30),.112),(crest,.022)], "amber", "Head")


def studio(rows):
    scene = bpy.context.scene
    material = bpy.data.materials.new("Пьедестал")
    material.use_nodes = True
    material.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.085,.103,.155,1)
    font_path = Path("C:/Windows/Fonts/arialbd.ttf")
    font = bpy.data.fonts.load(str(font_path)) if font_path.exists() else None
    for row, creatures in enumerate(rows):
        for col, (title, rig) in enumerate(creatures):
            x, y = (col - 1.5) * 3.2, (1-row) * 3.34
            rig.location = (x,y,.11)
            rig.rotation_euler.z = radians(-29)
            bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=1.34, depth=.12, location=(x,y,.03))
            pedestal = bpy.context.object
            pedestal.data.materials.append(material)
            bevel = pedestal.modifiers.new("Кромка","BEVEL")
            bevel.width, bevel.segments = .034, 2
            bpy.ops.object.text_add(location=(x,y-1.42,.09), rotation=(radians(22),0,0))
            label = bpy.context.object.data
            label.body, label.align_x, label.size = title, "CENTER", .244
            if font:
                label.font = font
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.10))
    floor = bpy.data.materials.new("Фон")
    floor.use_nodes = True
    floor.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.028,.035,.057,1)
    bpy.context.object.data.materials.append(floor)
    for at,power,size,tint in [((-6,-6,9),2200,7,(1,.89,.78)),((6,-1,8),1600,8,(.73,.86,1)),
                               ((0,6,9),2300,7,(.73,.86,1))]:
        bpy.ops.object.light_add(type="AREA", location=at)
        obj=bpy.context.object
        obj.data.energy,obj.data.size,obj.data.color=power,size,tint
        obj.rotation_euler=(-obj.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(0,-12.1,15.1))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(Vector((0,0,.23))-scene.camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera.data.type,scene.camera.data.ortho_scale="ORTHO",13.1
    scene.render.engine="BLENDER_EEVEE"
    scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage=1640,1130,100
    scene.render.filepath=str(SHOTS/"preview.png")
    scene.frame_set(9)
    bpy.ops.render.render(write_still=True)


def generate():
    # Атласы сборщика зверей сохраняем вместе с нашим сравнительным рендером.
    lib["create_atlas"].__globals__["PREVIEW"] = SHOTS
    hoof, arachnid, lights = [], [], []
    for key,title,size,colors in [
        ("ram","Дикий баран",(.84,.80,.81),{}),
        ("tusker","Луговой секач",(1.12,1,1.03),{"hide":("442E23","9B6848")}),
        ("stoneboar","Каменный вепрь",(1.10,1,1.09),{"hide":("343947","82918C"),"bristle":("272E39","5C6E75"),"stripe":("43858D","81CDC2"),"snout":("555A68","A7AAA6")}),
        ("sandboar","Песчаный секач",(1.11,1,1.08),{"hide":("80512F","D7A966"),"bristle":("5B3D38","98684D"),"snout":("83514B","C9866A")}),
    ]:
        b = Beast(title,size,atlas(key,**colors))
        (ram if key=="ram" else lib["boar"])(b)
        if key=="stoneboar":
            for y,z,w in [(-.35,1.165,.125),(-.04,1.11,.16),(.27,.99,.14)]:
                b.gem("Рудный выступ",(0,y,z),(w,.18,.16),"stripe")
        hoof.append((title, save(b,key)))
    for key,title,size,colors in [
        ("spiderling","Древесный паучок",(.55,.55,.57),{"hide":("433031","A2774B"),"stripe":("876426","D3A551"),"amber":("B25629","FFD080")}),
        ("spider","Чащобный паук",(.79,.81,.82),{"hide":("30303D","676478"),"stripe":("64382D","AF6E57")}),
        ("spitter","Паук-плевун",(.76,.80,.85),{"hide":("273C37","617452"),"stripe":("65922D","B1D251"),"amber":("568A28","BCF584")}),
        ("spider_queen","Большой паук",(1.08,1.10,1.06),{"hide":("322536","6C4966"),"stripe":("832737","CB5268"),"amber":("BC3D3C","FF9E6C")}),
    ]:
        b = Beast(title,size,atlas(key,**colors))
        spider(b,queen=key=="spider_queen",spitter=key=="spitter")
        arachnid.append((title, save(b,key,ranged=key=="spitter")))
    for key,title,element,colors in [
        ("seawisp","Морской огонёк","sea",(("245475","63BAD1"),("61B2CD","BAF6E8"),("87DACF","E3FFF1"))),
        ("minewisp","Рудничный огонёк","mine",(("8C4822","E58B3B"),("DB984C","FFD786"),("AD5628","FFCA74"))),
        ("icewisp","Ледяной огонёк","ice",(("5366A5","8CB9F2"),("92B9EF","D5EEFF"),("7497DB","E7FAFF"))),
        ("forge_spark","Искра горна","forge",(("83353A","D95D36"),("DB613B","FFB165"),("D58432","FFF195"))),
    ]:
        b = Beast(title,(.94,.94,.96),atlas(key,hide=colors[0],stripe=colors[1],amber=colors[2]))
        wisp(b,element)
        lights.append((title, save(b,key,ranged=True,flying=True)))
    studio([hoof, arachnid, lights])


if __name__ == "__main__":
    generate()
