import json
import math
import os
import sys
import time
import bpy
import bmesh
from mathutils import Vector

def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    out = {}
    i = 0
    while i < len(argv):
        if argv[i].startswith("--"):
            k = argv[i][2:]
            if i + 1 < len(argv) and not argv[i + 1].startswith("--"):
                out[k] = argv[i + 1]
                i += 2
            else:
                out[k] = "true"
                i += 1
        else:
            i += 1
    return out

def hex_to_vibrant_linear_rgba(hx):
    """Boost vibrancy slightly so Rubik's stickers shine like crystal-clear luxury acrylic tiles."""
    hx = hx.lstrip("#")
    r = int(hx[0:2], 16) / 255.0
    g = int(hx[2:4], 16) / 255.0
    b = int(hx[4:6], 16) / 255.0
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if lum < 0.09:
        # Obsidian piano-black lacquer (never flat dull charcoal gray!)
        return (0.008, 0.009, 0.012, 1.0)
    # Gentle saturation boost for jewel-like glossy pop under studio lights
    sat = 1.22
    r = max(0.0, min(1.0, lum + (r - lum) * sat))
    g = max(0.0, min(1.0, lum + (g - lum) * sat))
    b = max(0.0, min(1.0, lum + (b - lum) * sat))
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)

def set_bsdf_input(bsdf, names, value):
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def load_image_safe(path):
    if not path:
        return None
    candidates = [path]
    if not os.path.isabs(path):
        candidates.append(os.path.join(os.getcwd(), path))
    for p in candidates:
        if os.path.exists(p):
            try:
                return bpy.data.images.load(p, check_existing=True)
            except Exception:
                return None
    return None

# ---------- ULTRA-REALISTIC CRYSTAL & SKIN MATERIALS ----------

def make_abs_black_material():
    mat = bpy.data.materials.new("ABS_Piano_Black")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.006, 0.007, 0.009, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.14)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.90)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.95)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.035)
    set_bsdf_input(bsdf, ["IOR"], 1.54)
    return mat

def make_sticker_material(hex_color, cache):
    """Crystal-bright mirror-lacquered Rubik's speedcube acrylic tile (jewel-like highlights)."""
    if hex_color in cache:
        return cache[hex_color]
    mat = bpy.data.materials.new(f"CrystalTile_{hex_color.lstrip('#')}")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], hex_to_vibrant_linear_rgba(hex_color))
    # Pure optical smoothness -> zero chalky haze, genuine crystal sparkles on every rounded bevel!
    set_bsdf_input(bsdf, ["Roughness"], 0.065)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.95)
    set_bsdf_input(bsdf, ["IOR"], 1.58)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 1.0)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.018)
    # Tiny crisp internal sheen lift so even colored faces glow brightly under Cycles AgX
    set_bsdf_input(bsdf, ["Sheen Weight", "Sheen"], 0.08)
    cache[hex_color] = mat
    return mat

def make_table_material(theme, marble_path, wood_path):
    mat = bpy.data.materials.new("Table_Surface")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_path = wood_path if theme == "warm-oak" else marble_path
    img = load_image_safe(tex_path)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (1.6, 1.6, 1.0)
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.045 if theme == "warm-oak" else 0.018
        bump.inputs["Distance"].default_value = 0.006
        nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        rough_map = nt.nodes.new("ShaderNodeMapRange")
        rough_map.inputs["From Min"].default_value = 0.05
        rough_map.inputs["From Max"].default_value = 0.85
        if theme == "warm-oak":
            rough_map.inputs["To Min"].default_value = 0.28
            rough_map.inputs["To Max"].default_value = 0.42
        else:
            # Polished luxury dark marble reflecting colorful cubes cleanly (no blinding mirror blobs)
            rough_map.inputs["To Min"].default_value = 0.14
            rough_map.inputs["To Max"].default_value = 0.28
        nt.links.new(tex.outputs["Color"], rough_map.inputs["Value"])
        nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.016, 0.018, 0.022, 1.0) if theme != "warm-oak" else (0.18, 0.11, 0.06, 1.0))
        set_bsdf_input(bsdf, ["Roughness"], 0.16 if theme != "warm-oak" else 0.34)

    if theme == "warm-oak":
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.28)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.20)
    else:
        set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.78)
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.65)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.09)
    return mat

def make_frame_material(theme, marble_path, oak_path):
    mat = bpy.data.materials.new("Frame_Border")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_path = oak_path if theme == "warm-oak" else marble_path
    img = load_image_safe(tex_path)
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.projection = 'BOX'
        tex.projection_blend = 0.25
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (0.36, 0.36, 0.36)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.028, 0.029, 0.034, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.15)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.90)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.05)
    return mat

def make_inner_board_material(kraft_path, theme):
    mat = bpy.data.materials.new("Frame_Backplate")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    img = load_image_safe(kraft_path if theme == "warm-oak" else None)
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.projection = 'BOX'
        tex.projection_blend = 0.2
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (0.18, 0.18, 0.18)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 60.0
        noise.inputs["Detail"].default_value = 7.0
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0.010, 0.011, 0.014, 1.0)
        ramp.color_ramp.elements[1].color = (0.024, 0.026, 0.032, 1.0)
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf_input(bsdf, ["Roughness"], 0.72)
    return mat

def make_male_skin_material():
    """
    Rich photoreal South-Asian / Mediterranean warm olive-brown male skin shader
    inspired by the user's real hand reference photos:
    - AO-darkened knuckle creases & inter-finger shadows
    - Procedural subtle forearm veins & tendon warmth variation
    - Fine skin pore micro-bump + natural satin sheen
    - Real Cycles Subsurface Scattering
    """
    mat = bpy.data.materials.new("Real_Male_Skin_SSS")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    coord = nt.nodes.new("ShaderNodeTexCoord")

    # Base warm olive-brown male tone modulation
    n_tone = nt.nodes.new("ShaderNodeTexNoise")
    n_tone.inputs["Scale"].default_value = 5.2
    n_tone.inputs["Detail"].default_value = 7.0
    n_tone.inputs["Roughness"].default_value = 0.62
    nt.links.new(coord.outputs["Object"], n_tone.inputs["Vector"])

    r_tone = nt.nodes.new("ShaderNodeValToRGB")
    r_tone.color_ramp.elements[0].position = 0.22
    r_tone.color_ramp.elements[0].color = (0.20, 0.105, 0.062, 1.0)  # deep warm knuckle/crease brown
    r_tone.color_ramp.elements[1].position = 0.80
    r_tone.color_ramp.elements[1].color = (0.43, 0.245, 0.150, 1.0)  # healthy natural olive-tan male tone
    nt.links.new(n_tone.outputs["Fac"], r_tone.inputs["Fac"])

    # Subtle vein & forearm undertone texture
    n_vein = nt.nodes.new("ShaderNodeTexWave")
    n_vein.wave_type = 'BANDS'
    n_vein.bands_direction = 'Y'
    n_vein.inputs["Scale"].default_value = 3.2
    n_vein.inputs["Distortion"].default_value = 7.5
    n_vein.inputs["Detail"].default_value = 5.0
    nt.links.new(coord.outputs["Object"], n_vein.inputs["Vector"])

    r_vein = nt.nodes.new("ShaderNodeValToRGB")
    r_vein.color_ramp.elements[0].position = 0.62
    r_vein.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    r_vein.color_ramp.elements[1].position = 0.96
    r_vein.color_ramp.elements[1].color = (0.72, 0.64, 0.62, 1.0)  # faint bluish-olive subcutaneous vein hint
    nt.links.new(n_vein.outputs["Fac"], r_vein.inputs["Fac"])

    # Ambient occlusion darkens natural inter-finger webbing & tendon valleys!
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.32
    nt.links.new(r_tone.outputs["Color"], ao.inputs["Color"])

    mix_vein = nt.nodes.new("ShaderNodeMixRGB")
    mix_vein.blend_type = 'MULTIPLY'
    mix_vein.inputs["Fac"].default_value = 0.45
    nt.links.new(ao.outputs["Color"], mix_vein.inputs["Color1"])
    nt.links.new(r_vein.outputs["Color"], mix_vein.inputs["Color2"])

    # Multiply AO scalar gently to deepen real anatomical creases
    r_ao = nt.nodes.new("ShaderNodeValToRGB")
    r_ao.color_ramp.elements[0].position = 0.15
    r_ao.color_ramp.elements[0].color = (0.48, 0.34, 0.28, 1.0)
    r_ao.color_ramp.elements[1].position = 0.92
    r_ao.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(ao.outputs["AO"], r_ao.inputs["Fac"])

    mix_ao = nt.nodes.new("ShaderNodeMixRGB")
    mix_ao.blend_type = 'MULTIPLY'
    mix_ao.inputs["Fac"].default_value = 0.78
    nt.links.new(mix_vein.outputs["Color"], mix_ao.inputs["Color1"])
    nt.links.new(r_ao.outputs["Color"], mix_ao.inputs["Color2"])
    nt.links.new(mix_ao.outputs["Color"], bsdf.inputs["Base Color"])

    # Real Subsurface Scattering
    set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], 0.26)
    set_bsdf_input(bsdf, ["Subsurface Scale"], 0.04)
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.38, 0.20)
    if "Subsurface Color" in bsdf.inputs:
        bsdf.inputs["Subsurface Color"].default_value = (0.65, 0.25, 0.14, 1.0)

    # Multi-scale pore + fine knuckle crease micro-bump
    n_pore = nt.nodes.new("ShaderNodeTexNoise")
    n_pore.inputs["Scale"].default_value = 88.0
    n_pore.inputs["Detail"].default_value = 9.0
    n_pore.inputs["Roughness"].default_value = 0.72
    nt.links.new(coord.outputs["Object"], n_pore.inputs["Vector"])

    bump_pore = nt.nodes.new("ShaderNodeBump")
    bump_pore.inputs["Strength"].default_value = 0.14
    bump_pore.inputs["Distance"].default_value = 0.012
    nt.links.new(n_pore.outputs["Fac"], bump_pore.inputs["Height"])

    n_crease = nt.nodes.new("ShaderNodeTexWave")
    n_crease.wave_type = 'BANDS'
    n_crease.bands_direction = 'X'
    n_crease.inputs["Scale"].default_value = 18.0
    n_crease.inputs["Distortion"].default_value = 3.2
    nt.links.new(coord.outputs["Object"], n_crease.inputs["Vector"])

    bump_crease = nt.nodes.new("ShaderNodeBump")
    bump_crease.inputs["Strength"].default_value = 0.09
    bump_crease.inputs["Distance"].default_value = 0.018
    nt.links.new(n_crease.outputs["Fac"], bump_crease.inputs["Height"])
    nt.links.new(bump_pore.outputs["Normal"], bump_crease.inputs["Normal"])
    nt.links.new(bump_crease.outputs["Normal"], bsdf.inputs["Normal"])

    # Natural oil-sheen roughness (never flat chalky plastic!)
    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.18
    rough_map.inputs["From Max"].default_value = 0.82
    rough_map.inputs["To Min"].default_value = 0.30
    rough_map.inputs["To Max"].default_value = 0.48
    nt.links.new(n_tone.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.56)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.22)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.32)
    return mat

def make_nail_material():
    mat = bpy.data.materials.new("Fingernail_Real")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.66, 0.46, 0.38, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.14)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.78)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.88)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.08)
    set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], 0.25)
    return mat

# ---------- GEOMETRY HELPERS ----------

def create_rounded_box_mesh(name, sx, sy, sz, bevel_width, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_width,
        segments=segments,
        profile=0.68,
        affect='EDGES',
        clamp_overlap=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return mesh

def add_ellipsoid_to_bmesh(bm, center, rx, ry, rz, rot_euler=(0.0, 0.0, 0.0), subdivisions=3):
    from mathutils import Euler, Matrix
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=subdivisions, radius=1.0)
    mat_rot = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat_scale = Matrix.Diagonal((rx, ry, rz, 1.0))
    mat_trans = Matrix.Translation(center)
    xform = mat_trans @ mat_rot @ mat_scale
    bmesh.ops.transform(tmp, matrix=xform, verts=tmp.verts)
    vert_map = [bm.verts.new(v.co) for v in tmp.verts]
    for f in tmp.faces:
        bm.faces.new([vert_map[v.index] for v in f.verts])
    tmp.free()

def add_tube_to_bmesh(bm, pts, radii, sx=1.0, sz=1.0, segs=18):
    """Append a smooth organic curved limb/finger/tendon directly into a shared bmesh (ready for voxel remesh)."""
    rings = []
    n = len(pts)
    for i in range(n):
        p = Vector(pts[i])
        if i == 0:
            tangent = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(pts[-2])).normalized()
        else:
            tangent = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        up = Vector((0.0, 0.0, 1.0))
        if abs(tangent.dot(up)) > 0.94:
            up = Vector((1.0, 0.0, 0.0))
        right = tangent.cross(up).normalized()
        ortho_up = right.cross(tangent).normalized()
        r = radii[i]
        ring = []
        for ai in range(segs):
            ang = (ai / segs) * math.pi * 2.0
            offset = right * (math.cos(ang) * r * sx) + ortho_up * (math.sin(ang) * r * sz)
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for ai in range(segs):
            an = (ai + 1) % segs
            bm.faces.new((r0[ai], r0[an], r1[an], r1[ai]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

def build_seamless_male_hand(name_prefix, collection, skin_mat, nail_mat, side="right", pose="pinch", scale=1.0):
    """
    Creates ONE 100% SEAMLESS sculpted anatomical adult male forearm + lean wrist + palm
    + raised metacarpal tendon ridges + knuckle bumps + tapered fingers + rounded fingertips
    using Voxel Remesh + Smooth Modifier -> ZERO mannequin joints or cylinder seams!
    Origin (0, 0, 0) sits right between thumb & index fingertips for pinpoint cube gripping.
    """
    mirror = 1.0 if side == "right" else -1.0
    bm = bmesh.new()

    # Lean muscular male forearm -> narrow anatomical wrist (matching real hand reference photos!)
    arm_pts = [
        (0.0, -5.80, 1.95),
        (0.0, -4.40, 1.56),
        (0.0, -3.10, 1.24),
        (0.0, -2.05, 1.00),
        (0.0, -1.48, 0.86),  # lean wrist crease
        (0.0, -0.96, 0.74),  # palm heel
        (0.0, -0.45, 0.62),  # center palm
    ]
    arm_radii = [0.60, 0.56, 0.49, 0.40, 0.36, 0.48, 0.56]
    add_tube_to_bmesh(bm, arm_pts, arm_radii, sx=1.18, sz=0.66, segs=24)

    # Subtle ulnar wrist bone bump (authentic male anatomy seen in images_2c7223ba.jpg!)
    add_ellipsoid_to_bmesh(bm, (0.34 * mirror, -1.58, 0.88), 0.14, 0.18, 0.13, subdivisions=2)

    # Sculpted palm body & arched back of hand
    add_ellipsoid_to_bmesh(bm, (0.0, -0.68, 0.65), 0.56, 0.56, 0.22, rot_euler=(-0.22, 0.0, 0.0), subdivisions=3)
    # Thenar thumb muscle pad
    add_ellipsoid_to_bmesh(bm, (-0.36 * mirror, -0.82, 0.52), 0.25, 0.36, 0.18, rot_euler=(-0.15, 0.1 * mirror, 0.40 * mirror), subdivisions=3)

    # Distinct dorsal metacarpal tendon ridges running down the back of the hand!
    tendon_xs = [-0.36 * mirror, -0.12 * mirror, 0.14 * mirror, 0.36 * mirror]
    for tx in tendon_xs:
        add_tube_to_bmesh(
            bm,
            [(tx * 0.48, -1.35, 0.90), (tx * 0.82, -0.78, 0.82), (tx, -0.22, 0.68)],
            [0.055, 0.068, 0.082],
            sx=0.95,
            sz=0.72,
            segs=10,
        )

    # 4 slim, natural adult male fingers curving gracefully down to grip/brace
    if pose == "pinch":
        finger_curves = [
            # Index reaches forward & curls gently over top/front-left edge of cube
            ("Index", [(-0.36 * mirror, -0.20, 0.62), (-0.38 * mirror, 0.22, 0.44), (-0.37 * mirror, 0.50, 0.16), (-0.34 * mirror, 0.58, -0.06)], [0.125, 0.108, 0.095, 0.072]),
            # Middle extends slightly further & hugs front edge
            ("Middle", [(-0.11 * mirror, -0.14, 0.64), (-0.12 * mirror, 0.34, 0.46), (-0.11 * mirror, 0.64, 0.14), (-0.10 * mirror, 0.72, -0.08)], [0.130, 0.112, 0.096, 0.074]),
            # Ring slightly softer curl beside middle
            ("Ring", [(0.15 * mirror, -0.19, 0.62), (0.17 * mirror, 0.26, 0.42), (0.18 * mirror, 0.52, 0.14), (0.18 * mirror, 0.58, -0.06)], [0.122, 0.105, 0.090, 0.068]),
            # Pinky naturally shorter & tucked gracefully
            ("Pinky", [(0.38 * mirror, -0.32, 0.56), (0.44 * mirror, 0.04, 0.38), (0.46 * mirror, 0.26, 0.16), (0.45 * mirror, 0.34, 0.00)], [0.105, 0.090, 0.076, 0.058]),
        ]
        # Opposing male thumb pinching the near-left side edge of the cube!
        thumb_pts = [
            (-0.46 * mirror, -0.92, 0.56),
            (-0.68 * mirror, -0.58, 0.34),
            (-0.66 * mirror, -0.22, 0.12),
            (-0.54 * mirror, -0.02, -0.04),
        ]
        thumb_radii = [0.165, 0.138, 0.116, 0.092]
    else:
        # Relaxed bracing left hand resting gently beside frame edge (spread natural pose like images_2c7223ba.jpg!)
        finger_curves = [
            ("Index", [(-0.36 * mirror, -0.20, 0.60), (-0.42 * mirror, 0.26, 0.42), (-0.45 * mirror, 0.62, 0.26), (-0.46 * mirror, 0.88, 0.12)], [0.122, 0.106, 0.092, 0.070]),
            ("Middle", [(-0.11 * mirror, -0.14, 0.62), (-0.11 * mirror, 0.36, 0.44), (-0.11 * mirror, 0.76, 0.28), (-0.10 * mirror, 1.04, 0.14)], [0.128, 0.110, 0.095, 0.072]),
            ("Ring", [(0.15 * mirror, -0.18, 0.60), (0.19 * mirror, 0.28, 0.42), (0.22 * mirror, 0.64, 0.26), (0.24 * mirror, 0.90, 0.12)], [0.120, 0.104, 0.088, 0.068]),
            ("Pinky", [(0.38 * mirror, -0.32, 0.54), (0.48 * mirror, 0.06, 0.38), (0.55 * mirror, 0.36, 0.24), (0.60 * mirror, 0.58, 0.12)], [0.104, 0.088, 0.075, 0.056]),
        ]
        thumb_pts = [
            (-0.46 * mirror, -0.92, 0.54),
            (-0.74 * mirror, -0.62, 0.36),
            (-0.88 * mirror, -0.32, 0.22),
            (-0.94 * mirror, -0.06, 0.10),
        ]
        thumb_radii = [0.162, 0.135, 0.114, 0.088]

    nail_specs = []
    for fname, pts, radii in finger_curves:
        add_tube_to_bmesh(bm, pts, radii, sx=0.96, sz=0.88, segs=16)
        # Subtle anatomical knuckle ridge at base & mid joint
        add_ellipsoid_to_bmesh(bm, (pts[0][0], pts[0][1], pts[0][2] + 0.05), radii[0] * 1.08, radii[0] * 1.02, radii[0] * 0.96, subdivisions=2)
        add_ellipsoid_to_bmesh(bm, (pts[1][0], pts[1][1], pts[1][2] + 0.03), radii[1] * 1.05, radii[1] * 0.98, radii[1] * 0.94, subdivisions=2)
        # Track fingertip position for clean fingernail placement
        p_prev = Vector(pts[-2])
        p_tip = Vector(pts[-1])
        fdir = (p_tip - p_prev).normalized()
        nail_specs.append((fname, p_tip - fdir * 0.06 + Vector((0.0, 0.0, radii[-1] * 0.68)), fdir, radii[-1]))

    add_tube_to_bmesh(bm, thumb_pts, thumb_radii, sx=1.02, sz=0.90, segs=16)
    tp_dir = (Vector(thumb_pts[-1]) - Vector(thumb_pts[-2])).normalized()
    nail_specs.append(("Thumb", Vector(thumb_pts[-1]) - tp_dir * 0.07 + Vector((0.0, 0.0, thumb_radii[-1] * 0.66)), tp_dir, thumb_radii[-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name_prefix}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.scale = (scale, scale, scale)
    collection.objects.link(root)

    hand_obj = bpy.data.objects.new(f"{name_prefix}_Body", mesh)
    hand_obj.data.materials.append(skin_mat)
    hand_obj.parent = root
    collection.objects.link(hand_obj)

    # Fuse ALL parts into ONE continuous seamless organic skin mesh via Voxel Remesh + Smooth!
    remesh = hand_obj.modifiers.new("VoxelFuse", type='REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = 0.026
    remesh.use_smooth_shade = True

    smooth = hand_obj.modifiers.new("OrganicSmooth", type='SMOOTH')
    smooth.factor = 0.62
    smooth.iterations = 7

    for p in mesh.polygons:
        p.use_smooth = True

    # Glossy realistic oval fingernails tucked smoothly on each fingertip
    for fname, npos, fdir, tip_r in nail_specs:
        nbm = bmesh.new()
        bmesh.ops.create_icosphere(nbm, subdivisions=2, radius=1.0)
        for v in nbm.verts:
            v.co.x *= tip_r * 0.62
            v.co.y *= tip_r * 0.92
            v.co.z *= tip_r * 0.16
        bmesh.ops.recalc_face_normals(nbm, faces=nbm.faces)
        nmesh = bpy.data.meshes.new(f"{name_prefix}_{fname}_NailMesh")
        nbm.to_mesh(nmesh)
        nbm.free()
        for p in nmesh.polygons:
            p.use_smooth = True
        nobj = bpy.data.objects.new(f"{name_prefix}_{fname}_Nail", nmesh)
        nobj.data.materials.append(nail_mat)
        nobj.parent = root
        nobj.location = npos
        nobj.rotation_euler = fdir.to_track_quat('Y', 'Z').to_euler()
        collection.objects.link(nobj)

    return root

# ---------- STUDIO LIGHTING (NO BLINDING WHITE RECTANGLE GLARES!) ----------

def setup_world_and_lighting(lighting_id, is_long):
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        if lighting_id == "soft-daylight":
            bg.inputs[0].default_value = (0.048, 0.056, 0.072, 1.0)
            bg.inputs[1].default_value = 0.68
        else:
            bg.inputs[0].default_value = (0.020, 0.024, 0.032, 1.0)
            bg.inputs[1].default_value = 0.42

    def add_area_light(name, loc, target, energy, size, color, glossy_vis=True, spread_deg=110.0):
        ld = bpy.data.lights.new(name=name, type='AREA')
        ld.energy = energy
        ld.shape = 'RECTANGLE'
        ld.size = size[0]
        ld.size_y = size[1]
        ld.color = color
        if hasattr(ld, "spread"):
            ld.spread = math.radians(spread_deg)
        obj = bpy.data.objects.new(name, ld)
        # Prevent giant ugly flat white rectangles from mirroring on the glossy marble table!
        if hasattr(obj, "visible_glossy"):
            obj.visible_glossy = glossy_vis
        bpy.context.collection.objects.link(obj)
        obj.location = loc
        direction = Vector(target) - obj.location
        obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return obj

    if lighting_id == "golden-hour":
        key_c, fill_c, rim_c = (1.0, 0.89, 0.74), (0.72, 0.82, 1.0), (1.0, 0.94, 0.84)
    elif lighting_id == "soft-daylight":
        key_c, fill_c, rim_c = (0.98, 0.99, 1.0), (0.86, 0.92, 1.0), (1.0, 1.0, 1.0)
    else:
        key_c, fill_c, rim_c = (1.0, 0.95, 0.88), (0.76, 0.86, 1.0), (1.0, 0.98, 0.96)

    if is_long:
        # Broad soft diffuse key + fill (glossy OFF so NO huge white boxes appear on the black marble!)
        add_area_light("KeySoft", (-12.0, -7.5, 14.5), (-1.2, 0.0, 0.35), 2500, (16.0, 14.0), key_c, glossy_vis=False, spread_deg=115.0)
        add_area_light("FillSoft", (12.5, 3.0, 12.5), (1.5, 0.0, 0.35), 1450, (16.0, 12.0), fill_c, glossy_vis=False, spread_deg=120.0)
        # Small tight crystal sparkle strips (glossy ON) -> makes every Rubik's sticker bevel GLINT like crystal!
        add_area_light("SparkleRimA", (-6.0, 10.5, 8.2), (0.0, 0.0, 0.3), 1050, (6.0, 1.2), rim_c, glossy_vis=True, spread_deg=75.0)
        add_area_light("SparkleRimB", (9.5, -8.5, 7.5), (1.0, 0.0, 0.3), 780, (5.5, 1.1), key_c, glossy_vis=True, spread_deg=75.0)
    else:
        add_area_light("KeySoft", (-8.5, -6.5, 13.5), (0, 0, 0.3), 1550, (11.0, 11.0), key_c, glossy_vis=False, spread_deg=115.0)
        add_area_light("FillSoft", (9.5, 4.0, 10.5), (0, 0, 0.3), 820, (12.0, 9.0), fill_c, glossy_vis=False, spread_deg=120.0)
        add_area_light("SparkleRim", (0.0, 9.5, 8.5), (0, 0, 0.25), 980, (8.0, 1.4), rim_c, glossy_vis=True, spread_deg=78.0)

def build_shared_cube_with_stickers(cube_dim, cube_size, cube_height, abs_mat, is_long):
    bevel_w = cube_size * (0.042 if is_long else 0.052)
    body_mesh = create_rounded_box_mesh("RubikBodyMesh", cube_size, cube_size, cube_height, bevel_w, segments=3)
    body_mesh.materials.append(abs_mat)

    face_span = cube_size * (0.972 if is_long else 0.948)
    cell_pitch = face_span / cube_dim
    sticker_w = cell_pitch * (0.938 if is_long else 0.910)
    sticker_h = max(0.020, cube_size * 0.036)
    # Higher bevel segments on crystal stickers -> diamond-like specular rim glints!
    sticker_mesh = create_rounded_box_mesh(
        "RubikCrystalTileMesh",
        sticker_w,
        sticker_w,
        sticker_h,
        sticker_w * 0.14,
        segments=3,
    )
    sticker_mesh.materials.append(None)

    side_w = cube_size * 0.80
    side_h = cube_height * 0.74
    side_sticker_mesh = create_rounded_box_mesh(
        "RubikSideTileMesh",
        side_w,
        sticker_h * 0.90,
        side_h,
        sticker_h * 0.45,
        segments=2,
    )
    side_sticker_mesh.materials.append(None)
    return body_mesh, sticker_mesh, side_sticker_mesh, cell_pitch, sticker_h

def build_environment(scene_data, board_w, board_h, frame_thick, frame_h):
    table_mat = make_table_material(
        scene_data["theme"],
        scene_data.get("marbleBgPath"),
        scene_data.get("woodBgPath"),
    )
    frame_mat = make_frame_material(
        scene_data["theme"],
        scene_data.get("marbleBgPath"),
        scene_data.get("oakRailPath"),
    )
    back_mat = make_inner_board_material(scene_data.get("kraftBoardPath"), scene_data["theme"])

    bpy.ops.mesh.primitive_plane_add(size=85.0, location=(0.0, 0.0, 0.0))
    table = bpy.context.active_object
    table.name = "StudioTable"
    table.data.materials.append(table_mat)

    frame_root = bpy.data.objects.new("FrameRoot", None)
    bpy.context.collection.objects.link(frame_root)

    bp_mesh = create_rounded_box_mesh("BackplateMesh", board_w + 0.03, board_h + 0.03, 0.05, 0.01, segments=1)
    bp = bpy.data.objects.new("Backplate", bp_mesh)
    bp.parent = frame_root
    bp.location = (0.0, 0.0, 0.025)
    bp.data.materials.append(back_mat)
    bpy.context.collection.objects.link(bp)

    rails = [
        ("RailTop", (0.0, board_h / 2 + frame_thick / 2, frame_h / 2), (board_w + frame_thick * 2, frame_thick, frame_h)),
        ("RailBot", (0.0, -(board_h / 2 + frame_thick / 2), frame_h / 2), (board_w + frame_thick * 2, frame_thick, frame_h)),
        ("RailLeft", (-(board_w / 2 + frame_thick / 2), 0.0, frame_h / 2), (frame_thick, board_h, frame_h)),
        ("RailRight", (board_w / 2 + frame_thick / 2, 0.0, frame_h / 2), (frame_thick, board_h, frame_h)),
    ]
    for rname, loc, dims in rails:
        rm = create_rounded_box_mesh(f"{rname}Mesh", dims[0], dims[1], dims[2], 0.042, segments=2)
        ro = bpy.data.objects.new(rname, rm)
        ro.parent = frame_root
        ro.location = loc
        ro.data.materials.append(frame_mat)
        bpy.context.collection.objects.link(ro)

    gold_mat = bpy.data.materials.new("InnerTrim")
    gold_mat.use_nodes = True
    gbsdf = gold_mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(gbsdf, ["Base Color"], (0.86, 0.70, 0.38, 1.0))
    set_bsdf_input(gbsdf, ["Metallic"], 0.96)
    set_bsdf_input(gbsdf, ["Roughness"], 0.16)

    trim_w = 0.036
    trims = [
        ("TrimT", (0.0, board_h / 2 + trim_w / 2, frame_h * 0.92), (board_w + trim_w * 2, trim_w, 0.028)),
        ("TrimB", (0.0, -(board_h / 2 + trim_w / 2), frame_h * 0.92), (board_w + trim_w * 2, trim_w, 0.028)),
        ("TrimL", (-(board_w / 2 + trim_w / 2), 0.0, frame_h * 0.92), (trim_w, board_h, 0.028)),
        ("TrimR", (board_w / 2 + trim_w / 2, 0.0, frame_h * 0.92), (trim_w, board_h, 0.028)),
    ]
    for tname, loc, dims in trims:
        tm = create_rounded_box_mesh(f"{tname}Mesh", dims[0], dims[1], dims[2], 0.008, segments=1)
        to = bpy.data.objects.new(tname, tm)
        to.parent = frame_root
        to.location = loc
        to.data.materials.append(gold_mat)
        bpy.context.collection.objects.link(to)

    return frame_root

def create_camera_with_target(name, loc, target, lens=36.0):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.sensor_width = 36.0
    cam_obj = bpy.data.objects.new(name, cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = loc

    tgt = bpy.data.objects.new(f"{name}_Target", None)
    bpy.context.collection.objects.link(tgt)
    tgt.location = target

    con = cam_obj.constraints.new(type='TRACK_TO')
    con.target = tgt
    con.track_axis = 'TRACK_NEGATIVE_Z'
    con.up_axis = 'UP_Y'

    bpy.context.scene.camera = cam_obj
    return cam_obj, tgt

def configure_cycles(scene, width, height, fps, samples):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 0
    scene.cycles.transparent_max_bounces = 2
    scene.cycles.sample_clamp_indirect = 6.0

    try:
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        scene.cycles.use_denoising = False

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.image_settings.color_mode = 'RGB'

    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
        try:
            scene.view_settings.look = 'Medium High Contrast'
        except Exception:
            pass
    scene.view_settings.exposure = 0.34

# ---------- ANIMATION HELPERS ----------

def animate_cube_shorts(parent_obj, target_pos, start_f, land_f, sx, sy, srot, cube_height, is_still):
    if is_still:
        parent_obj.location = target_pos
        parent_obj.rotation_euler = (0.0, 0.0, 0.0)
        parent_obj.scale = (1.0, 1.0, 1.0)
        return
    tx, ty, tz = target_pos
    parent_obj.location = (sx, sy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, srot)
    parent_obj.scale = (1.0, 1.0, 1.0)
    parent_obj.keyframe_insert("location", frame=1)
    parent_obj.keyframe_insert("rotation_euler", frame=1)
    parent_obj.keyframe_insert("scale", frame=1)
    if start_f > 2:
        parent_obj.keyframe_insert("location", frame=max(2, start_f))
        parent_obj.keyframe_insert("rotation_euler", frame=max(2, start_f))
        parent_obj.keyframe_insert("scale", frame=max(2, start_f))

    mid_f = max(start_f + 1, int((start_f + land_f) * 0.52))
    hop_z = tz + cube_height * 3.1
    parent_obj.location = ((sx + tx) * 0.5, (sy + ty) * 0.5, hop_z)
    parent_obj.rotation_euler = (0.20, -0.14 if sx < tx else 0.14, srot * 0.25)
    parent_obj.scale = (1.03, 1.03, 1.03)
    parent_obj.keyframe_insert("location", frame=mid_f)
    parent_obj.keyframe_insert("rotation_euler", frame=mid_f)
    parent_obj.keyframe_insert("scale", frame=mid_f)

    parent_obj.location = (tx, ty, tz)
    parent_obj.rotation_euler = (0.0, 0.0, 0.0)
    parent_obj.scale = (1.04, 1.04, 0.92)
    parent_obj.keyframe_insert("location", frame=land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=land_f)
    parent_obj.keyframe_insert("scale", frame=land_f)
    parent_obj.scale = (1.0, 1.0, 1.0)
    parent_obj.keyframe_insert("scale", frame=land_f + 4)

def animate_cube_long_pov(parent_obj, cinfo, slot_local_pos, frame_work_offset_x, fps, cube_height, is_still, still_shot, hero_cutoff_idx):
    sx_slot, sy_slot, tz = slot_local_pos
    tx_work = sx_slot + frame_work_offset_x

    if is_still:
        idx = int(cinfo["orderIdx"])
        if still_shot == "hook":
            # Mid-air dramatic tumbling cube rain over black marble!
            z_air = tz + float(cinfo.get("dropZ", 4.0)) * (0.12 + 0.85 * ((idx % 7) / 6.0))
            parent_obj.location = (float(cinfo["scatterX"]), float(cinfo["scatterY"]), z_air)
            parent_obj.rotation_euler = (float(cinfo.get("dropRotX", 0.3)), float(cinfo.get("dropRotY", -0.2)), float(cinfo.get("scatterRotZ", 0.5)))
        elif still_shot == "gather":
            # All cubes neatly stacked in the glowing supply pile on the left beside empty frame!
            parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]))
            parent_obj.rotation_euler = (0.0, 0.0, float(cinfo["pileRotZ"]))
        elif still_shot == "pickup":
            # Early build: male hand picking a bright cube straight off the left pile!
            cut = int(hero_cutoff_idx * 0.35)
            if idx < cut:
                parent_obj.location = (tx_work, sy_slot, tz)
                parent_obj.rotation_euler = (0.0, 0.0, 0.0)
            elif idx == cut:
                parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]) + cube_height * 1.9)
                parent_obj.rotation_euler = (0.06, -0.08, float(cinfo["pileRotZ"]) * 0.5)
            else:
                parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]))
                parent_obj.rotation_euler = (0.0, 0.0, float(cinfo["pileRotZ"]))
        elif still_shot == "final":
            # Completed crystal portrait centered dead-on beneath overhead POV camera!
            parent_obj.location = (tx_work, sy_slot, tz)
            parent_obj.rotation_euler = (0.0, 0.0, 0.0)
        else:
            # "placing" default: 62% filled portrait, hero cube held in male hand right over next slot!
            if idx < hero_cutoff_idx:
                parent_obj.location = (tx_work, sy_slot, tz)
                parent_obj.rotation_euler = (0.0, 0.0, 0.0)
            elif idx == hero_cutoff_idx:
                parent_obj.location = (tx_work - 0.12, sy_slot - 0.04, tz + cube_height * 2.05)
                parent_obj.rotation_euler = (0.06, -0.08, 0.10)
            else:
                parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]))
                parent_obj.rotation_euler = (0.0, 0.0, float(cinfo["pileRotZ"]))
        return None

    drop_start_f = max(1, int(round(float(cinfo["dropStartSec"]) * fps)))
    drop_land_f = max(drop_start_f + 4, int(round(float(cinfo["dropLandSec"]) * fps)))
    gather_start_f = max(drop_land_f + 2, int(round(float(cinfo["gatherStartSec"]) * fps)))
    gather_end_f = max(gather_start_f + 4, int(round(float(cinfo["gatherEndSec"]) * fps)))
    pick_f = max(gather_end_f + 1, int(round(float(cinfo["startSec"]) * fps)))
    land_f = max(pick_f + 4, int(round(float(cinfo["landSec"]) * fps)))

    dx, dy, dz = float(cinfo["scatterX"]), float(cinfo["scatterY"]), float(cinfo["dropZ"])
    drx, dry, drz = float(cinfo["dropRotX"]), float(cinfo["dropRotY"]), float(cinfo["scatterRotZ"])
    px, py, pz, prz = float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]), float(cinfo["pileRotZ"])

    parent_obj.location = (dx, dy, dz)
    parent_obj.rotation_euler = (drx, dry, drz)
    parent_obj.keyframe_insert("location", frame=1)
    parent_obj.keyframe_insert("rotation_euler", frame=1)
    if drop_start_f > 2:
        parent_obj.keyframe_insert("location", frame=drop_start_f)
        parent_obj.keyframe_insert("rotation_euler", frame=drop_start_f)

    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz)
    parent_obj.keyframe_insert("location", frame=drop_land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f)

    parent_obj.location = (dx, dy, tz + cube_height * 0.55)
    parent_obj.rotation_euler = (0.08, -0.06, drz * 0.96)
    parent_obj.keyframe_insert("location", frame=drop_land_f + 3)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f + 3)

    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz * 0.95)
    parent_obj.keyframe_insert("location", frame=drop_land_f + 6)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f + 6)

    parent_obj.keyframe_insert("location", frame=gather_start_f)
    parent_obj.keyframe_insert("rotation_euler", frame=gather_start_f)

    g_mid_f = (gather_start_f + gather_end_f) // 2
    parent_obj.location = ((dx + px) * 0.5, (dy + py) * 0.5, max(tz, pz) + 0.16)
    parent_obj.keyframe_insert("location", frame=g_mid_f)

    parent_obj.location = (px, py, pz)
    parent_obj.rotation_euler = (0.0, 0.0, prz)
    parent_obj.keyframe_insert("location", frame=gather_end_f)
    parent_obj.keyframe_insert("rotation_euler", frame=gather_end_f)

    parent_obj.keyframe_insert("location", frame=pick_f)
    parent_obj.keyframe_insert("rotation_euler", frame=pick_f)

    lift_f = pick_f + max(1, int((land_f - pick_f) * 0.24))
    carry_f = pick_f + max(2, int((land_f - pick_f) * 0.62))
    arc_z = max(pz, tz) + cube_height * 2.5

    parent_obj.location = (px, py, arc_z)
    parent_obj.rotation_euler = (0.04, -0.08, prz * 0.4)
    parent_obj.keyframe_insert("location", frame=lift_f)
    parent_obj.keyframe_insert("rotation_euler", frame=lift_f)

    parent_obj.location = (tx_work, sy_slot, arc_z * 0.92)
    parent_obj.rotation_euler = (0.02, -0.03, 0.05)
    parent_obj.keyframe_insert("location", frame=carry_f)
    parent_obj.keyframe_insert("rotation_euler", frame=carry_f)

    parent_obj.location = (tx_work, sy_slot, tz)
    parent_obj.rotation_euler = (0.0, 0.0, 0.0)
    parent_obj.keyframe_insert("location", frame=land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=land_f)

    return {
        "pick_f": pick_f, "lift_f": lift_f, "carry_f": carry_f, "land_f": land_f,
        "px": px, "py": py, "pz": pz, "tx": tx_work, "ty": sy_slot, "tz": tz,
        "is_hand": bool(cinfo.get("isHandPick", True)),
    }

def animate_hand_sequence(hand_root, pick_events, solve_end_f, outro_start_f, cube_height, offscreen_pos):
    ox, oy, oz = offscreen_pos
    hand_root.location = (ox, oy, oz)
    hand_root.rotation_euler = (0.0, 0.0, 0.22)
    hand_root.keyframe_insert("location", frame=1)
    hand_root.keyframe_insert("rotation_euler", frame=1)

    events = [ev for ev in pick_events if ev and ev["is_hand"]]
    if not events:
        return
    events.sort(key=lambda e: e["pick_f"])

    enter_f = max(2, events[0]["pick_f"] - 10)
    hand_root.location = (ox, oy, oz)
    hand_root.keyframe_insert("location", frame=enter_f)

    for ev in events:
        pf, lf, cf, ef = ev["pick_f"], ev["lift_f"], ev["carry_f"], ev["land_f"]
        px, py, pz = ev["px"], ev["py"], ev["pz"]
        tx, ty, tz = ev["tx"], ev["ty"], ev["tz"]
        hover_z = max(pz, tz) + cube_height * 2.5

        approach_f = max(2, pf - 3)
        hand_root.location = (px, py, pz + cube_height * 1.45)
        hand_root.rotation_euler = (0.05, 0.0, 0.16)
        hand_root.keyframe_insert("location", frame=approach_f)
        hand_root.keyframe_insert("rotation_euler", frame=approach_f)

        hand_root.location = (px, py, pz + cube_height * 0.25)
        hand_root.rotation_euler = (0.02, -0.02, 0.12)
        hand_root.keyframe_insert("location", frame=pf)
        hand_root.keyframe_insert("rotation_euler", frame=pf)

        hand_root.location = (px, py, hover_z + cube_height * 0.25)
        hand_root.rotation_euler = (0.02, -0.05, 0.08)
        hand_root.keyframe_insert("location", frame=lf)
        hand_root.keyframe_insert("rotation_euler", frame=lf)

        hand_root.location = (tx, ty, hover_z * 0.92 + cube_height * 0.25)
        hand_root.rotation_euler = (0.0, 0.0, 0.04)
        hand_root.keyframe_insert("location", frame=cf)
        hand_root.keyframe_insert("rotation_euler", frame=cf)

        hand_root.location = (tx, ty, tz + cube_height * 0.25)
        hand_root.keyframe_insert("location", frame=ef)

        rel_f = ef + 2
        hand_root.location = (tx, ty, tz + cube_height * 1.40)
        hand_root.keyframe_insert("location", frame=rel_f)

    exit_f = max(solve_end_f + 4, outro_start_f - 4)
    hand_root.location = (ox, oy, oz)
    hand_root.rotation_euler = (0.0, 0.0, 0.25)
    hand_root.keyframe_insert("location", frame=exit_f)
    hand_root.keyframe_insert("rotation_euler", frame=exit_f)

# ---------- MAIN SCENE BUILD ----------

def build_scene(scene_data, is_still, still_shot):
    clear_scene()
    scene = bpy.context.scene
    cols = int(scene_data["cols"])
    rows = int(scene_data["rows"])
    cube_dim = int(scene_data["cubeDim"])
    fps = int(scene_data["fps"])
    width = int(scene_data["width"])
    height = int(scene_data["height"])
    samples = int(scene_data["samples"])
    aspect = scene_data.get("aspect", "9:16")
    is_long = (aspect == "16:9")
    enable_hands = bool(scene_data.get("enableHands", is_long))

    cube_size = float(scene_data.get("cubeSize", 0.91))
    cube_gap = float(scene_data.get("cubeGap", 0.012 if is_long else 0.018))
    cube_height = float(scene_data.get("cubeHeight", 0.48))
    pitch = cube_size + cube_gap
    board_w = cols * pitch + cube_gap
    board_h = rows * pitch + cube_gap
    frame_thick = float(scene_data.get("frameThick", 0.56))
    frame_h = 0.58
    frame_work_offset_x = float(scene_data.get("frameWorkOffsetX", 0.0))

    configure_cycles(scene, width, height, fps, samples)
    setup_world_and_lighting(scene_data.get("lighting", "warm-studio"), is_long)
    frame_root = build_environment(scene_data, board_w, board_h, frame_thick, frame_h)

    abs_mat = make_abs_black_material()
    sticker_cache = {}
    side_palette_hex = ["#D91E28", "#0050C8", "#FFE000", "#00B556", "#FF6E00", "#F8F7F4"]
    body_mesh, sticker_mesh, side_sticker_mesh, cell_pitch, sticker_h = build_shared_cube_with_stickers(
        cube_dim, cube_size, cube_height, abs_mat, is_long
    )

    sticker_start_xy = -((cube_dim - 1) * cell_pitch) / 2.0
    z_top_sticker = cube_height / 2.0 + sticker_h * 0.44
    z_cube_rest = cube_height / 2.0 + 0.05

    cubes_col = bpy.data.collections.new("RubikCubes")
    scene.collection.children.link(cubes_col)

    n_cubes = len(scene_data["cubes"])
    hero_cutoff_idx = int(n_cubes * 0.62)
    pick_events = []

    for idx, cinfo in enumerate(scene_data["cubes"]):
        r = int(cinfo["r"])
        c = int(cinfo["c"])
        sx_slot = (c - (cols - 1) / 2.0) * pitch
        sy_slot = ((rows - 1) / 2.0 - r) * pitch

        parent = bpy.data.objects.new(f"Cube_{r}_{c}", body_mesh)
        cubes_col.objects.link(parent)

        stickers = cinfo["stickers"]
        for sy in range(cube_dim):
            for sx in range(cube_dim):
                hx = stickers[sy * cube_dim + sx]
                s_mat = make_sticker_material(hx, sticker_cache)
                so = bpy.data.objects.new(f"S_{r}_{c}_{sy}_{sx}", sticker_mesh)
                so.material_slots[0].link = 'OBJECT'
                so.material_slots[0].material = s_mat
                so.parent = parent
                so.location = (
                    sticker_start_xy + sx * cell_pitch,
                    -(sticker_start_xy + sy * cell_pitch),
                    z_top_sticker,
                )
                cubes_col.objects.link(so)

        side_offset = cube_size / 2.0 + 0.006
        if is_long or c % 2 == 0 or is_still:
            sides = [("F", (0.0, -side_offset, 0.0), (0.0, 0.0, 0.0))]
            if is_long:
                sides.extend([
                    ("B", (0.0, side_offset, 0.0), (0.0, 0.0, 0.0)),
                    ("L", (-side_offset, 0.0, 0.0), (0.0, 0.0, math.pi / 2)),
                    ("R", (side_offset, 0.0, 0.0), (0.0, 0.0, math.pi / 2)),
                ])
            for s_tag, s_loc, s_rot in sides:
                side_color_hx = side_palette_hex[(idx + ord(s_tag)) % len(side_palette_hex)]
                sm = make_sticker_material(side_color_hx, sticker_cache)
                tile = bpy.data.objects.new(f"SF_{r}_{c}_{s_tag}", side_sticker_mesh)
                tile.material_slots[0].link = 'OBJECT'
                tile.material_slots[0].material = sm
                tile.parent = parent
                tile.location = s_loc
                tile.rotation_euler = s_rot
                cubes_col.objects.link(tile)

        if is_long:
            ev = animate_cube_long_pov(
                parent,
                cinfo,
                (sx_slot, sy_slot, z_cube_rest),
                frame_work_offset_x,
                fps,
                cube_height,
                is_still,
                still_shot,
                hero_cutoff_idx,
            )
            if ev:
                pick_events.append(ev)
        else:
            start_f = max(1, int(round(float(cinfo["startSec"]) * fps)))
            land_f = max(start_f + 4, int(round(float(cinfo["landSec"]) * fps)))
            animate_cube_shorts(
                parent,
                (sx_slot, sy_slot, z_cube_rest),
                start_f,
                land_f,
                float(cinfo["scatterX"]),
                float(cinfo["scatterY"]),
                float(cinfo["scatterRotZ"]),
                cube_height,
                is_still,
            )

    if is_long:
        solve_end_f = int(round(float(scene_data["solveEndSec"]) * fps))
        outro_start_f = int(round(float(scene_data["outroStartSec"]) * fps))
        total_f = int(scene_data["totalFrames"])
        frame_root.location = (frame_work_offset_x, 0.0, 0.0)

        show_hands_now = enable_hands and (not is_still or still_shot in ("pickup", "placing"))
        if show_hands_now:
            hands_col = bpy.data.collections.new("MaleHands")
            scene.collection.children.link(hands_col)
            skin_mat = make_male_skin_material()
            nail_mat = make_nail_material()

            right_hand = build_seamless_male_hand(
                "RightMaleHand", hands_col, skin_mat, nail_mat, side="right", pose="pinch", scale=1.55
            )
            left_hand = build_seamless_male_hand(
                "LeftMaleHand", hands_col, skin_mat, nail_mat, side="left", pose="brace", scale=1.48
            )

            if is_still:
                if still_shot == "pickup":
                    cut = int(hero_cutoff_idx * 0.35)
                    hc_info = scene_data["cubes"][min(cut, n_cubes - 1)]
                    right_hand.location = (float(hc_info["pileX"]) + 0.05, float(hc_info["pileY"]) - 0.04, float(hc_info["pileZ"]) + cube_height * 2.1)
                    right_hand.rotation_euler = (0.04, -0.04, 0.34)
                else:
                    hc_info = scene_data["cubes"][min(hero_cutoff_idx, n_cubes - 1)]
                    hr, hc = int(hc_info["r"]), int(hc_info["c"])
                    hx = (hc - (cols - 1) / 2.0) * pitch + frame_work_offset_x
                    hy = ((rows - 1) / 2.0 - hr) * pitch
                    right_hand.location = (hx - 0.06, hy - 0.04, z_cube_rest + cube_height * 2.25)
                    right_hand.rotation_euler = (0.03, -0.04, 0.24)
                left_hand.location = (frame_work_offset_x - board_w / 2 - 0.92, -1.65, z_cube_rest + 0.24)
                left_hand.rotation_euler = (0.08, 0.06, -0.58)
            else:
                animate_hand_sequence(
                    right_hand,
                    pick_events,
                    solve_end_f,
                    outro_start_f,
                    cube_height,
                    offscreen_pos=(frame_work_offset_x + board_w * 0.95 + 4.5, -board_h * 0.78 - 3.5, 4.2),
                )
                left_enter_f = max(2, int(round(float(scene_data["introEndSec"]) * fps)))
                left_exit_f = max(solve_end_f + 4, outro_start_f - 4)
                left_off = (-(board_w * 1.1 + 7.0), -board_h * 0.82 - 3.5, 3.8)
                left_brace = (frame_work_offset_x - board_w / 2 - 0.92, -1.65, z_cube_rest + 0.24)
                left_hand.location = left_off
                left_hand.rotation_euler = (0.08, 0.06, -0.58)
                left_hand.keyframe_insert("location", frame=1)
                left_hand.keyframe_insert("location", frame=left_enter_f)
                left_hand.location = left_brace
                left_hand.keyframe_insert("location", frame=left_enter_f + 12)
                left_hand.keyframe_insert("location", frame=solve_end_f)
                left_hand.location = left_off
                left_hand.keyframe_insert("location", frame=left_exit_f)

        pov_work_z = max(board_w * 1.65, board_h * 2.15) + 4.8
        pov_hero_z = max(board_w * 1.25, board_h * 1.72) + 3.4

        if is_still and still_shot == "final":
            create_camera_with_target("MainCam", (frame_work_offset_x, -0.45, pov_hero_z), (frame_work_offset_x, 0.0, 0.20), lens=36.0)
            return scene
        if is_still and still_shot == "hook":
            create_camera_with_target("MainCam", (-0.65, -pov_work_z * 0.34, pov_work_z * 0.88), (-0.65, 0.0, 0.45), lens=35.0)
            return scene

        cam, tgt = create_camera_with_target("MainCam", (-0.65, -0.95, pov_work_z), (-0.65, 0.0, 0.25), lens=36.0)
        if not is_still:
            cam.location = (-0.65, -0.95, pov_work_z)
            tgt.location = (-0.65, 0.0, 0.25)
            cam.keyframe_insert("location", frame=1)
            tgt.keyframe_insert("location", frame=1)
            cam.keyframe_insert("location", frame=solve_end_f)
            tgt.keyframe_insert("location", frame=solve_end_f)

            cam.location = (frame_work_offset_x, -0.45, pov_hero_z)
            tgt.location = (frame_work_offset_x, 0.0, 0.20)
            cam.keyframe_insert("location", frame=outro_start_f)
            tgt.keyframe_insert("location", frame=outro_start_f)

            cam.location = (frame_work_offset_x, -0.45, pov_hero_z)
            tgt.location = (frame_work_offset_x, 0.0, 0.20)
            cam.keyframe_insert("location", frame=total_f)
            tgt.keyframe_insert("location", frame=total_f)

            for obj in (cam, tgt):
                if obj.animation_data and obj.animation_data.action:
                    for fc in obj.animation_data.action.fcurves:
                        for kp in fc.keyframe_points:
                            kp.interpolation = 'BEZIER'
        return scene

    # ---------- 9:16 SHORTS CAMERA RIG ----------
    max_span = max(board_w + frame_thick * 2, board_h + frame_thick * 2)
    hero_z = max_span * 1.62 + 3.2
    hero_cam_loc = (0.0, -0.8, hero_z)

    if is_still:
        if still_shot == "hook":
            create_camera_with_target("MainCam", (-2.6, -hero_z * 0.56, hero_z * 0.62), (0.0, -1.5, 0.3), lens=36.0)
        elif still_shot == "final":
            create_camera_with_target("MainCam", hero_cam_loc, (0.0, 0.0, 0.20), lens=38.0)
        else:
            create_camera_with_target("MainCam", (0.0, -hero_z * 0.42, hero_z * 0.96), (0.0, 0.0, 0.25), lens=38.0)
        return scene

    cam, tgt = create_camera_with_target("MainCam", (0.0, -hero_z * 0.65, hero_z * 0.58), (0.0, -2.5, 0.3), lens=36.0)
    intro_f = max(2, int(round(float(scene_data["introEndSec"]) * fps)))
    solve_end_f = max(intro_f + 10, int(round(float(scene_data["solveEndSec"]) * fps)))
    outro_start_f = max(solve_end_f + 8, int(round(float(scene_data["outroStartSec"]) * fps)))
    total_f = int(scene_data["totalFrames"])

    cam.location = (-3.6, -hero_z * 0.62, hero_z * 0.44)
    tgt.location = (0.0, -4.0, 0.3)
    cam.keyframe_insert("location", frame=1)
    tgt.keyframe_insert("location", frame=1)
    cam.location = (2.8, -hero_z * 0.44, hero_z * 0.78)
    tgt.location = (0.0, -1.0, 0.3)
    cam.keyframe_insert("location", frame=intro_f)
    tgt.keyframe_insert("location", frame=intro_f)
    mid_solve_f = int((intro_f + solve_end_f) * 0.5)
    cam.location = (-2.4, -hero_z * 0.38, hero_z * 0.80)
    tgt.location = (0.0, 0.0, 0.3)
    cam.keyframe_insert("location", frame=mid_solve_f)
    tgt.keyframe_insert("location", frame=mid_solve_f)
    cam.location = (1.5, -hero_z * 0.30, hero_z * 0.78)
    tgt.location = (0.0, 0.2, 0.3)
    cam.keyframe_insert("location", frame=solve_end_f)
    tgt.keyframe_insert("location", frame=solve_end_f)
    cam.location = hero_cam_loc
    tgt.location = (0.0, 0.0, 0.2)
    cam.keyframe_insert("location", frame=outro_start_f)
    tgt.keyframe_insert("location", frame=outro_start_f)
    cam.keyframe_insert("location", frame=total_f)
    tgt.keyframe_insert("location", frame=total_f)

    for obj in (cam, tgt):
        if obj.animation_data and obj.animation_data.action:
            for fc in obj.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = 'BEZIER'

    return scene

def main():
    args = parse_args()
    scene_path = args.get("scene")
    mode = args.get("mode", "still")
    still_shot = args.get("still-shot", "placing")
    out_path = os.path.abspath(args.get("out", "blender_out/render.png"))

    if not scene_path or not os.path.exists(scene_path):
        raise RuntimeError(f"Missing scene JSON: {scene_path}")

    with open(scene_path, "r", encoding="utf-8") as f:
        scene_data = json.load(f)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    is_still = (mode == "still")
    scene = build_scene(scene_data, is_still, still_shot)

    if is_still:
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = out_path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        print(f"[BlenderRender] STILL ({still_shot}) DONE in {dt:.1f}s -> {out_path}", flush=True)
        return

    total_frames = int(scene_data["totalFrames"])
    start_f = max(1, int(args.get("start", 1)))
    end_f = min(total_frames, int(args.get("end", total_frames)))
    part_idx = int(args.get("part", 0))
    total_parts = int(args.get("total-parts", 1))
    shard_total = max(1, end_f - start_f + 1)

    scene.frame_start = start_f
    scene.frame_end = end_f
    scene.render.image_settings.file_format = 'PNG'

    frames_dir = os.path.join(os.path.dirname(out_path), f"frames_part_{part_idx:02d}")
    os.makedirs(frames_dir, exist_ok=True)

    t0 = time.time()
    print(
        "__CLOUD_PROGRESS__" + json.dumps({
            "part": part_idx, "totalParts": total_parts,
            "framesDone": 0, "framesTotal": shard_total, "fps": 0, "etaSec": 0,
        }),
        flush=True,
    )

    last_log = 0.0
    for fnum in range(start_f, end_f + 1):
        scene.frame_set(fnum)
        scene.render.filepath = os.path.join(frames_dir, f"f_{fnum:05d}.png")
        bpy.ops.render.render(write_still=True)
        done = fnum - start_f + 1
        now = time.time()
        if (now - last_log) >= 10.0 or done == shard_total or done == 1:
            last_log = now
            el = max(0.5, now - t0)
            fps_val = done / el
            rem = max(0, shard_total - done)
            eta = int(rem / fps_val) if fps_val > 0.01 else 0
            print(
                "__CLOUD_PROGRESS__" + json.dumps({
                    "part": part_idx, "totalParts": total_parts,
                    "framesDone": done, "framesTotal": shard_total,
                    "fps": round(fps_val, 2), "etaSec": eta,
                }),
                flush=True,
            )
            print(
                f"[BlenderRender] Shard {part_idx+1}/{total_parts} | Frames {done}/{shard_total} ({rem} left) | {fps_val:.2f} fps | ETA {eta}s",
                flush=True,
            )

    print(f"[BlenderRender] SHARD {part_idx+1}/{total_parts} PNGs DONE in {time.time()-t0:.1f}s -> {frames_dir}", flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"[CloudRender] FAILED: {e}", file=sys.stderr, flush=True)
        sys.exit(1)
