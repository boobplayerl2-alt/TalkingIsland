"""Ледяной колосс и Морвен по промптам автора. Blender 5.3."""
from math import cos, pi, sin, tau
from pathlib import Path
from runpy import run_path

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "shots" / "pdf-bosses"
NATIVE = run_path(str(ROOT / "tools" / "build-gharr.py"))
TOOLS = NATIVE["KIT"]
Glb, transform, CONVERT = (NATIVE[key] for key in ("Glb", "transform", "CONVERT"))
Golem = TOOLS["Golem"]
FROST = (
    ("Idle","melee","Melee_Unarmed_Idle"), ("Run","move","Running_A"),
    ("Frost_Clout","melee","Melee_Unarmed_Punch"), ("Frost_Quake","melee","Melee_Unarmed_Smash"),
    ("Frost_Roar","melee","Melee_Unarmed_Idle"), ("Death","general","Death_A"),
)
LICH = (
    ("Idle","general","Idle_A"), ("Run","move","Running_A"),
    ("Lich_Bolt","melee","Melee_1H_Stab"), ("Lich_Grave","melee","Melee_Unarmed_Smash"),
    ("Lich_Summon","general","Idle_A"), ("Death","general","Death_A"),
)


class Boss(Golem):
    bevel_segments = 1


def ring(z, w, front, back, shift=0, hem=0):
    center, depth = (front + back)/2, (back - front)/2
    return [(shift+w*cos(i*tau/16), center+depth*sin(i*tau/16),
             z+hem*(.54*sin(i*1.72)+.46*cos(i*.8))) for i in range(16)]


def shell(sculpt, title, sections, color, bone):
    sculpt.rings(title, [ring(*section) for section in sections], color, bone)


def mesh_uv_recolor(meshes, ice):
    materials = {mat for obj in meshes for mat in obj.data.materials if mat}
    for mat in materials:
        tree = mat.node_tree
        shader = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
        if not ice and mat.name.split(".")[0] == "Glow":
            shader.inputs["Base Color"].default_value = (.31,.063,.76,1)
            shader.inputs["Emission Color"].default_value = (.43,.075,.94,1)
            shader.inputs["Emission Strength"].default_value = 2
            continue
        if not ice:
            continue
        texture = next((node for node in tree.nodes if node.type == "TEX_IMAGE" and node.image), None)
        if not texture:
            continue
        width, height = texture.image.size
        data = np.array(texture.image.pixels[:], dtype=np.float32).reshape(height,width,4)
        blue, green = data[:,:,2].copy(), data[:,:,1].copy()
        shadow = (blue < .49) & (green < .51)
        data[shadow,:3] *= np.array([.59,.66,.82])
        crystal = (blue > green+.035) & ~shadow
        data[crystal,:3] *= np.array([.71,.89,1.08])
        texture.image = TOOLS["packed_texture"]("Колосс — палитра ледника",
            np.flip(np.uint8(np.clip(data[:,:,:3],0,1)*255), axis=0))


def frost_equipment(m):
    shell(m,"Гранит вокруг ядра",[(2.03,.30,-.46,-.31),(2.18,.53,-.599,-.30),
        (2.53,.61,-.663,-.31),(2.81,.535,-.624,-.30),(2.961,.323,-.483,-.27)],"dark","chest")
    m.crystal((-.017,-.68,2.185),(.026,-.668,2.838),.243,"amber","chest")
    for side in (-1,1):
        x = side*.34
        m.stone("Скол вокруг сердца",[(2.26,x,.13,-.631,-.48),
            (2.47,x+side*.065,.18,-.705,-.473),(2.60,x+side*.037,.16,-.694,-.49),
            (2.83,x-.039*side,.10,-.635,-.445)],"grey","chest")
        m.trace("Свет в трещине груди",[(side*.215,-.671,2.284),(side*.253,-.707,2.449),
            (side*.198,-.707,2.566),(side*.234,-.679,2.699)],.033,"amber","chest")
        bone = "upperarm.l" if side > 0 else "upperarm.r"
        shell(m,"Плечевой снежный уступ",[(3.02,.315,-.33,.47,side*1.03),
            (3.15,.443,-.40,.568,side*1.03),(3.36,.355,-.33,.464,side*1.01),
            (3.50,.24,-.25,.34,side*.95)],"ivory",bone)
        for i,(x,y,z,top) in enumerate(((.86,.11,3.36,4.27),(1.17,.23,3.24,4.07),
                                        (1.39,.04,3.15,3.86),(.99,.50,3.25,4.00))):
            height = top + (.16 if side < 0 and i == 0 else 0)
            m.crystal((side*x,y,z),(side*(x+.085),y+.08,height),.185 if i==0 else .128,
                      "stripe" if i%2 else "hide",bone)
        m.crystal((side*.31,-.42,3.76),(side*.42,-.34,4.36),.128,"stripe","head")
        m.crystal((side*.19,-.51,3.9),(side*.215,-.355,4.47),.118,"hide","head")
        m.crystal((side*.33,.045,2.38),(side*.42,.413,1.83),.105,"stripe","chest")
        eye = [(side*.05,-.719,3.51),(side*.148,-.708,3.54),(side*.244,-.657,3.568)]
        m.trace("Ледяная глазница",eye,.071,"dark","head")
        m.trace("Ледяной глаз", [(x,y-.006,z) for x,y,z in eye],.027,"amber","head")
    m.crystal((0,-.489,3.85),(.018,-.33,4.67),.145,"stripe","head")
    m.trace("Верхняя насечка на льду",[(0,-.497,4.072),(-.084,-.512,3.97),
        (0,-.520,3.916),(.078,-.493,4.02)],.038,"amber","head")


def lich_robe(m):
    shell(m,"Непрерывная мантия",[(.24,.79,-.56,.60,0,.135),(.444,.813,-.59,.579,0,.099),
        (.833,.70,-.47,.53),(1.29,.571,-.443,.437),(1.64,.52,-.401,.41),
        (1.915,.568,-.369,.39)],"cloth","hips")
    shell(m,"Подол из чёрной ткани",[(.235,.803,-.565,.602,0,.141),(.321,.829,-.588,.62,0,.120),
        (.444,.822,-.596,.592,0,.105),(.529,.778,-.55,.557,0,.08)],"dark","hips")
    shell(m,"Верхний кафтан",[(1.55,.47,-.389,.367),(1.78,.53,-.423,.411),
        (2.15,.618,-.485,.47),(2.49,.674,-.423,.422),(2.77,.57,-.291,.353),
        (2.91,.37,-.246,.310)],"cloth","chest")
    shell(m,"Пояс с золотым кантом",[(1.594,.474,-.408,.42),(1.638,.529,-.46,.45),
        (1.753,.535,-.464,.455),(1.816,.492,-.439,.42)],"trim","hips")
    shell(m,"Шёлковый воротник вокруг шеи",[(2.56,.37,-.28,.39),(2.75,.48,-.312,.40),
        (2.96,.594,-.118,.437),(3.30,.684,.113,.52),(3.47,.606,.237,.454)],"dark","chest")
    for side in (-1,1):
        m.tube("Золотой край высокого воротника",[(
            (side*.365,-.287,2.58),.031),((side*.449,-.299,2.829),.049),
            ((side*.616,.026,3.122),.043),((side*.623,.217,3.445),.037)],"trim","chest")
        m.trace("Кант кафтана",[(side*.126,-.47,1.83),(side*.252,-.485,2.19),
            (side*.264,-.463,2.324),(side*.368,-.417,2.561)],.052,"trim","chest")
        m.trace("Золотая полоса подола",[(side*.379,-.494,.53),(side*.318,-.488,.886),
            (side*.243,-.448,1.185),(side*.187,-.427,1.536)],.055,"trim","hips")
        arm, fore = ("upperarm.l","lowerarm.l") if side > 0 else ("upperarm.r","lowerarm.r")
        for name, points, color, bone in [
            ("Тяжёлый рукав", [((side*.61,0,2.72),.235),((side*.89,0,2.665),.293),
                ((side*1.205,.008,2.657),.243),((side*1.515,.03,2.673),.190)], "cloth",arm),
            ("Сужающийся рукав", [((side*1.42,.029,2.674),.213),((side*1.63,.023,2.675),.209),
                ((side*1.88,.006,2.675),.162),((side*2.15,.0,2.675),.129)],"cloth",fore),
            ("Золотая манжета",[ ((side*2.035,-.003,2.679),.148),((side*2.155,-.008,2.678),.146),
                ((side*2.199,-.007,2.678),.128)],"trim",fore),
        ]:
            m.tube(name,points,color,bone)
        bone = "hand.l" if side > 0 else "hand.r"
        m.gem("Костяная ладонь",(side*2.293,-.012,2.638),(.192,.138,.138),"ivory",bone,2)
        for i in range(4):
            y=.091-.061*i
            length=(.179,.223,.201,.166)[i]
            m.tube("Фаланги костяного пальца",[
                ((side*2.387,y,2.641),.043),((side*(2.416+length*.52),y-.009,2.611),.044),
                ((side*(2.396+length),y-.041,2.538),.035),
                ((side*(2.374+length),y-.056,2.497),.013)],"ivory",bone)
        m.tube("Костяной большой палец",[
            ((side*2.278,-.126,2.637),.061),((side*2.387,-.169,2.581),.055),
            ((side*2.462,-.135,2.565),.044),((side*2.453,-.097,2.536),.023)],"ivory",bone)
        m.gem("Печатка",(side*2.471,-.102,2.624),(.063,.050,.034),"trim",bone,2)
    m.gem("Наплечник из тёмной кости",(.817,-.072,2.803),(.374,.33,.275),"dark","upperarm.l",2)
    m.tube("Золотая кромка наплечника", [((.563,-.255,2.773),.04),
        ((.728,-.365,2.83),.05),((.899,-.363,2.786),.05),((1.068,-.225,2.669),.032)],"trim","upperarm.l")
    for x,z in ((.681,3.029),(.884,3.065),(1.104,2.937)):
        m.crystal((x,-.053,z),(x+.043,-.021,z+.265),.092,"ivory","upperarm.l")
    m.gem("Крепление мантии",(0,-.482,2.407),(.173,.072,.162),"trim","chest",2)
    m.crystal((0,-.573,2.297),(0,-.565,2.535),.108,"amber","chest")
    for side in (-1,1):
        m.tube("Золотая дуга короны", [((0,-.583,4.007),.073),((side*.248,-.559,4.033),.074),
            ((side*.412,-.405,4.096),.07),((side*.469,-.101,4.109),.061),
            ((side*.382,.160,4.073),.062),((0,.215,4.038),.055)],"trim","head")
        for x,y,z,height in ((.144,-.544,4.02,4.54),(.301,-.47,4.058,4.41),(.42,-.29,4.096,4.566),
                             (.44,-.06,4.07,4.40)):
            m.crystal((side*x,y,z),(side*(x+.038),y+.048,height),.108,"dark","head")
            m.crystal((side*x,y-.031,z+.036),(side*(x+.045),y+.03,height-.062),.051,"trim","head")
    m.crystal((0,-.658,3.998),(0,-.624,4.265),.114,"amber","head")
    points = []
    for row in range(8):
        t = row/7
        for j in range(13):
            u = j/6-1
            points.append((u*(.54+.34*t), .364+.4*t+.093*cos(3*u*pi), 2.71-2.62*t+.14*t**5*sin(u*8)))
    faces = [(13*i+j,13*i+j+1,13*i+j+14,13*i+j+13) for i in range(7) for j in range(12)]
    m.mesh("Выцветший плащ", points, faces, "mane", "Cape", smooth=True)


def cloak_underlying_armor(meshes):
    """Оставляет исходные ступни под новой мантией, убирая лишнюю броню голема."""
    for obj in meshes:
        if "_Leg" not in obj.name:
            continue
        edit=bmesh.new()
        edit.from_mesh(obj.data)
        discard=[]
        for vertex in edit.verts:
            p=obj.matrix_world @ vertex.co
            if p.z>.27:
                discard.append(vertex)
        bmesh.ops.delete(edit,geom=discard,context="VERTS")
        edit.to_mesh(obj.data)
        edit.free()


def staff(m):
    m.tube("Посох из чёрной кости", [((0,0,-1.195),.063),((.062,0,-.90),.075),((-.009,0,-.48),.056),
        ((0,0,.195),.063),((.034,0,.66),.063),((.0,0,1.15),.108)],"dark","Staff")
    m.tube("Кованая втулка", [((.018,0,.72),.079),((.005,0,.95),.11),((0,0,1.037),.087)],"trim","Staff")
    m.gem("Череп навершия",(0,-.011,1.315),(.198,.128,.189),"ivory","Staff",2)
    for side in (-1,1):
        m.gem("Глазница на посохе",(side*.071,-.125,1.34),(.047,.031,.053),"dark","Staff",1)
        m.tube("Рог навершия",[ ((side*.11,.003,1.38),.057),((side*.215,.017,1.47),.06),
            ((side*.245,.051,1.595),.042),((side*.216,.051,1.669),.006)],"trim","Staff")
    m.crystal((0,0,1.58),(0,0,1.94),.141,"amber","Staff")


def effects(m, ice):
    names = []
    for i in range(9):
        name = f"Fx{i:02}"
        names.append(name)
        if ice:
            m.crystal((0,0,-.10),(.036,.02,.22),.082,"stripe",name)
        else:
            points = [(-.077,0,0),(0,0,.124),(.075,0,0),(0,0,-.11),(-.074,0,0)]
            m.tube("Руна призыва",[(p,.014) for p in points],"amber",name)
    for side in (-1,1):
        for j in range(3):
            angle = j*tau/3 + side*.12
            m.tube("Разомкнутая окружность", [((r*cos(angle+t),r*sin(angle+t),.014),w)
                for t,r,w in ((-.64,.63,.01),(-.38,.67,.021),(.06,.68,.018),(.53,.69,.006))],
                "amber","Ripple")
    return names


def edit_bones(rig, extra):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name in extra:
        bone = rig.data.edit_bones.new(name)
        bone.head = (0,0,0)
        bone.tail = (0,1,0)
    bpy.ops.object.mode_set(mode="OBJECT")


def prepare_native(rig, base):
    parent = {}
    rests = {}
    for node in base.data["nodes"]:
        for k in node.get("children",[]):
            parent[base.data["nodes"][k]["name"]] = node["name"]
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
        if bone.name in base.nodes:
            rests[bone.name] = rests.get(parent.get(bone.name),Matrix.Identity(4)) @ transform(base.nodes[bone.name],{},0)
    return parent, rests


def pose_clip(rig, native, library, action_name, name, ice):
    parents, rests = native
    tracks = library.animation(action_name)
    duration = max(times[-1] for by_name in tracks.values() for times,_ in by_name.values())
    signature = name in ("Frost_Roar","Lich_Summon")
    length = max(1, round(float(duration)*30)) if not signature else 65
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    last = {}
    bone_names = rig.data.bones
    for frame in range(length+1):
        t = frame/length
        phase = tau*t
        wave = sin(pi*t)**2
        event = max(0,(t-.39)/.61) if name in ("Frost_Quake","Lich_Grave") else 0
        hit = sin(pi*event)
        global_raw = {}
        world = {}
        for bone in rig.pose.bones:
            tag = bone.name
            p = bone.parent
            if tag in rests:
                matrix = transform(library.nodes[tag],tracks.get(tag,{}),t*duration)
                if signature and tag in ("head","chest","upperarm.r","upperarm.l"):
                    turns = {"head":(-.28,0,0),"chest":(-.12,0,0),
                        "upperarm.r":(0,0,-.18),"upperarm.l":(0,0,.18)}
                    matrix @= Euler(tuple(k*wave for k in turns[tag])).to_matrix().to_4x4()
                global_raw[tag] = global_raw.get(parents.get(tag),Matrix.Identity(4)) @ matrix
                world[tag] = CONVERT @ global_raw[tag] @ rests[tag].inverted() @ CONVERT.inverted() @ bone.bone.matrix_local
            elif tag == "Cape":
                anchor = Vector((0,.33,2.675))
                wind = .31 if name == "Run" else .11
                swirl = Matrix.Translation(anchor) @ Euler((wind+.092*sin(phase),.071*sin(phase),.035)).to_matrix().to_4x4() @ Matrix.Translation(-anchor)
                world[tag] = world["chest"] @ bone_names["chest"].matrix_local.inverted() @ swirl
            elif tag == "Staff":
                wrist = world["handslot.r"].translation
                raising = wave if name in ("Lich_Bolt","Lich_Summon","Lich_Grave") else 0
                tip = Euler((.08+.68*raising+.5*(name=="Death")*t,-.17+.105*sin(phase),0)).to_quaternion()
                world[tag] = Matrix.LocRotScale(wrist,tip,Vector((1,1,1)))
            else:
                power = max(hit, .75*wave if signature else 0)
                if tag == "Ripple":
                    size = max(.001, power*(1.17+2.67*event))
                    world[tag] = Matrix.LocRotScale(Vector((0,-.62,.027)),Quaternion(),Vector((size,size,1)))
                else:
                    angle = int(tag[2:])*tau/9+phase*.57
                    radius = (1.06+event*1.88) if ice else (1.04+wave*.83)
                    z = (.13+hit*.53) if ice else (1.19+.41*sin(angle*2)+wave*.47)
                    pos = Vector((radius*cos(angle),radius*sin(angle)-.47,z))
                    size = max(.001,power if ice else .36+.85*power)
                    if name == "Death":
                        size *= max(.001,1-t)
                    world[tag] = Matrix.LocRotScale(pos,Euler((0,.29,angle)).to_quaternion(),Vector((size,)*3))
            basis = bone.bone.matrix_local.inverted()
            if p:
                basis = basis @ p.bone.matrix_local @ world[p.name].inverted()
            loc, orient, scale = (basis @ world[tag]).decompose()
            if orient.dot(last.get(tag,orient)) < 0:
                orient.negate()
            last[tag] = orient
            bone.location, bone.rotation_quaternion, bone.scale = loc, orient, scale
            for key in ("location","rotation_quaternion","scale"):
                bone.keyframe_insert(data_path=key,frame=frame,group=tag)
    slot = rig.animation_data.action_slot
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name,0,action).action_slot = slot
    return track


def studio(rig, tracks, key, ice):
    for track in tracks:
        track.mute = track.name != "Idle"
    rig.rotation_euler.z = -.13 if ice else .16
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Фон")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.126,.165,.247,1) if ice else (.17,.105,.224,1)
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = .43
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.037))
    ground=bpy.data.materials.new("Студия")
    ground.use_nodes=True
    ground.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.051,.081,.123,1) if ice else (.049,.033,.075,1)
    bpy.context.object.data.materials.append(ground)
    for point,power,color,size in [((-6,-6,9),2300,(.72,.87,1),6),((5,-4,7),1660,(1,.83,.68),5),
                                   ((1,5,7),2650,(.36,.64,1) if ice else (.73,.41,1),4)]:
        bpy.ops.object.light_add(type="AREA",location=point)
        obj=bpy.context.object
        obj.data.energy,obj.data.color,obj.data.size=power,color,size
        obj.rotation_euler=(-obj.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(3.25 if ice else -3.25,-13.6,6.45))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(Vector((0,0,2.49))-scene.camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera.data.type,scene.camera.data.ortho_scale="ORTHO",6.12
    scene.render.engine="BLENDER_EEVEE"
    scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage=1050,1050,100
    scene.render.filepath=str(OUT/(key+".png"))
    scene.frame_set(9)
    bpy.ops.render.render(write_still=True)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active=rig
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=="VIEW_3D":
                area.spaces.active.region_3d.view_perspective="CAMERA"
                area.spaces.active.overlay.show_overlays=False
                area.spaces.active.shading.type="MATERIAL"
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(key+".blend")),compress=True)


def build(ice):
    source, key = ("k_FrostGolem","m_frost_colossus") if ice else ("k_Skeleton_Golem","m_lich_king")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps=30
    bpy.context.scene.frame_start=0
    native_path=ROOT/"models"/(source+".glb")
    base=Glb(native_path)
    bpy.ops.import_scene.gltf(filepath=str(native_path))
    rig=next(obj for obj in bpy.context.scene.objects if obj.type=="ARMATURE")
    meshes=[obj for obj in bpy.context.scene.objects if obj.type=="MESH" and obj.find_armature()==rig
            and (ice or not (obj.name.endswith("_Body") or "_Arm" in obj.name))]
    for obj in list(bpy.context.scene.objects):
        if obj.type=="MESH" and obj not in meshes:
            bpy.data.objects.remove(obj,do_unlink=True)
    mesh_uv_recolor(meshes,ice)
    if not ice:
        cloak_underlying_armor(meshes)
    colors = ({
        "grey":("253047","64768a"),"dark":("15232c","53617b"),"hide":("227baf","78c8ee"),
        "stripe":("419ece","c8f6fa"),"amber":("086ea8","70eafa"),"ivory":("82b9d1","edfaff"),
    } if ice else {
        "cloth":("241332","624069"),"dark":("140f22","382c4b"),"mane":("22172a","4c2b54"),
        "trim":("6f4a2d","ca9f5d"),"ivory":("aa9272","eadeb7"),"amber":("6720b5","dfa5ff"),
    })
    m=Boss("Ледяной колосс" if ice else "Король-лич Морвен",(1,1,1),colors)
    if ice:
        frost_equipment(m)
    else:
        lich_robe(m)
        staff(m)
    extras=effects(m,ice)+["Ripple"]+([] if ice else ["Cape","Staff"])
    edit_bones(rig,extras)
    gear=NATIVE["add_parts"](rig,m)
    gear.name = "Ледяная корона, ядро и эффекты" if ice else "Мантия, корона, посох и руны Морвена"
    rig.animation_data_create()
    native=prepare_native(rig,base)
    clips=FROST if ice else LICH
    libraries={file: Glb(ROOT/"models"/f"a_lrg_{file}.glb") for _,file,_ in clips}
    tracks=[pose_clip(rig,native,libraries[file],action,clip,ice) for clip,file,action in clips]
    rig.scale=(1.07,1.07,1.07) if ice else (.92,.94,1.10)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [rig,gear,*meshes]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"models"/(key+".glb")),use_selection=True,
        export_format="GLB",export_animation_mode="NLA_TRACKS",export_force_sampling=True)
    studio(rig,tracks,key,ice)


def compare():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    for i, key in enumerate(("m_orc_warlord","m_frost_colossus","m_lich_king")):
        old = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT/"models"/(key+".glb")))
        added = set(bpy.data.objects)-old
        rig = next(obj for obj in added if obj.type=="ARMATURE")
        for track in rig.animation_data.nla_tracks:
            track.mute = True
        # Импортёр выставляет первый клип (Idle) как активный на оригинальном слоте.
        rig.location.x = (i-1)*5.05
        rig.rotation_euler.z = (.26,-.04,-.24)[i]
    ground=bpy.data.materials.new("Камень зала")
    ground.use_nodes=True
    ground.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.059,.057,.089,1)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.045))
    bpy.context.object.data.materials.append(ground)
    scene.world=bpy.data.worlds.new("Студия боссов")
    scene.world.use_nodes=True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.184,.169,.261,1)
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = .40
    for point,power,color in [((-8,-7,11),2950,(1,.81,.69)),((7,-8,10),2580,(.72,.87,1)),
                               ((0,6,9),3700,(.61,.66,1))]:
        bpy.ops.object.light_add(type="AREA", location=point)
        lamp=bpy.context.object
        lamp.data.energy,lamp.data.size,lamp.data.color=power,7,color
        lamp.rotation_euler=(-lamp.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(0,-18.3,6.45))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(Vector((0,0,2.43))-scene.camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera.data.type,scene.camera.data.ortho_scale="ORTHO",15.27
    scene.render.engine="BLENDER_EEVEE"
    scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage=1730,850,100
    scene.render.filepath=str(OUT/"boss-lineup.png")
    scene.frame_set(9)
    bpy.ops.render.render(write_still=True)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    TOOLS["packed_texture"].__globals__["SHOTS"]=OUT
    build(True)
    build(False)
    compare()


if __name__=="__main__":
    main()
