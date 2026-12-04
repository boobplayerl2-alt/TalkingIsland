"""Гхарр на скелете Orc Brute: свои доспехи, накидка, топор и рёв."""
import json
import struct
from math import cos, pi, sin, tau
from pathlib import Path
from runpy import run_path

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector


ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "shots" / "gharr"
KIT = run_path(str(ROOT / "tools" / "build-sand-golems.py"))
Golem = KIT["Golem"]
CONVERT = Matrix.Rotation(pi / 2, 4, "X")
CLIPS = (
    ("Idle", "a_lrg_melee", "Melee_2H_Idle"),
    ("Run", "a_lrg_move", "Running_A"),
    ("Gharr_Slash", "a_lrg_melee", "Melee_2H_Attack"),
    ("Gharr_Slam", "a_lrg_melee", "Melee_2H_Slam"),
    ("Gharr_Roar", "a_lrg_melee", "Melee_2H_Idle"),
    ("Death", "a_lrg_general", "Death_A"),
)
GRIP_SPACING = .76
# Левая кисть держит древко ближе к лезвию, правая — у конца рукояти.
UPPER_GRIP = .22
# Центры обхвата в локальных координатах кистей Orc Brute.
PALM_CENTER = {"r": Vector((0,0,.025)), "l": Vector((.055,0,.155))}
FPS = 60
IMPACT = Vector((.41,-4.25,0))


class Glb:
    def __init__(self, path):
        blob = path.read_bytes()
        size = struct.unpack_from("<I", blob, 12)[0]
        self.data = json.loads(blob[20:20 + size])
        self.binary = blob[28 + size:]
        self.nodes = {node["name"]: node for node in self.data["nodes"]}

    def access(self, index):
        accessor = self.data["accessors"][index]
        view = self.data["bufferViews"][accessor["bufferView"]]
        stride = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[accessor["type"]]
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        return np.frombuffer(self.binary, dtype="<f4", count=stride * accessor["count"],
                             offset=offset).reshape(-1, stride)

    def animation(self, name):
        anim = next(a for a in self.data["animations"] if a["name"] == name)
        tracks = {}
        for channel in anim["channels"]:
            target = channel["target"]
            bone = self.data["nodes"][target["node"]]["name"]
            sampler = anim["samplers"][channel["sampler"]]
            tracks.setdefault(bone, {})[target["path"]] = (
                self.access(sampler["input"])[:, 0], self.access(sampler["output"]),
            )
        return tracks


def rotation(raw):
    return Quaternion((raw[3], *raw[:3]))


def transform(node, tracks, time):
    values = {key: node.get(key, default) for key, default in (
        ("translation", (0, 0, 0)), ("rotation", (0, 0, 0, 1)), ("scale", (1, 1, 1)),
    )}
    for key, (times, data) in tracks.items():
        right = min(np.searchsorted(times, time, side="right"), len(times) - 1)
        left = max(0, right - 1)
        t = 0 if times[left] == times[right] else np.clip((time - times[left]) / (times[right] - times[left]), 0, 1)
        values[key] = (rotation(data[left]).slerp(rotation(data[right]), t) if key == "rotation"
                       else data[left] * (1 - t) + data[right] * t)
    orient = values["rotation"]
    return Matrix.LocRotScale(Vector(values["translation"]),
                              orient if isinstance(orient, Quaternion) else rotation(orient),
                              Vector(values["scale"]))


def tint_brute(meshes):
    source = meshes[0].data.materials[0]
    original = next(node for node in source.node_tree.nodes if node.type == "TEX_IMAGE")
    w, h = original.image.size
    pixels = np.array(original.image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    r, g, b = [pixels[:, :, i].copy() for i in range(3)]
    skin = (g > r + .042) & (g > b + .06)
    iron = (b >= r - .06) & (r >= g - .07) & (r + g + b < 2.63)
    leather = (r > b + .10) & (r > g + .039) & ~skin & ~iron
    pixels[skin, :3] *= np.array([.78, .68, .69])
    pixels[iron, :3] *= np.array([.61, .65, .71])
    pixels[leather, :3] *= np.array([.85, .68, .62])
    KIT["packed_texture"].__globals__["SHOTS"] = SHOTS
    original.image = KIT["packed_texture"]("Гхарр — атлас Orc Brute",
        np.flip(np.uint8(np.clip(pixels[:, :, :3], 0, 1) * 255), axis=0))
    for mesh in meshes:
        for p in mesh.data.polygons:
            p.use_smooth = True


def remove_topknot(head):
    mesh = head.data
    points = [head.matrix_world @ v.co for v in mesh.vertices]
    neighbors = [set() for _ in points]
    welded = {}
    for i, point in enumerate(points):
        key = tuple(round(v,5) for v in point)
        j = welded.setdefault(key,i)
        neighbors[i].add(j)
        neighbors[j].add(i)
    for edge in mesh.edges:
        i,j = edge.vertices
        neighbors[i].add(j)
        neighbors[j].add(i)
    remaining = set(range(len(points)))
    trim = []
    while remaining:
        stack = [remaining.pop()]
        component = []
        while stack:
            i = stack.pop()
            component.append(i)
            new = neighbors[i] & remaining
            remaining.difference_update(new)
            stack.extend(new)
        xs = [points[i].x for i in component]
        if min(points[i].z for i in component) > 3.72 and max(xs)-min(xs) < .27:
            trim.extend(component)
    edit = bmesh.new()
    edit.from_mesh(mesh)
    edit.verts.ensure_lookup_table()
    bmesh.ops.delete(edit,geom=[edit.verts[i] for i in trim],context="VERTS")
    edit.to_mesh(mesh)
    edit.free()


def gear(m):
    # Шлем открыт спереди. Скошенный козырёк, окантовка и рога сидят на одной кости.
    rings = []
    for z, width, depth in ((3.805,.50,.405),(3.923,.565,.451),(4.103,.54,.408),
                            (4.248,.421,.317),(4.322,.245,.224),(4.359,.08,.096)):
        rings.append([(width*cos(a*tau/16), .045+depth*sin(a*tau/16), z+.058*cos(2*a*tau/16))
                      for a in range(16)])
    m.rings("Кованый шлем",rings,"grey","head")
    for side in (-1, 1):
        m.tube("Бронзовая окантовка шлема", [((0,-.415,3.911),.055),
            ((side*.253,-.395,3.868),.057),((side*.447,-.290,3.882),.059),
            ((side*.556,-.154,3.927),.06),((side*.563,.049,3.985),.043)],"trim","head")
        m.tube("Бараньи рога", [((side*.53,.043,3.966),.15),((side*.68,.108,3.995),.155),
            ((side*.815,.185,4.087),.138),((side*.891,.269,4.224),.096),
            ((side*.884,.315,4.385),.051),((side*.822,.305,4.499),.008)],"ivory","head")
        m.gem("Заклёпка шлема",(side*.431,-.324,3.952),(.045,.037,.043),"trim","head",2)
    # Гребень состоит из широких перьев, направленных назад.
    for i, z in enumerate((4.48,4.632,4.565)):
        for side in (-1, 1):
            m.tube("Красное перо", [((side*.026,.109+i*.078,4.281),.067),
                ((side*.096,.198+i*.099,4.372),.074),
                ((side*.141,.318+i*.073,z),.018),((side*.175,.427+i*.065,z-.017),.006)],
                "cloth","head")
    for part in m.parts:
        part.data.transform(Matrix.Translation((0,-.309,-.167)))
    m.gem("Правый наплечник",(-.926,-.075,2.800),(.461,.493,.344),"dark","upperarm.r",3)
    m.tube("Кант наплечника",[((-1.328,-.259,2.703),.051),((-1.203,-.419,2.763),.067),
        ((-.942,-.544,2.754),.065),((-.703,-.478,2.658),.046)],"trim","upperarm.r")
    for x,z in ((-1.210,2.969),(-1.011,3.075),(-.794,3.057)):
        m.crystal((x,-.098,z),(x-.061,-.076,z+.226),.126,"grey","upperarm.r")
    m.tube("Застёжка плаща", [((-.57,-.41,2.832),.086),((-.415,-.614,2.690),.081),
        ((-.201,-.718,2.601),.068),((.037,-.677,2.626),.060)], "bristle","chest")
    m.gem("Застёжка-личина",(-.324,-.707,2.662),(.157,.071,.167),"trim","chest",2)
    m.gem("Красный камень на застёжке",(-.319,-.759,2.672),(.073,.032,.087),"cloth","chest",1)
    tabard = [(-.237,-.469,1.094),(-.138,-.567,1.062),(0,-.598,1.082),(.151,-.563,1.061),(.233,-.458,1.132),
              (-.244,-.388,.653),(-.13,-.496,.551),(0,-.523,.619),(.127,-.495,.557),(.246,-.393,.681)]
    faces = [(i,i+1,i+6,i+5) for i in range(4)]
    m.mesh("Выцветшая боевая ткань",tabard+tabard,faces+[
        tuple(index+len(tabard) for index in reversed(face)) for face in faces],"cloth","hips",smooth=True)
    m.trace("Плетёный край ткани",[(-.159,-.538,1.018),(-.131,-.526,.872),
        (-.165,-.505,.651)],.033,"trim","hips")
    # Непрерывное полотнище с волнами по всей ширине, вместо отдельных плит.
    points = []
    for i in range(8):
        t = i / 7
        for j in range(13):
            u = j/6 - 1
            x = u * (.64 + .31 * t)
            y = .317 + .405*t + .146*cos(u*pi*.88) + (.018+.063*t)*cos(3.2*pi*u + 1.1*t)
            z = 2.913 - 2.574*t + .108*u + .15*t**5*cos(u*pi*2.7)
            points.append((x,y,z))
    faces = [(13*i+j,13*i+j+1,13*i+j+14,13*i+j+13) for i in range(7) for j in range(12)]
    m.mesh("Единый плащ из кожи и меха",points+points,faces+[
        tuple(index+len(points) for index in reversed(face)) for face in faces],"mane","Cloak",smooth=True)
    for j in range(12):
        x = (j-5.5)*.11
        z = 2.84+.083*cos(j*.7)
        m.tube("Прядь меха", [((x,.379,z+.164),.117),
            ((x*1.16,.517,z+.059),.114),((x*1.23,.592,z-.146),.07),
            ((x*1.31,.632,z-.243-.06*sin(j)),.008)],"ivory" if j%5==1 else "mane","Cloak")


def head_profile(m, name, profile, bone):
    for sign in (-1,1):
        outer=[(sign*x,0,z) for x,z in profile]
        center = Vector((sign*.405,0,1.094))
        verts = []
        for layer,y in ((.93,-.079),(1,-.037),(1,.037),(.93,.079)):
            verts.extend([tuple(Vector(p)*layer+center*(1-layer)+Vector((0,y,0))) for p in outer])
        n=len(outer)
        faces=[tuple(reversed(range(n))),tuple(range(3*n,4*n))]
        for k in range(3):
            faces.extend((k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for i in range(n))
        m.mesh(name,verts,faces,"grey",bone,smooth=False)
        for skin in (-1,1):
            a,b = [],[]
            for idx in range(3,10):
                x,z=profile[idx]
                a.append((sign*x,-skin*.045,z))
                b.append((sign*(x*.91+.405*.09),-skin*.087,z*.91+1.094*.09))
            m.mesh("Полированная кромка",a+b,[(j,j+1,j+8,j+7) for j in range(6)],"ivory",bone)
        for depth in (-.087,.087):
            m.trace("Бронзовая насечка на лезвии",[(sign*.25,depth,1.004),(sign*.47,depth,1.115),
                (sign*.42,depth,1.247),(sign*.573,depth,1.357)],.039,"trim",bone)


def weapon(m):
    m.tube("Древко", [((0,0,-1.036),.056),((0,0,-.937),.070),((0,0,.808),.061),
        ((0,0,1.431),.098)],"bristle","Axe")
    for z in (-.934,.671,1.404):
        m.tube("Латунная втулка", [((0,0,z-.032),.079),((0,0,z+.04),.079)],"trim","Axe")
    for z in (UPPER_GRIP,UPPER_GRIP-GRIP_SPACING):
        m.tube("Кожаная обмотка рукояти", [((0,0,z-.22),.067),((0,0,z-.18),.072),
            ((0,0,z+.18),.072),((0,0,z+.22),.067)],"dark","Axe")
    profile = [(0,.764),(.315,.75),(.501,.692),(.68,.601),(.821,.715),(.912,.906),
               (.946,1.115),(.915,1.318),(.835,1.506),(.704,1.609),
               (.565,1.484),(.40,1.386),(0,1.401)]
    head_profile(m,"Два лезвия топора",profile,"Axe")
    m.gem("Бронзовый узел топора",(0,-.103,1.105),(.167,.051,.172),"trim","Axe",2)
    m.gem("Знак племени на топоре",(0,-.152,1.1),(.083,.017,.089),"cloth","Axe",1)
    points = []
    for i in range(8):
        t = i/7
        x, y = .07+.442*t, .073+.105*sin(t*pi)
        z = .8-.384*t+.062*sin(tau*t)
        points.extend(((x,y,z+.092*(1-t*.37)),(x,y+.027,z-.106*(1-t*.18))))
    faces = [(i,i+1,i+3,i+2) for i in range(0,14,2)]
    m.mesh("Рваный красный вымпел",points+points,faces+[
        tuple(index+len(points) for index in reversed(f)) for f in faces],"cloth","Banner",smooth=True)


def add_parts(rig, m):
    bpy.ops.object.select_all(action="DESELECT")
    for part in m.parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = m.parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = "Доспехи и вооружение Гхарра"
    obj.parent = rig
    obj.modifiers.new("Скелет", "ARMATURE").object = rig
    return obj


def smoothstep(start, end, time):
    weight = max(0, min(1, (time-start)/(end-start)))
    return weight*weight*(3-2*weight)


def interpolate_keys(keys, time):
    for (start, first), (end, last) in zip(keys, keys[1:]):
        if time <= end:
            return Vector(first).lerp(Vector(last), smoothstep(start, end, time))
    return Vector(keys[-1][1])


def aim_bone(pose, old_end, new_start, new_end):
    aim = (old_end-pose.translation).rotation_difference(new_end-new_start)
    rotated = aim.to_matrix().to_4x4() @ pose
    rotated.translation = new_start
    return rotated


def place_hands(poses, name, t, release_pose):
    right, left = (poses["handslot."+side]@PALM_CENTER[side] for side in ("r", "l"))
    carry = Vector((.86, -.26, .43)).normalized()
    forward = Vector((0,-1,0))
    up = Vector((0,0,1))
    center = (right+left)*.5
    # Штатный Slam сделан для двух кулаков: кисти сходятся вместе.
    # Поэтому сохраняем работу корпуса, а топору задаём собственную дугу.
    if name == "Gharr_Slam":
        direction = interpolate_keys(((0,carry),(.13,(.85,-.13,.53)),
            (.24,(.58,.65,.49)),(.29,(.46,-.61,.64)),(.37,(.40,-.91,-.02)),
            (.62,(.49,-.87,-.02)),(.83,(.82,-.12,.52)),(1,carry)), t).normalized()
        edge_down = (-.29,-.13,1)
        face = interpolate_keys(((0,forward),(.29,forward),(.36,edge_down),
            (.66,edge_down),(.87,forward)),t)
        center = center.lerp(Vector((0,-.98,1.66)), max(0,1-min(t,1-t)*9))
        center.z += .16*smoothstep(.30,.38,t)*(1-smoothstep(.63,.78,t))
    elif name == "Gharr_Slash":
        direction = interpolate_keys(((0,carry),(.20,(.58,-.38,.69)),(.30,carry),
            (.40,(.87,-.47,.15)),(.54,(.73,-.60,.31)),(1,carry)),t).normalized()
        face = forward
    elif name == "Death":
        direction = interpolate_keys(((0,carry),(.28,(.82,-.41,.4)),
            (.52,(.91,-.32,.19))),t).normalized()
        face = forward
        left_hold = 1-smoothstep(.08,.22,t)
        right_hold = 1-smoothstep(.43,.58,t)
        center = (right+direction*GRIP_SPACING*.5).lerp(Vector((0,-.98,1.66)),left_hold)
    else:
        direction, face = carry, forward
    y = (face-direction*face.dot(direction)).normalized()
    x = y.cross(direction).normalized()

    arms = []
    for side, sign in (("r",-1),("l",1)):
        upper, lower, wrist, hand, slot = (".".join((part,side)) for part in
            ("upperarm","lowerarm","wrist","hand","handslot"))
        shoulder, elbow, joint = (poses[tag].translation for tag in (upper,lower,wrist))
        palm = poses[slot]@PALM_CENTER[side]
        # Оси оружейных слотов проходят через закрытые кисти вдоль -Y.
        slot_axis = -poses[slot].to_3x3().col[1]
        swing = slot_axis.rotation_difference(-direction)
        if side == "l":
            swing = Quaternion(-direction,.37)@swing
        offset = swing @ (joint-palm)
        reach = ((elbow-shoulder).length, (joint-elbow).length)
        arms.append((upper,lower,wrist,hand,slot,shoulder,elbow,joint,palm,
                     direction*(sign*GRIP_SPACING*.5)+offset,swing,reach))
    if name == "Death":
        arms = arms[:1] + (arms[1:] if left_hold else [])

    # Общий сдвиг оружия сохраняет разнос рук даже у предела выпрямления.
    for _ in range(8):
        for i, (*_, shoulder, elbow, joint, palm, grip, swing, reach) in enumerate(arms):
            delta = center+grip-shoulder
            maximum = sum(reach)-.025
            if delta.length > maximum:
                correction = left_hold if name == "Death" and i == 1 else 1
                center -= delta.normalized()*(delta.length-maximum)*correction

    for upper,lower,wrist,hand,slot,shoulder,elbow,joint,palm,grip,swing,reach in arms:
        new_joint = center+grip
        axis = (new_joint-shoulder).normalized()
        dist = (new_joint-shoulder).length
        a,b = reach
        along = (a*a-b*b+dist*dist)/(2*dist)
        pole = elbow-shoulder
        bend = (pole-axis*pole.dot(axis)).normalized()
        new_elbow = shoulder+axis*along+bend*np.sqrt(max(0,a*a-along*along))
        blend = 1
        if name == "Death":
            blend = left_hold if slot.endswith(".l") else right_hold
        poses[upper] = poses[upper].lerp(aim_bone(poses[upper],elbow,shoulder,new_elbow),blend)
        poses[lower] = poses[lower].lerp(aim_bone(poses[lower],joint,new_elbow,new_joint),blend)
        delta = swing.to_matrix().to_4x4()
        delta.translation = new_joint-swing@joint
        for tag in (wrist,hand,slot):
            poses[tag] = poses[tag].lerp(delta@poses[tag],blend)
    origin = center+direction*(GRIP_SPACING*.5-UPPER_GRIP)
    if release_pose is not None and t > .43:
        # Топор падает рядом с орком и остаётся лежать на земле.
        fall = smoothstep(.43,.75,t)
        flat = Vector((.62,-.78,0)).normalized()
        landing = release_pose.translation + Vector((-.48,-.56,0))
        landing.z = .14
        origin = release_pose.translation.lerp(landing,fall)
        turn = Matrix((up.cross(flat),up,flat)).transposed().to_quaternion()
        return Matrix.LocRotScale(origin,release_pose.to_quaternion().slerp(turn,fall),Vector((1,1,1)))
    return Matrix.LocRotScale(origin, Matrix((x,y,direction)).transposed().to_quaternion(), Vector((1,1,1)))


def sample_clip(source, rig, parent, rests, name, animation, extra):
    tracks = source.animation(animation)
    duration = max(times[-1] for by_name in tracks.values() for times,_ in by_name.values())
    length = max(1, round(float(duration)*FPS))
    if name == "Gharr_Roar":
        length = round(FPS*61/30)
    others = extra["parts"]
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    fixed = {}
    release_pose = None
    for frame in range(length+1):
        time = frame/length * duration
        t = frame/length
        phase = tau*t
        roar = sin(pi*t)**2 if name=="Gharr_Roar" else 0
        native, poses = {}, {}
        for bone in rig.pose.bones:
            tag = bone.name
            parent_tag = bone.parent.name if bone.parent else None
            if tag in rests:
                use_track = tracks.get(tag,{})
                src = source.nodes[tag]
                at = time
                if name=="Run" and extra["upper"](tag):
                    src = extra["idle"].nodes[tag]
                    use_track = extra["idle_tracks"].get(tag,{})
                    at = t * extra["idle_duration"]
                local = transform(src,use_track,at)
                if roar and tag in ("chest","head"):
                    local @= Euler(((-.08 if tag=="chest" else -.29)*roar,0,.066*sin(phase)*roar)).to_matrix().to_4x4()
                native[tag] = native.get(parent[tag],Matrix.Identity(4)) @ local
                poses[tag] = CONVERT @ native[tag] @ rests[tag].inverted() @ CONVERT.inverted() @ bone.bone.matrix_local
            elif tag == "Axe":
                poses[tag] = place_hands(poses,name,t,release_pose)
                if name == "Death" and t <= .43:
                    release_pose = poses[tag].copy()
            elif tag == "Banner":
                poses[tag] = poses["Axe"] @ Euler((.14*sin(phase*2),.12*sin(phase),.30*sin(phase)*(.4+t))).to_matrix().to_4x4()
            elif tag == "Cloak":
                inherited = poses["chest"] @ rig.data.bones["chest"].matrix_local.inverted() @ bone.bone.matrix_local
                poses[tag] = inherited @ Euler((-.19*sin(phase)*(1 if name=="Run" else .45),.10*sin(phase),0)).to_matrix().to_4x4()
            else:
                after = max(0,(t-.35)/.65) if name=="Gharr_Slam" else 0
                strength = sin(pi*after)
                j = others[tag]
                if tag == "Shockwave":
                    scale = max(.001,after*4.8) if strength > .001 else .001
                    poses[tag] = Matrix.LocRotScale(IMPACT+Vector((0,0,.031)),Quaternion(),
                        Vector((scale,scale,max(.001,strength)))) @ bone.bone.matrix_local
                else:
                    angle, speed = j
                    radius = (.52+1.96*after)*speed
                    p = IMPACT+Vector((cos(angle)*radius,sin(angle)*radius,.041+strength*(.21+.30*speed)))
                    poses[tag] = Matrix.LocRotScale(p,Quaternion(),Vector((max(.001,strength*.76),)*3)) @ bone.bone.matrix_local
        for bone in rig.pose.bones:
            tag = bone.name
            parent_tag = bone.parent.name if bone.parent else None
            rest_parent = bone.parent.bone.matrix_local if bone.parent else Matrix.Identity(4)
            parent_pose = poses[parent_tag] if parent_tag else Matrix.Identity(4)
            basis = bone.bone.matrix_local.inverted() @ rest_parent @ parent_pose.inverted() @ poses[tag]
            location, rotate, scale = basis.decompose()
            if rotate.dot(fixed.get(tag, rotate)) < 0:
                rotate.negate()
            fixed[tag] = rotate
            bone.location, bone.rotation_quaternion, bone.scale = location, rotate, scale
            for attr in ("location","rotation_quaternion","scale"):
                bone.keyframe_insert(data_path=attr,frame=frame,group=tag)
    slot = rig.animation_data.action_slot
    rig.animation_data.action = None
    layer = rig.animation_data.nla_tracks.new()
    layer.name = name
    strip = layer.strips.new(name,0,action)
    strip.action_slot = slot
    return layer


def studio(rig,layers):
    scene = bpy.context.scene
    rig.rotation_euler.z = .13
    for key, layer in layers.items():
        layer.mute = key != "Idle"
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.038))
    ground = bpy.data.materials.new("Фон")
    ground.use_nodes = True
    ground.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.046,.034,.052,1)
    bpy.context.object.data.materials.append(ground)
    scene.world = bpy.data.worlds.new("Свет сцены")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.132,.118,.15,1)
    for at,power,color,size in [((-6,-6,9),2200,(1,.79,.60),5),
                               ((5,-4,7),1880,(.64,.78,1),5),
                               ((-.5,5,7),2750,(1,.51,.33),4)]:
        bpy.ops.object.light_add(type="AREA",location=at)
        lamp = bpy.context.object
        lamp.data.energy, lamp.data.color, lamp.data.size = power,color,size
        lamp.rotation_euler = (-lamp.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(-3.75,-12.8,5.6))
    camera = bpy.context.object
    scene.camera = camera
    camera.rotation_euler = (Vector((-.20,-.085,2.24))-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.type, camera.data.ortho_scale = "ORTHO",5.68
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage = 1120,1120,100
    scene.render.filepath = str(SHOTS/"preview.png")
    scene.frame_set(round(FPS*.3))
    bpy.ops.wm.save_as_mainfile(filepath=str(SHOTS/"m_orc_warlord.blend"))
    bpy.ops.render.render(write_still=True)
    for key, layer in layers.items():
        layer.mute = key != "Gharr_Slam"
    camera.data.ortho_scale = 7.68
    scene.render.resolution_percentage = 65
    length = round(layers["Gharr_Slam"].strips[0].frame_end)
    scene.frame_set(round(length*.43))
    scene.render.filepath = str(SHOTS/"impact.png")
    bpy.ops.render.render(write_still=True)
    scene.frame_start,scene.frame_end,scene.frame_step = 0,length,FPS//15
    scene.render.fps = 15
    scene.render.image_settings.media_type = "VIDEO"
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.filepath = str(SHOTS/"gharr-slam")
    bpy.ops.render.render(animation=True)


def main():
    SHOTS.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 0
    path = ROOT/"models"/"k_OrcBrute.glb"
    base = Glb(path)
    bpy.ops.import_scene.gltf(filepath=str(path))
    rig = next(o for o in bpy.data.objects if o.type=="ARMATURE")
    meshes = [o for o in bpy.data.objects if o.type=="MESH" and o.find_armature()==rig]
    for obj in list(bpy.data.objects):
        if obj.type=="MESH" and obj not in meshes:
            bpy.data.objects.remove(obj,do_unlink=True)
    tint_brute(meshes)
    remove_topknot(next(obj for obj in meshes if obj.name=="OrcBrute_Head"))
    m = Golem("Доспехи Гхарра",(1,1,1), {
        "grey":("252529","686e73"),"dark":("17191e","4c535a"),"cloth":("622323","bf4534"),
        "bristle":("33251e","73513a"),"mane":("61412e","ac7952"),
        "trim":("825326","d0a458"),"ivory":("b99960","f1d9a1"),
    })
    gear(m)
    weapon(m)
    particles = KIT["make_effects"](m)
    # Остальные кости и веса принадлежат оригинальному большому скелету.
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, pos, parent_name in [("Axe",(0,0,0),None),("Banner",(0,0,0),"Axe"),
                                   ("Cloak",(0,.317,2.857),"chest"),("Shockwave",(0,0,0),None)] + [
        (name,(0,0,0),None) for name,_,_ in particles
    ]:
        bone = rig.data.edit_bones.new(name)
        bone.head = pos
        bone.tail = Vector(pos)+Vector((0,1,0))
        if parent_name:
            bone.parent = rig.data.edit_bones[parent_name]
    bpy.ops.object.mode_set(mode="OBJECT")
    additions = add_parts(rig,m)
    rig.animation_data_create()
    parent, rests = {}, {}
    for p,node in enumerate(base.data["nodes"]):
        for c in node.get("children",[]):
            parent[base.data["nodes"][c]["name"]] = node["name"]
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
        name = bone.name
        if name in base.nodes:
            rests[name] = rests.get(parent.get(name),Matrix.Identity(4)) @ transform(base.nodes[name],{},0)
    libraries = {key:Glb(ROOT/"models"/(key+".glb")) for _,key,_ in CLIPS}
    idle = libraries["a_lrg_melee"]
    idle_tracks = idle.animation("Melee_2H_Idle")
    extras = {"idle":idle,"idle_tracks":idle_tracks,
        "idle_duration":max(times[-1] for channels in idle_tracks.values() for times,_ in channels.values()),
        "upper":lambda tag: tag.startswith(("upperarm","lowerarm","wrist","hand")),
        "parts":{**{tag:(angle,speed) for tag,angle,speed in particles},"Shockwave":None}}
    layers = {name: sample_clip(libraries[key],rig,parent,rests,name,animation,extras)
              for name,key,animation in CLIPS}
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [rig, additions, *meshes]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"models"/"m_orc_warlord.glb"),use_selection=True,
        export_format="GLB",export_animation_mode="NLA_TRACKS",export_force_sampling=True)
    studio(rig,layers)


if __name__=="__main__":
    main()
