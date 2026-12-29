"""Renders 16 shop-window interiors for game/assets/buildings/display.webp from CC0 Poly Haven models.
usage: <blender python> tools/buildings_display.py <models dir> <out dir> [indices...]    writes d<k>.png, 512 x 256, a window 4.2 m wide and 2.25 m tall seen from the pavement"""
import bpy, sys, os, math, random, glob
from mathutils import Vector
MD, OUT = sys.argv[1:3]; ONLY = [int(v) for v in sys.argv[3:]] or list(range(16)); os.makedirs(OUT, exist_ok=True)
def mat(n, c, rough=.6, emit=0, metal=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def box(x, y, z, w, d, h, m, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2)); o = bpy.context.object; o.scale = (w, d, h); o.data.materials.append(m); return o
def cyl(x, y, z, r, h, m, rot=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=(x, y, z + (0 if rot else h / 2)), rotation=rot or (0, 0, 0)); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def tor(x, y, z, R, r, m, rot): bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=(x, y, z), rotation=rot); bpy.context.object.data.materials.append(m); bpy.ops.object.shade_smooth()
def put(name, x, y, z=0, rot=0, h=None, w=None):          # model by name, scaled to height h or width w, standing on z
    p = f'{MD}/{name}/{name}_1k.gltf'
    if not os.path.exists(p): return None
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
    P = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)])
    s = h / (hi.z - lo.z) if h else w / max(hi.x - lo.x, hi.y - lo.y) if w else 1; e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e); c = (lo + hi) / 2
    for o in new:
        if o.parent is None: o.parent = e; o.location = o.location - Vector((c.x, c.y, lo.z))
    e.scale = (s, s, s); e.rotation_euler = (0, 0, math.radians(rot)); e.location = (x, y, z); return e
def light(x, y, z, e, c=(1, .82, .62), size=.3):
    d = bpy.data.lights.new('l', 'AREA'); d.energy = e; d.color = c; d.size = size; o = bpy.data.objects.new('l', d); o.location = (x, y, z); bpy.context.collection.objects.link(o)
R = random.Random(5); rc = lambda a=.1, b=.8: (R.uniform(a, b), R.uniform(a, b), R.uniform(a, b))
def shelves(y, x0, x1, zs, m, d=.3):
    for z in zs: box((x0 + x1) / 2, y, z, x1 - x0, d, .03, m)
def items(y, x0, x1, z, kind, hmin=.12, hmax=.26, gap=.02):
    x = x0 + .05
    while x < x1 - .08:
        w = R.uniform(.05, .13); h = R.uniform(hmin, hmax); m = mat('i', rc() if kind != 'pale' else (R.uniform(.6, .9),) * 3, .4)
        if kind == 'bottle': cyl(x + .035, y, z, .035, h * .7, m); cyl(x + .035, y, z + h * .7, .013, h * .35, m); w = .075
        else: box(x + w / 2, y + R.uniform(-.03, .03), z, w, .12, h, m)
        x += w + gap
def room(wall, floor, depth=3.4):
    box(0, depth + .05, -.1, 7, .1, 3.2, mat('w', wall, .8)); box(-2.75, depth / 2, -.1, .1, depth, 3.2, mat('w2', wall, .8)); box(2.75, depth / 2, -.1, .1, depth, 3.2, mat('w2', wall, .8)); box(0, depth / 2, -.1, 7, depth + 1, .1, mat('f', floor, .35)); box(0, depth / 2, 2.75, 7, depth, .1, mat('c', (.75, .74, .7), .9))
def plinth(c, h=.35, y=.35): box(0, y, 0, 4.4, .6, h, mat('p', c, .5)); return h
def frames(n, y, z, w, h, xs=None):
    for i in range(n): x = (i - (n - 1) / 2) * (w + .15) if xs is None else xs[i]; box(x, y, z, w, .03, h, mat('fr', (.9, .89, .86), .5)); box(x, y - .02, z + .04, w - .08, .01, h - .08, mat('fi', rc(.15, .6), .5))
def scene(k):
    wood = mat('wood', (.32, .18, .09), .5); white = mat('white', (.82, .81, .78), .4); black = mat('black', (.03, .03, .035), .4); steel = mat('steel', (.6, .6, .62), .3, 0, 1)
    if k == 0:
        room((.62, .52, .38), (.25, .16, .1)); h = plinth((.4, .24, .13), .42)
        put('wicker_basket_01', -1.45, .4, h, 10, w=.6); [put('croissant', -1.6 + .16 * i, .35 + .1 * (i % 2), h + .16, i * 50, w=.22) for i in range(4)]; put('carrot_cake', -.5, .35, h + .12, 0, w=.34); cyl(-.5, .35, h, .18, .11, white); put('strawberry_chocolate_cake', .1, .4, h + .22, 0, w=.34); cyl(.1, .4, h, .18, .21, white)
        [put('hamburger_buns', .75 + .3 * (i % 3), .3 + .25 * (i // 3), h + .03, i * 40, w=.3) for i in range(6)]; put('wicker_basket_02', 1.75, .4, h, 0, w=.5); shelves(3.1, -2.2, 2.2, (.9, 1.35, 1.8), wood); [box(-2 + .33 * i + R.uniform(-.03, .03), 3.1, z + .03, .26, .16, .13, mat('loaf', (.45 + R.uniform(-.1, .1), .24, .09), .8)) for i in range(13) for z in (.9, 1.35, 1.8)]; box(0, 2.2, 0, 3.4, .5, 1.0, wood); put('CashRegister_01', 1.2, 2.2, 1.0, 180, w=.4)
        [put('hanging_industrial_lamp', x, 1.6, 1.95, h=.75) for x in (-1.2, 0, 1.2)]
    if k == 1:
        room((.72, .7, .67), (.12, .12, .12)); [put('BarberShopChair_01', x, 1.7, 0, 150 + 20 * i, h=1.15) for i, x in enumerate((-1.4, 0, 1.4))]; [box(x, 3.3, .9, .85, .04, 1.3, mat('mir', (.75, .78, .8), .03, 0, 1)) for x in (-1.4, 0, 1.4)]; box(0, 3.1, .75, 4.2, .35, .05, wood); [items(3.05, x - .4, x + .4, .8, 'bottle', .15, .22) for x in (-1.4, 0, 1.4)]; [cyl(x + s * .5, 3.25, 1.6, .06, .02, mat('b', (1, .9, .7), .5, 12), (math.pi / 2, 0, 0)) for x in (-1.4, 0, 1.4) for s in (-1, 1)]; put('potted_plant_04', -1.95, .5, 0, h=1.1)
    if k == 2:
        room((.8, .8, .78), (.3, .27, .24)); put('metal_office_desk', -1.1, 1.9, 0, 0, w=1.5); put('metal_office_desk', 1.1, 2.3, 0, 0, w=1.5); put('classic_laptop', -1.1, 1.8, .76, 180, w=.36); put('classic_laptop', 1.1, 2.2, .76, 170, w=.36); put('modern_arm_chair_01', -1.1, 2.7, 0, 0, h=.85); put('modern_arm_chair_01', 1.2, 1.2, 0, 160, h=.85); put('potted_plant_02', 1.95, .8, 0, h=1.3); frames(4, 3.3, 1.3, .8, .6); box(0, 1, 2.6, 3, .3, .03, mat('led', (1, .97, .92), .5, 6))
    if k == 3:
        room((.7, .6, .55), (.35, .25, .17)); h = plinth((.75, .72, .66), .3); put('ceramic_vase_01', -1.7, .4, h, h=.5); put('ceramic_vase_03', -1.3, .3, h, h=.32); put('concrete_cat_statue', -.75, .35, h, 160, h=.42); put('throw_pillows_01', .1, .45, h, 180, w=.9); put('standing_picture_frame_01', .85, .35, h, 180, h=.36); put('ceramic_vase_02', 1.25, .4, h, h=.4); put('brass_vase_01', 1.75, .4, h, h=.55); put('side_table_01', -.2, 1.6, 0, h=.6); put('ceramic_vase_04', -.2, 1.6, .6, h=.4); put('painted_wooden_shelves', -1.5, 3, 0, 0, h=1.9); put('ornate_mirror_01', 1.3, 3.25, .8, 0, h=1.3); shelves(3.2, .1, .9, (.8, 1.2, 1.6), white); [items(3.2, .1, .9, z + .03, 'pale') for z in (.8, 1.2, 1.6)]
    if k == 4:
        room((.16, .07, .05), (.16, .09, .05)); box(0, 2.5, 0, 4.2, .5, 1.08, mat('bar', (.12, .05, .03), .25)); box(0, 2.5, 1.08, 4.4, .6, .05, wood); shelves(3.25, -1.9, 1.9, (1.25, 1.6, 1.95), wood); [items(3.25, -1.9, 1.9, z + .03, 'bottle', .22, .3) for z in (1.25, 1.6, 1.95)]; [cyl(x, 2.45, 1.13, .03, .3, mat('brass', (.8, .55, .2), .2, 0, 1)) for x in (-.6, -.4, -.2, 0)]; put('wooden_table_02', -1.2, 1.1, 0, w=1.2); put('bar_chair_round_01', .5, 1.8, 0, h=.75); put('bar_chair_round_01', 1.2, 1.8, 0, h=.75); put('dining_chair_02', -2.0, 1.1, 0, 90, h=.9); put('brass_goblets', -1.2, 1.1, .75, w=.3); [put('hanging_industrial_lamp', x, 2.2, 1.9, h=.8) for x in (-1.3, 0, 1.3)]; frames(2, 3.2, 1.3, .5, .6, [-2.35, 2.3])
    if k == 5:
        room((.75, .72, .8), (.4, .38, .36)); h = plinth((.8, .8, .8), .32); put('vintage_suitcase', -1.6, .4, h, 170, w=.6); put('tea_set_01', -.8, .35, h, w=.5); put('book_encyclopedia_set_01', 0, .35, h, w=.6); put('Ukulele_01', .7, .5, h, 180, h=.62); put('chess_set', 1.35, .35, h, w=.42); put('throw_pillows_01', 1.9, .5, h, 180, w=.6)
        for i in range(26): x = -2 + i * .16; box(x, 2.2, .6, .06, .4, R.uniform(.75, 1.0), mat('cl', rc(.05, .7), .9))
        cyl(0, 2.2, 1.65, .015, 4.4, steel, (0, math.pi / 2, 0)); shelves(3.2, -2, 2, (.9, 1.35, 1.8), white); [items(3.2, -2, 2, z + .03, 'x') for z in (.9, 1.35, 1.8)]
        for x, c in ((-.5, (.5, .1, .12)), (.35, (.1, .2, .35))): cyl(x, 1.0, .6, .16, .62, mat('m', c, .8)); cyl(x, 1.0, 1.22, .06, .12, white); cyl(x, 1.0, 0, .02, .6, steel)
    if k == 6:
        room((.75, .72, .66), (.35, .33, .3)); box(0, 1.9, 0, 4.4, .6, 1.05, steel); box(0, 1.65, 1.05, 3.2, .04, .42, mat('gl', (.75, .85, .85), .1)); [box(-1.5 + 1.0 * i, 3.2, 1.75, .92, .05, .6, mat('mb', c, .5, 1.6)) for i, c in enumerate(((.8, .2, .08), (.95, .7, .2), (.8, .2, .08), (.95, .7, .2)))]; [box(-1.8 + 1.0 * i + .22 * j, 3.15, 1.85, .18, .03, .2, mat('fd', rc(.2, .9), .5, 1)) for i in range(4) for j in range(3)]; cyl(1.6, 2.7, 1.1, .17, .75, mat('kebab', (.35, .16, .07), .7)); [put('plastic_monobloc_chair_01', x, .8, 0, a, h=.85) for x, a in ((-1.7, 90), (1.8, 200))]; box(0, 1.5, 2.6, 3.6, .2, .03, mat('led', (1, .98, .95), .5, 9)); box(-2.1, 2.9, 0, .7, .7, 1.95, mat('fr', (.5, .02, .02), .3, .6)); items(2.5, -2.4, -1.8, .4, 'bottle')
    if k == 7:
        room((.35, .42, .38), (.3, .2, .12)); [(put('round_wooden_table_01', x, y, 0, w=.75), put('dining_chair_02', x - .6, y, 0, 90, h=.88), put('dining_chair_02', x + .6, y + .1, 0, -100, h=.88)) for x, y in ((-1.2, .9), (1.1, .8))]; put('tea_set_01', -1.2, .9, .75, w=.35); box(.2, 2.6, 0, 3.6, .55, 1.05, wood); put('CoffeeCart_01', 1.7, 2.6, 0, 180, h=1.8); put('carrot_cake', -.4, 2.5, 1.05, w=.32); put('strawberry_chocolate_cake', .1, 2.5, 1.05, w=.32); put('potted_plant_04', -2.05, 2.3, 0, h=1.5); [put('hanging_industrial_lamp', x, 1.5, 1.85, h=.8) for x in (-1.2, 0, 1.2)]; box(-.6, 3.3, 1.5, 1.8, .03, .8, black); frames(1, 3.28, 1.6, .5, .6, [1.0])
    if k == 8:
        room((.7, .69, .64), (.5, .48, .44)); [put('wooden_crate_01', -1.6 + 1.05 * i, .5, 0, 0, w=.85) for i in range(4)]; [put('bananas', -1.75 + .28 * i, .4, .42, 60 * i, w=.32) for i in range(3)]; [put('food_apple_01', -.75 + .11 * (i % 5), .3 + .12 * (i // 5), .42 + .05 * (i % 2), i * 30, w=.1) for i in range(20)]; [put('lemon', .33 + .1 * (i % 5), .3 + .1 * (i // 5), .42, i * 47, w=.1) for i in range(20)]; [put('food_apple_01', 1.35 + .11 * (i % 5), .3 + .12 * (i // 5), .42, i * 30, w=.1) for i in range(15)]
        for x0 in (-2.2, .1): shelves(2.4, x0, x0 + 2.0, (.3, .75, 1.2, 1.65, 2.05), white); [items(2.3, x0, x0 + 2, z + .03, 'bottle' if z > 1.1 and x0 > 0 else 'x', .16, .3, .012) for z in (.3, .75, 1.2, 1.65, 2.05)]
        box(0, 1.5, 2.6, 3.6, .2, .03, mat('led', (1, .98, .95), .5, 7))
    if k == 9:
        room((.55, .62, .5), (.28, .24, .2)); pl = ['anthurium_botany_01', 'calathea_orbifolia_01', 'potted_plant_01', 'fern_02', 'potted_plant_02', 'potted_plant_04']
        for i in range(8): put('wooden_bucket_01', -1.9 + .54 * i, .45, 0, 0, h=.34); [(cyl(-1.9 + .54 * i + R.uniform(-.13, .13), .45 + R.uniform(-.1, .1), .3, .006, .35, mat('st', (.08, .2, .05), .7)), bpy.ops.mesh.primitive_uv_sphere_add(radius=R.uniform(.035, .06), location=(-1.9 + .54 * i + R.uniform(-.17, .17), .45 + R.uniform(-.13, .13), R.uniform(.55, .78)), segments=12, ring_count=8), bpy.context.object.data.materials.append(mat('fl', [(.8, .1, .15), (.9, .55, .65), (.95, .8, .2), (.9, .88, .82), (.45, .2, .6), (.9, .4, .1), (.85, .25, .4), (.95, .95, .9)][i], .7))) for _ in range(16)]
        shelves(1.7, -2.1, 2.1, (.8, 1.45), wood); [put(pl[i % 6], -1.8 + .72 * i, 1.7, .83, i * 60, h=.55) for i in range(6)]; [put(pl[(i + 2) % 6], -1.8 + .72 * i, 1.7, 1.48, i * 40, h=.6) for i in range(6)]
    if k == 10:
        room((.72, .74, .76), (.4, .4, .4))
        def bike(x, y, z, c):
            m = mat('bk', c, .25); [tor(x + s, y, z + .34, .33, .018, black, (math.pi / 2, 0, 0)) for s in (-.52, .52)]
            for a, b in (((-.52, .34), (-.2, .8)), ((-.2, .8), (0, .28)), ((0, .28), (-.52, .34)), ((-.2, .75), (.38, .82)), ((0, .28), (.38, .74)), ((.38, .9), (.52, .34))): L = math.dist(a, b); cyl(x + (a[0] + b[0]) / 2, y, z + (a[1] + b[1]) / 2, .018, L, m, (0, math.atan2(b[0] - a[0], b[1] - a[1]), 0))
            box(x - .24, y, z + .86, .25, .12, .05, black); cyl(x + .4, y, z + .95, .014, .45, black, (math.pi / 2, 0, 0))
        bike(-1.1, .6, 0, (.7, .06, .05)); bike(.9, .75, 0, (.05, .2, .5)); bike(0, 2.7, 1.2, (.1, .1, .1))
        for i in range(4): x = 1.5 + .16 * i; cyl(x, 3.1, 1.2, .02, 2.3, mat('oar', (.75, .6, .35), .4), (0, .05, 0)); box(x + .05, 3.05, 2.0, .17, .02, .5, mat('bl', [(.05, .3, .2), (.7, .1, .1), (.9, .8, .2), (.1, .15, .4)][i], .4))
        put('life_jacket', -1.9, 1.7, .9, 180, h=.65); put('lifebuoy', 2.1, 1.6, 1.2, 0, h=.7); put('old_tyre', -2.1, 3.1, 1.5, h=.6); shelves(3.1, -1.5, -.5, (.6, 1.1), white); items(3.1, -1.5, -.5, .63, 'x')
    if k == 11:
        room((.82, .85, .85), (.55, .55, .53)); box(.6, 2.4, 0, 2.6, .55, 1.05, white); put('classic_laptop', .3, 2.4, 1.05, 180, w=.36); put('sofa_02', -1.3, 1.5, 0, 90, w=1.6); put('potted_plant_02', -2.0, .5, 0, h=1.2); put('potted_plant_04', 1.95, .6, 0, h=.9); shelves(3.2, -2, 2, (1.4, 1.8), white); [items(3.2, -2, 2, z + .03, 'pale', .1, .2, .05) for z in (1.4, 1.8)]; box(.6, 3.3, 2.15, 1.0, .03, .25, mat('gr', (.05, .5, .25), .5, 1.5)); box(0, 1.4, 2.6, 3.4, .5, .03, mat('led', (.95, .98, 1), .5, 7))
    if k == 12:
        room((.12, .1, .16), (.1, .1, .1)); [box(-2.1 + .3 * i + .02, .5, .35 + .5 * j, .24, .06, .34, mat('ph', rc(.1, .9), .3, .5)) for i in range(15) for j in range(2)]; shelves(.5, -2.2, 2.2, (.32, .82), mat('g', (.6, .7, .7), .1)); shelves(3.1, -2.2, 2.2, (.7, 1.05, 1.4, 1.75), white); [items(3.1, -2.2, 2.2, z + .03, 'x', .14, .24) for z in (.7, 1.05, 1.4, 1.75)]; [box(x, 3.3, 2.15, 1.2, .03, .06, mat('neon', c, .5, 14)) for x, c in ((-1.3, (.1, .9, 1)), (0, (1, .1, .7)), (1.3, (.2, 1, .3)))]; box(0, 2, 0, 4, .5, .95, black)
    if k == 13:
        room((.45, .36, .28), (.3, .19, .1)); h = plinth((.3, .19, .1), .35)
        for i in range(9): x = -1.9 + .47 * i; o = box(x, .4, h, .2, .05, .3, mat('bk', rc(.08, .7), .5)); o.rotation_euler = (-.2, 0, R.uniform(-.2, .2)); [box(x + R.uniform(-.02, .02), .62, h + .045 * j, .28, .2, .042, mat('bk', rc(.05, .6), .6)) for j in range(3)]
        for x0 in (-2.1, -.65, .8): [box(x0 + .65, 3.15, z, 1.35, .3, .04, wood) for z in (.4, .8, 1.2, 1.6, 2.0)]; [items(3.05, x0, x0 + 1.3, z + .04, 'x', .2, .31, .003) for z in (.4, .8, 1.2, 1.6, 2.0)]
        put('modern_arm_chair_01', 1.4, 1.7, 0, 200, h=.9); put('side_table_01', .5, 1.8, 0, h=.55); put('book_encyclopedia_set_01', .5, 1.8, .55, w=.35)
    if k == 14:
        room((.6, .57, .5), (.35, .33, .3)); put('metal_tool_chest', -1.6, .7, 0, 180, h=.95); put('watering_can_metal_01', -.7, .4, 0, 30, h=.42); put('Drill_01', -1.6, .6, .95, 90, w=.32); put('spray_paint_bottles', -.1, .4, 0, w=.6); put('wooden_ladder', 1.9, 1.2, 0, h=2.1); put('wooden_broom', 1.4, .9, 0, h=1.45)
        for i in range(12): cyl(.4 + .24 * (i % 4), .4 + .2 * (i // 6), .2 * ((i // 4) % 3), .1, .19, mat('tin', rc(.2, .8), .3))
        for x0 in (-2.2, 0): shelves(2.7, x0, x0 + 2, (.35, .8, 1.25, 1.7), steel); [items(2.65, x0, x0 + 2, z + .03, 'x', .12, .3, .03) for z in (.35, .8, 1.25, 1.7)]
    if k == 15:
        room((.55, .56, .53), (.3, .22, .15)); put('metal_office_desk', .7, 1.9, 0, 0, w=1.6); put('GreenChair_01', .7, 2.6, 0, 0, h=1.0); put('GreenChair_01', -.9, 1.3, 0, 140, h=.95); put('vintage_grandfather_clock_01', -1.9, 2.9, 0, 0, h=2.0); put('drawer_cabinet', 2.0, 2.9, 0, 0, h=1.2); put('classic_laptop', .7, 1.8, .76, 180, w=.36); put('potted_plant_01', -1.8, .6, 0, h=.7); frames(3, 3.3, 1.35, .6, .55)
    for x in (-1.4, 0, 1.4): light(x, .9, 2.62, 34 if k != 4 else 16, (1, .84, .66) if k not in (2, 6, 8, 11, 12) else (1, .95, .88)); light(x, 2.6, 2.62, 26 if k != 4 else 12)
sc = bpy.context.scene
for k in ONLY:
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; scene(k)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co; dist = 6.; co.location = (0, -dist, 1.35); co.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_width = 36; cam.lens = 36 * dist / 4.2; cam.shift_y = (1.125 - 1.35) / 4.2
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .25
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 36; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.resolution_x = 512; sc.render.resolution_y = 274; sc.view_settings.view_transform = 'AgX'; sc.render.filepath = f'{OUT}/d{k}.png'; bpy.ops.render.render(write_still=True); print('done', k, flush=True)
