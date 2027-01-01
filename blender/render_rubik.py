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

def hex_to_linear_rgba(hx):
    hx = hx.lstrip("#")
    r = int(hx[0:2], 16) / 255.0
    g = int(hx[2:4], 16) / 255.0
    b = int(hx[4:6], 16) / 255.0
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

# ---------- ULTRA-REALISTIC MATERIALS ----------

def make_abs_black_material():
    mat = bpy.data.materials.new("ABS_Black_Plastic")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.015, 0.017, 0.020, 1.0))
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.72)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.62)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.11)

    # Subtle micro-molded ABS roughness variation for photoreal specular edges
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 95.0
    noise.inputs["Detail"].default_value = 4.0
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["To Min"].default_value = 0.17
    ramp.inputs["To Max"].default_value = 0.28
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    return mat

def make_sticker_material(hex_color, cache):
    if hex_color in cache:
        return cache[hex_color]
    mat = bpy.data.materials.new(f"Sticker_{hex_color.lstrip('#')}")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], hex_to_linear_rgba(hex_color))
    set_bsdf_input(bsdf, ["Roughness"], 0.13)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.80)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 1.0)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.042)
    # Tiny glossy speedcube micro-sheen bump
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 140.0
    noise.inputs["Detail"].default_value = 3.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.025
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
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
        mapping.inputs["Scale"].default_value = (1.5, 1.5, 1.0)
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

        # Real subtle surface bump & gloss variation driven by veins/grain
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.055 if theme == "warm-oak" else 0.028
        bump.inputs["Distance"].default_value = 0.008
        nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        rough_map = nt.nodes.new("ShaderNodeMapRange")
        rough_map.inputs["From Min"].default_value = 0.05
        rough_map.inputs["From Max"].default_value = 0.85
        if theme == "warm-oak":
            rough_map.inputs["To Min"].default_value = 0.28
            rough_map.inputs["To Max"].default_value = 0.44
        else:
            rough_map.inputs["To Min"].default_value = 0.10
            rough_map.inputs["To Max"].default_value = 0.22
        nt.links.new(tex.outputs["Color"], rough_map.inputs["Value"])
        nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.022, 0.024, 0.029, 1.0) if theme != "warm-oak" else (0.18, 0.11, 0.06, 1.0))
        set_bsdf_input(bsdf, ["Roughness"], 0.14 if theme != "warm-oak" else 0.34)

    if theme == "warm-oak":
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.32)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.18)
    else:
        set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.86)
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.84)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.065)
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
        mapping.inputs["Scale"].default_value = (0.38, 0.38, 0.38)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.04, 0.04, 0.05, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.19)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.78)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.08)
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
        noise.inputs["Scale"].default_value = 55.0
        noise.inputs["Detail"].default_value = 7.0
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0.012, 0.013, 0.016, 1.0)
        ramp.color_ramp.elements[1].color = (0.028, 0.030, 0.036, 1.0)
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf_input(bsdf, ["Roughness"], 0.62)
    return mat

def make_male_skin_material():
    """Photoreal Cycles SSS male skin shader with natural warm undertone variation & micro-pore bump."""
    mat = bpy.data.materials.new("Male_Skin_SSS")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    coord = nt.nodes.new("ShaderNodeTexCoord")
    # Tonal variation (warm olive-tan healthy male skin tone with subtle undertone modulation)
    tone_noise = nt.nodes.new("ShaderNodeTexNoise")
    tone_noise.inputs["Scale"].default_value = 6.5
    tone_noise.inputs["Detail"].default_value = 6.0
    tone_noise.inputs["Roughness"].default_value = 0.6
    nt.links.new(coord.outputs["Object"], tone_noise.inputs["Vector"])

    tone_ramp = nt.nodes.new("ShaderNodeValToRGB")
    tone_ramp.color_ramp.elements[0].position = 0.25
    tone_ramp.color_ramp.elements[0].color = (0.37, 0.21, 0.135, 1.0)  # richer warm shadow/knuckle tone
    tone_ramp.color_ramp.elements[1].position = 0.78
    tone_ramp.color_ramp.elements[1].color = (0.58, 0.365, 0.245, 1.0)  # natural lit skin tone
    nt.links.new(tone_noise.outputs["Fac"], tone_ramp.inputs["Fac"])
    nt.links.new(tone_ramp.outputs["Color"], bsdf.inputs["Base Color"])

    # Real subsurface scattering for lifelike backlit fingers & knuckles
    set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], 0.32)
    set_bsdf_input(bsdf, ["Subsurface Scale"], 0.045)
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.42, 0.24)
    if "Subsurface Color" in bsdf.inputs:
        bsdf.inputs["Subsurface Color"].default_value = (0.76, 0.34, 0.22, 1.0)

    # Fine skin pore & crease micro-bump
    pore_noise = nt.nodes.new("ShaderNodeTexNoise")
    pore_noise.inputs["Scale"].default_value = 72.0
    pore_noise.inputs["Detail"].default_value = 8.0
    pore_noise.inputs["Roughness"].default_value = 0.65
    nt.links.new(coord.outputs["Object"], pore_noise.inputs["Vector"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.11
    bump.inputs["Distance"].default_value = 0.012
    nt.links.new(pore_noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # Natural satin skin sheen (oils on knuckles & fingers)
    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.2
    rough_map.inputs["From Max"].default_value = 0.8
    rough_map.inputs["To Min"].default_value = 0.34
    rough_map.inputs["To Max"].default_value = 0.50
    nt.links.new(tone_noise.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.52)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.14)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.38)
    return mat

def make_nail_material():
    mat = bpy.data.materials.new("Fingernail_Keratin")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.76, 0.58, 0.49, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.17)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.68)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.72)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.11)
    set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], 0.22)
    return mat

def make_sleeve_material():
    mat = bpy.data.materials.new("Cuff_Fabric")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.045, 0.050, 0.062, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.88)
    set_bsdf_input(bsdf, ["Sheen Weight", "Sheen"], 0.45)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 90.0
    noise.inputs["Detail"].default_value = 6.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.18
    bump.inputs["Distance"].default_value = 0.015
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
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

def create_organic_ellipsoid_mesh(name, rx, ry, rz, subdivisions=3):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    for v in bm.verts:
        v.co.x *= rx
        v.co.y *= ry
        v.co.z *= rz
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return mesh

def create_tapered_limb_mesh(name, r_start, r_end, length, sx_scale=1.0, sy_scale=1.0, segs=24):
    """Smooth capped capsule/tapered cylinder along +Y for organic male wrist/forearm/phalanges."""
    bm = bmesh.new()
    rings = []
    steps = 6
    for si in range(steps + 1):
        t = si / steps
        y = -t * length
        # Slight natural muscle swell in the middle
        swell = 1.0 + 0.06 * math.sin(t * math.pi)
        r = (r_start * (1.0 - t) + r_end * t) * swell
        ring_verts = []
        for ai in range(segs):
            ang = (ai / segs) * math.pi * 2.0
            vx = math.cos(ang) * r * sx_scale
            vz = math.sin(ang) * r * sy_scale
            ring_verts.append(bm.verts.new((vx, y, vz)))
        rings.append(ring_verts)
    for si in range(steps):
        r0 = rings[si]
        r1 = rings[si + 1]
        for ai in range(segs):
            an = (ai + 1) % segs
            bm.faces.new((r0[ai], r0[an], r1[an], r1[ai]))
    # Smooth domed caps
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return mesh

def build_shared_cube_with_stickers(cube_dim, cube_size, cube_height, abs_mat, is_long):
    """Build ONE high-detail rounded Rubik cube mesh with tight flush beveled glossy stickers."""
    # Tighter outer housing bevel keeps neighboring cubes looking crisp & seamless (no wide black trench!)
    bevel_w = cube_size * (0.042 if is_long else 0.055)
    body_mesh = create_rounded_box_mesh("RubikBodyMesh", cube_size, cube_size, cube_height, bevel_w, segments=3)
    body_mesh.materials.append(abs_mat)

    # Flush glossy sticker tiles covering 96.5% of cube face -> eliminates distracting black gap inside frame!
    face_span = cube_size * (0.968 if is_long else 0.945)
    cell_pitch = face_span / cube_dim
    sticker_w = cell_pitch * (0.935 if is_long else 0.905)
    sticker_h = max(0.018, cube_size * 0.032)
    sticker_mesh = create_rounded_box_mesh(
        "RubikStickerMesh",
        sticker_w,
        sticker_w,
        sticker_h,
        sticker_w * 0.11,
        segments=2,
    )
    sticker_mesh.materials.append(None)

    # Side color tiles (shown on all 4 vertical sides for 16:9 tumbling/carried cubes!)
    side_w = cube_size * 0.78
    side_h = cube_height * 0.72
    side_sticker_mesh = create_rounded_box_mesh(
        "RubikSideStickerMesh",
        side_w,
        sticker_h * 0.85,
        side_h,
        sticker_h * 0.45,
        segments=2,
    )
    side_sticker_mesh.materials.append(None)
    return body_mesh, sticker_mesh, side_sticker_mesh, cell_pitch, sticker_h

# ---------- ANATOMICAL MALE HUMAN HAND RIG ----------

def build_male_hand_rig(name_prefix, collection, skin_mat, nail_mat, sleeve_mat, side="right", scale=1.0):
    """
    Constructs a realistic sculpted male right or left forearm + hand + 5 articulated fingers
    with knuckles, nails, thumb muscle contour, and rolled dark cuff sleeve.
    Local origin (0, 0, 0) sits right between the thumb & index fingertip pinch point!
    So parenting/moving the root directly to a cube's position aligns the grip naturally.
    """
    mirror = 1.0 if side == "right" else -1.0
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.scale = (scale, scale, scale)
    collection.objects.link(root)

    def add_part(part_name, mesh, loc, rot=(0.0, 0.0, 0.0), parent=root, mat=skin_mat):
        obj = bpy.data.objects.new(f"{name_prefix}_{part_name}", mesh)
        obj.data.materials.append(mat)
        obj.parent = parent
        obj.location = loc
        obj.rotation_euler = rot
        collection.objects.link(obj)
        return obj

    # Hand body pivot shifted back & slightly up so (0, 0, 0) is the natural fingertip pinch point
    palm_pivot = bpy.data.objects.new(f"{name_prefix}_PalmPivot", None)
    palm_pivot.parent = root
    palm_pivot.location = (0.0, -0.58, 0.72)
    palm_pivot.rotation_euler = (-0.42, 0.0, 0.0)
    collection.objects.link(palm_pivot)

    # Sculpted arched palm
    palm_mesh = create_rounded_box_mesh(f"{name_prefix}_PalmMesh", 1.18, 1.24, 0.42, 0.19, segments=3)
    add_part("Palm", palm_mesh, (0.0, -0.62, 0.0), parent=palm_pivot)

    # Muscular thumb base (thenar eminence)
    thenar_mesh = create_organic_ellipsoid_mesh(f"{name_prefix}_Thenar", 0.36, 0.48, 0.24, subdivisions=3)
    add_part("Thenar", thenar_mesh, (-0.36 * mirror, -0.78, -0.10), rot=(0.12, 0.0, 0.35 * mirror), parent=palm_pivot)

    # Subtle rounded dorsal tendon/heel pad
    heel_mesh = create_organic_ellipsoid_mesh(f"{name_prefix}_Heel", 0.56, 0.36, 0.25, subdivisions=3)
    add_part("Heel", heel_mesh, (0.0, -1.16, -0.02), parent=palm_pivot)

    # Wrist & muscular male forearm extending smoothly behind (-Y)
    wrist_mesh = create_tapered_limb_mesh(f"{name_prefix}_Wrist", 0.42, 0.49, 1.05, sx_scale=1.18, sy_scale=0.68)
    add_part("Wrist", wrist_mesh, (0.0, -1.15, -0.02), rot=(0.04, 0.0, 0.0), parent=palm_pivot)

    forearm_mesh = create_tapered_limb_mesh(f"{name_prefix}_Forearm", 0.50, 0.68, 4.2, sx_scale=1.12, sy_scale=0.82)
    add_part("Forearm", forearm_mesh, (0.0, -2.05, -0.04), rot=(0.06, 0.0, 0.0), parent=palm_pivot)

    # Dark charcoal rolled cuff sleeve covering upper forearm (adds realism & cinematic framing!)
    cuff_mesh = create_tapered_limb_mesh(f"{name_prefix}_Cuff", 0.72, 0.80, 2.35, sx_scale=1.10, sy_scale=0.88)
    add_part("Cuff", cuff_mesh, (0.0, -4.65, -0.04), rot=(0.06, 0.0, 0.0), parent=palm_pivot, mat=sleeve_mat)

    # 4 articulated male fingers (Index, Middle, Ring, Pinky)
    # Local +Y extends forward from knuckles
    finger_specs = [
        ("Index",  -0.42 * mirror, 0.0,  0.145, 0.46, 0.34, 0.26, -0.05 * mirror),
        ("Middle", -0.14 * mirror, 0.05, 0.150, 0.52, 0.38, 0.27,  0.00),
        ("Ring",    0.15 * mirror, 0.01, 0.142, 0.47, 0.35, 0.25,  0.05 * mirror),
        ("Pinky",   0.42 * mirror, -0.09, 0.122, 0.36, 0.27, 0.21, 0.12 * mirror),
    ]

    finger_pivots = {}
    for fname, kx, ky, r_base, l1, l2, l3, spread_z in finger_specs:
        fp = bpy.data.objects.new(f"{name_prefix}_{fname}_Pivot", None)
        fp.parent = palm_pivot
        fp.location = (kx, ky, 0.02)
        fp.rotation_euler = (-0.52, 0.0, spread_z)
        collection.objects.link(fp)
        finger_pivots[fname] = fp

        # Knuckle bump
        kn_mesh = create_organic_ellipsoid_mesh(f"{name_prefix}_{fname}_Kn", r_base * 1.06, r_base * 0.96, r_base * 0.92, subdivisions=2)
        add_part(f"{fname}_Knuckle", kn_mesh, (0.0, 0.0, 0.02), parent=fp)

        # Proximal phalanx
        p1_mesh = create_tapered_limb_mesh(f"{name_prefix}_{fname}_P1", r_base * 0.98, r_base * 0.88, l1, sx_scale=1.0, sy_scale=0.92)
        add_part(f"{fname}_P1", p1_mesh, (0.0, 0.0, 0.0), rot=(0.0, 0.0, math.pi), parent=fp)

        # Middle phalanx (slightly curled downward toward cube edge!)
        mid_piv = bpy.data.objects.new(f"{name_prefix}_{fname}_MidPivot", None)
        mid_piv.parent = fp
        mid_piv.location = (0.0, l1 * 0.96, 0.0)
        mid_piv.rotation_euler = (-0.48, 0.0, 0.0)
        collection.objects.link(mid_piv)

        p2_mesh = create_tapered_limb_mesh(f"{name_prefix}_{fname}_P2", r_base * 0.88, r_base * 0.78, l2, sx_scale=0.98, sy_scale=0.88)
        add_part(f"{fname}_P2", p2_mesh, (0.0, 0.0, 0.0), rot=(0.0, 0.0, math.pi), parent=mid_piv)

        # Distal fingertip
        tip_piv = bpy.data.objects.new(f"{name_prefix}_{fname}_TipPivot", None)
        tip_piv.parent = mid_piv
        tip_piv.location = (0.0, l2 * 0.95, 0.0)
        tip_piv.rotation_euler = (-0.34, 0.0, 0.0)
        collection.objects.link(tip_piv)

        p3_mesh = create_tapered_limb_mesh(f"{name_prefix}_{fname}_P3", r_base * 0.78, r_base * 0.62, l3, sx_scale=0.95, sy_scale=0.82)
        add_part(f"{fname}_P3", p3_mesh, (0.0, 0.0, 0.0), rot=(0.0, 0.0, math.pi), parent=tip_piv)

        # Glossy oval fingernail on top of distal tip
        nail_mesh = create_organic_ellipsoid_mesh(f"{name_prefix}_{fname}_Nail", r_base * 0.56, l3 * 0.44, r_base * 0.14, subdivisions=2)
        add_part(f"{fname}_Nail", nail_mesh, (0.0, l3 * 0.55, r_base * 0.54), parent=tip_piv, mat=nail_mat)

    # Opposing articulated Thumb (reaches around cube side for authentic pinch grip!)
    tp = bpy.data.objects.new(f"{name_prefix}_Thumb_Pivot", None)
    tp.parent = palm_pivot
    tp.location = (-0.54 * mirror, -0.58, -0.05)
    tp.rotation_euler = (-0.38, 0.25 * mirror, 0.62 * mirror)
    collection.objects.link(tp)
    finger_pivots["Thumb"] = tp

    th1_mesh = create_tapered_limb_mesh(f"{name_prefix}_Th1", 0.185, 0.160, 0.48, sx_scale=1.04, sy_scale=0.94)
    add_part("Thumb_P1", th1_mesh, (0.0, 0.0, 0.0), rot=(0.0, 0.0, math.pi), parent=tp)

    th_tip = bpy.data.objects.new(f"{name_prefix}_Thumb_TipPivot", None)
    th_tip.parent = tp
    th_tip.location = (0.0, 0.46, 0.0)
    th_tip.rotation_euler = (-0.28, -0.18 * mirror, -0.35 * mirror)
    collection.objects.link(th_tip)

    th2_mesh = create_tapered_limb_mesh(f"{name_prefix}_Th2", 0.158, 0.128, 0.38, sx_scale=0.98, sy_scale=0.84)
    add_part("Thumb_P2", th2_mesh, (0.0, 0.0, 0.0), rot=(0.0, 0.0, math.pi), parent=th_tip)

    th_nail = create_organic_ellipsoid_mesh(f"{name_prefix}_ThNail", 0.11, 0.15, 0.032, subdivisions=2)
    add_part("Thumb_Nail", th_nail, (0.0, 0.22, 0.11), parent=th_tip, mat=nail_mat)

    return root, finger_pivots

def set_hand_grip_pose(finger_pivots, grip_amount, side="right"):
    """Smoothly closes/opens thumb & fingers between open reach (0.0) and firm cube pinch grip (1.0)."""
    mirror = 1.0 if side == "right" else -1.0
    g = max(0.0, min(1.0, grip_amount))
    if "Index" in finger_pivots:
        finger_pivots["Index"].rotation_euler = (-0.28 - 0.38 * g, 0.0, -0.05 * mirror)
    if "Middle" in finger_pivots:
        finger_pivots["Middle"].rotation_euler = (-0.25 - 0.42 * g, 0.0, 0.0)
    if "Ring" in finger_pivots:
        finger_pivots["Ring"].rotation_euler = (-0.34 - 0.45 * g, 0.0, 0.05 * mirror)
    if "Pinky" in finger_pivots:
        finger_pivots["Pinky"].rotation_euler = (-0.38 - 0.48 * g, 0.0, 0.12 * mirror)
    if "Thumb" in finger_pivots:
        finger_pivots["Thumb"].rotation_euler = (-0.22 - 0.28 * g, 0.22 * mirror, (0.72 - 0.20 * g) * mirror)

# ---------- STUDIO LIGHTING & ENVIRONMENT ----------

def setup_world_and_lighting(lighting_id, is_long):
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        if lighting_id == "soft-daylight":
            bg.inputs[0].default_value = (0.05, 0.058, 0.075, 1.0)
            bg.inputs[1].default_value = 0.72
        else:
            bg.inputs[0].default_value = (0.022, 0.024, 0.032, 1.0)
            bg.inputs[1].default_value = 0.42

    def add_area_light(name, loc, target, energy, size, color):
        ld = bpy.data.lights.new(name=name, type='AREA')
        ld.energy = energy
        ld.shape = 'RECTANGLE'
        ld.size = size[0]
        ld.size_y = size[1]
        ld.color = color
        obj = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(obj)
        obj.location = loc
        direction = Vector(target) - obj.location
        obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return obj

    if lighting_id == "golden-hour":
        key_c, fill_c, rim_c = (1.0, 0.87, 0.70), (0.68, 0.78, 1.0), (1.0, 0.91, 0.78)
    elif lighting_id == "soft-daylight":
        key_c, fill_c, rim_c = (0.96, 0.98, 1.0), (0.82, 0.89, 1.0), (1.0, 1.0, 1.0)
    else:
        key_c, fill_c, rim_c = (1.0, 0.94, 0.85), (0.72, 0.84, 1.0), (0.96, 0.97, 1.0)

    if is_long:
        # Wide commercial tabletop softboxes illuminating both left pile, hands SSS & right frame!
        add_area_light("KeyLight", (-11.0, -7.5, 14.5), (-1.5, 0.0, 0.35), 2200, (14.0, 12.0), key_c)
        add_area_light("FillLight", (12.0, 3.5, 12.0), (1.5, 0.0, 0.35), 1100, (16.0, 10.0), fill_c)
        add_area_light("RimLight", (0.0, 11.5, 9.5), (0.0, 0.0, 0.25), 1350, (20.0, 4.0), rim_c)
        add_area_light("OverheadGlow", (-2.0, 0.0, 18.0), (0.0, 0.0, 0.2), 520, (10.0, 8.0), (1.0, 0.98, 0.94))
    else:
        add_area_light("KeyLight", (-8.5, -6.5, 13.5), (0, 0, 0.3), 1350, (10.0, 10.0), key_c)
        add_area_light("FillLight", (9.5, 4.0, 10.5), (0, 0, 0.3), 680, (12.0, 8.0), fill_c)
        add_area_light("RimLight", (0.0, 9.5, 9.0), (0, 0, 0.2), 920, (14.0, 3.5), rim_c)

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

    # Large glossy marble/oak studio workbench
    bpy.ops.mesh.primitive_plane_add(size=80.0, location=(0.0, 0.0, 0.0))
    table = bpy.context.active_object
    table.name = "StudioTable"
    table.data.materials.append(table_mat)

    # Frame root allows smooth centering glide for 16:9 Long video ending!
    frame_root = bpy.data.objects.new("FrameRoot", None)
    bpy.context.collection.objects.link(frame_root)

    # Inner recessed backplate inside frame
    bp_mesh = create_rounded_box_mesh("BackplateMesh", board_w + 0.03, board_h + 0.03, 0.05, 0.01, segments=1)
    bp = bpy.data.objects.new("Backplate", bp_mesh)
    bp.parent = frame_root
    bp.location = (0.0, 0.0, 0.025)
    bp.data.materials.append(back_mat)
    bpy.context.collection.objects.link(bp)

    # 4 beveled shadowbox frame rails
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

    # Brushed champagne metallic inner accent trim
    gold_mat = bpy.data.materials.new("InnerTrim")
    gold_mat.use_nodes = True
    gbsdf = gold_mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(gbsdf, ["Base Color"], (0.80, 0.64, 0.36, 1.0))
    set_bsdf_input(gbsdf, ["Metallic"], 0.94)
    set_bsdf_input(gbsdf, ["Roughness"], 0.20)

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

def create_camera_with_target(name, loc, target, lens=40.0):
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
    scene.cycles.glossy_bounces = 2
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
    scene.view_settings.exposure = 0.18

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
        parent_obj.location = (sx, sy, tz)
        parent_obj.rotation_euler = (0.0, 0.0, srot)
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

def animate_cube_long_pov(parent_obj, cinfo, slot_local_pos, frame_work_offset_x, fps, cube_height, is_still, hero_cutoff_idx):
    """
    Full 16:9 Long POV choreography:
    1) Drop hook: cubes rain from above with natural tumble & realistic bounce/clatter
    2) Gather left: all cubes sweep together smoothly into a neat multi-layer supply pile on the left
    3) Hand assemble: cube gets picked up, carried cleanly in a gentle arc, seated flush inside frame
    4) Frame childing is NOT used directly; instead cubes follow frame center glide cleanly via keyframes!
    """
    sx_slot, sy_slot, tz = slot_local_pos
    tx_work = sx_slot + frame_work_offset_x

    if is_still:
        idx = int(cinfo["orderIdx"])
        if idx < hero_cutoff_idx:
            # Already tightly placed inside the shadowbox frame!
            parent_obj.location = (tx_work, sy_slot, tz)
            parent_obj.rotation_euler = (0.0, 0.0, 0.0)
        elif idx == hero_cutoff_idx:
            # Hero cube held mid-air right inside the male hand's pinch grip above its slot!
            parent_obj.location = (tx_work - 0.15, sy_slot - 0.05, tz + cube_height * 2.15)
            parent_obj.rotation_euler = (0.08, -0.10, 0.12)
        else:
            # Waiting neatly in the stacked supply pile on the left marble surface!
            parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]))
            parent_obj.rotation_euler = (0.0, 0.0, float(cinfo["pileRotZ"]))
        return None  # no keyframe return needed

    drop_start_f = max(1, int(round(float(cinfo["dropStartSec"]) * fps)))
    drop_land_f = max(drop_start_f + 4, int(round(float(cinfo["dropLandSec"]) * fps)))
    gather_start_f = max(drop_land_f + 2, int(round(float(cinfo["gatherStartSec"]) * fps)))
    gather_end_f = max(gather_start_f + 4, int(round(float(cinfo["gatherEndSec"]) * fps)))
    pick_f = max(gather_end_f + 1, int(round(float(cinfo["startSec"]) * fps)))
    land_f = max(pick_f + 4, int(round(float(cinfo["landSec"]) * fps)))

    dx = float(cinfo["scatterX"])
    dy = float(cinfo["scatterY"])
    dz = float(cinfo["dropZ"])
    drx = float(cinfo["dropRotX"])
    dry = float(cinfo["dropRotY"])
    drz = float(cinfo["scatterRotZ"])

    px = float(cinfo["pileX"])
    py = float(cinfo["pileY"])
    pz = float(cinfo["pileZ"])
    prz = float(cinfo["pileRotZ"])

    # Phase 1: Drop from above
    parent_obj.location = (dx, dy, dz)
    parent_obj.rotation_euler = (drx, dry, drz)
    parent_obj.keyframe_insert("location", frame=1)
    parent_obj.keyframe_insert("rotation_euler", frame=1)
    if drop_start_f > 2:
        parent_obj.keyframe_insert("location", frame=drop_start_f)
        parent_obj.keyframe_insert("rotation_euler", frame=drop_start_f)

    # Impact on marble table
    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz)
    parent_obj.keyframe_insert("location", frame=drop_land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f)

    # Crisp physical double-bounce clatter!
    parent_obj.location = (dx, dy, tz + cube_height * 0.55)
    parent_obj.rotation_euler = (0.08, -0.06, drz * 0.96)
    parent_obj.keyframe_insert("location", frame=drop_land_f + 3)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f + 3)

    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz * 0.95)
    parent_obj.keyframe_insert("location", frame=drop_land_f + 6)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f + 6)

    # Phase 2: Sweep & gather left into neat pile
    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz * 0.95)
    parent_obj.keyframe_insert("location", frame=gather_start_f)
    parent_obj.keyframe_insert("rotation_euler", frame=gather_start_f)

    g_mid_f = (gather_start_f + gather_end_f) // 2
    parent_obj.location = ((dx + px) * 0.5, (dy + py) * 0.5, max(tz, pz) + 0.16)
    parent_obj.keyframe_insert("location", frame=g_mid_f)

    parent_obj.location = (px, py, pz)
    parent_obj.rotation_euler = (0.0, 0.0, prz)
    parent_obj.keyframe_insert("location", frame=gather_end_f)
    parent_obj.keyframe_insert("rotation_euler", frame=gather_end_f)

    # Hold neatly in left pile until picked up
    parent_obj.location = (px, py, pz)
    parent_obj.rotation_euler = (0.0, 0.0, prz)
    parent_obj.keyframe_insert("location", frame=pick_f)
    parent_obj.keyframe_insert("rotation_euler", frame=pick_f)

    # Phase 3: Picked up, carried in smooth arc & seated flush into frame!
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
        "pick_f": pick_f,
        "lift_f": lift_f,
        "carry_f": carry_f,
        "land_f": land_f,
        "px": px, "py": py, "pz": pz,
        "tx": tx_work, "ty": sy_slot, "tz": tz,
        "is_hand": bool(cinfo.get("isHandPick", True)),
    }

def animate_hand_sequence(hand_root, finger_pivots, pick_events, solve_end_f, outro_start_f, cube_height, offscreen_pos):
    """Drives the realistic right male hand to pick up, carry, seat, and release each cube cleanly."""
    ox, oy, oz = offscreen_pos
    hand_root.location = (ox, oy, oz)
    hand_root.rotation_euler = (0.0, 0.0, 0.22)
    hand_root.keyframe_insert("location", frame=1)
    hand_root.keyframe_insert("rotation_euler", frame=1)
    set_hand_grip_pose(finger_pivots, 0.0, "right")
    for fp in finger_pivots.values():
        fp.keyframe_insert("rotation_euler", frame=1)

    events = [ev for ev in pick_events if ev and ev["is_hand"]]
    if not events:
        return
    events.sort(key=lambda e: e["pick_f"])

    # Smooth enter right before first pick
    enter_f = max(2, events[0]["pick_f"] - 10)
    hand_root.location = (ox, oy, oz)
    hand_root.keyframe_insert("location", frame=enter_f)

    for ev in events:
        pf = ev["pick_f"]
        lf = ev["lift_f"]
        cf = ev["carry_f"]
        ef = ev["land_f"]
        px, py, pz = ev["px"], ev["py"], ev["pz"]
        tx, ty, tz = ev["tx"], ev["ty"], ev["tz"]
        hover_z = max(pz, tz) + cube_height * 2.5

        # Approach open-handed over pile cube
        approach_f = max(2, pf - 3)
        hand_root.location = (px, py, pz + cube_height * 1.45)
        hand_root.rotation_euler = (0.04, 0.0, 0.16)
        hand_root.keyframe_insert("location", frame=approach_f)
        hand_root.keyframe_insert("rotation_euler", frame=approach_f)
        set_hand_grip_pose(finger_pivots, 0.15, "right")
        for fp in finger_pivots.values():
            fp.keyframe_insert("rotation_euler", frame=approach_f)

        # Pinch grip firmly on cube edges
        hand_root.location = (px, py, pz + cube_height * 0.28)
        hand_root.keyframe_insert("location", frame=pf)
        set_hand_grip_pose(finger_pivots, 1.0, "right")
        for fp in finger_pivots.values():
            fp.keyframe_insert("rotation_euler", frame=pf)

        # Lift cleanly off pile
        hand_root.location = (px, py, hover_z + cube_height * 0.28)
        hand_root.rotation_euler = (0.02, -0.05, 0.08)
        hand_root.keyframe_insert("location", frame=lf)
        hand_root.keyframe_insert("rotation_euler", frame=lf)

        # Carry over target frame slot
        hand_root.location = (tx, ty, hover_z * 0.92 + cube_height * 0.28)
        hand_root.rotation_euler = (0.0, 0.0, 0.04)
        hand_root.keyframe_insert("location", frame=cf)
        hand_root.keyframe_insert("rotation_euler", frame=cf)

        # Lower & seat flush
        hand_root.location = (tx, ty, tz + cube_height * 0.28)
        hand_root.keyframe_insert("location", frame=ef)
        set_hand_grip_pose(finger_pivots, 0.92, "right")
        for fp in finger_pivots.values():
            fp.keyframe_insert("rotation_euler", frame=ef)

        # Release & lift smoothly away
        rel_f = ef + 2
        hand_root.location = (tx, ty, tz + cube_height * 1.45)
        hand_root.keyframe_insert("location", frame=rel_f)
        set_hand_grip_pose(finger_pivots, 0.05, "right")
        for fp in finger_pivots.values():
            fp.keyframe_insert("rotation_euler", frame=rel_f)

    # Pull hand smoothly completely off-screen before frame centers for 10s hold!
    exit_f = max(solve_end_f + 4, outro_start_f - 4)
    hand_root.location = (ox, oy, oz)
    hand_root.rotation_euler = (0.0, 0.0, 0.25)
    hand_root.keyframe_insert("location", frame=exit_f)
    hand_root.keyframe_insert("rotation_euler", frame=exit_f)

# ---------- MAIN SCENE BUILD ----------

def build_scene(scene_data, is_still):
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
    side_palette_hex = ["#CC1E26", "#0047AB", "#FFD400", "#009E4F", "#F86609", "#F3F2EE"]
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

        # Glossy side color tiles so falling/carried/stacked cubes look 100% genuine!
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

    # ---------- 16:9 LONG POV: FRAME + HUMAN HANDS + FIXED OVERHEAD POV CAMERA ----------
    if is_long:
        solve_end_f = int(round(float(scene_data["solveEndSec"]) * fps))
        outro_start_f = int(round(float(scene_data["outroStartSec"]) * fps))
        total_f = int(scene_data["totalFrames"])

        # Frame starts on the right-center during hook/gather/assembly, then stays steady
        frame_root.location = (frame_work_offset_x, 0.0, 0.0)

        # Build realistic male human hands!
        if enable_hands:
            hands_col = bpy.data.collections.new("MaleHands")
            scene.collection.children.link(hands_col)
            skin_mat = make_male_skin_material()
            nail_mat = make_nail_material()
            sleeve_mat = make_sleeve_material()

            right_hand, right_fingers = build_male_hand_rig(
                "RightMaleHand", hands_col, skin_mat, nail_mat, sleeve_mat, side="right", scale=1.55
            )
            left_hand, left_fingers = build_male_hand_rig(
                "LeftMaleHand", hands_col, skin_mat, nail_mat, sleeve_mat, side="left", scale=1.50
            )

            if is_still:
                # Hero mid-assembly moment: right hand pinching & lowering the hero cube into frame!
                hero_cinfo = scene_data["cubes"][min(hero_cutoff_idx, n_cubes - 1)]
                hr, hc = int(hero_cinfo["r"]), int(hero_cinfo["c"])
                hx = (hc - (cols - 1) / 2.0) * pitch + frame_work_offset_x
                hy = ((rows - 1) / 2.0 - hr) * pitch
                right_hand.location = (hx - 0.12, hy - 0.08, z_cube_rest + cube_height * 2.40)
                right_hand.rotation_euler = (0.04, -0.05, 0.24)
                set_hand_grip_pose(right_fingers, 0.96, "right")

                # Left assist hand resting subtly beside the left edge of the shadowbox frame
                left_hand.location = (frame_work_offset_x - board_w / 2 - 0.85, -1.65, z_cube_rest + 0.35)
                left_hand.rotation_euler = (0.10, 0.08, -0.58)
                set_hand_grip_pose(left_fingers, 0.28, "left")
            else:
                animate_hand_sequence(
                    right_hand,
                    right_fingers,
                    pick_events,
                    solve_end_f,
                    outro_start_f,
                    cube_height,
                    offscreen_pos=(frame_work_offset_x + board_w * 0.95 + 4.5, -board_h * 0.78 - 3.5, 4.2),
                )
                # Left assist hand gently steadies the frame edge during assembly, then exits cleanly
                left_enter_f = max(2, int(round(float(scene_data["introEndSec"]) * fps)))
                left_exit_f = max(solve_end_f + 4, outro_start_f - 4)
                left_off = (-(board_w * 1.1 + 7.0), -board_h * 0.82 - 3.5, 3.8)
                left_brace = (frame_work_offset_x - board_w / 2 - 0.95, -1.5, z_cube_rest + 0.32)
                left_hand.location = left_off
                left_hand.rotation_euler = (0.12, 0.06, -0.62)
                left_hand.keyframe_insert("location", frame=1)
                left_hand.keyframe_insert("location", frame=left_enter_f)
                left_hand.location = left_brace
                left_hand.keyframe_insert("location", frame=left_enter_f + 12)
                left_hand.keyframe_insert("location", frame=solve_end_f)
                left_hand.location = left_off
                left_hand.keyframe_insert("location", frame=left_exit_f)
                set_hand_grip_pose(left_fingers, 0.26, "left")

        # Pure Overhead POV 16:9 Camera!
        # Wide enough to show BOTH left Rubik's cube pile AND right-center frame during assembly,
        # then smoothly glides dead-center over the finished portrait for the 10-second steady hold!
        pov_work_z = max(board_w * 1.65, board_h * 2.15) + 4.8
        pov_hero_z = max(board_w * 1.25, board_h * 1.72) + 3.4
        cam, tgt = create_camera_with_target(
            "MainCam",
            (-0.65, -0.95, pov_work_z),
            (-0.65, 0.0, 0.25),
            lens=36.0,
        )
        if not is_still:
            # Stay steady POV during hook drop, gather left & entire human hand assembly!
            cam.location = (-0.65, -0.95, pov_work_z)
            tgt.location = (-0.65, 0.0, 0.25)
            cam.keyframe_insert("location", frame=1)
            tgt.keyframe_insert("location", frame=1)
            cam.keyframe_insert("location", frame=solve_end_f)
            tgt.keyframe_insert("location", frame=solve_end_f)

            # Smoothly glide overhead POV to dead center of the finished frame!
            cam.location = (frame_work_offset_x, -0.45, pov_hero_z)
            tgt.location = (frame_work_offset_x, 0.0, 0.20)
            cam.keyframe_insert("location", frame=outro_start_f)
            tgt.keyframe_insert("location", frame=outro_start_f)

            # Steady full 10-second hero hold!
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

    # ---------- 9:16 SHORTS CAMERA RIG (unchanged proven look) ----------
    max_span = max(board_w + frame_thick * 2, board_h + frame_thick * 2)
    hero_z = max_span * 1.62 + 3.2
    hero_cam_loc = (0.0, -0.8, hero_z)

    if is_still:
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

    cam.location = hero_cam_loc
    tgt.location = (0.0, 0.0, 0.2)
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
    out_path = os.path.abspath(args.get("out", "blender_out/render.png"))

    if not scene_path or not os.path.exists(scene_path):
        raise RuntimeError(f"Missing scene JSON: {scene_path}")

    with open(scene_path, "r", encoding="utf-8") as f:
        scene_data = json.load(f)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    is_still = (mode == "still")
    scene = build_scene(scene_data, is_still)

    if is_still:
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = out_path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        print(f"[BlenderRender] STILL DONE in {dt:.1f}s -> {out_path}", flush=True)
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
            "part": part_idx,
            "totalParts": total_parts,
            "framesDone": 0,
            "framesTotal": shard_total,
            "fps": 0,
            "etaSec": 0,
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
                    "part": part_idx,
                    "totalParts": total_parts,
                    "framesDone": done,
                    "framesTotal": shard_total,
                    "fps": round(fps_val, 2),
                    "etaSec": eta,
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
