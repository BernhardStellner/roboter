"""Blender-Skript: baut alle 3D-Assets des Kite-Spiels und exportiert assets.glb.
Aufruf:  python3 build_assets.py <out_dir> [--render]
Alle Maße in Metern. Blender ist Z-oben; der glTF-Export dreht auf Y-oben.
"""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
RENDER = "--render" in sys.argv
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
coll = scene.collection

# ---------------------------------------------------------------- Materialien
MATS = {}
def mat(name, rgb, rough=0.55, metal=0.0, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*rgb, 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    m.diffuse_color = (*rgb, 1.0)
    MATS[name] = m
    return m

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

mat("kite_main",  srgb("e8412c"), 0.45)
mat("kite_white", srgb("f4f4f0"), 0.5)
mat("kite_dark",  srgb("1d2733"), 0.5)
mat("kite_tube",  srgb("262b31"), 0.35)
mat("board_top",  srgb("15a6c9"), 0.35)
mat("board_base", srgb("f2f2ee"), 0.4)
mat("board_rail", srgb("101418"), 0.3)
mat("strap",      srgb("23272c"), 0.7)
mat("snowb_top",  srgb("f0c419"), 0.35)
mat("snowb_base", srgb("1b1f24"), 0.3)
mat("binding",    srgb("2c3138"), 0.6)
mat("wetsuit",    srgb("1c2026"), 0.65)
mat("accent",     srgb("15a6c9"), 0.5)
mat("skin",       srgb("d9a07a"), 0.6)
mat("helmet",     srgb("f5f5f2"), 0.3)
mat("harness",    srgb("31373f"), 0.5)
mat("metal",      srgb("b8bec6"), 0.25, 1.0)
mat("bar_grip",   srgb("2a2f35"), 0.8)
mat("bar_red",    srgb("d63a2a"), 0.5)
mat("bar_blue",   srgb("2a62d6"), 0.5)
mat("goggles",    srgb("e7a21a"), 0.1, 0.6)
mat("palm_trunk", srgb("8a6a48"), 0.9)
mat("palm_leaf",  srgb("4f8a2c"), 0.6)
mat("coconut",    srgb("5a4026"), 0.7)
mat("pine_trunk", srgb("5b3f2a"), 0.9)
mat("pine_leaf",  srgb("27442f"), 0.85)
mat("snow",       srgb("f2f6fa"), 0.6)
mat("rock",       srgb("7d7a74"), 0.9)
mat("buoy",       srgb("f2b10f"), 0.4)

def link_obj(name, data=None, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, data)
    coll.objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = loc
    return o

def empty(name, parent=None, loc=(0, 0, 0)):
    o = link_obj(name, None, parent, loc)
    o.empty_display_size = 0.05
    return o

def finish(name, bm, mats, parent=None, loc=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(MATS[m])
    for p in me.polygons:
        p.use_smooth = smooth
    return link_obj(name, me, parent, loc)

# ------------------------------------------------------------- Mesh-Helfer
def set_mat(bm, faces, idx):
    for f in faces:
        f.material_index = idx

def tube(bm, pts, radii, seg=10, mi=0, caps=True):
    """Röhre entlang einer Punktliste (Vector), Radius je Punkt."""
    pts = [Vector(p) for p in pts]
    if not hasattr(radii, '__len__'):
        radii = [radii] * len(pts)
    rings = []
    prev_n = None
    for i, p in enumerate(pts):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == len(pts) - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        t.normalize()
        if prev_n is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            n = t.cross(ref).normalized()
        else:
            n = (prev_n - t * prev_n.dot(t)).normalized()
        prev_n = n
        b = t.cross(n).normalized()
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ring.append(bm.verts.new(p + (n * math.cos(a) + b * math.sin(a)) * radii[i]))
        rings.append(ring)
    faces = []
    for i in range(len(rings) - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append(bm.faces.new((rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k])))
    if caps:
        faces.append(bm.faces.new(list(reversed(rings[0]))))
        faces.append(bm.faces.new(rings[-1]))
    set_mat(bm, faces, mi)
    return faces

def sphere(bm, center, r, mi=0, scale=(1, 1, 1), seg=12, rings=8):
    m = Matrix.Translation(center) @ Matrix.Diagonal((*scale, 1))
    res = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r, matrix=m)
    fs = list({f for v in res['verts'] for f in v.link_faces})
    set_mat(bm, fs, mi)

def cone(bm, base, r1, r2, h, mi=0, seg=12, rot=None):
    m = Matrix.Translation(Vector(base) + Vector((0, 0, h / 2)))
    if rot is not None:
        m = Matrix.Translation(base) @ rot @ Matrix.Translation((0, 0, h / 2))
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=m)
    fs = list({f for v in res['verts'] for f in v.link_faces})
    set_mat(bm, fs, mi)

def box(bm, center, size, mi=0, rot=None):
    m = Matrix.Translation(center)
    if rot is not None:
        m = m @ rot
    m = m @ Matrix.Diagonal((*size, 1))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    fs = list({f for v in res['verts'] for f in v.link_faces})
    set_mat(bm, fs, mi)

def limb(bm, length, r1, r2, mi=0, seg=12):
    """Glied, das vom Gelenk (Ursprung) entlang -Z hängt."""
    tube(bm, [(0, 0, 0), (0, 0, -length * 0.5), (0, 0, -length)], [r1, (r1 + r2) / 2, r2], seg, mi)
    sphere(bm, Vector((0, 0, 0)), r1, mi, seg=seg, rings=6)

# ================================================================ KITE
def build_kite():
    root = empty("kite")
    bm = bmesh.new()
    R, TH, NU, NV = 3.1, math.radians(70), 28, 9
    def frame(u):
        th = u * TH
        base = Vector((R * math.sin(th), 0, R * math.cos(th) - R))
        radial = Vector((math.sin(th), 0, math.cos(th)))
        c = 2.15 * math.sqrt(max(0.0, 1 - 0.82 * u * u))
        le_y = 0.28 * c - 0.55 * u * u
        return base, radial, c, le_y
    grid = []
    for i in range(NU + 1):
        u = -1 + 2 * i / NU
        base, radial, c, le_y = frame(u)
        row = []
        for j in range(NV + 1):
            t = j / NV
            y = le_y - t * c
            bulge = 0.07 * c * math.sin(math.pi * min(1, t * 1.15)) * (1 - 0.3 * abs(u))
            row.append(bm.verts.new(base + Vector((0, y, 0)) + radial * bulge))
        grid.append(row)
    for i in range(NU):
        panel = i * 7 // NU            # 7 Paneele über die Spannweite
        idx = [0, 1, 0, 2, 0, 1, 0][panel]
        for j in range(NV):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            f.material_index = idx
    # Fronttube (Leading Edge)
    le = []
    rad = []
    for i in range(NU + 1):
        u = -1 + 2 * i / NU
        base, radial, c, le_y = frame(u)
        le.append(base + Vector((0, le_y + 0.02, 0)) + radial * 0.02)
        rad.append(0.13 * (1 - 0.55 * u * u))
    tube(bm, le, rad, 12, 3)
    # Struts
    for u in (-0.62, -0.31, 0.0, 0.31, 0.62):
        base, radial, c, le_y = frame(u)
        pts = []
        for k in range(6):
            t = k / 5 * 0.7
            bulge = 0.07 * c * math.sin(math.pi * min(1, t * 1.15)) + 0.04
            pts.append(base + Vector((0, le_y - t * c, 0)) + radial * bulge)
        tube(bm, pts, [0.065 * (1 - k / 7) for k in range(6)], 8, 3)
    finish("kite_body", bm, ["kite_main", "kite_white", "kite_dark", "kite_tube"], root)
    # Anknüpfpunkte für die Leinen
    for side, u in (("l", -0.98), ("r", 0.98)):
        base, radial, c, le_y = frame(u)
        empty("kite_le_" + side, root, base + Vector((0, le_y, 0)))
        empty("kite_te_" + side, root, base + Vector((0, le_y - c, 0)))
    return root

# ================================================================ TWINTIP
def outline(length, width_fn, n=48):
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        x = math.cos(a)
        y = math.sin(a)
        X = length / 2 * math.copysign(abs(x) ** 0.55, x)
        pts.append((X, width_fn(X) * math.copysign(abs(y) ** 0.9, y)))
    return pts

def board_mesh(bm, pts, half_len, thick, rocker, mi_top, mi_base, mi_rail):
    top, bot = [], []
    for x, y in pts:
        z = rocker * (abs(x) / half_len) ** 2.4
        top.append(bm.verts.new((x, y, z + thick)))
        bot.append(bm.verts.new((x, y, z)))
    ft = bm.faces.new(top); ft.material_index = mi_top
    fb = bm.faces.new(list(reversed(bot))); fb.material_index = mi_base
    n = len(pts)
    for k in range(n):
        k2 = (k + 1) % n
        f = bm.faces.new((bot[k], bot[k2], top[k2], top[k]))
        f.material_index = mi_rail
    bmesh.ops.triangulate(bm, faces=[ft, fb])

def strap(bm, x, mi, w=0.13, h=0.07, z0=0.03):
    pts = []
    for k in range(9):
        a = math.pi * k / 8
        pts.append((x, -w / 2 * math.cos(a), z0 + h * math.sin(a)))
    tube(bm, pts, 0.022, 8, mi)

def build_twintip():
    root = empty("twintip")
    bm = bmesh.new()
    L, W = 1.38, 0.42
    wf = lambda X: W / 2 * (1 - 0.08 * (abs(X) / (L / 2)) ** 2)
    board_mesh(bm, outline(L, wf), L / 2, 0.028, 0.05, 0, 1, 2)
    for x in (-0.27, 0.27):
        box(bm, (x, 0, 0.033), (0.2, 0.13, 0.012), 3)   # Pads
        strap(bm, x, 3)
    for x in (-0.6, 0.6):
        for y in (-0.14, 0.14):
            box(bm, (x, y, -0.02), (0.06, 0.008, 0.04), 2)  # Finnen
    finish("twintip_mesh", bm, ["board_top", "board_base", "board_rail", "strap"], root, smooth=False)
    return root

def build_snowboard():
    root = empty("snowboard")
    bm = bmesh.new()
    L, W = 1.55, 0.27
    wf = lambda X: W / 2 * (0.92 + 0.12 * (abs(X) / (L / 2)) ** 3)
    board_mesh(bm, outline(L, wf, 56), L / 2, 0.016, 0.07, 0, 1, 1)
    for x in (-0.27, 0.27):
        box(bm, (x, 0, 0.03), (0.13, 0.25, 0.02), 2)
        for y in (-0.1, 0.1):
            box(bm, (x, y, 0.07), (0.12, 0.012, 0.07), 2)
        # Highback (Ferse zeigt nach -Y)
        box(bm, (x, -0.1, 0.13), (0.15, 0.015, 0.18), 2, Matrix.Rotation(math.radians(-14), 4, 'X'))
        strap(bm, x, 2, 0.2, 0.08, 0.04)
    finish("snowboard_mesh", bm, ["snowb_top", "snowb_base", "binding"], root, smooth=False)
    return root

# ================================================================ FAHRER
def build_rider():
    """Gelenkfigur: Jedes Gelenk ist ein Empty, das Spiel dreht die Empties.
    Grundpose: aufrecht, Blick +Y (im Spiel -Z), Arme hängen."""
    root = empty("rider")
    pelvis = empty("j_pelvis", root, (0, 0, 0.98))
    bm = bmesh.new()   # Becken + Trapez
    sphere(bm, Vector((0, 0, 0)), 0.17, 0, (1.0, 0.75, 0.62))
    tube(bm, [(0, 0, -0.02), (0, 0, 0.09)], [0.19, 0.18], 16, 1)       # Hüft-Trapez
    box(bm, (0, 0.2, 0.02), (0.06, 0.05, 0.05), 2)                     # Haken
    tube(bm, [(0, 0.18, 0.04), (0, 0.27, 0.04), (0, 0.27, -0.03)], 0.012, 6, 2, caps=True)
    finish("m_pelvis", bm, ["wetsuit", "harness", "metal"], pelvis)

    spine = empty("j_spine", pelvis, (0, 0, 0.1))
    bm = bmesh.new()
    tube(bm, [(0, 0, -0.04), (0, 0, 0.12), (0, 0, 0.32), (0, 0, 0.42)], [0.15, 0.16, 0.18, 0.14], 16, 0)
    tube(bm, [(0, 0, 0.12), (0, 0, 0.30)], [0.165, 0.185], 16, 1)       # Weste
    sphere(bm, Vector((0, 0, 0.36)), 0.2, 0, (1.15, 0.62, 0.38))
    finish("m_torso", bm, ["wetsuit", "accent"], spine)

    neck = empty("j_neck", spine, (0, 0, 0.46))
    bm = bmesh.new()
    tube(bm, [(0, 0, -0.04), (0, 0, 0.08)], 0.055, 10, 0)
    sphere(bm, Vector((0, 0.01, 0.17)), 0.105, 0, (0.92, 1.0, 1.1))
    sphere(bm, Vector((0, -0.005, 0.2)), 0.125, 1, (1.0, 1.05, 0.9))    # Helm
    box(bm, (0, 0.1, 0.18), (0.17, 0.035, 0.05), 2)                     # Brille
    finish("m_head", bm, ["skin", "helmet", "goggles"], neck)

    for s, sx in (("l", -1), ("r", 1)):
        sh = empty("j_shoulder_" + s, spine, (0.2 * sx, 0, 0.38))
        bm = bmesh.new(); limb(bm, 0.29, 0.06, 0.05, 0)
        finish("m_uparm_" + s, bm, ["wetsuit"], sh)
        el = empty("j_elbow_" + s, sh, (0, 0, -0.29))
        bm = bmesh.new(); limb(bm, 0.26, 0.05, 0.04, 0)
        sphere(bm, Vector((0, 0, -0.3)), 0.05, 1, (0.9, 0.7, 1.2))
        finish("m_forearm_" + s, bm, ["wetsuit", "skin"], el)
        empty("j_hand_" + s, el, (0, 0, -0.31))

        hip = empty("j_hip_" + s, pelvis, (0.1 * sx, 0, -0.06))
        bm = bmesh.new(); limb(bm, 0.43, 0.085, 0.062, 0)
        finish("m_thigh_" + s, bm, ["wetsuit"], hip)
        kn = empty("j_knee_" + s, hip, (0, 0, -0.43))
        bm = bmesh.new(); limb(bm, 0.42, 0.06, 0.045, 0)
        finish("m_shin_" + s, bm, ["wetsuit"], kn)
        an = empty("j_ankle_" + s, kn, (0, 0, -0.43))
        bm = bmesh.new()
        sphere(bm, Vector((0, 0.05, -0.03)), 0.06, 0, (0.75, 1.75, 0.55))
        finish("m_foot_" + s, bm, ["wetsuit"], an)
    return root

def build_bar():
    root = empty("bar")
    bm = bmesh.new()
    tube(bm, [(-0.26, 0, 0), (-0.1, 0, 0)], 0.017, 10, 1)
    tube(bm, [(0.1, 0, 0), (0.26, 0, 0)], 0.017, 10, 2)
    tube(bm, [(-0.1, 0, 0), (0.1, 0, 0)], 0.019, 10, 0)
    tube(bm, [(0, 0, -0.02), (0, 0, -0.32)], 0.006, 6, 3)              # Depower-Leine
    finish("bar_mesh", bm, ["bar_grip", "bar_red", "bar_blue", "kite_dark"], root)
    for s, x in (("l", -0.25), ("r", 0.25)):
        empty("bar_end_" + s, root, (x, 0, 0))
    empty("bar_center", root, (0, 0, 0.0))
    return root

# ================================================================ UMGEBUNG
def build_palm():
    root = empty("palm")
    bm = bmesh.new()
    H = 7.5
    pts, rads = [], []
    for k in range(14):
        t = k / 13
        pts.append((1.4 * t * t, 0, H * t))
        rads.append(0.2 * (1 - 0.45 * t))
    tube(bm, pts, rads, 10, 0)
    for k in range(1, 13):            # Ringe am Stamm
        t = k / 13
        p = Vector((1.4 * t * t, 0, H * t))
        tube(bm, [p - Vector((0, 0, 0.03)), p + Vector((0, 0, 0.03))], 0.2 * (1 - 0.45 * t) + 0.02, 10, 0)
    top = Vector((1.4, 0, H))
    for i in range(9):
        a = 2 * math.pi * i / 9 + random.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        Lf = random.uniform(3.0, 3.8)
        prev = None
        for k in range(9):
            t = k / 8
            c = top + d * (Lf * t) + Vector((0, 0, 0.9 * t - 2.4 * t * t))
            w = 0.55 * math.sin(math.pi * min(1, t * 1.1 + 0.05))
            pair = (bm.verts.new(c - side * w), bm.verts.new(c + side * w), bm.verts.new(c + Vector((0, 0, 0.06))))
            if prev:
                for f in (bm.faces.new((prev[0], pair[0], pair[2], prev[2])),
                          bm.faces.new((prev[2], pair[2], pair[1], prev[1]))):
                    f.material_index = 1
            prev = pair
    for i in range(4):
        a = i * 1.6
        sphere(bm, top + Vector((0.25 * math.cos(a), 0.25 * math.sin(a), -0.3)), 0.14, 2)
    finish("palm_mesh", bm, ["palm_trunk", "palm_leaf", "coconut"], root)
    return root

def build_pine():
    root = empty("pine")
    bm = bmesh.new()
    cone(bm, (0, 0, 0), 0.22, 0.08, 2.2, 0, 8)
    tiers = [(1.2, 2.4, 2.6), (2.6, 1.95, 2.4), (3.9, 1.5, 2.2), (5.1, 1.05, 2.0), (6.2, 0.65, 1.8)]
    for z, r, h in tiers:
        cone(bm, (0, 0, z), r, 0.0, h, 1, 11)
        cone(bm, (0.0, 0.0, z + h * 0.42), r * 0.56, 0.0, h * 0.5, 2, 11)   # Schneehaube
    finish("pine_mesh", bm, ["pine_trunk", "pine_leaf", "snow"], root, smooth=False)
    return root

def build_rock():
    root = empty("rock")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        n = v.co.normalized()
        f = 1 + 0.18 * math.sin(3.1 * n.x + 1.3) * math.cos(2.7 * n.y) + random.uniform(-0.08, 0.08)
        v.co = Vector((n.x * f * 1.3, n.y * f, max(n.z * f * 0.7, -0.25)))
    finish("rock_mesh", bm, ["rock"], root, smooth=False)
    return root

def build_buoy():
    root = empty("buoy")
    bm = bmesh.new()
    cone(bm, (0, 0, -0.4), 0.45, 0.45, 0.8, 0, 16)
    cone(bm, (0, 0, 0.4), 0.45, 0.04, 1.1, 0, 16)
    tube(bm, [(0, 0, 1.5), (0, 0, 2.0)], 0.03, 6, 1)
    finish("buoy_mesh", bm, ["buoy", "metal"], root)
    return root

objs = [build_kite(), build_twintip(), build_snowboard(), build_rider(), build_bar(),
        build_palm(), build_pine(), build_rock(), build_buoy()]

os.makedirs(OUT, exist_ok=True)
glb = os.path.join(OUT, "assets.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True,
                          export_apply=True, export_materials='EXPORT',
                          export_cameras=False, export_lights=False)
print("EXPORT", glb, os.path.getsize(glb))

# ================================================================ Vorschau-Render
if RENDER:
    kite, twin, snowb, rider, bar, palm, pine, rock, buoy = objs
    rider.location = (0, 0, 0.05)
    rider.rotation_euler = (0, 0, math.radians(-20))
    twin.location = (0, 0, 0)
    twin.rotation_euler = (0, 0, math.radians(70))
    kite.location = (-2.5, 9, 6.5)
    kite.rotation_euler = (math.radians(-35), math.radians(25), math.radians(10))
    snowb.location = (2.3, -0.6, 0.0); snowb.rotation_euler = (0, 0, math.radians(30))
    bar.location = (1.4, 0.8, 0.6); bar.rotation_euler = (0, 0, math.radians(15))
    palm.location = (-7, 6, -0.2)
    pine.location = (7.5, 10, -0.2)
    rock.location = (4.5, 3.5, 0.0); rock.scale = (0.6, 0.6, 0.6)
    buoy.location = (-3.4, 2.2, 0.0); buoy.scale = (0.6, 0.6, 0.6)
    # Boden
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=60)
    finish("ground", bm, ["board_base"], None)
    bpy.data.materials["board_base"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.75, 0.7, 0.6, 1)
    sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 4.0; sun.angle = math.radians(3)
    so = link_obj("sun", sun); so.rotation_euler = (math.radians(48), math.radians(10), math.radians(35))
    world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.62, 0.9, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    cam = bpy.data.cameras.new("cam"); cam.lens = 30
    co = link_obj("cam", cam, None, (6.5, -9.5, 3.2))
    target = Vector((-0.3, 2.5, 2.4))
    co.rotation_euler = (target - co.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.render.filepath = os.path.join(OUT, "blender_preview.png")
    bpy.ops.render.render(write_still=True)
    print("RENDER done")

# ---- GLB -> eingebettetes glTF als JSON (für Hosts, die .glb nicht ausliefern)
import json, struct, base64
with open(glb, 'rb') as f:
    data = f.read()
off, doc, binc = 12, None, b''
while off < len(data):
    ln, typ = struct.unpack_from('<II', data, off)
    chunk = data[off + 8: off + 8 + ln]
    if typ == 0x4E4F534A: doc = json.loads(chunk)
    elif typ == 0x004E4942: binc = chunk
    off += 8 + ln
doc['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()
with open(os.path.join(OUT, 'assets.json'), 'w') as f:
    json.dump(doc, f, separators=(',', ':'))
os.remove(glb)
print("JSON", os.path.getsize(os.path.join(OUT, 'assets.json')))
