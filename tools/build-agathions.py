"""Blender: игровые GLB и общий студийный рендер агатионов."""
from math import cos, pi
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models" / "catalog"
SHOTS = ROOT / "shots" / "agathions"
MODELS.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 0, 60


def material(name, hex_colour, glow=0):
    def linear(rgb):
        x = int(rgb, 16) / 255
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4

    color = tuple(linear(hex_colour[i:i+2]) for i in (0, 2, 4)) + (1,)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = .8
    shader.inputs["Emission Color"].default_value = color
    shader.inputs["Emission Strength"].default_value = glow
    return mat


def finish(obj, name, mat, parent):
    obj.name = name
    obj.parent = parent
    if mat:
        obj.data.materials.append(mat)
    return obj


def empty(name, at=(0, 0, 0), parent=None):
    bpy.ops.object.empty_add(location=at)
    return finish(bpy.context.object, name, None, parent)


def orb(name, parent, mat, at, size, *, contour=1, taper=0, resolution=(16, 12)):
    segments, rings = resolution
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=at)
    obj = finish(bpy.context.object, name, mat, parent)
    if contour != 1 or taper:
        for vertex in obj.data.vertices:
            z = vertex.co.z
            for axis, value in enumerate(vertex.co):
                vertex.co[axis] = abs(value) ** contour * (1 if value >= 0 else -1)
            vertex.co.x *= 1 - taper * z
            vertex.co.y *= 1 - taper * z
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.scale = size
    return obj


def poly(name, parent, mat, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat, parent)


def ornament(name, parent, mat, at, size, lean=0, *, stone=False, taper=0):
    if stone:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=at)
        obj = finish(bpy.context.object, name, mat, parent)
        obj.scale = size
        bevel = obj.modifiers.new("Мягкие грани", "BEVEL")
        bevel.width, bevel.segments = .13, 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    else:
        obj = orb(name, parent, mat, at, size, taper=taper)
    obj.rotation_euler.y = lean
    return obj


def fin(name, parent, mat, outline, ridge, side=1, corner=.22):
    # Внешний контур огибает углы по дуге, краевые кольца дают крылу толщину.
    corners = [Vector(point) for point in outline]
    border = []
    for i, current in enumerate(corners):
        first = current.lerp(corners[i - 1], corner)
        last = current.lerp(corners[(i + 1) % len(corners)], corner)
        for t in (0, .35, .65, 1):
            border.append(first * (1-t)**2 + current * 2*t*(1-t) + last * t*t)
    peak = Vector(ridge)
    back = Vector((peak.x, sum(point.y for point in border) / len(border) + .043, peak.z))
    front_belt = [point.lerp(peak, .40) for point in border]
    back_belt = [point.lerp(back, .40) for point in border]
    points = [(side * p.x, p.y, p.z) for p in [*border, *front_belt, *back_belt, peak, back]]
    count = len(border)
    faces = []
    for i in range(count):
        j = (i + 1) % count
        faces.extend([(i, j, count+j, count+i), (count+i, count+j, 3*count)])
        faces.extend([(j, i, 2*count+i, 2*count+j), (2*count+j, 2*count+i, 3*count+1)])
    if side < 0:
        faces = [f[::-1] for f in faces]
    return poly(name, parent, mat, points, faces)


INK = material("Тёмные глаза", "221C35")
WHITE = material("Блики", "FFF8E9", .12)

DESIGNS = [
    ("spark", "ИСКРА", "7B3652", "F08A37", "F8B849", "FFF09A", "A35843"),
    ("stone", "КАМЕНЬ", "434450", "9C9385", "558B7B", "A5E0B4", "636A66"),
    ("dew", "РОСА", "335777", "64BBCA", "55A89B", "D1F8DD", "446C8D"),
]


def character(design):
    key, label, dark_color, body_color, wing_color, light_color, stand_color = design
    shade = material(label + " · тень", dark_color)
    body = material(label + " · основа", body_color)
    wing = material(label + " · крылья", wing_color)
    light = material(label + " · сердцевина", light_color, .16)
    root = empty(key)
    core = empty("Тело", parent=root)
    stone = key == "stone"

    orb("Туловище", core, shade, (0, .027, .49), (.18, .127, .207), contour=.9)
    orb("Грудка", core, body, (0, -.063, .485), (.142, .087, .154))
    head = (.302, .207, .229) if stone else (.282, .207, .236)
    orb("Голова", core, shade, (0, 0, .815), head, contour=.77 if stone else .87, resolution=(24, 16))
    orb("Лицо", core, body, (0, -.104, .795), (.230, .145, .179), contour=.86, resolution=(24, 16))
    for side in (-1, 1):
        x = side * .101
        orb("Око", core, INK, (x, -.235, .824), (.037, .019, .055), resolution=(12, 8))
        orb("Блик", core, WHITE, (x - .010, -.253, .843), (.011, .006, .014), resolution=(10, 6))
        orb("Щека", core, light, (side * .165, -.212, .754), (.030, .011, .015), resolution=(10, 6))
        orb("Лапка", core, body, (side * .167, -.047, .493), (.083, .084, .087))
    orb("Рот", core, INK, (0, -.245, .749), (.027, .010, .013), resolution=(12, 8))
    ornament("Подвеска", core, light, (0, -.151, .503), (.060, .040, .071), stone=stone, taper=.18)

    if key == "spark":
        crown = [(.0, .032, 1.045, .117, .109, .205, .18), (-.152, .034, .987, .101, .097, .169, -.36),
                 (.134, .038, .993, .082, .09, .148, .46)]
        upper = [(0, 0, 0), (.14, .02, .22), (.39, .03, .38), (.34, .05, .17), (.49, .04, .20), (.31, .06, -.036), (.12, .02, -.09)]
        lower = [(0, 0, 0), (.25, .02, -.051), (.36, .03, -.226), (.16, .03, -.189), (.073, .03, -.109)]
    elif key == "stone":
        crown = [(-.137, .016, 1.061, .082, .093, .205, -.31), (-.241, .019, .956, .088, .089, .111, -.49),
                 (.173, .054, .988, .099, .084, .121, .46)]
        upper = [(0, 0, 0), (.11, .01, .17), (.29, .017, .237), (.428, .02, .164), (.38, .03, .019), (.20, .04, -.060), (.072, .02, -.053)]
        lower = [(0, 0, 0), (.22, .01, -.077), (.27, .02, -.187), (.173, .04, -.25), (.062, .03, -.173)]
    else:
        crown = [(.025, .012, 1.047, .093, .079, .170, .42), (-.113, .026, 1.038, .064, .060, .175, -.72)]
        upper = [(0, 0, 0), (.085, .01, .207), (.281, .02, .308), (.464, .03, .299), (.403, .035, .108), (.239, .018, -.015), (.096, .02, -.058)]
        lower = [(0, 0, 0), (.206, .02, -.055), (.322, .01, -.195), (.141, .03, -.257), (.056, .04, -.161)]
    for i, (x, y, z, sx, sy, sz, tilt) in enumerate(crown):
        ornament("Гребень", core, light if i == 0 else wing, (x, y, z), (sx, sy, sz), tilt, stone=stone, taper=.45)
    ornament("Хвост", core, wing, (0, .053, .308), (.132, .109, .171), -.17, stone=stone, taper=-.40)

    for side in (-1, 1):
        hinge = empty("Крыло", (side * .162, .086, .598), core)
        fin("Верхнее крыло", hinge, wing, upper, (.196, -.068, .102), side, corner=.16 if stone else .24)
        fin("Нижнее крыло", hinge, light, lower, (.139, -.031, -.11), side, corner=.16 if stone else .24)
        if stone:
            ornament("Осколок", hinge, light, (side * .262, -.074, .118), (.072, .026, .112), side * .57, stone=True)
        if key == "dew":
            fin("Жилка", hinge, light, [(.051, -.035, .024), (.19, -.087, .122),
                (.384, -.023, .249), (.234, -.085, .106)], (.186, -.098, .129), side)
        for frame in range(0, 61, 5):
            hinge.rotation_euler.z = side * (.18 + .35 * cos(4 * pi * frame / 60))
            hinge.keyframe_insert(data_path="rotation_euler", frame=frame)
        name_track(hinge)
    for frame in range(0, 61, 5):
        phase = 2 * pi * frame / 60
        core.location.z = .04 * (1 - cos(phase))
        core.rotation_euler.y = .056 * cos(phase)
        core.keyframe_insert(data_path="location", frame=frame)
        core.keyframe_insert(data_path="rotation_euler", frame=frame)
    name_track(core)
    return root, material(label + " · подставка", stand_color)


def name_track(obj):
    animation = obj.animation_data
    action = animation.action
    slot = animation.action_slot
    animation.action = None
    track = animation.nla_tracks.new()
    track.name = "Idle"
    strip = track.strips.new("Idle", 0, action)
    strip.action_slot = slot


def export(root):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [root, *root.children_recursive]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(
        filepath=str(MODELS / ("agathion_" + root.name + ".glb")),
        export_format="GLB", use_selection=True, export_animation_mode="NLA_TRACKS",
        export_animations=True,
    )


def cylinder(name, at, radius, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=radius, depth=depth, location=at)
    obj = finish(bpy.context.object, name, mat, None)
    bevel = obj.modifiers.new("Фаска", "BEVEL")
    bevel.width, bevel.segments = .034, 1


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def area(name, at, watts, size, tint):
    bpy.ops.object.light_add(type="AREA", location=at)
    obj = bpy.context.object
    obj.name = name
    obj.data.energy, obj.data.size, obj.data.color = watts, size, tint
    aim(obj, (0, 0, .5))


for i, design in enumerate(DESIGNS):
    root, stand = character(design)
    export(root)
    root.location.x = (i - 1) * 1.73
    root.rotation_euler.z = (.15, .12, -.16)[i]
    cylinder("Подставка", (root.location.x, 0, -.085), .645, .17, stand)

bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.172))
finish(bpy.context.object, "Студия", material("Сумеречный фон", "25344C"), None)
bpy.ops.object.camera_add(location=(0, -7, 3.02))
camera = bpy.context.object
aim(camera, (0, 0, .54))
camera.data.type = "ORTHO"
camera.data.ortho_scale = 5.51
scene.camera = camera
font_path = Path("C:/Windows/Fonts/georgiab.ttf")
font = bpy.data.fonts.load(str(font_path)) if font_path.exists() else None
if font:
    for i, design in enumerate(DESIGNS):
        bpy.ops.object.text_add(location=((i - 1) * 1.73, -.66, -.075), rotation=camera.rotation_euler)
        name = finish(bpy.context.object, design[1], WHITE, None)
        name.data.body = design[1]
        name.data.font, name.data.size = font, .121
        name.data.align_x, name.data.align_y = "CENTER", "CENTER"

scene.world = bpy.data.worlds.new("Окружение")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.31, .41, .61, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = .28
area("Основной свет", (-3, -4, 5), 525, 4.0, (1, .87, .72))
area("Заполняющий свет", (3, -2, 2.8), 260, 3.4, (.67, .81, 1))
area("Контровой свет", (1.1, 4, 4.5), 715, 3.4, (.54, .74, 1))
scene.frame_set(9)
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1500, 570, 100
scene.view_settings.view_transform = "AgX"
scene.render.filepath = str(SHOTS / "agathions.png")
bpy.ops.render.render(write_still=True)
