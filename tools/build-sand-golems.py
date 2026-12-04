"""Собирает три оригинальных GLB с анимациями тела и песка."""
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
from runpy import run_path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "models" / "catalog"
SHOTS = ROOT / "shots" / "sand-golems"
LIB = run_path(str(ROOT / "tools" / "build-starter-beasts.py"))
Beast = LIB["Beast"]

VARIANTS = [
    ("golem_dune_guard", "Страж дюн", "guard", (.91, .94, .94), {
        "hide": ("9a552d", "e4ab63"), "stripe": ("b47a40", "f7d296"),
        "bristle": ("5d352b", "a4673c"), "amber": ("dc710f", "ffe282"),
    }),
    ("golem_sand_whirl", "Песчаный вихрь", "whirl", (.83, .86, .98), {
        "hide": ("956c50", "e9c492"), "stripe": ("b58b50", "f7daad"),
        "bristle": ("69483c", "a17b60"), "amber": ("158b7b", "9bf5da"),
    }),
    ("golem_salt_colossus", "Соляной колосс", "colossus", (1.19, 1.05, 1.19), {
        "hide": ("985d41", "deb887"), "stripe": ("b99c76", "ffebc5"),
        "bristle": ("5d3940", "926252"), "amber": ("cd5b34", "ffa66a"),
    }),
]


class Golem(Beast):
    def __init__(self, title, size, colors):
        create_atlas = LIB["create_atlas"]
        create_atlas.__globals__["PREVIEW"] = SHOTS
        material = create_atlas(LIB["PALETTE"] | colors, title + ".png")
        super().__init__(title, size, material)
        self.glow = material.copy()
        self.glow.name = "Светящиеся руны"
        nodes = self.glow.node_tree.nodes
        shader = nodes.get("Principled BSDF")
        shader.inputs["Emission Strength"].default_value = .85
        texture = next(node for node in nodes if node.type == "TEX_IMAGE")
        self.glow.node_tree.links.new(texture.outputs["Color"], shader.inputs["Emission Color"])

    def paint(self, obj, pigment, bone, bands=None):
        super().paint(obj, pigment, bone, bands)
        if pigment == "amber":
            obj.data.materials[0] = self.glow


def build(model, kind):
    flying = kind == "whirl"
    heavy = kind == "colossus"
    model.bone("Body", (0, 0, .85))
    model.bone("Head", (0, -.05, 1.78), "Body")
    gem = model.gem
    gem("Таз", (0, .02, .89), (.43 if flying else .56, .34, .3), "bristle")
    gem("Грудь", (0, .025, 1.32), (.57 if flying else .76 if heavy else .71, .42, .56), "hide")
    gem("Нагрудный камень", (0, -.322, 1.43), (.43, .14, .37), "stripe")
    gem("Гнездо ядра", (0, -.437, 1.44), (.217, .054, .243), "bristle")
    gem("Ядро", (0, -.483, 1.44), (.139, .04, .172), "amber", detail=1)
    gem("Голова", (0, -.091, 1.99), (.51, .38, .44), "hide", "Head", 3)
    gem("Маска", (0, -.359, 1.983), (.406, .168, .254), "bristle", "Head")
    gem("Подбородок", (0, -.415, 1.804), (.259, .133, .114), "stripe", "Head")
    gem("Надбровье", (0, -.354, 2.135), (.439, .186, .133), "stripe", "Head")
    for label, side in (("L", -1), ("R", 1)):
        gem("Глаз", (side * .157, -.51, 2.018), (.106, .043, .048), "amber", "Head")
        gem("Слои песчаника", (side * .462, -.035, 1.896), (.138, .249, .101), "stripe", "Head")
        shoulder_x = .77 if flying else .72
        arm, fist = "Arm." + label, "Fist." + label
        model.bone(arm, (side * shoulder_x, .0, 1.56), "Body")
        model.bone(fist, (side * .91, -.065, 1.01), arm)
        gem("Плечо", (side * shoulder_x, .01, 1.54), (.30 if flying else .36, .34, .354), "hide", arm)
        gem("Плечевая пластина", (side * (.87 if heavy else .82), .028, 1.75),
            (.35, .304, .236 if heavy else .141), "stripe", arm)
        gem("Сустав", (side * .88, .01, 1.21), (.211, .22, .207), "bristle", arm)
        gem("Кулак", (side * .94, -.124, .816), (.38 if heavy else .315, .34, .357), "hide", fist)
        gem("Пластина кулака", (side * .965, -.36, .83), (.265, .14, .239), "stripe", fist)
        gem("Руна на кулаке", (side * .965, -.486, .849), (.132, .023, .039), "amber", fist)
        if flying:
            gem("Осколок плеча", (side * 1.24, .10, 1.74), (.152, .154, .221), "stripe", arm, 1)
            continue
        leg = "Leg." + label
        model.bone(leg, (side * .35, 0, .88), "Body")
        gem("Нога", (side * .415, 0, .59), (.261, .258, .354), "bristle", leg)
        gem("Наколенник", (side * .44, -.179, .503), (.27, .146, .25), "hide", leg)
        gem("Ступня", (side * .45, -.122, .222), (.32, .44, .217), "hide", leg)
        gem("Полоса на ступне", (side * .45, -.264, .224), (.286, .294, .105), "stripe", leg)

    if flying:
        for i in range(3):
            gem("Корка вихря", (.09 * i, .06 * i, .69 - .20 * i),
                (.42 - .10 * i, .28 - .05 * i, .11), "stripe")
        gem("Острый гребень", (0, .08, 2.32), (.218, .24, .267), "hide", "Head", 1)
    elif heavy:
        for side in (-1, 1):
            gem("Соляной гребень", (side * .353, .02, 2.27), (.229, .285, .29), "stripe", "Head")
            gem("Соляной нарост", (side * .69, .175, 1.977), (.148, .195, .271), "stripe",
                "Arm.L" if side < 0 else "Arm.R", 1)
    else:
        gem("Камень гребня", (0, -.004, 2.33), (.31, .257, .143), "stripe", "Head")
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


def preview(lineup):
    scene = bpy.context.scene
    ground = bpy.data.materials.new("Песчаная площадка")
    ground.use_nodes = True
    ground.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.20, .122, .078, 1)
    for i, (rig, layers, attack) in enumerate(lineup):
        rig.location.x = (i - 1) * 3.65
        rig.rotation_euler.z = (-.27, .12, .29)[i]
        for key, layer in layers.items():
            layer.mute = key != attack
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.62, depth=.13,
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
    scene.camera.data.type, scene.camera.data.ortho_scale = "ORTHO", 11.6
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1500, 670, 100
    scene.render.filepath = str(SHOTS / "preview.png")
    scene.frame_set(23)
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
