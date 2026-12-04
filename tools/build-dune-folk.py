"""Песчаные люди Солёных дюн: три GLB с оружием, скелетом и эффектами."""
from math import cos, pi, sin, tau
from pathlib import Path
from runpy import run_path

import bpy


ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "shots" / "dune-folk"
KIT = run_path(str(ROOT / "tools" / "build-sand-golems.py"))
Golem = KIT["Golem"]
POSE = KIT["set_pose"]
SIDES = KIT["SIDES"]

CAST = [
    ("dune_blade", "Клинок дюн", "blade", (.91, .94, .94), {
        "hide": ("9a6548", "dba976"), "stripe": ("a9714e", "edc089"),
        "bristle": ("49292d", "764140"), "cloth": ("6e3632", "b45a40"),
        "trim": ("764a2c", "d39e57"), "amber": ("dc780d", "ffe29a"),
    }),
    ("dune_sentinel", "Щитоносец дюн", "guard", (1.08, .98, 1.01), {
        "hide": ("9b6b50", "deb887"), "stripe": ("876f5a", "e1c49b"),
        "bristle": ("33362e", "625d4a"), "cloth": ("263e39", "526d64"),
        "trim": ("795838", "d0a469"), "amber": ("c87c29", "ffdb86"),
    }),
    ("dune_caster", "Песчаный заклинатель", "caster", (.92, .91, 1), {
        "hide": ("a17052", "e6b983"), "stripe": ("a98a57", "e6c696"),
        "bristle": ("402a3f", "685069"), "cloth": ("3b3e50", "6e6378"),
        "trim": ("8b5835", "dca263"), "amber": ("278979", "a9ffe1"),
    }),
]


def insert(model, name, profile, front, depth, pigment, bone):
    """Плоская цельная деталь с толщиной: маска, лезвие или металлическая накладка."""
    n = len(profile)
    points = [(x, y, z) for y in (front, front + depth) for x, z in profile]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    model.mesh(name, points, faces, pigment, bone)


def clothing(model, kind):
    armored = kind == "guard"
    caster = kind == "caster"
    stone = model.stone
    wide = .44 if armored else .361
    stone("Туника", [(.84, 0, .292, -.202, .214), (1.06, 0, .282, -.244, .24),
        (1.43, 0, wide, -.259, .239), (1.60, 0, wide - .072, -.207, .193),
        (1.64, 0, .18, -.156, .143)], "cloth")
    stone("Пояс", [(.91, 0, .294, -.241, .246), (.999, 0, .315, -.27, .264),
        (1.055, 0, .298, -.254, .253)], "bristle")
    stone("Пряжка пояса", [(.922, .035, .096, -.286, -.229),
        (.969, .035, .102, -.298, -.236), (1.038, .035, .08, -.285, -.23)], "trim")
    stone("Платок вокруг шеи", [(1.483, .040, .342, -.281, .240),
        (1.57, -.012, .373, -.305, .271), (1.69, .03, .268, -.292, .239)], "stripe")
    model.trace("Косая складка платка", [(-.205, -.307, 1.554), (-.034, -.307, 1.583),
        (.196, -.301, 1.572)], .028, "bristle")
    model.bone("Sash", (0, .168, 1.535), "Body")
    if caster:
        stone("Полы дорожного плаща", [(.36, 0, .333, .178, .319), (.57, 0, .444, .17, .390),
            (1.17, 0, .42, .14, .317), (1.50, 0, .284, .093, .253)], "cloth", "Sash")
        for label, side in SIDES:
            insert(model, "Длинная полоса мантии", [(side*.25,1.04),(side*.365, .858),
                (side*.414,.47),(side*.282,.567),(side*.169,.965)], -.168, .053, "stripe", "Leg." + label)
        insert(model, "Подвеска с бирюзовым камнем", [(0,1.392),(.078,1.312),(0,1.206),(-.075,1.310)],
               -.277, .045, "trim", "Body")
        insert(model, "Камень подвески", [(0,1.362),(.039,1.312),(0,1.257),(-.043,1.312)],
               -.286, .014, "amber", "Body")
    elif armored:
        stone("Ламеллярный нагрудник", [(1.06, 0, .278, -.275, -.155),
            (1.34, 0, .373, -.338, -.183), (1.47, 0, .34, -.326, -.174)], "trim")
        for z in (1.15, 1.25, 1.35):
            y = -.282 - (z - 1.06) * .224
            model.trace("Шов нагрудной пластины", [(-.197,y,z+.016),(.025,y-.001,z),(.218,y,z+.025)], .027, "bristle")
    else:
        insert(model, "Наплечная перевязь", [(-.293,1.544),(-.175,1.574),(.272,1.086),
            (.195,1.052),(-.073,1.279)], -.275, .032, "trim", "Body")
        stone("Хвост выгоревшего шарфа", [(1.104, -.45, .075, .32, .38),
            (1.23, -.455, .097, .31, .413), (1.431, -.314, .105, .281, .36),
            (1.601, -.149, .093, .181, .29)], "cloth", "Sash")


def mask(model, kind):
    stone = model.stone
    caster = kind == "caster"
    armored = kind == "guard"
    stone("Голова из песчаника", [(1.56, 0, .179, -.26, .119),
        (1.737, 0, .30, -.347, .216), (1.97, 0, .352, -.343, .262),
        (2.12, .016, .259, -.193, .190)], "hide", "Head")
    stone("Тень под капюшоном", [(1.739, 0, .177, -.353, -.251),
        (1.843, 0, .299, -.384, -.263), (1.968, 0, .277, -.371, -.24),
        (2.014, 0, .189, -.296, -.192)], "iris", "Head")
    for label, side in SIDES:
        model.trace("Светящиеся глаза", [(side*.053,-.386,1.881),
            (side*.134,-.385,1.901),(side*.203,-.382,1.906)], .043, "amber", "Head")
        stone("Край капюшона над щекой", [(1.671, side*.24, .085, -.227, .171),
            (1.861, side*.34, .095, -.322, .259), (2.039, side*.307, .110, -.255,.264),
            (2.096, side*.244, .117, -.20, .204)], "stripe" if not armored else "trim", "Head")
    upper = 2.333 if caster else 2.211 if armored else 2.157
    stone("Капюшон", [(1.966, 0, .337, -.327,.221), (2.043, 0, .383,-.361,.298),
        (2.123, .021,.322,-.292,.31), (upper,.059,.139 if caster else .238,-.126,.165)], "cloth", "Head")
    stone("Кант капюшона", [(1.934, 0, .302, -.355,-.229), (1.989, -.014,.346,-.388,-.217),
        (2.052,.008,.307,-.342,-.207)], "trim" if caster or armored else "stripe", "Head")
    stone("Песчаная маска", [(1.602, 0, .122,-.297,-.149),
        (1.705, 0, .253,-.367,-.197), (1.792, 0, .264,-.379,-.231)], "trim" if armored else "stripe", "Head")
    model.trace("Вытертый край маски", [(-.157,-.375,1.758),(-.032,-.376,1.744),
        (.154,-.378,1.773)], .029, "bristle", "Head")


def limbs(model, kind):
    stone = model.stone
    armored = kind == "guard"
    for label, side in SIDES:
        x = side * (.445 if armored else .388)
        arm, forearm, hand = "Arm." + label, "Forearm." + label, "Hand." + label
        front = -.135 if label == "R" else -.026
        model.bone(arm, (x, .015, 1.448), "Body")
        model.bone(forearm, (x * 1.17, .013, 1.184), arm)
        model.bone(hand, (x * 1.23, front, .971), forearm)
        stone("Рукав", [(1.144, x*1.16,.119,-.104,.126),(1.256,x*1.105,.138,-.148,.168),
            (1.447,x,.151,-.164,.152),(1.512,x*.92,.122,-.111,.131)], "cloth", arm)
        if armored:
            stone("Наплечник", [(1.332,x*1.11,.171,-.193,.168),(1.447,x*1.08,.208,-.224,.204),
                (1.541,x,.161,-.181,.175),(1.579,x*.91,.091,-.08,.127)], "trim", arm)
        stone("Наруч", [(.960,x*1.22,.111,front-.087,.097),(1.044,x*1.20,.118,front-.080,.119),
            (1.209,x*1.16,.105,-.121,.119)], "stripe", forearm)
        stone("Пальцы из песчаника", [(.858,x*1.24,.075,front-.083,front+.066),
            (.926,x*1.24,.108,front-.111,front+.101),(1.007,x*1.23,.093,front-.083,front+.079)], "hide", hand)
        leg, shin = "Leg." + label, "Shin." + label
        leg_x = side * .172
        model.bone(leg, (leg_x, 0, .925), "Body")
        model.bone(shin, (leg_x*1.22,-.015,.484), leg)
        stone("Шаровары", [(.421,leg_x*1.29,.116,-.126,.126),(.589,leg_x*1.18,.136,-.153,.164),
            (.825,leg_x,.152,-.169,.184),(.978,leg_x*.88,.118,-.145,.153)], "bristle", leg)
        stone("Дорожный сапог", [(.021,leg_x*1.31,.127,-.243,.127),(.123,leg_x*1.31,.147,-.264,.152),
            (.239,leg_x*1.29,.121,-.134,.148),(.457,leg_x*1.22,.134,-.124,.142),
            (.508,leg_x*1.24,.108,-.10,.111)], "hide" if kind == "blade" else "cloth", shin)
        model.trace("Обмотка сапога", [(leg_x*1.24-.084,-.132,.308),(leg_x*1.24,-.139,.279),
            (leg_x*1.24+.086,-.14,.258)], .051, "stripe", shin)


def equipment(model, kind):
    stone = model.stone
    if kind == "blade":
        insert(model, "Сабля", [(.482,1.093),(.569,1.092),(.667,1.278),(.829,1.408),
            (1.102,1.517),(1.028,1.375),(.827,1.264),(.675,1.083),(.579,1.016)], -.193,.068,"trim","Hand.R")
        insert(model, "Режущая кромка", [(.565,1.080),(.666,1.278),(.828,1.411),(1.101,1.517),
            (.991,1.434),(.811,1.342),(.68,1.217),(.60,1.075)], -.200,.017,"ivory","Hand.R")
        model.tube("Рукоять сабли", [((.491,-.166,.831),.043),((.513,-.166,1.047),.048)], "bristle","Hand.R")
        model.tube("Гарда", [((.411,-.167,1.038),.025),((.533,-.165,1.063),.053),
            ((.669,-.169,1.039),.023)], "trim", "Hand.R")
    elif kind == "guard":
        model.tube("Древко копья", [((.557,-.141,.267),.044),((.575,-.143,.939),.047),
            ((.641,-.129,1.974),.034)], "bristle","Hand.R")
        insert(model, "Наконечник копья", [(.531,1.903),(.599,2.104),(.691,2.324),
            (.744,2.073),(.681,1.912)], -.165,.075,"stripe","Hand.R")
        model.trace("Грань копья", [(.601,-.166,1.959),(.679,-.166,2.224)], .029,"ivory","Hand.R")
        stone("Солевой щит", [(.65,-.629,.12,-.278,-.156),(.757,-.638,.228,-.347,-.163),
            (1.127,-.642,.317,-.373,-.157),(1.363,-.622,.280,-.346,-.157),
            (1.441,-.593,.184,-.292,-.14)], "trim","Forearm.L")
        insert(model, "Каменная середина щита", [(-.855,1.298),(-.619,1.373),(-.413,1.30),
            (-.465,.943),(-.627,.770),(-.804,.918)], -.376,.054,"cloth","Forearm.L")
        insert(model, "Солевой знак щита", [(-.630,1.277),(-.553,1.162),(-.627,1.002),(-.706,1.160)],
               -.391,.026,"stripe","Forearm.L")
        model.trace("Жила в знаке щита", [(-.628,-.393,1.219),(-.653,-.393,1.157),
            (-.625,-.393,1.085)], .026,"amber","Forearm.L")
    else:
        x, y = .506, -.143
        model.tube("Посох ветра", [((x,y,.29),.032),((x,y,.96),.053),((x+.08,y,1.76),.044),
            ((x+.09,y,1.983),.077)], "trim","Hand.R")
        for sign in (-1, 1):
            model.tube("Каменная оправа посоха", [((x+.09,y,1.924),.081),
                ((x+.09+sign*.143,y,2.054),.059),((x+.09+sign*.151,y,2.234),.048),
                ((x+.09+sign*.077,y,2.355),.029)], "stripe","Hand.R")
        model.bone("StaffCore", (x+.09,y,2.163), "Hand.R")
        model.crystal((x+.09,y,2.007),(x+.09,y,2.337),.110,"amber","StaffCore")


def build(model, kind):
    model.bone("Body", (0, 0, .95))
    model.bone("Head", (0, -.031, 1.62), "Body")
    limbs(model, kind)
    clothing(model, kind)
    mask(model, kind)
    equipment(model, kind)
    return KIT["make_effects"](model)


def clips(model, rig, kind, particles):
    rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = "XYZ"
    attack = {"blade": "Dune_Slash", "guard": "Dune_Thrust", "caster": "Dune_Cast"}[kind]
    layers = {}

    def put(frame, name, angles=(0, 0, 0), offset=(0, 0, 0), scale=(1, 1, 1)):
        if name in bones:
            POSE(bones[name], frame, angles, model.point(offset), scale)

    for clip, length in (("Idle", 60), ("Run", 24), (attack, 36), ("Death", 40)):
        for frame in sorted(set(range(0, length, 2)) | {length}):
            t = frame / length
            phase = t * tau
            motion = float(clip == "Run")
            hit = max(0, 1 - abs(t - .45) / .205) if clip == attack else 0
            wind = max(0, 1 - abs(t - .245) / .2) if clip == attack else 0
            fall = t * t if clip == "Death" else 0
            bob = .037 * motion * (1 - cos(2 * phase)) + .019 * (1 - cos(phase))
            yaw = (.13 * wind - .45 * hit) if kind == "blade" else .19 * hit
            put(frame, "Body", (.10*motion + .16*hit, yaw + .034*sin(phase), .86*fall),
                (0,.18*wind-.25*hit,bob-.86*fall), (1-.90*fall,)*3)
            put(frame, "Head", (-.06*motion - .13*hit, -.37*yaw, .027*sin(phase)))
            put(frame, "Sash", (.23*motion + .17*sin(phase)+.31*hit, 0, .12*sin(phase)))
            put(frame, "StaffCore", (0,phase,0), (0,0,.048*hit), (1+.29*wind,)*3)
            for label, sign in SIDES:
                stride = sign * sin(phase) * motion
                thrust = hit if label == "R" else .40*hit
                swing = {"blade": 1.23, "guard": .75, "caster": .91}[kind]
                raise_arm = (.74 * wind - swing * thrust) if label == "R" else -.45*hit
                lateral = (wind * .64 - .52*hit) if label == "R" and kind == "blade" else .16*hit
                put(frame, "Arm."+label, (.50*stride + raise_arm, .17*hit*sign, lateral),
                    (0,-.17*thrust,.12*thrust))
                put(frame, "Forearm."+label, (.26*max(0,stride)+.42*wind-.20*thrust, 0, 0))
                put(frame, "Hand."+label, (.07*motion-.23*thrust, -.32*thrust, .19*wind))
                put(frame, "Leg."+label, (-.56*stride - .14*hit*sign, 0, 0))
                put(frame, "Shin."+label, (-.39*max(0,stride) + .27*fall, 0, 0))
            burst = max(0,(t-.36)/.64) if clip == attack else max(0,(t-.24)/.76) if clip == "Death" else 0
            glow = sin(pi*burst)
            for i, (name, angle, speed) in enumerate(particles):
                turn = angle + (3*burst if kind == "caster" else .91*burst)
                spread = (.30+.97*burst)*speed
                z = (.15 + (.74 if kind=="caster" else .34)*glow) * speed
                y = sin(turn)*spread - (.56 if clip == attack else 0)
                grain = max(.001, glow*.53 + .16*motion*abs(sin(phase+angle)))
                put(frame, name, (turn, angle, phase), (cos(turn)*spread,y,z), (grain,)*3)
            wave = .001 + 2.64*burst if glow > .001 else .001
            put(frame, "Shockwave", (0,1.15*burst,0), (0,-.48,.027), (wave,max(.001,glow),wave))
        action = rig.animation_data.action
        action.name = f"{model.title} · {clip}"
        rig.animation_data.action = None
        layer = rig.animation_data.nla_tracks.new()
        layer.name = clip
        layer.strips.new(clip, 0, action)
        layers[clip] = layer
    return layers, attack


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    KIT["preview"].__globals__["SHOTS"] = SHOTS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start = 0
    lineup = []
    for key, title, kind, size, colors in CAST:
        model = Golem(title, size, colors)
        particles = build(model, kind)
        rig, skin = model.frame()
        layers, attack = clips(model, rig, kind, particles)
        bpy.ops.object.select_all(action="DESELECT")
        rig.select_set(True)
        skin.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.export_scene.gltf(
            filepath=str(ROOT / "models" / "catalog" / f"monster_{key}.glb"), use_selection=True,
            export_format="GLB", export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        )
        lineup.append((rig, layers, attack))
    KIT["preview"](lineup, spacing=2.78, pedestal=1.24, width=8.59, frame=18)


if __name__ == "__main__":
    main()
