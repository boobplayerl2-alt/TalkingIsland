"""Пробная модель Вождя Гхарра для каталога «Говорящего Острова»."""
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
from runpy import run_path

import bpy
from mathutils import Euler, Vector


ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "shots" / "gharr"
KIT = run_path(str(ROOT / "tools" / "build-dune-folk.py"))
Golem, panel = KIT["Golem"], KIT["insert"]
POSE, SIDES = KIT["POSE"], KIT["SIDES"]

COLORS = {
    "hide": ("39452c", "87924c"), "stripe": ("46512d", "a6a55d"),
    "grey": ("23262a", "6e6660"), "dark": ("1c1b22", "4f4a44"),
    "bristle": ("4e2e29", "79513e"), "cloth": ("5d211e", "b84a38"),
    "ear": ("774238", "a95c42"), "mane": ("533821", "91603a"),
    "ivory": ("aa8152", "f9e3b2"), "trim": ("805026", "e3af5e"),
    "amber": ("bd5c23", "ffd06a"),
}
AXE = Vector((.26, -.54, 2.14))
GRIPS = {"L": -.38, "R": .33}


class Warlord(Golem):
    bevel_segments = 1


def build_head(m):
    s = m.stone
    head, jaw = "Head", "Jaw"
    s("Широкая орочья голова", [(3.40,0,.320,-.484,.229),(3.62,0,.555,-.535,.349),
        (3.976,.012,.579,-.504,.417),(4.19,.015,.447,-.403,.352),(4.28,.01,.284,-.278,.206)], "hide", head)
    m.gem("Нос", (0,-.489,3.763), (.222,.199,.155), "stripe", head, 2)
    panel(m, "Тень пасти", [(-.293,3.599),(.28,3.609),(.224,3.353),(-.217,3.352)],
          -.558,.119,"iris",head)
    s("Выступающая челюсть", [(3.285,0,.298,-.47,.138),(3.382,0,.411,-.615,.179),
        (3.532,0,.441,-.593,.216),(3.58,0,.328,-.512,.166)], "hide",jaw)
    m.trace("Нижняя губа", [(-.235,-.605,3.511),(0,-.615,3.456),(.233,-.607,3.511)], .073, "ear",jaw)
    s("Стальной шлем", [(3.943,0,.538,-.395,.412),(4.092,0,.619,-.445,.490),
        (4.303,0,.564,-.383,.427),(4.452,.01,.392,-.258,.371),(4.523,.026,.172,-.119,.174)],"grey",head)
    panel(m, "Налобная корона", [(-.489,4.026),(-.411,4.196),(-.208,4.136),
        (0,4.341),(.184,4.136),(.394,4.193),(.479,4.041),(.220,3.976),(0,4.064),(-.232,3.971)],
        -.459,.103,"trim",head)
    panel(m, "Знак вождя", [(0,4.234),(.096,4.137),(0,4.065),(-.09,4.135)],-.479,.03,"cloth",head)
    for label, side in SIDES:
        m.tube("Вытянутое ухо", [((side*.46,.033,3.85),.17),((side*.693,.084,3.887),.128),
            ((side*.89,.11,4.027),.013)], "hide",head)
        m.trace("Хмурое надбровье", [(side*.071,-.542,3.859),(side*.292,-.518,3.942),
            (side*.416,-.521,3.959)],.132,"dark",head)
        m.trace("Глаз", [(side*.084,-.536,3.823),(side*.284,-.526,3.885)],.063,"amber",head)
        m.trace("Краска на щеке", [(side*.407,-.528,3.8),(side*.329,-.550,3.681),
            (side*.287,-.55,3.654)],.075,"cloth",head)
        m.gem("Ноздря", (side*.084,-.656,3.726),(.047,.018,.026),"dark",head,1)
        m.tube("Золотой обод у клыка", [((side*.287,-.56,3.429),.106),
            ((side*.351,-.627,3.493),.108),((side*.395,-.645,3.554),.079)], "trim",jaw)
        m.tube("Длинный клык", [((side*.368,-.637,3.486),.086),
            ((side*.434,-.657,3.606),.058),((side*.436,-.672,3.766),.012)],"ivory",jaw)
        m.tube("Рог шлема", [((side*.49,.04,4.16),.15),((side*.687,.07,4.239),.16),
            ((side*.857,.117,4.42),.134),((side*.93,.156,4.694),.078),
            ((side*.903,.163,4.788),.006)],"ivory",head)
    m.tube("Основание гребня", [((.01,-.072,4.42),.11),((.027,.255,4.48),.10)],"trim",head)
    for i, height in enumerate((4.80, 4.995, 4.88)):
        x,y = -.078+.071*i,.052+i*.125
        panel(m,"Перо красного гребня",[(x-.093,4.48),(x-.145,4.63),(x-.085,height-.078),
            (x+.129,height),(x+.112,height-.123),(x+.137,4.684),(x+.086,4.51)],y,.07,"cloth",head)


def armor(m):
    s = m.stone
    s("Торс", [(2.026,0,.517,-.344,.298),(2.356,0,.645,-.429,.378),
        (2.745,0,.836,-.47,.408),(3.079,0,.944,-.443,.443),(3.27,0,.722,-.342,.358),
        (3.39,0,.473,-.273,.274)],"hide")
    s("Нагрудный доспех", [(2.439,0,.443,-.474,-.263),(2.662,0,.675,-.558,-.295),
        (2.962,0,.738,-.571,-.337),(3.076,0,.603,-.498,-.297)],"grey")
    panel(m,"Чеканный нагрудный шеврон",[(-.454,2.947),(-.249,2.94),(0,2.782),(.267,2.936),
        (.451,2.943),(.397,2.854),(0,2.652),(-.393,2.853)],-.578,.052,"trim","Body")
    panel(m,"Красная эмблема племени",[(0,2.869),(.088,2.752),(0,2.638),(-.091,2.753)],
          -.586,.034,"cloth","Body")
    s("Толстый боевой пояс",[(2.011,0,.585,-.421,.331),(2.103,0,.661,-.506,.417),
        (2.284,0,.655,-.502,.401),(2.327,0,.584,-.432,.328)],"bristle")
    s("Красное полотнище",[(1.063,-.043,.219,-.376,-.157),(1.4,-.01,.336,-.427,-.239),
        (1.943,0,.405,-.505,-.26),(2.135,0,.358,-.509,-.27)],"cloth","Tabard")
    m.trace("Кромка полотнища",[(-.14,-.39,1.215),(-.21,-.428,1.425),(-.245,-.470,1.688),
        (-.263,-.513,2.03)],.06,"trim","Tabard")
    for label, side in SIDES:
        for i in range(3):
            z = 1.53 + i*.2
            x = side * (.482 + i*.035)
            s("Пластина боевой юбки",[(z,x,.147,-.328,.12),(z+.091,x,.176,-.411,.149),
                (z+.272,x,.164,-.397,.151)],"grey","Tabard")
        for x in (.46,.56):
            m.gem("Заклёпка пояса",(side*x,-.459,2.19),(.035,.032,.035),"trim",detail=1)
    for x, z, size in ((0,2.14,1),(-.339,2.075,.60),(.353,2.096,.64)):
        m.gem("Костяной трофей", (x,-.545,z),(.162*size,.081*size,.149*size),"ivory",detail=2)
        for side in (-1, 1):
            m.gem("Глазница трофея",(x+side*.056*size,-.616,z+.018*size),
                (.042*size,.016,.045*size),"dark",detail=1)
        panel(m,"Костяные зубцы",[(x-.065*size,z-.041*size),(x+.067*size,z-.041*size),
            (x+.046*size,z-.157*size),(x-.05*size,z-.149*size)],-.611,.052,"ivory","Body")
    for side in (-1,1):
        x = side * .265
        s("Плащ из шкуры",[(.52, x*1.35,.233,.391,.531),(.98,x*1.31,.375,.385,.653),
            (1.852,x*1.24,.434,.369,.681),(2.621,x*1.27,.447,.307,.605),
            (3.171,x,.355,.228,.487)],"mane","Cape")
    for i in range(7):
        x = (i-3)*.244
        z = 3.18 + .12*cos(i-3)
        s("Прядь меховой накидки",[(z-.36,x*1.06,.08,.05,.391),
            (z-.169,x*1.14,.161,-.04,.464),(z+.101,x,.165,-.081,.400),
            (z+.229,x*.83,.090,.119,.351)],"mane","Body")
    m.gem("Грива трофейной шкуры", (-.657,.157,3.367),(.345,.34,.29),"mane",detail=2)
    m.gem("Морда шкуры", (-.689,-.022,3.304),(.23,.266,.187),"stripe",detail=2)
    m.gem("Нос шкуры", (-.698,-.255,3.265),(.126,.09,.062),"dark",detail=2)


def limbs(m):
    rest = {}
    s = m.stone
    for label, side in SIDES:
        shoulder = Vector((side*.88,.013,3.04))
        elbow = Vector((side*1.208,-.034,2.274))
        wrist = Vector((side*1.301,-.278,1.559))
        arm, fore, hand = "Arm." + label, "Forearm." + label, "Hand." + label
        for name, pos in ((arm,shoulder),(fore,elbow),(hand,wrist)):
            m.bone(name,pos,"Body")
        rest[label] = (shoulder, elbow, wrist)
        m.tube("Сильная рука", [(shoulder,.287),(shoulder.lerp(elbow,.38),.321),
            (elbow,.238),(elbow+(wrist-elbow)*.112,.214)],"hide",arm)
        s("Шипастый наплечник",[(2.656,side*1.008,.278,-.277,.257),(2.882,side*1.033,.396,-.355,.385),
            (3.175,side*.972,.393,-.321,.354),(3.323,side*.88,.263,-.218,.258)],"grey",arm)
        s("Золотой край наплечника",[(2.735,side*1.021,.285,-.349,-.172),
            (2.851,side*1.03,.333,-.387,-.197),(2.941,side*1.03,.332,-.361,-.19)],"trim",arm)
        for j in range(3):
            x = side*(.844+.162*j)
            m.crystal((x,-.061+.11*j,3.197),(x+side*.065,-.078+.14*j,3.552-.10*j),
                      .113,"grey" if j else "ivory",arm)
        m.tube("Кистевой наруч", [(elbow,.253),(elbow.lerp(wrist,.49),.285),
            (elbow.lerp(wrist,.84),.21),(wrist,.153)],"grey",fore)
        for t in (.26,.73):
            p = elbow.lerp(wrist,t)
            m.tube("Клёпаный обод наруча",[(p,.245),(p+Vector((0,-.023,-.082)),.237)],"trim",fore)
        m.gem("Сжатый кулак", wrist, (.237,.257,.244),"hide",hand,2)
        m.gem("Большой палец", wrist+Vector((-side*.12,-.12,.074)),(.14,.155,.134),"stripe",hand,2)
        leg, shin = "Leg." + label, "Shin." + label
        m.bone(leg,(side*.448,0,2.03),"Body")
        m.bone(shin,(side*.578,-.044,.905),leg)
        s("Бедро под бронёй",[(.853,side*.517,.271,-.222,.262),(1.213,side*.537,.304,-.298,.335),
            (1.737,side*.481,.374,-.350,.344),(2.088,side*.445,.298,-.281,.329)],"dark",leg)
        s("Сапог с поножем",[(.022,side*.59,.332,-.512,.314),(.186,side*.58,.354,-.57,.356),
            (.389,side*.579,.326,-.51,.324),(.606,side*.552,.274,-.283,.304),
            (1.001,side*.552,.267,-.261,.275)],"grey",shin)
        s("Наколенник",[(.702,side*.573,.199,-.329,-.145),(.897,side*.582,.268,-.411,-.128),
            (1.119,side*.557,.19,-.32,-.143)],"trim",shin)
        m.trace("Шов на носке",[(side*.58-.166,-.548,.236),(side*.58,-.554,.269),
            (side*.58+.166,-.538,.31)],.055,"bristle",shin)
    return rest


def axe(m):
    x,y,z = AXE
    m.bone("Axe",AXE,"Body")
    m.bone("Banner",(x,y,z+.945),"Axe")
    m.tube("Древко двуручного топора", [((x,y,z-1.355),.09),((x,y,z-1.06),.078),
        ((x,y,z+.965),.074),((x,y,z+1.548),.109)],"bristle","Axe")
    for h in (-1.24,-.58,-.24,.13,.48,.90,1.44):
        m.tube("Обойма древка", [((x,y,z+h-.043),.089),((x,y,z+h+.047),.093)],"trim","Axe")
    for label, side in SIDES:
        def silhouette(profile):
            return [(x+side*u,z+v) for u,v in profile]

        shape = [(0,.936),(.335,1.03),(.608,.935),(.887,.751),(1.16,.903),
                 (1.305,1.267),(1.231,1.686),(1.026,1.84),(.836,1.69),(.453,1.556),(0,1.55)]
        panel(m,"Лезвие боевого топора",silhouette(shape),y-.123,.246,"grey","Axe")
        edge = shape[3:9] + [(.945,1.626),(1.082,1.577),(1.155,1.271),
                              (1.051,1.008),(.872,.923)]
        for front in (y-.142,y+.105):
            panel(m,"Высветленная кромка",silhouette(edge),front,.033,"ivory","Axe")
        panel(m,"Кованая накладка",silhouette([(.075,1.112),(.43,1.155),(.695,1.346),
            (.549,1.509),(.183,1.459)]),y-.146,.066,"trim","Axe")
        m.trace("Руна на топоре",[(x+side*.25,y-.151,z+1.228),(x+side*.449,y-.151,z+1.275),
            (x+side*.409,y-.151,z+1.369),(x+side*.571,y-.151,z+1.432)],.043,"cloth","Axe")
    panel(m,"Красный вымпел",[(x+.053,z+.946),(x+.278,z+.845),(x+.576,z+.808),
        (x+.448,z+.515),(x+.482,z+.323),(x+.267,z+.418),(x+.219,z+.342),(x+.078,z+.773)],
        y+.107,.061,"cloth","Banner")


def arm_chain(rest, target, side):
    shoulder, elbow, wrist = rest
    upper, lower = (elbow-shoulder).length, (wrist-elbow).length
    toward = (target-shoulder).normalized()
    distance = min((target-shoulder).length, .99*(upper+lower))
    pole = Vector((side*.62,.43,-.92))
    bend = (pole - pole.dot(toward)*toward).normalized()
    along = (upper*upper-lower*lower+distance*distance)/(2*distance)
    joint = shoulder + toward*along + bend*sqrt(max(.001,upper*upper-along*along))
    upper_turn = (elbow-shoulder).rotation_difference(joint-shoulder)
    lower_turn = (wrist-elbow).rotation_difference(target-joint)
    return joint, upper_turn, lower_turn


def animate(model, rig, rest, grains):
    rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = "XYZ"
    layers = {}

    def pose(frame, name, turn=(0,0,0), offset=(0,0,0), scale=(1,1,1)):
        POSE(bones[name], frame, turn, offset, scale)

    def aim(frame,name,world_rot,offset=(0,0,0)):
        orient = bones[name].bone.matrix_local.to_quaternion()
        local_turn = orient.inverted() @ world_rot @ orient
        pose(frame,name,local_turn.to_euler(),offset)

    def envelope(t, center, width):
        return max(0, 1-abs(t-center)/width)

    for name,length in (("Idle",72),("Run",32),("Gharr_Slash",44),("Gharr_Slam",48),("Gharr_Roar",56),("Death",56)):
        for frame in sorted(set(range(0,length,2)) | {length}):
            t = frame/length
            phase = t*tau
            run = float(name=="Run")
            slash = float(name=="Gharr_Slash")
            slam = float(name=="Gharr_Slam")
            wind = envelope(t,.27,.25)*(slash+slam)
            hit = envelope(t,.49,.19)*(slash+slam)
            yell = envelope(t,.44,.41) if name=="Gharr_Roar" else 0
            fall = min(1,t*t*1.62) if name=="Death" else 0
            yaw = (.70*wind-1.04*hit)*slash + .08*sin(phase)*run
            dip = .37*hit*slam + .09*hit*slash
            bob = .105*run*(1-cos(phase*2)) + .042*(1-cos(phase))
            aim(frame,"Body",Euler((-.12*run-.28*hit*slam+.16*yell, -.71*fall, yaw)).to_quaternion(),
                (.53*fall,-.25*hit*slam,bob-dip-1.17*fall))
            aim(frame,"Head",Euler((-.12*yell+.06*hit, .099*sin(phase)*(1-run), -.28*yaw)).to_quaternion())
            aim(frame,"Jaw",Euler((.49*yell+.18*hit+.12*fall,0,0)).to_quaternion(),(0,0,-.075*yell))
            pose(frame,"Cape",(-.11-.24*run-.17*wind+.12*sin(phase),.12*yaw,0))
            pose(frame,"Tabard",(.11*sin(phase)*run+.16*hit,.10*yaw,0))
            center = AXE + Vector((.24*wind*slash-.30*hit*slash+.16*fall,
                -.14*hit+.11*wind+.051*sin(phase)*run,.69*wind*slam+.26*wind*slash-.22*hit+.083*yell))
            turn = Euler((.14+.23*run+2.45*hit*slam-.32*wind*slam+.25*hit*slash,
                .94+.29*wind*slash-1.26*hit*slash-.88*wind*slam-.49*hit*slam+.22*fall,
                .17+.61*wind*slash-1.17*hit*slash)).to_quaternion()
            aim(frame,"Axe",turn,center-AXE)
            pose(frame,"Banner",(-.12-.33*run-.24*wind,.22*sin(phase)+.42*hit,.11*sin(phase*2)))
            for label,side in SIDES:
                shoulder, neutral_elbow, neutral_wrist = rest[label]
                target = center + turn @ Vector((0,0,GRIPS[label]))
                elbow, upper, lower = arm_chain(rest[label],target,side)
                aim(frame,"Arm."+label,upper)
                aim(frame,"Forearm."+label,lower,elbow-neutral_elbow)
                aim(frame,"Hand."+label,turn,target-neutral_wrist)
                step = side*sin(phase)*run
                pose(frame,"Leg."+label,(.58*step-.42*fall+.12*wind,0,.09*fall*side))
                pose(frame,"Shin."+label,(.40*max(0,step)+.69*fall,0,0))
            burst = max(0,(t-.44)/.56)*(slash+slam)
            flash = sin(pi*burst)
            for i,(tag,angle,speed) in enumerate(grains):
                radius = (.45 + 2.16*burst)*speed
                offset = (cos(angle)*radius, -.94 + sin(angle)*radius, .085+flash*(.31+.27*(i%3)))
                dust = max(.001,flash*(.85 if slam else .43))
                pose(frame,tag,(angle,phase,0),offset,(dust,)*3)
            wave = .001 + 4.75*burst if slam and flash > .001 else .001
            pose(frame,"Shockwave",(0,.4*burst,0),(0,-.99,.034),(wave,max(.001,flash),wave))
        action = rig.animation_data.action
        action.name = name
        rig.animation_data.action = None
        layer = rig.animation_data.nla_tracks.new()
        layer.name = name
        layer.strips.new(name,0,action)
        layers[name] = layer
    return layers


def studio(rig, layers):
    scene = bpy.context.scene
    rig.rotation_euler.z = .13
    for key, layer in layers.items():
        layer.mute = key != "Idle"
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.035))
    ground = bpy.data.materials.new("Фон")
    ground.use_nodes = True
    ground.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.037,.029,.035,1)
    bpy.context.object.data.materials.append(ground)
    scene.world = bpy.data.worlds.new("Свет сцены")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.132,.118,.14,1)
    for at,power,color,size in [((-6,-6,9),2300,(1,.79,.55),5),
                               ((5,-4,7),1800,(.61,.78,1),5),
                               ((-.5,5,7),2550,(1,.47,.27),4)]:
        bpy.ops.object.light_add(type="AREA",location=at)
        lamp = bpy.context.object
        lamp.data.energy, lamp.data.color, lamp.data.size = power,color,size
        lamp.rotation_euler = (-lamp.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(-3.8,-12.8,5.6))
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (Vector((0,-.069,2.39))-scene.camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera.data.type, scene.camera.data.ortho_scale = "ORTHO",6.32
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1120,1120,100
    scene.render.filepath = str(SHOTS/"preview.png")
    scene.frame_set(9)
    bpy.ops.render.render(write_still=True)
    for key, layer in layers.items():
        layer.mute = key != "Gharr_Slam"
    scene.camera.data.ortho_scale = 7.72
    scene.render.resolution_percentage = 62
    scene.frame_set(24)
    scene.render.filepath = str(SHOTS/"impact.png")
    bpy.ops.render.render(write_still=True)
    scene.frame_start,scene.frame_end,scene.frame_step = 0,48,2
    scene.render.fps = 15
    scene.render.image_settings.media_type = "VIDEO"
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.filepath = str(SHOTS/"gharr-slam")
    bpy.ops.render.render(animation=True)


def main():
    SHOTS.mkdir(parents=True,exist_ok=True)
    KIT["KIT"]["packed_texture"].__globals__["SHOTS"] = SHOTS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.context.scene.frame_start = 0
    m = Warlord("Вождь Гхарр",(1,1,1),COLORS)
    for name,pos,parent in (
        ("Body",(0,0,2.19),None),("Head",(0,-.046,3.35),"Body"),("Jaw",(0,.018,3.56),"Head"),
        ("Cape",(0,.257,3.07),"Body"),("Tabard",(0,-.167,2.095),"Body"),
    ):
        m.bone(name,pos,parent)
    build_head(m)
    armor(m)
    rest = limbs(m)
    axe(m)
    grains = KIT["KIT"]["make_effects"](m)
    rig, skin = m.frame()
    layers = animate(m,rig,rest,grains)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    skin.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT/"models"/"m_orc_warlord.glb"), use_selection=True,
        export_format="GLB", export_animation_mode="NLA_TRACKS", export_force_sampling=True,
    )
    studio(rig,layers)


if __name__ == "__main__":
    main()
