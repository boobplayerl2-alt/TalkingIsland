"""Собирает два прототипа для каталога: blender -b --python tools/build-winged-heroes.py."""

import math
from pathlib import Path

import bpy


OUT = Path(__file__).resolve().parents[1] / "models" / "catalog"


def pigment(name, rgb):
    def linear(channel):
        return channel / 12.92 if channel <= .04045 else ((channel + .055) / 1.055) ** 2.4

    color = tuple(linear(int(rgb[i:i+2], 16) / 255) for i in (0, 2, 4))
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .79
    return mat


class Hero:
    def __init__(self, archer):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.archer = archer
        self.meshes = []
        colors = {
            "skin": "EFB180", "pink": "C17B60", "eye": "363033", "hair": "DED8D4",
            "hair_shadow": "ABA7AC", "belt": "594032", "boot": "705044", "sole": "493730",
            "gold": "C89445", "light_gold": "F0C576", "wing": "EFE5CE", "quill": "BCC6CC",
            "plate": "556178" if archer else "344446", "edge": "8492AA" if archer else "536666",
            "cloth": "A94F39" if archer else "D69234", "hem": "F4DFB5",
            "pants": "C8AD8D" if archer else "3C3941", "blue": "80B1BE",
        }
        self.mat = {key: pigment(key, color) for key, color in colors.items()}

    def attach(self, obj, key, bone):
        obj.data.materials.append(self.mat[key])
        obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)), 1, "REPLACE")
        self.meshes.append(obj)

    def block(self, point, size, key, bone, bevel=.03, angle=0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=point, rotation=(0, angle, 0))
        obj = bpy.context.object
        obj.dimensions = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        if bevel:
            modifier = obj.modifiers.new("Фаска", "BEVEL")
            modifier.width = bevel
            modifier.segments = 1
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        self.attach(obj, key, bone)

    def facet(self, point, size, key, bone, detail=1, angle=0):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1,
                                             location=point, rotation=(0, angle, 0))
        obj = bpy.context.object
        obj.scale = size
        self.attach(obj, key, bone)

    def face(self, contour, depth, thickness, key, bone, ridge=.035):
        # Профиль в плоскости XZ, выпуклая грань спереди и плоская спинка.
        n = len(contour)
        if sum(x*z1 - x1*z for (x,z), (x1,z1) in zip(contour, contour[1:]+contour[:1])) < 0:
            contour = contour[::-1]
        center = tuple(sum(p[axis] for p in contour) / n for axis in (0, 1))
        verts = [(x, y, z) for y in (depth, depth + thickness) for x, z in contour]
        verts.append((center[0], depth-ridge, center[1]))
        faces = [(2*n, i, (i+1) % n) for i in range(n)]
        faces += [(i, n+i, n+(i+1) % n, (i+1) % n) for i in range(n)]
        faces.append(tuple(reversed(range(n, 2*n))))
        data = bpy.data.meshes.new(bone)
        data.from_pydata(verts, [], faces)
        obj = bpy.data.objects.new(bone, data)
        bpy.context.collection.objects.link(obj)
        self.attach(obj, key, bone)

    def head(self):
        self.block((0, -.01, 1.255), (.47, .40, .455), "skin", "Head", .084)
        self.facet((0, .076, 1.45), (.313, .24, .272), "hair_shadow", "Head", 2)
        self.facet((0, -.023, 1.49), (.31, .23, .216), "hair", "Head", 2)
        for side in (-1, 1):
            self.face([(side*x, z) for x, z in [(.178, 1.37), (.341, 1.415), (.31, 1.31), (.232, 1.26)]],
                      -.102, .093, "skin", "Head")
            self.block((side*.094, -.216, 1.283), (.040, .012, .066), "eye", "Head", .009)
            self.block((side*.094, -.215, 1.344), (.075, .016, .023), "belt", "Head", .006, side*.17)
        self.facet((0, -.217, 1.235), (.034, .034, .033), "skin", "Head")
        self.face([(-.047, 1.183), (.004, 1.17), (.048, 1.185), (.024, 1.164), (-.025, 1.162)],
                  -.213, .013, "pink", "Head", .002)

        locks = [(-.299, 1.39), (-.232, 1.58), (-.09, 1.674), (.12, 1.615), (.018, 1.48), (-.147, 1.343),
                 (-.126, 1.455)]
        self.face(locks, -.244, .145, "hair", "Head", .073)
        self.face([(.013, 1.50), (.107, 1.632), (.255, 1.575), (.284, 1.432), (.221, 1.357), (.162, 1.493)],
                  -.171, .132, "hair", "Head", .038)
        if self.archer:
            for i in range(5):
                self.facet((.235 + .008*i, -.075 - .015*i, 1.273 - .061*i),
                           (.052-.005*i, .056, .054), "hair" if i % 2 == 0 else "hair_shadow", "Head", 1, (-1)**i*.42)
            self.block((.272, -.139, .991), (.047, .065, .027), "gold", "Head", .006)
        else:
            self.face([(-.118, 1.581), (-.085, 1.75), (.083, 1.65), (.12, 1.596)],
                      -.042, .12, "hair", "Head")

    def outfit(self):
        self.block((0, 0, .754), (.50, .315, .449), "plate", "Body", .063)
        self.block((0, -.012, .524), (.47, .325, .095), "belt", "Body", .015)
        self.block((0, -.189, .527), (.12, .036, .107), "gold", "Body", .016)
        self.block((0, -.212, .529), (.066, .018, .059), "belt", "Body", .007)
        self.face([(-.196,.507), (.197,.507), (.165,.32), (.036,.267), (-.148,.331)], -.167, .055, "cloth", "Body", .018)
        self.face([(-.148,.385), (.032,.309), (.164,.371), (.159,.337), (.037,.287), (-.147,.353)], -.185, .015, "hem", "Body", .006)
        if self.archer:
            self.face([(-.238,.923), (-.138,1.02), (.139,1.012), (.241,.915), (.16,.866), (.018,.896), (-.136,.859)],
                      -.164, .066, "cloth", "Body")
            self.block((.16, -.181, .66), (.047, .035, .29), "belt", "Body", .009, .47)
        else:
            self.block((0, -.167, .891), (.38, .042, .077), "edge", "Body", .014)
            self.face([(-.075,.766), (-.053,.795), (0,.829), (.053,.795), (.075,.766)], -.181, .02, "gold", "Body", .008)

        for side, arm, leg in [(-1, "Arm.L", "Leg.L"), (1, "Arm.R", "Leg.R")]:
            self.block((side*.144, 0, .306), (.204, .246, .301), "pants", leg, .047, side*.08)
            self.block((side*.146, -.044, .111), (.214, .308, .194), "boot", leg, .038)
            self.block((side*.146, -.06, .038), (.224, .322, .063), "sole", leg, .019)
            self.block((side*.144, -.025, .201), (.211, .241, .045), "gold", leg, .009)
            self.block((side*.316, 0, .811), (.155, .226, .269), "hem" if self.archer else "edge", arm, .031, side*-.20)
            self.block((side*.30, -.01, .887), (.222, .256, .129), "plate", arm, .036, side*-.24)
            self.block((side*.343, -.018, .725), (.151, .208, .112), "gold" if not self.archer else "belt", arm, .021, side*-.16)
            self.facet((side*.352, -.034, .657), (.093, .102, .108), "boot", arm, 2)

    def shield(self):
        poly = [(.24,.927), (.43,.951), (.56,.834), (.54,.615), (.482,.489), (.409,.453),
                (.287,.531), (.231,.679), (.218,.831)]
        self.face(poly, -.19, .09, "gold", "Arm.R", .026)
        self.face([(.39 + (x-.39)*.84, .714 + (z-.714)*.88) for x, z in poly],
                  -.222, .044, "plate", "Arm.R", .03)
        self.face([(.30,.674), (.339,.733), (.396,.772), (.446,.731), (.477,.67)],
                  -.256, .021, "light_gold", "Arm.R", .005)
        self.block((.392,-.256,.647), (.179,.025,.018), "gold", "Arm.R", .004)

    def bow(self):
        profile = [(.36,.993), (.485,.928), (.54,.79), (.463,.661), (.48,.518), (.352,.434)]
        for i, ((x0,z0), (x1,z1)) in enumerate(zip(profile, profile[1:])):
            width = .022 if i == 2 else .018
            self.face([(x0-width,z0), (x1-width,z1), (x1+width,z1), (x0+width,z0)],
                      -.169, .055, "blue" if i in (1, 3) else "boot", "Arm.R", .009)
        self.block((.356,-.144,.714), (.009,.008,.56), "hem", "Arm.R", 0, .014)

    def wing(self):
        side = 1 if self.archer else -1
        # Перья перекрываются в два ряда. Внешние концы вытянуты вниз.
        for row, count in [(0, 7), (1, 6)]:
            for i in range(count):
                x = .255 + i*(.093 if row else .087)
                z = 1.018 + math.sin(i/(count-1)*2.1)*.202 + row*.074
                span = .095 + .041*i if row else .165 + .051*i
                length = (.178 + i*.035) if row else (.31 + i*.067)
                outline = [(x-.026,z), (x+.066,z+.054), (x+span*.85,z-length*.27),
                           (x+span,z-length), (x+span*.50,z-length*.84), (x-.018,z-.104)]
                self.face([(side*a,b) for a,b in outline], .205-row*.081, .043,
                          "wing" if row or i % 3 == 2 else "quill", "Wing", .041)
        self.facet((side*.302,.191,1.039), (.195,.098,.126), "wing", "Wing", 2, -.47*side)

    def rig(self):
        bpy.ops.object.select_all(action="DESELECT")
        for part in self.meshes:
            part.select_set(True)
        bpy.context.view_layer.objects.active = self.meshes[0]
        bpy.ops.object.join()
        skin = bpy.context.object
        skin.name = "Персонаж"
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        data = bpy.data.armatures.new("Скелет")
        rig = bpy.data.objects.new("WingedHero", data)
        bpy.context.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        for name, point, parent in [
            ("Body",(0,0,.53),None), ("Head",(0,0,1.032),"Body"),
            ("Arm.L",(-.294,0,.895),"Body"), ("Arm.R",(.294,0,.895),"Body"),
            ("Leg.L",(-.139,0,.447),"Body"), ("Leg.R",(.139,0,.447),"Body"),
            ("Wing",(.245 if self.archer else -.245,.18,1.015),"Body"),
        ]:
            bone = data.edit_bones.new(name)
            bone.head = point
            bone.tail = (point[0], point[1]+.17, point[2])
            if parent:
                bone.parent = data.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        skin.parent = rig
        skin.modifiers.new("Скелет", "ARMATURE").object = rig
        return rig


def animate(rig, archer):
    rig.animation_data_create()
    bones = rig.pose.bones
    side = -1 if archer else 1
    for bone in bones:
        bone.rotation_mode = "XYZ"

    def track(name, poses):
        for frame, angles, lift in poses:
            for bone in bones:
                bone.rotation_euler = angles.get(bone.name, (0,0,0))
                bone.keyframe_insert("rotation_euler", frame=frame, group=bone.name)
            bones["Body"].location.z = lift
            bones["Body"].keyframe_insert("location", frame=frame, group="Body")
        action = rig.animation_data.action
        action.name = name
        rig.animation_data.action = None
        layer = rig.animation_data.nla_tracks.new()
        layer.name = name
        layer.strips.new(name, 0, action)
        layer.mute = True

    phases = [(i, i*math.tau/8) for i in range(9)]
    track("Idle", [(i*8, {"Head": (.026*math.sin(p), 0, .048*math.sin(p)),
                            "Wing": (0,.06*side*math.sin(p),.065*math.sin(p))},
                    .012*(1-math.cos(p))) for i,p in phases])
    track("Run", [(i*3, {"Leg.L": (.58*math.sin(p),0,0), "Leg.R": (-.58*math.sin(p),0,0),
                           "Arm.L": (-.32*math.sin(p),0,0), "Arm.R": (.23*math.sin(p),0,0),
                           "Wing": (0,.09*side*math.sin(p),.06*math.cos(p)), "Body": (.08,0,0)},
                   .038*(1-math.cos(2*p))) for i,p in phases])
    track("Attack", [
        (0, {}, 0),
        (10, {"Body": (0,0,-.25), "Arm.R": (.8 if archer else -.25,0,-.24), "Arm.L": (.62,0,.07)}, .023),
        (18, {"Body": (.13,0,.24), "Arm.R": (1.22 if archer else .99,0,.19), "Arm.L": (.38,0,-.09)}, .04),
        (30, {}, 0),
    ])
    track("Wing_Flap", [(i*4, {"Wing": (.06*math.sin(p),.44*side*math.sin(p),.57*math.sin(p)),
                                "Body": (.07*math.sin(p),0,0)},
                        .06*(1-math.cos(p))) for i,p in phases])
    for layer in rig.animation_data.nla_tracks:
        layer.mute = False


def build(archer, key):
    hero = Hero(archer)
    hero.outfit()
    hero.head()
    hero.wing()
    if archer:
        hero.bow()
    else:
        hero.shield()
    rig = hero.rig()
    animate(rig, archer)
    bpy.ops.export_scene.gltf(filepath=str(OUT / (key + ".glb")),
                              export_format="GLB", export_animation_mode="NLA_TRACKS", export_force_sampling=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build(False, "winged_guard")
    build(True, "winged_archer")
