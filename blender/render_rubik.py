import glob
import json
import math
import os
import random
import sys
import time
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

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
    """Boost vibrancy slightly so Rubik's tiles shine like precision-cut acrylic crystal."""
    hx = hx.lstrip("#")
    r = int(hx[0:2], 16) / 255.0
    g = int(hx[2:4], 16) / 255.0
    b = int(hx[4:6], 16) / 255.0
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if lum < 0.09:
        # Deep obsidian piano-black lacquer (never flat dull gray)
        return (0.006, 0.007, 0.009, 1.0)
    sat = 1.24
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

# ---------- ULTRA-SHARP CRYSTAL & REALISTIC STUDIO MATERIALS ----------

def make_abs_black_material():
    mat = bpy.data.materials.new("ABS_Piano_Black")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.005, 0.006, 0.008, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.13)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.92)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.96)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.028)
    set_bsdf_input(bsdf, ["IOR"], 1.56)
    return mat

def make_sticker_material(hex_color, cache):
    """Sharp mirror-lacquered speedcube acrylic tile (diamond crisp glints)."""
    key = hex_color.upper()
    if key in cache:
        return cache[key]
    mat = bpy.data.materials.new(f"CrystalTile_{key.lstrip('#')}")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], hex_to_vibrant_linear_rgba(key))
    set_bsdf_input(bsdf, ["Roughness"], 0.052)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.96)
    set_bsdf_input(bsdf, ["IOR"], 1.58)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 1.0)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.014)
    set_bsdf_input(bsdf, ["Sheen Weight", "Sheen"], 0.06)
    cache[key] = mat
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
        bump.inputs["Strength"].default_value = 0.045 if theme == "warm-oak" else 0.016
        bump.inputs["Distance"].default_value = 0.005
        nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        rough_map = nt.nodes.new("ShaderNodeMapRange")
        rough_map.inputs["From Min"].default_value = 0.05
        rough_map.inputs["From Max"].default_value = 0.85
        if theme == "warm-oak":
            rough_map.inputs["To Min"].default_value = 0.28
            rough_map.inputs["To Max"].default_value = 0.42
        else:
            rough_map.inputs["To Min"].default_value = 0.14
            rough_map.inputs["To Max"].default_value = 0.28
        nt.links.new(tex.outputs["Color"], rough_map.inputs["Value"])
        nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.014, 0.016, 0.020, 1.0) if theme != "warm-oak" else (0.18, 0.11, 0.06, 1.0))
        set_bsdf_input(bsdf, ["Roughness"], 0.18 if theme != "warm-oak" else 0.34)

    if theme == "warm-oak":
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.28)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.20)
    else:
        set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.76)
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.62)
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
        set_bsdf_input(bsdf, ["Base Color"], (0.024, 0.026, 0.032, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.14)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.90)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.04)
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
        ramp.color_ramp.elements[0].color = (0.009, 0.010, 0.013, 1.0)
        ramp.color_ramp.elements[1].color = (0.020, 0.022, 0.028, 1.0)
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf_input(bsdf, ["Roughness"], 0.72)
    return mat

def make_male_skin_material():
    """Natural warm olive-brown male skin shader with AO creases, subtle veins & SSS."""
    mat = bpy.data.materials.new("Real_Male_Skin_SSS")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    coord = nt.nodes.new("ShaderNodeTexCoord")

    n_tone = nt.nodes.new("ShaderNodeTexNoise")
    n_tone.inputs["Scale"].default_value = 5.5
    n_tone.inputs["Detail"].default_value = 7.0
    n_tone.inputs["Roughness"].default_value = 0.62
    nt.links.new(coord.outputs["Object"], n_tone.inputs["Vector"])

    r_tone = nt.nodes.new("ShaderNodeValToRGB")
    r_tone.color_ramp.elements[0].position = 0.22
    r_tone.color_ramp.elements[0].color = (0.19, 0.10, 0.058, 1.0)
    r_tone.color_ramp.elements[1].position = 0.80
    r_tone.color_ramp.elements[1].color = (0.41, 0.23, 0.14, 1.0)
    nt.links.new(n_tone.outputs["Fac"], r_tone.inputs["Fac"])

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.34
    nt.links.new(r_tone.outputs["Color"], ao.inputs["Color"])

    r_ao = nt.nodes.new("ShaderNodeValToRGB")
    r_ao.color_ramp.elements[0].position = 0.12
    r_ao.color_ramp.elements[0].color = (0.44, 0.30, 0.24, 1.0)
    r_ao.color_ramp.elements[1].position = 0.90
    r_ao.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(ao.outputs["AO"], r_ao.inputs["Fac"])

    mix_ao = nt.nodes.new("ShaderNodeMixRGB")
    mix_ao.blend_type = 'MULTIPLY'
    mix_ao.inputs["Fac"].default_value = 0.82
    nt.links.new(ao.outputs["Color"], mix_ao.inputs["Color1"])
    nt.links.new(r_ao.outputs["Color"], mix_ao.inputs["Color2"])
    nt.links.new(mix_ao.outputs["Color"], bsdf.inputs["Base Color"])

    set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], 0.26)
    set_bsdf_input(bsdf, ["Subsurface Scale"], 0.04)
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.38, 0.20)
    if "Subsurface Color" in bsdf.inputs:
        bsdf.inputs["Subsurface Color"].default_value = (0.62, 0.24, 0.13, 1.0)

    n_pore = nt.nodes.new("ShaderNodeTexNoise")
    n_pore.inputs["Scale"].default_value = 92.0
    n_pore.inputs["Detail"].default_value = 9.0
    n_pore.inputs["Roughness"].default_value = 0.72
    nt.links.new(coord.outputs["Object"], n_pore.inputs["Vector"])

    bump_pore = nt.nodes.new("ShaderNodeBump")
    bump_pore.inputs["Strength"].default_value = 0.15
    bump_pore.inputs["Distance"].default_value = 0.012
    nt.links.new(n_pore.outputs["Fac"], bump_pore.inputs["Height"])
    nt.links.new(bump_pore.outputs["Normal"], bsdf.inputs["Normal"])

    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.18
    rough_map.inputs["From Max"].default_value = 0.82
    rough_map.inputs["To Min"].default_value = 0.34
    rough_map.inputs["To Max"].default_value = 0.52
    nt.links.new(n_tone.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.50)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.14)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.38)
    return mat

def make_nail_material():
    mat = bpy.data.materials.new("Fingernail_Real")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.64, 0.44, 0.36, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.16)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.74)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.82)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.08)
    set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], 0.25)
    return mat

# ---------- PRECISION SHARP MASTER 3D RUBIK'S CUBE ----------

def append_beveled_box(bm, sx, sy, sz, bevel_w, segments, mat_idx, transform=None):
    """Append a sharp precision beveled box into an existing bmesh with exact material slot index."""
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    for v in tmp.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if bevel_w > 0.0 and segments > 0:
        bmesh.ops.bevel(
            tmp,
            geom=list(tmp.edges),
            offset=bevel_w,
            segments=segments,
            profile=0.88,  # crisp flat precision chamfer (ZERO puffy pillow edges!)
            affect='EDGES',
            clamp_overlap=True,
        )
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    if transform is not None:
        bmesh.ops.transform(tmp, matrix=transform, verts=tmp.verts)
    vmap = [bm.verts.new(v.co) for v in tmp.verts]
    for f in tmp.faces:
        nf = bm.faces.new([vmap[v.index] for v in f.verts])
        nf.material_index = mat_idx
        nf.smooth = (segments >= 2)
    tmp.free()

def create_rounded_box_mesh(name, sx, sy, sz, bevel_width, segments=2, profile=0.86):
    bm = bmesh.new()
    append_beveled_box(bm, sx, sy, sz, bevel_width, segments, 0)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return mesh

def build_master_cube_variants(cube_dim, cube_size, cube_height, abs_mat, sticker_cache, side_palette_hex, count=4, is_shorts=False):
    """
    Build ONE reusable ultra-sharp master 3D Rubik's cube body + real 6x6 (or 3x3)
    sticker grids on ALL 5 non-mosaic faces (Front, Back, Left, Right, Bottom)!
    -> Razor-sharp speedcube corners (even sharper & tighter seam fill on 9:16 Shorts!).
    -> ZERO solid one-piece side slabs from ANY camera angle!
    """
    body_bevel = cube_size * (0.011 if is_shorts else 0.015)
    face_span = cube_size * (0.978 if is_shorts else 0.968)
    cell_pitch = face_span / cube_dim
    tile_w = cell_pitch * (0.946 if is_shorts else 0.922)
    tile_t = max(0.013, cube_size * (0.019 if is_shorts else 0.022))
    tile_bevel = min(tile_t * (0.22 if is_shorts else 0.30), tile_w * (0.042 if is_shorts else 0.055))
    start_u = -((cube_dim - 1) * cell_pitch) / 2.0

    # Vertical grid pitch matches height proportionally so cubes look truly square & balanced!
    h_span = cube_height * (0.976 if is_shorts else 0.968)
    h_pitch = h_span / cube_dim
    tile_h = h_pitch * (0.944 if is_shorts else 0.922)
    start_v = -((cube_dim - 1) * h_pitch) / 2.0

    palette_mats = [make_sticker_material(hx, sticker_cache) for hx in side_palette_hex]
    variants = []

    for vi in range(count):
        rng = random.Random(9001 + vi * 7919)
        bm = bmesh.new()
        # Material 0 = obsidian piano-black speedcube body; 1..6 = vivid crystal Rubik's colors
        append_beveled_box(bm, cube_size, cube_size, cube_height, body_bevel, segments=2, mat_idx=0)

        # Real grid of sharp crystal tiles on Front, Back, Left, Right faces!
        half_s = cube_size / 2.0 + tile_t * 0.25
        half_h = cube_height / 2.0 + tile_t * 0.25

        # Face definitions: (face_axis_matrix, rows_pitch, row_tile_h, start_row_offset)
        face_defs = [
            # Front (-Y)
            (Matrix.Translation((0.0, -half_s, 0.0)) @ Euler((math.pi / 2, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(), h_pitch, tile_h, start_v, 0),
            # Back (+Y)
            (Matrix.Translation((0.0, half_s, 0.0)) @ Euler((-math.pi / 2, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(), h_pitch, tile_h, start_v, 1),
            # Left (-X)
            (Matrix.Translation((-half_s, 0.0, 0.0)) @ Euler((0.0, -math.pi / 2, math.pi / 2), 'XYZ').to_matrix().to_4x4(), h_pitch, tile_h, start_v, 2),
            # Right (+X)
            (Matrix.Translation((half_s, 0.0, 0.0)) @ Euler((0.0, math.pi / 2, math.pi / 2), 'XYZ').to_matrix().to_4x4(), h_pitch, tile_h, start_v, 3),
            # Bottom (-Z)
            (Matrix.Translation((0.0, 0.0, -half_h)) @ Euler((math.pi, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(), cell_pitch, tile_w, start_u, 4),
        ]

        for fmat, vp, th, sv, fidx in face_defs:
            # Give each side a realistic scrambled Rubik's cluster feel (dominant color + real scrambled patches)
            dom_idx = (vi + fidx) % len(palette_mats) + 1
            for ry in range(cube_dim):
                for cx in range(cube_dim):
                    if rng.random() < 0.36:
                        m_idx = dom_idx
                    else:
                        m_idx = rng.randint(1, len(palette_mats))
                    local_pos = Matrix.Translation((start_u + cx * cell_pitch, sv + ry * vp, 0.0))
                    append_beveled_box(bm, tile_w, th, tile_t, tile_bevel, segments=1, mat_idx=m_idx, transform=fmat @ local_pos)

        mesh = bpy.data.meshes.new(f"MasterRubikCube_V{vi}")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(abs_mat)
        for pm in palette_mats:
            mesh.materials.append(pm)
        variants.append(mesh)

    return variants, face_span, cell_pitch, tile_w, tile_t, tile_bevel, start_u

def build_top_mosaic_mesh(name, stickers_hex, cube_dim, cell_pitch, tile_w, tile_t, tile_bevel, start_u, z_top, sticker_cache):
    """
    Bake ONE cube's crisp top portrait face (cubeDim x cubeDim sharp crystal tiles)
    into a single compact multi-material mesh -> 10x faster Cycles build & zero shadow leaks!
    """
    bm = bmesh.new()
    mat_list = []
    mat_to_idx = {}
    for sy in range(cube_dim):
        for sx in range(cube_dim):
            hx = stickers_hex[sy * cube_dim + sx].upper()
            if hx not in mat_to_idx:
                mat_to_idx[hx] = len(mat_list)
                mat_list.append(make_sticker_material(hx, sticker_cache))
            m_idx = mat_to_idx[hx]
            pos = Matrix.Translation((start_u + sx * cell_pitch, -(start_u + sy * cell_pitch), z_top))
            append_beveled_box(bm, tile_w, tile_w, tile_t, tile_bevel, segments=2, mat_idx=m_idx, transform=pos)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mat_list:
        mesh.materials.append(m)
    return mesh

# ---------- CUSTOM REAL 3D HAND AUTO-LOADER + IMPROVED SEAMLESS FALLBACK ----------

def find_custom_hand_asset():
    """Auto-detect a real downloaded male hand 3D model dropped in blender/assets/."""
    candidates = [
        "blender/assets/male_hand.glb",
        "blender/assets/male_hand.gltf",
        "blender/assets/male_hand.blend",
        "blender/assets/male_hand.fbx",
        "blender/assets/male_hand.obj",
    ]
    for rel in candidates:
        full = os.path.abspath(rel)
        if os.path.exists(full) and os.path.getsize(full) > 1024:
            return full
    # Fallback wildcard inside blender/assets/
    for ext in ("glb", "gltf", "blend", "fbx", "obj"):
        hits = sorted(glob.glob(os.path.join(os.path.abspath("blender/assets"), f"*.{ext}")))
        if hits:
            return hits[0]
    return None

def load_custom_hand_asset(asset_path, name_prefix, collection, side="right", target_len=3.6):
    """Import a real sculpted/rigged 3D male hand (.glb/.gltf/.blend/.fbx/.obj) cleanly."""
    before = set(bpy.data.objects)
    ext = os.path.splitext(asset_path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=asset_path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=asset_path)
    elif ext == ".obj":
        if hasattr(bpy.ops.wm, "obj_import"):
            bpy.ops.wm.obj_import(filepath=asset_path)
        else:
            bpy.ops.import_scene.obj(filepath=asset_path)
    elif ext == ".blend":
        with bpy.data.libraries.load(asset_path, link=False) as (data_from, data_to):
            data_to.objects = data_from.objects
        for obj in data_to.objects:
            if obj is not None:
                collection.objects.link(obj)
    else:
        raise RuntimeError(f"Unsupported hand asset extension: {ext}")

    imported = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in imported if o.type == 'MESH']
    if not meshes:
        raise RuntimeError(f"No mesh objects found in custom hand asset: {asset_path}")

    # Compute world bounding box to auto-normalize size so hand matches Rubik's cube scale!
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for obj in meshes:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    span = max(0.01, max(max_v.x - min_v.x, max_v.y - min_v.y, max_v.z - min_v.z))
    norm_scale = target_len / span

    root = bpy.data.objects.new(f"{name_prefix}_CustomRoot", None)
    root.scale = (norm_scale if side == "right" else -norm_scale, norm_scale, norm_scale)
    collection.objects.link(root)

    # Re-parent top-level imported objects under our normalized animation root
    imported_set = set(imported)
    for obj in imported:
        if obj.name not in collection.objects:
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            collection.objects.link(obj)
        if obj.parent not in imported_set:
            obj.parent = root

    print(f"[BlenderRender] Custom 3D hand loaded ({side}): {os.path.basename(asset_path)} (scale={norm_scale:.3f})", flush=True)
    return root

def make_organic_loft_part(bm, pts, radii, sx=1.0, sz=1.0, segs=22):
    """Build ONE cleanly closed organic lofted tube with guaranteed outward normals BEFORE merging."""
    tmp = bmesh.new()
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
            ring.append(tmp.verts.new(p + right * (math.cos(ang) * r * sx) + ortho_up * (math.sin(ang) * r * sz)))
        rings.append(ring)
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for ai in range(segs):
            an = (ai + 1) % segs
            tmp.faces.new((r0[ai], r0[an], r1[an], r1[ai]))
    tmp.faces.new(list(reversed(rings[0])))
    tmp.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    vmap = [bm.verts.new(v.co) for v in tmp.verts]
    for f in tmp.faces:
        bm.faces.new([vmap[v.index] for v in f.verts])
    tmp.free()

def make_organic_blob_part(bm, center, rx, ry, rz, rot_euler=(0.0, 0.0, 0.0), subdivisions=3):
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=subdivisions, radius=1.0)
    xform = Matrix.Translation(center) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((rx, ry, rz, 1.0))
    bmesh.ops.transform(tmp, matrix=xform, verts=tmp.verts)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    vmap = [bm.verts.new(v.co) for v in tmp.verts]
    for f in tmp.faces:
        bm.faces.new([vmap[v.index] for v in f.verts])
    tmp.free()

def build_seamless_male_hand(name_prefix, collection, skin_mat, nail_mat, side="right", pose="pinch", scale=1.0):
    """
    Fallback procedural male hand when no custom blender/assets/male_hand.glb is provided.
    Every shell has outward normals verified before fusing with Voxel Remesh + Smooth,
    with a continuous tapered wrist-to-palm bridge (ZERO sharp horizontal cuff line!).
    """
    mirror = 1.0 if side == "right" else -1.0
    bm = bmesh.new()

    # Smooth continuous tapered arm -> wrist -> palm (no sharp step jump!)
    arm_pts = [
        (0.0, -5.80, 1.82),
        (0.0, -4.30, 1.44),
        (0.0, -2.95, 1.12),
        (0.0, -1.90, 0.88),
        (0.0, -1.32, 0.74),
        (0.0, -0.82, 0.64),
        (0.0, -0.34, 0.56),
    ]
    arm_radii = [0.64, 0.58, 0.50, 0.44, 0.45, 0.56, 0.58]
    make_organic_loft_part(bm, arm_pts, arm_radii, sx=1.18, sz=0.58, segs=26)

    # Full organic palm mass overlapping wrist continuously
    make_organic_blob_part(bm, (0.0, -0.78, 0.62), 0.62, 0.68, 0.27, rot_euler=(-0.18, 0.0, 0.0), subdivisions=3)
    make_organic_blob_part(bm, (-0.36 * mirror, -0.92, 0.54), 0.29, 0.42, 0.22, rot_euler=(-0.14, 0.08 * mirror, 0.36 * mirror), subdivisions=3)

    if pose == "pinch":
        finger_curves = [
            ("Index", [(-0.36 * mirror, -0.26, 0.58), (-0.38 * mirror, 0.16, 0.42), (-0.36 * mirror, 0.46, 0.16), (-0.34 * mirror, 0.56, -0.05)], [0.155, 0.132, 0.114, 0.088]),
            ("Middle", [(-0.11 * mirror, -0.20, 0.60), (-0.11 * mirror, 0.28, 0.44), (-0.10 * mirror, 0.58, 0.16), (-0.09 * mirror, 0.68, -0.06)], [0.160, 0.136, 0.116, 0.090]),
            ("Ring", [(0.15 * mirror, -0.24, 0.58), (0.17 * mirror, 0.22, 0.40), (0.18 * mirror, 0.48, 0.14), (0.18 * mirror, 0.56, -0.05)], [0.150, 0.128, 0.108, 0.084]),
            ("Pinky", [(0.38 * mirror, -0.34, 0.52), (0.43 * mirror, 0.02, 0.36), (0.45 * mirror, 0.24, 0.16), (0.44 * mirror, 0.34, 0.00)], [0.132, 0.112, 0.094, 0.072]),
        ]
        thumb_pts = [
            (-0.46 * mirror, -0.96, 0.54),
            (-0.68 * mirror, -0.60, 0.34),
            (-0.66 * mirror, -0.22, 0.14),
            (-0.54 * mirror, -0.02, -0.03),
        ]
        thumb_radii = [0.195, 0.162, 0.134, 0.105]
    else:
        finger_curves = [
            ("Index", [(-0.36 * mirror, -0.26, 0.58), (-0.41 * mirror, 0.22, 0.42), (-0.44 * mirror, 0.58, 0.26), (-0.45 * mirror, 0.84, 0.14)], [0.152, 0.130, 0.112, 0.086]),
            ("Middle", [(-0.11 * mirror, -0.20, 0.60), (-0.11 * mirror, 0.32, 0.44), (-0.10 * mirror, 0.72, 0.28), (-0.09 * mirror, 0.98, 0.15)], [0.158, 0.134, 0.115, 0.088]),
            ("Ring", [(0.15 * mirror, -0.24, 0.58), (0.18 * mirror, 0.24, 0.42), (0.21 * mirror, 0.60, 0.26), (0.22 * mirror, 0.86, 0.14)], [0.148, 0.126, 0.108, 0.082]),
            ("Pinky", [(0.38 * mirror, -0.34, 0.52), (0.46 * mirror, 0.04, 0.38), (0.52 * mirror, 0.34, 0.24), (0.56 * mirror, 0.56, 0.12)], [0.130, 0.110, 0.092, 0.070]),
        ]
        thumb_pts = [
            (-0.46 * mirror, -0.96, 0.52),
            (-0.74 * mirror, -0.64, 0.36),
            (-0.88 * mirror, -0.32, 0.22),
            (-0.92 * mirror, -0.06, 0.12),
        ]
        thumb_radii = [0.192, 0.160, 0.132, 0.102]

    nail_specs = []
    for fname, pts, radii in finger_curves:
        make_organic_loft_part(bm, pts, radii, sx=1.0, sz=0.88, segs=18)
        p_prev = Vector(pts[-2])
        p_tip = Vector(pts[-1])
        fdir = (p_tip - p_prev).normalized()
        nail_specs.append((fname, p_tip - fdir * 0.06 + Vector((0.0, 0.0, radii[-1] * 0.66)), fdir, radii[-1]))

    make_organic_loft_part(bm, thumb_pts, thumb_radii, sx=1.04, sz=0.90, segs=18)
    tp_dir = (Vector(thumb_pts[-1]) - Vector(thumb_pts[-2])).normalized()
    nail_specs.append(("Thumb", Vector(thumb_pts[-1]) - tp_dir * 0.07 + Vector((0.0, 0.0, thumb_radii[-1] * 0.64)), tp_dir, thumb_radii[-1]))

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

    remesh = hand_obj.modifiers.new("VoxelFuse", type='REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = 0.022
    remesh.use_smooth_shade = True

    smooth = hand_obj.modifiers.new("OrganicSmooth", type='SMOOTH')
    smooth.factor = 0.65
    smooth.iterations = 8

    for p in mesh.polygons:
        p.use_smooth = True

    for fname, npos, fdir, tip_r in nail_specs:
        nbm = bmesh.new()
        bmesh.ops.create_icosphere(nbm, subdivisions=2, radius=1.0)
        for v in nbm.verts:
            v.co.x *= tip_r * 0.62
            v.co.y *= tip_r * 0.90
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

# ---------- STUDIO LIGHTING ----------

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
        add_area_light("KeySoft", (-12.0, -7.5, 14.5), (-1.2, 0.0, 0.45), 2600, (16.0, 14.0), key_c, glossy_vis=False, spread_deg=115.0)
        add_area_light("FillSoft", (12.5, 3.0, 12.5), (1.5, 0.0, 0.45), 1500, (16.0, 12.0), fill_c, glossy_vis=False, spread_deg=120.0)
        # Tight crystal glint strips make every sharp Rubik's chamfer sparkle brilliantly!
        add_area_light("SparkleRimA", (-6.0, 10.5, 8.8), (0.0, 0.0, 0.4), 1200, (5.8, 1.1), rim_c, glossy_vis=True, spread_deg=72.0)
        add_area_light("SparkleRimB", (9.5, -8.5, 8.0), (1.0, 0.0, 0.4), 880, (5.2, 1.0), key_c, glossy_vis=True, spread_deg=72.0)
    else:
        # Luminous balanced gallery studio lighting for bright crisp white backdrop & sharp tile glints!
        add_area_light("KeySoft", (-9.0, -7.5, 15.0), (0, 2.0, 0.4), 2200, (14.0, 14.0), key_c, glossy_vis=False, spread_deg=125.0)
        add_area_light("FillSoft", (9.5, 1.5, 13.5), (0, 2.0, 0.4), 1550, (16.0, 14.0), fill_c, glossy_vis=False, spread_deg=130.0)
        add_area_light("BackSweep", (0.0, 13.0, 14.5), (0, 8.5, 0.0), 2100, (22.0, 14.0), (1.0, 1.0, 1.0), glossy_vis=False, spread_deg=135.0)
        add_area_light("SparkleRim", (0.0, 9.5, 9.2), (0, 0.0, 0.45), 1150, (8.5, 1.3), rim_c, glossy_vis=True, spread_deg=76.0)

def make_white_studio_table_material():
    mat = bpy.data.materials.new("White_Gallery_Studio")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.94, 0.95, 0.96, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.62)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.28)
    return mat

def build_environment(scene_data, board_w, board_h, frame_thick, frame_h):
    use_white_shorts = bool(scene_data.get("shortsWhiteBg", False))
    table_mat = make_white_studio_table_material() if use_white_shorts else make_table_material(
        scene_data["theme"],
        scene_data.get("marbleBgPath"),
        scene_data.get("woodBgPath"),
    )
    frame_mat = make_frame_material(
        "black-marble" if use_white_shorts else scene_data["theme"],
        scene_data.get("marbleBgPath"),
        scene_data.get("oakRailPath"),
    )
    back_mat = make_inner_board_material(scene_data.get("kraftBoardPath"), "black-marble" if use_white_shorts else scene_data["theme"])

    bpy.ops.mesh.primitive_plane_add(size=90.0, location=(0.0, 0.0, 0.0))
    table = bpy.context.active_object
    table.name = "StudioTable"
    table.data.materials.append(table_mat)

    frame_root = bpy.data.objects.new("FrameRoot", None)
    bpy.context.collection.objects.link(frame_root)

    bp_mesh = create_rounded_box_mesh("BackplateMesh", board_w + 0.02, board_h + 0.02, 0.05, 0.008, segments=1)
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
        rm = create_rounded_box_mesh(f"{rname}Mesh", dims[0], dims[1], dims[2], 0.024, segments=2, profile=0.86)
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
    set_bsdf_input(gbsdf, ["Roughness"], 0.14)

    trim_w = 0.032
    trims = [
        ("TrimT", (0.0, board_h / 2 + trim_w / 2, frame_h * 0.94), (board_w + trim_w * 2, trim_w, 0.026)),
        ("TrimB", (0.0, -(board_h / 2 + trim_w / 2), frame_h * 0.94), (board_w + trim_w * 2, trim_w, 0.026)),
        ("TrimL", (-(board_w / 2 + trim_w / 2), 0.0, frame_h * 0.94), (trim_w, board_h, 0.026)),
        ("TrimR", (board_w / 2 + trim_w / 2, 0.0, frame_h * 0.94), (trim_w, board_h, 0.026)),
    ]
    for tname, loc, dims in trims:
        tm = create_rounded_box_mesh(f"{tname}Mesh", dims[0], dims[1], dims[2], 0.006, segments=1)
        to = bpy.data.objects.new(tname, tm)
        to.parent = frame_root
        to.location = loc
        to.data.materials.append(gold_mat)
        bpy.context.collection.objects.link(to)

    # Real physical 3D photographic print lying directly on the white studio table above the frame!
    ref_tex_path = scene_data.get("refPhotoTexPath")
    if use_white_shorts and ref_tex_path:
        img = load_image_safe(ref_tex_path)
        if img:
            print_w = board_w * 0.98
            print_h = board_h * 0.98
            print_gap = 1.05
            print_y = board_h * 0.5 + frame_thick + print_gap + print_h * 0.5

            # Thin dark obsidian photo mount backing (creates genuine real contact shadow on the white table!)
            mount_mat = bpy.data.materials.new("PhotoPrint_Mount")
            mount_mat.use_nodes = True
            mbsdf = mount_mat.node_tree.nodes.get("Principled BSDF")
            set_bsdf_input(mbsdf, ["Base Color"], (0.018, 0.020, 0.025, 1.0))
            set_bsdf_input(mbsdf, ["Roughness"], 0.42)

            mount_mesh = create_rounded_box_mesh("RefPrintMountMesh", print_w + 0.14, print_h + 0.14, 0.075, 0.010, segments=2)
            mount_obj = bpy.data.objects.new("RefPrintMount", mount_mesh)
            mount_obj.location = (0.0, print_y, 0.038)
            mount_obj.data.materials.append(mount_mat)
            bpy.context.collection.objects.link(mount_obj)

            # Actual textured satin-matte photographic print sheet resting flush on the mount
            bm_p = bmesh.new()
            uv_layer = bm_p.loops.layers.uv.new("UVMap")
            hw, hh = print_w * 0.5, print_h * 0.5
            v0 = bm_p.verts.new((-hw, -hh, 0.0))
            v1 = bm_p.verts.new((hw, -hh, 0.0))
            v2 = bm_p.verts.new((hw, hh, 0.0))
            v3 = bm_p.verts.new((-hw, hh, 0.0))
            face = bm_p.faces.new((v0, v1, v2, v3))
            uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv
            bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
            pmesh = bpy.data.meshes.new("RefPhotoPrintMesh")
            bm_p.to_mesh(pmesh)
            bm_p.free()

            pmat = bpy.data.materials.new("RefPhoto_SatinPaper")
            pmat.use_nodes = True
            nt = pmat.node_tree
            pbsdf = nt.nodes.get("Principled BSDF")
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = img
            tex.extension = 'CLIP'
            coord = nt.nodes.new("ShaderNodeTexCoord")
            nt.links.new(coord.outputs["UV"], tex.inputs["Vector"])
            nt.links.new(tex.outputs["Color"], pbsdf.inputs["Base Color"])

            # Fine physical photographic paper grain micro-bump so studio light catches real paper surface!
            grain = nt.nodes.new("ShaderNodeTexNoise")
            grain.inputs["Scale"].default_value = 145.0
            grain.inputs["Detail"].default_value = 8.0
            grain.inputs["Roughness"].default_value = 0.65
            nt.links.new(coord.outputs["Object"], grain.inputs["Vector"])
            pbump = nt.nodes.new("ShaderNodeBump")
            pbump.inputs["Strength"].default_value = 0.036
            pbump.inputs["Distance"].default_value = 0.008
            nt.links.new(grain.outputs["Fac"], pbump.inputs["Height"])
            nt.links.new(pbump.outputs["Normal"], pbsdf.inputs["Normal"])

            set_bsdf_input(pbsdf, ["Roughness"], 0.36)
            set_bsdf_input(pbsdf, ["Specular IOR Level", "Specular"], 0.48)
            set_bsdf_input(pbsdf, ["Coat Weight", "Clearcoat"], 0.24)
            set_bsdf_input(pbsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.26)

            pobj = bpy.data.objects.new("RefPhotoPrint", pmesh)
            pobj.location = (0.0, print_y, 0.080)
            pobj.data.materials.append(pmat)
            bpy.context.collection.objects.link(pobj)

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
    scene.view_settings.exposure = 0.36

# ---------- ANIMATION HELPERS ----------

def animate_cube_shorts(parent_obj, target_pos, start_f, land_f, sx, sy, srot, cube_height, is_still, is_hero=False):
    """
    Center-emerge spiral animation matching the Bengal Tiger viral Shorts flow:
    Every cube rises cleanly from the dead-center opening (above the frame rim — zero side clipping!),
    tilts to show sharp glossy colored 3D side faces, arcs smoothly into its outer->inner slot,
    and snaps flush with crisp micro-squash settle!
    """
    if is_still:
        parent_obj.location = target_pos
        parent_obj.rotation_euler = (0.0, 0.0, 0.0)
        parent_obj.scale = (1.0, 1.0, 1.0)
        return
    tx, ty, tz = target_pos
    hidden_scale = (0.001, 0.001, 0.001)
    spawn_f = max(1, start_f - 1)
    span_f = max(4, land_f - start_f)

    # Spawn right inside the open center hole peeking up from below the tray surface!
    origin_x, origin_y = 0.0, 0.0
    emerge_z = tz + cube_height * 0.55
    apex_z = tz + cube_height * 1.62
    arrive_z = tz + cube_height * 1.08

    parent_obj.location = (origin_x, origin_y, emerge_z - cube_height * 0.35)
    parent_obj.rotation_euler = (0.28, -0.22, srot * 0.65)
    parent_obj.scale = hidden_scale
    parent_obj.keyframe_insert("location", frame=1)
    parent_obj.keyframe_insert("rotation_euler", frame=1)
    parent_obj.keyframe_insert("scale", frame=1)
    if spawn_f > 2:
        parent_obj.keyframe_insert("location", frame=spawn_f)
        parent_obj.keyframe_insert("rotation_euler", frame=spawn_f)
        parent_obj.keyframe_insert("scale", frame=spawn_f)

    # Pop up cleanly out of the center opening!
    f_pop = start_f + max(1, int(span_f * 0.22))
    parent_obj.location = (origin_x, origin_y, apex_z)
    parent_obj.rotation_euler = (0.42, -0.34, srot * 0.52)
    parent_obj.scale = (0.98, 0.98, 0.98)
    parent_obj.keyframe_insert("location", frame=f_pop)
    parent_obj.keyframe_insert("rotation_euler", frame=f_pop)
    parent_obj.keyframe_insert("scale", frame=f_pop)

    # Glide smoothly over the rim straight above destination slot (zero wall clipping!)
    f_over = start_f + max(2, int(span_f * 0.72))
    parent_obj.location = (tx, ty, arrive_z)
    parent_obj.rotation_euler = (0.08, -0.06, srot * 0.12)
    parent_obj.scale = (1.02, 1.02, 1.02)
    parent_obj.keyframe_insert("location", frame=f_over)
    parent_obj.keyframe_insert("rotation_euler", frame=f_over)
    parent_obj.keyframe_insert("scale", frame=f_over)

    # Crisp magnetic drop & micro-squash settle into exact frame slot
    parent_obj.location = (tx, ty, tz)
    parent_obj.rotation_euler = (0.0, 0.0, 0.0)
    parent_obj.scale = (1.03, 1.03, 0.94)
    parent_obj.keyframe_insert("location", frame=land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=land_f)
    parent_obj.keyframe_insert("scale", frame=land_f)
    parent_obj.scale = (1.0, 1.0, 1.0)
    parent_obj.keyframe_insert("scale", frame=land_f + 3)

    if parent_obj.animation_data and parent_obj.animation_data.action:
        for fc in parent_obj.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER'


def build_and_animate_final_hero_cube(
    cubes_col, cinfo, target_pos, cube_dim, cube_size, cube_height,
    abs_mat, sticker_cache, side_palette_hex, start_f, land_f, is_still, still_shot
):
    """
    Real 3x3x3 Rubik's cube hero for the VERY LAST center slot in 9:16 Shorts!
    Reverse-scrambles 5 real 90-degree layer turns from exact solved portrait stickers
    into deterministic per-cubie quaternion keyframes -> ZERO gimbal lock, ZERO shard drift,
    100% guaranteed to land on the exact solved Messi portrait face!
    """
    hero_root = bpy.data.objects.new("FinalHeroCubeRoot", None)
    cubes_col.objects.link(hero_root)

    tx, ty, tz = target_pos
    sub_n = 3
    sub_w = (cube_size * 0.985) / sub_n
    sub_h = (cube_height * 0.985) / sub_n
    sub_gap = sub_w * 0.018
    body_bevel = sub_w * 0.042
    tile_t = max(0.011, cube_size * 0.018)
    tile_bevel = tile_t * 0.25

    palette_mats = [make_sticker_material(hx, sticker_cache) for hx in side_palette_hex]
    stickers_hex = cinfo["stickers"]
    tiles_per_cubie = max(1, cube_dim // sub_n)
    t_pitch = (sub_w * 0.93) / tiles_per_cubie
    t_w = t_pitch * 0.91
    t_start = -((tiles_per_cubie - 1) * t_pitch) / 2.0

    rng = random.Random(202701)
    cubies = []  # dict(obj, ix, iy, iz, base_pos)

    for ix in range(sub_n):
        for iy in range(sub_n):
            for iz in range(sub_n):
                lx = (ix - 1) * sub_w
                ly = (iy - 1) * sub_w
                lz = (iz - 1) * sub_h
                bm = bmesh.new()
                append_beveled_box(bm, sub_w - sub_gap, sub_w - sub_gap, sub_h - sub_gap, body_bevel, segments=1, mat_idx=0)
                mat_list = [abs_mat]
                mat_to_idx = {}

                def get_mat_idx(m):
                    if m.name not in mat_to_idx:
                        mat_to_idx[m.name] = len(mat_list)
                        mat_list.append(m)
                    return mat_to_idx[m.name]

                # Top face (+Z) carries the EXACT solved portrait sub-tiles!
                if iz == 2:
                    for ty_i in range(tiles_per_cubie):
                        for tx_i in range(tiles_per_cubie):
                            sx_full = min(cube_dim - 1, ix * tiles_per_cubie + tx_i)
                            # iy=2 is top (+Y -> row 0), iy=0 is bottom (-Y -> row cube_dim-1)
                            sy_full = min(cube_dim - 1, (sub_n - 1 - iy) * tiles_per_cubie + ty_i)
                            hx = stickers_hex[sy_full * cube_dim + sx_full].upper()
                            sm = make_sticker_material(hx, sticker_cache)
                            midx = get_mat_idx(sm)
                            pos = Matrix.Translation((t_start + tx_i * t_pitch, -(t_start + ty_i * t_pitch), (sub_h - sub_gap) * 0.5 + tile_t * 0.25))
                            append_beveled_box(bm, t_w, t_w, tile_t, tile_bevel, segments=1, mat_idx=midx, transform=pos)

                # Exposed outer Rubik's colored side stickers (bright vivid speedcube faces!)
                face_specs = []
                if iy == 0:
                    face_specs.append((Matrix.Translation((0.0, -(sub_w - sub_gap) * 0.5 - tile_t * 0.22, 0.0)) @ Euler((math.pi / 2, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(), 0))
                if iy == 2:
                    face_specs.append((Matrix.Translation((0.0, (sub_w - sub_gap) * 0.5 + tile_t * 0.22, 0.0)) @ Euler((-math.pi / 2, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(), 1))
                if ix == 0:
                    face_specs.append((Matrix.Translation((-(sub_w - sub_gap) * 0.5 - tile_t * 0.22, 0.0, 0.0)) @ Euler((0.0, -math.pi / 2, math.pi / 2), 'XYZ').to_matrix().to_4x4(), 2))
                if ix == 2:
                    face_specs.append((Matrix.Translation(((sub_w - sub_gap) * 0.5 + tile_t * 0.22, 0.0, 0.0)) @ Euler((0.0, math.pi / 2, math.pi / 2), 'XYZ').to_matrix().to_4x4(), 3))
                if iz == 0:
                    face_specs.append((Matrix.Translation((0.0, 0.0, -(sub_h - sub_gap) * 0.5 - tile_t * 0.22)) @ Euler((math.pi, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(), 4))

                for fmat, fidx in face_specs:
                    for ty_i in range(tiles_per_cubie):
                        for tx_i in range(tiles_per_cubie):
                            pm = palette_mats[(fidx + rng.randint(0, 1)) % len(palette_mats)]
                            midx = get_mat_idx(pm)
                            pos = fmat @ Matrix.Translation((t_start + tx_i * t_pitch, t_start + ty_i * t_pitch, 0.0))
                            append_beveled_box(bm, t_w, t_w, tile_t, tile_bevel, segments=1, mat_idx=midx, transform=pos)

                cmesh = bpy.data.meshes.new(f"HeroCubie_{ix}_{iy}_{iz}")
                bm.to_mesh(cmesh)
                bm.free()
                for m in mat_list:
                    cmesh.materials.append(m)
                cobj = bpy.data.objects.new(f"HeroCubieObj_{ix}_{iy}_{iz}", cmesh)
                cobj.parent = hero_root
                cobj.rotation_mode = 'QUATERNION'
                cobj.location = (lx, ly, lz)
                cobj.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
                cubes_col.objects.link(cobj)
                cubies.append({"obj": cobj, "ix": ix, "iy": iy, "iz": iz, "base": Vector((lx, ly, lz))})

    if is_still:
        if still_shot == "final":
            hero_root.location = (tx, ty, tz)
            hero_root.rotation_euler = (0.0, 0.0, 0.0)
            hero_root.scale = (1.0, 1.0, 1.0)
        elif still_shot == "hook":
            hero_root.hide_render = True
            hero_root.hide_viewport = True
        else:
            # Show the hero cube floating bold in dead center mid-solve!
            hero_root.location = (tx, ty, tz + cube_height * 1.55)
            hero_root.rotation_euler = (0.28, -0.18, 0.14)
            hero_root.scale = (1.22, 1.22, 1.22)
        return hero_root

    # Full animation timing: hide -> rise bold in center -> 5 crisp real 90° solving twists -> lock flush!
    span_f = max(20, land_f - start_f)
    rise_f = start_f + max(3, int(span_f * 0.16))
    solve_end_f = start_f + max(rise_f - start_f + 10, int(span_f * 0.80))
    hold_f = start_f + max(solve_end_f - start_f + 2, int(span_f * 0.88))

    hero_root.location = (tx, ty, tz - cube_height * 0.5)
    hero_root.rotation_euler = (0.42, -0.26, 0.22)
    hero_root.scale = (0.001, 0.001, 0.001)
    hero_root.keyframe_insert("location", frame=1)
    hero_root.keyframe_insert("rotation_euler", frame=1)
    hero_root.keyframe_insert("scale", frame=1)
    if start_f > 2:
        hero_root.keyframe_insert("location", frame=start_f - 1)
        hero_root.keyframe_insert("scale", frame=start_f - 1)

    hero_root.location = (tx, ty, tz + cube_height * 1.62)
    hero_root.rotation_euler = (0.34, -0.22, 0.18)
    hero_root.scale = (1.24, 1.24, 1.24)
    hero_root.keyframe_insert("location", frame=rise_f)
    hero_root.keyframe_insert("rotation_euler", frame=rise_f)
    hero_root.keyframe_insert("scale", frame=rise_f)

    hero_root.location = (tx, ty, tz + cube_height * 1.56)
    hero_root.rotation_euler = (0.22, -0.10, 0.05)
    hero_root.scale = (1.20, 1.20, 1.20)
    hero_root.keyframe_insert("location", frame=solve_end_f)
    hero_root.keyframe_insert("rotation_euler", frame=solve_end_f)
    hero_root.keyframe_insert("scale", frame=solve_end_f)

    hero_root.location = (tx, ty, tz + cube_height * 1.48)
    hero_root.rotation_euler = (0.04, 0.0, 0.0)
    hero_root.scale = (1.14, 1.14, 1.14)
    hero_root.keyframe_insert("location", frame=hold_f)
    hero_root.keyframe_insert("rotation_euler", frame=hold_f)
    hero_root.keyframe_insert("scale", frame=hold_f)

    # Final slam flush into the exact center hole!
    hero_root.location = (tx, ty, tz)
    hero_root.rotation_euler = (0.0, 0.0, 0.0)
    hero_root.scale = (1.03, 1.03, 0.94)
    hero_root.keyframe_insert("location", frame=land_f)
    hero_root.keyframe_insert("rotation_euler", frame=land_f)
    hero_root.keyframe_insert("scale", frame=land_f)
    hero_root.scale = (1.0, 1.0, 1.0)
    hero_root.keyframe_insert("scale", frame=land_f + 3)

    # Bake 5 real 90° Rubik's slice turns BACKWARD from solved orientation!
    # Forward play unscrambles the cube into exact solved Messi face right above center!
    moves = [
        ("Z", 2, math.pi * 0.5),
        ("X", 2, -math.pi * 0.5),
        ("Y", 0, math.pi * 0.5),
        ("X", 0, math.pi * 0.5),
        ("Z", 2, -math.pi * 0.5),
    ]
    n_moves = len(moves)
    move_span = max(n_moves * 2, solve_end_f - rise_f)
    step_f = move_span / n_moves

    # Maintain current logical grid index + exact transform matrix starting from SOLVED at solve_end_f
    state = []
    for cb in cubies:
        state.append({
            "obj": cb["obj"],
            "mat": Matrix.Translation(cb["base"]),
            "idx": [cb["ix"], cb["iy"], cb["iz"]],
        })

    def insert_all_at(fnum):
        for st in state:
            loc, quat, _ = st["mat"].decompose()
            st["obj"].location = loc
            st["obj"].rotation_quaternion = quat
            st["obj"].keyframe_insert("location", frame=fnum)
            st["obj"].keyframe_insert("rotation_quaternion", frame=fnum)

    # Keyframe exact SOLVED state from solve_end_f onward
    insert_all_at(solve_end_f)
    insert_all_at(land_f)

    # Apply moves backward from solve_end_f down to rise_f!
    for mi, (axis_name, layer_val, full_angle) in enumerate(moves):
        m_end_f = int(round(solve_end_f - mi * step_f))
        m_start_f = max(rise_f, int(round(solve_end_f - (mi + 1) * step_f)))
        axis_idx = {"X": 0, "Y": 1, "Z": 2}[axis_name]
        axis_vec = Vector((1.0 if axis_idx == 0 else 0.0, 1.0 if axis_idx == 1 else 0.0, 1.0 if axis_idx == 2 else 0.0))

        active = [st for st in state if st["idx"][axis_idx] == layer_val]
        # Intermediate quarter-step frames for silky smooth mechanical slice turn!
        for frac in (0.5, 1.0):
            f_sub = int(round(m_end_f - (m_end_f - m_start_f) * frac))
            rot_m = Matrix.Rotation(full_angle * frac, 4, axis_vec)
            for st in state:
                cur_m = (rot_m @ st["mat"]) if st in active else st["mat"]
                loc, quat, _ = cur_m.decompose()
                st["obj"].location = loc
                st["obj"].rotation_quaternion = quat
                st["obj"].keyframe_insert("location", frame=f_sub)
                st["obj"].keyframe_insert("rotation_quaternion", frame=f_sub)

        # Commit exact 90° scramble step into active cubies' logical grid coords
        rot_full = Matrix.Rotation(full_angle, 4, axis_vec)
        for st in active:
            st["mat"] = rot_full @ st["mat"]
            ix, iy, iz = st["idx"]
            pos_rel = rot_full @ Vector((ix - 1, iy - 1, iz - 1))
            st["idx"] = [int(round(pos_rel.x)) + 1, int(round(pos_rel.y)) + 1, int(round(pos_rel.z)) + 1]

    # Hold scrambled orientation cleanly from frame 1 through rise_f
    insert_all_at(1)
    insert_all_at(rise_f)
    return hero_root

def animate_cube_long_pov(parent_obj, cinfo, slot_local_pos, frame_work_offset_x, fps, cube_height, is_still, still_shot, hero_cutoff_idx):
    sx_slot, sy_slot, tz = slot_local_pos
    tx_work = sx_slot + frame_work_offset_x

    if is_still:
        idx = int(cinfo["orderIdx"])
        if still_shot == "hook":
            # Show the clean non-overlapping sweeping 3D Wave Ribbon Cascade floating above black marble!
            parent_obj.location = (float(cinfo["scatterX"]), float(cinfo["scatterY"]), float(cinfo.get("dropZ", 2.8)))
            parent_obj.rotation_euler = (float(cinfo.get("dropRotX", 0.5)), float(cinfo.get("dropRotY", -0.45)), float(cinfo.get("scatterRotZ", 0.35)))
        elif still_shot == "gather":
            parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]))
            parent_obj.rotation_euler = (0.0, 0.0, float(cinfo["pileRotZ"]))
        elif still_shot == "pickup":
            cut = int(hero_cutoff_idx * 0.35)
            if idx < cut:
                parent_obj.location = (tx_work, sy_slot, tz)
                parent_obj.rotation_euler = (0.0, 0.0, 0.0)
            elif idx == cut:
                parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]) + cube_height * 1.45)
                parent_obj.rotation_euler = (0.06, -0.08, float(cinfo["pileRotZ"]) * 0.5)
            else:
                parent_obj.location = (float(cinfo["pileX"]), float(cinfo["pileY"]), float(cinfo["pileZ"]))
                parent_obj.rotation_euler = (0.0, 0.0, float(cinfo["pileRotZ"]))
        elif still_shot == "final":
            parent_obj.location = (tx_work, sy_slot, tz)
            parent_obj.rotation_euler = (0.0, 0.0, 0.0)
        else:
            if idx < hero_cutoff_idx:
                parent_obj.location = (tx_work, sy_slot, tz)
                parent_obj.rotation_euler = (0.0, 0.0, 0.0)
            elif idx == hero_cutoff_idx:
                parent_obj.location = (tx_work - 0.10, sy_slot - 0.04, tz + cube_height * 1.55)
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

    # Phase 1: Hover smoothly in curved 3D wave ribbon -> snap downward in crisp domino ripple!
    parent_obj.location = (dx, dy, dz)
    parent_obj.rotation_euler = (drx, dry, drz)
    parent_obj.keyframe_insert("location", frame=1)
    parent_obj.keyframe_insert("rotation_euler", frame=1)
    if drop_start_f > 2:
        parent_obj.location = (dx, dy, dz + 0.18)
        parent_obj.rotation_euler = (drx + 0.08, dry - 0.08, drz + 0.16)
        parent_obj.keyframe_insert("location", frame=drop_start_f)
        parent_obj.keyframe_insert("rotation_euler", frame=drop_start_f)

    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz)
    parent_obj.keyframe_insert("location", frame=drop_land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f)

    parent_obj.location = (dx, dy, tz + cube_height * 0.34)
    parent_obj.rotation_euler = (0.06, -0.05, drz * 0.96)
    parent_obj.keyframe_insert("location", frame=drop_land_f + 3)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f + 3)

    parent_obj.location = (dx, dy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, drz * 0.95)
    parent_obj.keyframe_insert("location", frame=drop_land_f + 6)
    parent_obj.keyframe_insert("rotation_euler", frame=drop_land_f + 6)

    # Phase 2: Curved magnetic sweep into neat left cube arsenal
    parent_obj.keyframe_insert("location", frame=gather_start_f)
    parent_obj.keyframe_insert("rotation_euler", frame=gather_start_f)

    g_mid_f = (gather_start_f + gather_end_f) // 2
    parent_obj.location = ((dx + px) * 0.5, (dy + py) * 0.5, max(tz, pz) + 0.42)
    parent_obj.keyframe_insert("location", frame=g_mid_f)

    parent_obj.location = (px, py, pz)
    parent_obj.rotation_euler = (0.0, 0.0, prz)
    parent_obj.keyframe_insert("location", frame=gather_end_f)
    parent_obj.keyframe_insert("rotation_euler", frame=gather_end_f)

    # Phase 3: Hand pickup -> carry arc -> seat flush in frame
    parent_obj.keyframe_insert("location", frame=pick_f)
    parent_obj.keyframe_insert("rotation_euler", frame=pick_f)

    lift_f = pick_f + max(1, int((land_f - pick_f) * 0.24))
    carry_f = pick_f + max(2, int((land_f - pick_f) * 0.62))
    arc_z = max(pz, tz) + cube_height * 1.9

    parent_obj.location = (px, py, arc_z)
    parent_obj.rotation_euler = (0.04, -0.06, prz * 0.4)
    parent_obj.keyframe_insert("location", frame=lift_f)
    parent_obj.keyframe_insert("rotation_euler", frame=lift_f)

    parent_obj.location = (tx_work, sy_slot, arc_z * 0.94)
    parent_obj.rotation_euler = (0.02, -0.02, 0.04)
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
        hover_z = max(pz, tz) + cube_height * 1.9

        approach_f = max(2, pf - 3)
        hand_root.location = (px, py, pz + cube_height * 1.15)
        hand_root.rotation_euler = (0.05, 0.0, 0.16)
        hand_root.keyframe_insert("location", frame=approach_f)
        hand_root.keyframe_insert("rotation_euler", frame=approach_f)

        hand_root.location = (px, py, pz + cube_height * 0.22)
        hand_root.rotation_euler = (0.02, -0.02, 0.12)
        hand_root.keyframe_insert("location", frame=pf)
        hand_root.keyframe_insert("rotation_euler", frame=pf)

        hand_root.location = (px, py, hover_z + cube_height * 0.22)
        hand_root.rotation_euler = (0.02, -0.04, 0.08)
        hand_root.keyframe_insert("location", frame=lf)
        hand_root.keyframe_insert("rotation_euler", frame=lf)

        hand_root.location = (tx, ty, hover_z * 0.94 + cube_height * 0.22)
        hand_root.rotation_euler = (0.0, 0.0, 0.04)
        hand_root.keyframe_insert("location", frame=cf)
        hand_root.keyframe_insert("rotation_euler", frame=cf)

        hand_root.location = (tx, ty, tz + cube_height * 0.22)
        hand_root.keyframe_insert("location", frame=ef)

        rel_f = ef + 2
        hand_root.location = (tx, ty, tz + cube_height * 1.15)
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
    cube_gap = float(scene_data.get("cubeGap", 0.009 if is_long else 0.014))
    cube_height = float(scene_data.get("cubeHeight", 0.86))
    pitch = cube_size + cube_gap
    board_w = cols * pitch + cube_gap
    board_h = rows * pitch + cube_gap
    frame_thick = float(scene_data.get("frameThick", 0.54))
    frame_h = float(scene_data.get("frameH", cube_height + 0.08))
    frame_work_offset_x = float(scene_data.get("frameWorkOffsetX", 0.0))

    configure_cycles(scene, width, height, fps, samples)
    setup_world_and_lighting(scene_data.get("lighting", "warm-studio"), is_long)
    frame_root = build_environment(scene_data, board_w, board_h, frame_thick, frame_h)

    abs_mat = make_abs_black_material()
    sticker_cache = {}
    side_palette_hex = ["#D91E28", "#0050C8", "#FFE000", "#00B556", "#FF6E00", "#F8F7F4"]

    # Build 4 master reusable sharp 6-sided Rubik's cube meshes once!
    master_variants, _face_span, cell_pitch, tile_w, tile_t, tile_bevel, start_u = build_master_cube_variants(
        cube_dim, cube_size, cube_height, abs_mat, sticker_cache, side_palette_hex, count=4, is_shorts=(not is_long)
    )
    z_top_tile = cube_height / 2.0 + tile_t * 0.28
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

        if not is_long and (bool(cinfo.get("isFinalHero", False)) or idx == n_cubes - 1):
            start_f = max(1, int(round(float(cinfo["startSec"]) * fps)))
            land_f = max(start_f + 16, int(round(float(cinfo["landSec"]) * fps)))
            build_and_animate_final_hero_cube(
                cubes_col, cinfo, (sx_slot, sy_slot, z_cube_rest),
                cube_dim, cube_size, cube_height, abs_mat, sticker_cache, side_palette_hex,
                start_f, land_f, is_still, still_shot,
            )
            continue

        v_idx = int(cinfo.get("sideVariant", idx % len(master_variants))) % len(master_variants)
        parent = bpy.data.objects.new(f"Cube_{r}_{c}", master_variants[v_idx])
        cubes_col.objects.link(parent)

        # Single compact multi-material top mosaic face mesh per cube!
        top_mesh = build_top_mosaic_mesh(
            f"Top_{r}_{c}", cinfo["stickers"], cube_dim,
            cell_pitch, tile_w, tile_t, tile_bevel, start_u, z_top_tile, sticker_cache
        )
        top_obj = bpy.data.objects.new(f"TopObj_{r}_{c}", top_mesh)
        top_obj.parent = parent
        cubes_col.objects.link(top_obj)

        if is_long:
            ev = animate_cube_long_pov(
                parent, cinfo, (sx_slot, sy_slot, z_cube_rest),
                frame_work_offset_x, fps, cube_height, is_still, still_shot, hero_cutoff_idx,
            )
            if ev:
                pick_events.append(ev)
        else:
            start_f = max(1, int(round(float(cinfo["startSec"]) * fps)))
            land_f = max(start_f + 4, int(round(float(cinfo["landSec"]) * fps)))
            animate_cube_shorts(
                parent, (sx_slot, sy_slot, z_cube_rest), start_f, land_f,
                float(cinfo["scatterX"]), float(cinfo["scatterY"]), float(cinfo["scatterRotZ"]),
                cube_height, is_still,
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
            custom_hand_path = find_custom_hand_asset()

            if custom_hand_path:
                right_hand = load_custom_hand_asset(custom_hand_path, "RightMaleHand", hands_col, side="right", target_len=6.8)
                left_hand = load_custom_hand_asset(custom_hand_path, "LeftMaleHand", hands_col, side="left", target_len=6.4)
            else:
                print("[BlenderRender] No custom blender/assets/male_hand.* found; using improved seamless procedural fallback.", flush=True)
                skin_mat = make_male_skin_material()
                nail_mat = make_nail_material()
                right_hand = build_seamless_male_hand("RightMaleHand", hands_col, skin_mat, nail_mat, side="right", pose="pinch", scale=1.52)
                left_hand = build_seamless_male_hand("LeftMaleHand", hands_col, skin_mat, nail_mat, side="left", pose="brace", scale=1.45)

            if is_still:
                if still_shot == "pickup":
                    cut = int(hero_cutoff_idx * 0.35)
                    hc_info = scene_data["cubes"][min(cut, n_cubes - 1)]
                    right_hand.location = (float(hc_info["pileX"]) + 0.05, float(hc_info["pileY"]) - 0.04, float(hc_info["pileZ"]) + cube_height * 1.7)
                    right_hand.rotation_euler = (0.04, -0.04, 0.34)
                else:
                    hc_info = scene_data["cubes"][min(hero_cutoff_idx, n_cubes - 1)]
                    hr, hc = int(hc_info["r"]), int(hc_info["c"])
                    hx = (hc - (cols - 1) / 2.0) * pitch + frame_work_offset_x
                    hy = ((rows - 1) / 2.0 - hr) * pitch
                    right_hand.location = (hx - 0.06, hy - 0.04, z_cube_rest + cube_height * 1.75)
                    right_hand.rotation_euler = (0.03, -0.04, 0.24)
                left_hand.location = (frame_work_offset_x - board_w / 2 - 0.96, -1.65, z_cube_rest + 0.32)
                left_hand.rotation_euler = (0.08, 0.06, -0.58)
            else:
                animate_hand_sequence(
                    right_hand, pick_events, solve_end_f, outro_start_f, cube_height,
                    offscreen_pos=(frame_work_offset_x + board_w * 0.95 + 4.5, -board_h * 0.78 - 3.5, 4.4),
                )
                left_enter_f = max(2, int(round(float(scene_data["introEndSec"]) * fps)))
                left_exit_f = max(solve_end_f + 4, outro_start_f - 4)
                left_off = (-(board_w * 1.1 + 7.0), -board_h * 0.82 - 3.5, 4.0)
                left_brace = (frame_work_offset_x - board_w / 2 - 0.96, -1.65, z_cube_rest + 0.32)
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
        hook_end_f = max(12, int(round(float(scene_data.get("dropEndSec", 2.0)) * fps)))

        if is_still and still_shot == "final":
            create_camera_with_target("MainCam", (frame_work_offset_x, -0.45, pov_hero_z), (frame_work_offset_x, 0.0, 0.45), lens=36.0)
            return scene
        if is_still and still_shot == "hook":
            # Dramatic cinematic low 3/4 macro showcase angle framing the sweeping 3D wave ribbon!
            create_camera_with_target("MainCam", (-2.4, -pov_work_z * 0.54, pov_work_z * 0.42), (-0.4, 0.2, 2.35), lens=34.0)
            return scene

        cam, tgt = create_camera_with_target("MainCam", (-2.4, -pov_work_z * 0.54, pov_work_z * 0.42), (-0.4, 0.2, 2.35), lens=34.0)
        if not is_still:
            # Start on dramatic low 3/4 wave hero angle, then smoothly glide overhead to crisp POV!
            cam.location = (-2.4, -pov_work_z * 0.54, pov_work_z * 0.42)
            tgt.location = (-0.4, 0.2, 2.35)
            cam.keyframe_insert("location", frame=1)
            tgt.keyframe_insert("location", frame=1)

            cam.location = (-0.65, -0.95, pov_work_z)
            tgt.location = (-0.65, 0.0, 0.42)
            cam.keyframe_insert("location", frame=hook_end_f)
            tgt.keyframe_insert("location", frame=hook_end_f)
            cam.keyframe_insert("location", frame=solve_end_f)
            tgt.keyframe_insert("location", frame=solve_end_f)

            cam.location = (frame_work_offset_x, -0.45, pov_hero_z)
            tgt.location = (frame_work_offset_x, 0.0, 0.45)
            cam.keyframe_insert("location", frame=outro_start_f)
            tgt.keyframe_insert("location", frame=outro_start_f)

            cam.location = (frame_work_offset_x, -0.45, pov_hero_z)
            tgt.location = (frame_work_offset_x, 0.0, 0.45)
            cam.keyframe_insert("location", frame=total_f)
            tgt.keyframe_insert("location", frame=total_f)

            for obj in (cam, tgt):
                if obj.animation_data and obj.animation_data.action:
                    for fc in obj.animation_data.action.fcurves:
                        for kp in fc.keyframe_points:
                            kp.interpolation = 'BEZIER'
        return scene

    # ---------- 9:16 SHORTS CAMERA RIG (bold close tilted 3/4 view matching Bengal Tiger viral Shorts!) ----------
    outer_w = board_w + frame_thick * 2
    print_h_eff = board_h * 0.98
    print_gap_eff = 1.05
    print_top_y = board_h * 0.5 + frame_thick + print_gap_eff + print_h_eff
    frame_bot_y = -(board_h * 0.5 + frame_thick)
    # Mathematically tuned so the foreground frame fills ~86% width with crisp tilted 3D walls
    # and clean top/bottom breathing room for "CLOSE YOUR / EYES 90%"!
    center_y = frame_bot_y + (print_top_y - frame_bot_y) * 0.495
    tilt_rad = math.radians(18.0)
    cam_dist = max(outer_w * 2.11, (print_top_y - frame_bot_y) * 1.04)
    cam_pos = (0.0, center_y - math.sin(tilt_rad) * cam_dist, 0.35 + math.cos(tilt_rad) * cam_dist)
    cam_tgt = (0.0, center_y, 0.38)

    if is_still:
        # Show center-emerge spiral progress across storyboard stills (outer ring -> mid hero -> final reveal)
        n_all = len(scene_data["cubes"])
        cutoff = n_all
        if still_shot == "hook":
            cutoff = max(1, int(n_all * 0.38))
        elif still_shot != "final":
            cutoff = max(1, int(n_all * 0.88))
        for idx_s, cinfo_s in enumerate(scene_data["cubes"]):
            obj_name = f"Cube_{int(cinfo_s['r'])}_{int(cinfo_s['c'])}"
            obj = bpy.data.objects.get(obj_name)
            if obj and idx_s >= cutoff:
                obj.hide_render = True
                obj.hide_viewport = True
                for ch in obj.children:
                    ch.hide_render = True
                    ch.hide_viewport = True
        cam_s, _ = create_camera_with_target("MainCam", cam_pos, cam_tgt, lens=54.0)
        cam_s.data.sensor_fit = 'HORIZONTAL'
        return scene

    cam, tgt = create_camera_with_target("MainCam", cam_pos, cam_tgt, lens=54.0)
    cam.data.sensor_fit = 'HORIZONTAL'
    solve_end_f = max(12, int(round(float(scene_data["solveEndSec"]) * fps)))
    outro_start_f = max(solve_end_f + 8, int(round(float(scene_data["outroStartSec"]) * fps)))
    total_f = int(scene_data["totalFrames"])

    cam.location = cam_pos
    tgt.location = cam_tgt
    cam.keyframe_insert("location", frame=1)
    tgt.keyframe_insert("location", frame=1)
    cam.keyframe_insert("location", frame=solve_end_f)
    tgt.keyframe_insert("location", frame=solve_end_f)

    # Gentle crisp zoom-in pulse right when the final center cube locks home!
    cam.location = (0.0, center_y - math.sin(tilt_rad) * cam_dist * 0.96, 0.35 + math.cos(tilt_rad) * cam_dist * 0.96)
    tgt.location = cam_tgt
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

    is_check = (mode == "check")
    is_still = (mode == "still")
    scene = build_scene(scene_data, is_still or is_check, still_shot)

    if is_check:
        n_objs = len(bpy.data.objects)
        n_meshes = len(bpy.data.meshes)
        n_mats = len(bpy.data.materials)
        print(f"[BlenderCheck] OK: objects={n_objs}, meshes={n_meshes}, materials={n_mats}, cubes={len(scene_data['cubes'])}, customHand={find_custom_hand_asset() or 'fallback'}", flush=True)
        return

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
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
